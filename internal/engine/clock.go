package engine

import (
	"fmt"
	"sort"
	"sync"
	"time"

	"github.com/LeoCalvet/worklog/internal/domain"
	"github.com/LeoCalvet/worklog/internal/storage"
)

// ClockEngine manages standalone countdown timers and recurring/one-shot alarms
// completely isolated from productivity time entries.
type ClockEngine struct {
	mu       sync.Mutex
	store    *storage.Store
	notifier Notifier
	audio    AudioPlayer
	sink     EventSink
	nowFn    func() time.Time

	timers        map[int64]*domain.CountdownTimer
	ringingAlarms map[int64]domain.RingingAlarm
	snoozeUntil   map[int64]time.Time
	lastFiredMin  map[int64]string // alarmID -> "YYYY-MM-DD HH:MM"

	stopCh chan struct{}
	wg     sync.WaitGroup
}

func NewClockEngine(store *storage.Store, notifier Notifier, audio AudioPlayer, sink EventSink) (*ClockEngine, error) {
	if notifier == nil {
		notifier = NopNotifier{}
	}
	if audio == nil {
		audio = NopAudioPlayer{}
	}
	if sink == nil {
		sink = NopEventSink{}
	}

	ce := &ClockEngine{
		store:         store,
		notifier:      notifier,
		audio:         audio,
		sink:          sink,
		nowFn:         time.Now,
		timers:        make(map[int64]*domain.CountdownTimer),
		ringingAlarms: make(map[int64]domain.RingingAlarm),
		snoozeUntil:   make(map[int64]time.Time),
		lastFiredMin:  make(map[int64]string),
	}

	existing, err := store.ListCountdownTimers()
	if err != nil {
		return nil, err
	}
	for i := range existing {
		t := existing[i]
		// Reset any previously running timer to paused on cold startup
		if t.Status == domain.TimerStatusRunning {
			t.Status = domain.TimerStatusPaused
			_ = store.UpdateCountdownTimerState(t.ID, t.RemainingSeconds, t.Status)
		}
		cp := t
		ce.timers[t.ID] = &cp
	}

	return ce, nil
}

func (c *ClockEngine) SetClock(fn func() time.Time) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.nowFn = fn
}

func (c *ClockEngine) StartLoop() {
	c.mu.Lock()
	if c.stopCh != nil {
		c.mu.Unlock()
		return
	}
	ch := make(chan struct{})
	c.stopCh = ch
	c.mu.Unlock()

	c.wg.Add(1)
	go func() {
		defer c.wg.Done()
		ticker := time.NewTicker(time.Second)
		defer ticker.Stop()
		for {
			select {
			case <-ch:
				return
			case <-ticker.C:
				c.Step(c.now())
			}
		}
	}()
}

func (c *ClockEngine) Shutdown() {
	c.mu.Lock()
	ch := c.stopCh
	c.stopCh = nil
	c.mu.Unlock()
	if ch != nil {
		close(ch)
		c.wg.Wait()
	}
	c.audio.StopAll()
}

func (c *ClockEngine) now() time.Time {
	c.mu.Lock()
	fn := c.nowFn
	c.mu.Unlock()
	return fn()
}

func (c *ClockEngine) loadSettingsLocked() domain.Settings {
	cfg, err := c.store.GetSettings()
	if err != nil {
		return domain.DefaultSettings()
	}
	return cfg
}

// --- Countdown Timers ---

func (c *ClockEngine) ListTimers() []domain.CountdownTimer {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.sortedTimersLocked()
}

func (c *ClockEngine) sortedTimersLocked() []domain.CountdownTimer {
	out := make([]domain.CountdownTimer, 0, len(c.timers))
	for _, t := range c.timers {
		out = append(out, *t)
	}
	sort.Slice(out, func(i, j int) bool {
		return out[i].ID > out[j].ID
	})
	return out
}

func (c *ClockEngine) CreateTimer(label string, durationSeconds int, autoStart bool) (domain.CountdownTimer, error) {
	created, err := c.store.CreateCountdownTimer(label, durationSeconds)
	if err != nil {
		return domain.CountdownTimer{}, err
	}
	if autoStart {
		created.Status = domain.TimerStatusRunning
		_ = c.store.UpdateCountdownTimerState(created.ID, created.RemainingSeconds, created.Status)
	}

	c.mu.Lock()
	cp := created
	c.timers[created.ID] = &cp
	snapshot := c.sortedTimersLocked()
	c.mu.Unlock()

	c.sink.OnTimersUpdated(snapshot)
	return created, nil
}

func (c *ClockEngine) StartTimer(id int64) (domain.CountdownTimer, error) {
	c.mu.Lock()
	t, ok := c.timers[id]
	if !ok {
		c.mu.Unlock()
		return domain.CountdownTimer{}, fmt.Errorf("timer not found")
	}
	if t.RemainingSeconds <= 0 {
		t.RemainingSeconds = t.DurationSeconds
	}
	t.Status = domain.TimerStatusRunning
	cp := *t
	snapshot := c.sortedTimersLocked()
	c.mu.Unlock()

	_ = c.store.UpdateCountdownTimerState(cp.ID, cp.RemainingSeconds, cp.Status)
	c.sink.OnTimersUpdated(snapshot)
	return cp, nil
}

func (c *ClockEngine) PauseTimer(id int64) (domain.CountdownTimer, error) {
	c.mu.Lock()
	t, ok := c.timers[id]
	if !ok {
		c.mu.Unlock()
		return domain.CountdownTimer{}, fmt.Errorf("timer not found")
	}
	if t.Status == domain.TimerStatusRunning {
		t.Status = domain.TimerStatusPaused
	}
	cp := *t
	snapshot := c.sortedTimersLocked()
	c.mu.Unlock()

	_ = c.store.UpdateCountdownTimerState(cp.ID, cp.RemainingSeconds, cp.Status)
	c.sink.OnTimersUpdated(snapshot)
	return cp, nil
}

func (c *ClockEngine) ResetTimer(id int64) (domain.CountdownTimer, error) {
	c.mu.Lock()
	t, ok := c.timers[id]
	if !ok {
		c.mu.Unlock()
		return domain.CountdownTimer{}, fmt.Errorf("timer not found")
	}
	t.RemainingSeconds = t.DurationSeconds
	t.Status = domain.TimerStatusIdle
	cp := *t
	snapshot := c.sortedTimersLocked()
	c.mu.Unlock()

	_ = c.store.UpdateCountdownTimerState(cp.ID, cp.RemainingSeconds, cp.Status)
	c.sink.OnTimersUpdated(snapshot)
	return cp, nil
}

func (c *ClockEngine) DeleteTimer(id int64) error {
	if err := c.store.DeleteCountdownTimer(id); err != nil {
		return err
	}
	c.mu.Lock()
	delete(c.timers, id)
	snapshot := c.sortedTimersLocked()
	c.mu.Unlock()

	c.sink.OnTimersUpdated(snapshot)
	return nil
}

// --- Alarms ---

func (c *ClockEngine) ListRingingAlarms() []domain.RingingAlarm {
	c.mu.Lock()
	defer c.mu.Unlock()
	out := make([]domain.RingingAlarm, 0, len(c.ringingAlarms))
	for _, r := range c.ringingAlarms {
		out = append(out, r)
	}
	sort.Slice(out, func(i, j int) bool {
		return out[i].AlarmID < out[j].AlarmID
	})
	return out
}

func (c *ClockEngine) DismissAlarm(alarmID int64) {
	c.mu.Lock()
	delete(c.ringingAlarms, alarmID)
	delete(c.snoozeUntil, alarmID)
	c.mu.Unlock()

	c.audio.StopLoop(alarmAudioKey(alarmID))
	c.sink.OnAlarmResolved(alarmID, "dismissed")
}

func (c *ClockEngine) SnoozeAlarm(alarmID int64) {
	c.mu.Lock()
	ringing, ok := c.ringingAlarms[alarmID]
	mins := 5
	if ok && ringing.SnoozeMinutes > 0 {
		mins = ringing.SnoozeMinutes
	}
	delete(c.ringingAlarms, alarmID)
	c.snoozeUntil[alarmID] = c.nowFn().Add(time.Duration(mins) * time.Minute)
	c.mu.Unlock()

	c.audio.StopLoop(alarmAudioKey(alarmID))
	c.sink.OnAlarmResolved(alarmID, "snoozed")
}

// Step ticks all active countdown timers by 1 second and evaluates alarm triggers for `now`.
func (c *ClockEngine) Step(now time.Time) {
	c.stepTimers(now)
	c.stepAlarms(now)
}

func (c *ClockEngine) stepTimers(_ time.Time) {
	c.mu.Lock()
	changed := false
	var finished []domain.CountdownTimer

	for _, t := range c.timers {
		if t.Status != domain.TimerStatusRunning {
			continue
		}
		changed = true
		t.RemainingSeconds--
		if t.RemainingSeconds <= 0 {
			t.RemainingSeconds = 0
			t.Status = domain.TimerStatusFinished
			finished = append(finished, *t)
		}
		_ = c.store.UpdateCountdownTimerState(t.ID, t.RemainingSeconds, t.Status)
	}

	var snapshot []domain.CountdownTimer
	var cfg domain.Settings
	if changed {
		snapshot = c.sortedTimersLocked()
		cfg = c.loadSettingsLocked()
	}
	c.mu.Unlock()

	if !changed {
		return
	}
	c.sink.OnTimersUpdated(snapshot)
	for _, ft := range finished {
		if cfg.SoundEnabled {
			c.audio.PlayOnce("timer")
		}
		if cfg.NotificationsEnabled {
			title := "Timer finished"
			body := ft.Label
			if cfg.Language == domain.LangPTBR {
				title = "Temporizador encerrado"
				if body == "" {
					body = fmt.Sprintf("Tempo concluído (%s).", formatDurationShort(ft.DurationSeconds))
				}
			} else if body == "" {
				body = fmt.Sprintf("Countdown complete (%s).", formatDurationShort(ft.DurationSeconds))
			}
			c.notifier.Notify(title, body)
		}
		c.sink.OnTimerFinished(ft)
	}
}

func (c *ClockEngine) stepAlarms(now time.Time) {
	localNow := now.In(time.Local)
	alarms, err := c.store.ListAlarms()
	if err != nil {
		return
	}

	minuteKey := localNow.Format("2006-01-02 15:04")
	var toTrigger []domain.RingingAlarm
	var disableOneShots []int64

	c.mu.Lock()
	cfg := c.loadSettingsLocked()

	// 1. Check snoozed alarms
	for alarmID, target := range c.snoozeUntil {
		if !localNow.Before(target) {
			delete(c.snoozeUntil, alarmID)
			var label string
			snoozeMins := 5
			for _, a := range alarms {
				if a.ID == alarmID {
					label = a.Label
					snoozeMins = a.SnoozeMinutes
					break
				}
			}
			ring := domain.RingingAlarm{
				AlarmID:       alarmID,
				Label:         label,
				FiredAt:       domain.FormatTime(localNow),
				SnoozeMinutes: snoozeMins,
				IsSnoozed:     true,
			}
			c.ringingAlarms[alarmID] = ring
			toTrigger = append(toTrigger, ring)
		}
	}

	// 2. Check scheduled alarms
	for _, a := range alarms {
		if !a.Enabled {
			continue
		}
		if a.Hour != localNow.Hour() || a.Minute != localNow.Minute() {
			continue
		}
		if !a.MatchesWeekday(localNow.Weekday()) {
			continue
		}
		if c.lastFiredMin[a.ID] == minuteKey {
			continue
		}
		c.lastFiredMin[a.ID] = minuteKey

		ring := domain.RingingAlarm{
			AlarmID:       a.ID,
			Label:         a.Label,
			FiredAt:       domain.FormatTime(localNow),
			SnoozeMinutes: a.SnoozeMinutes,
			IsSnoozed:     false,
		}
		c.ringingAlarms[a.ID] = ring
		toTrigger = append(toTrigger, ring)

		if a.WeekdaysMask == 0 {
			disableOneShots = append(disableOneShots, a.ID)
		}
	}
	c.mu.Unlock()

	for _, id := range disableOneShots {
		_, _ = c.store.SetAlarmEnabled(id, false)
	}

	for _, ring := range toTrigger {
		if cfg.SoundEnabled {
			c.audio.StartLoop(alarmAudioKey(ring.AlarmID), "alarm")
		}
		if cfg.NotificationsEnabled {
			title := "Alarm — Worklog"
			body := ring.Label
			if cfg.Language == domain.LangPTBR {
				title = "Alarme — Worklog"
				if body == "" {
					body = fmt.Sprintf("Alarme disparado às %s.", localNow.Format("15:04"))
				}
			} else if body == "" {
				body = fmt.Sprintf("Alarm triggered at %s.", localNow.Format("15:04"))
			}
			c.notifier.Notify(title, body)
		}
		c.sink.OnAlarmTriggered(ring)
	}
}

func alarmAudioKey(alarmID int64) string {
	return fmt.Sprintf("alarm-%d", alarmID)
}

func formatDurationShort(sec int) string {
	h := sec / 3600
	m := (sec % 3600) / 60
	s := sec % 60
	if h > 0 {
		return fmt.Sprintf("%dh %02dm", h, m)
	}
	if m > 0 {
		return fmt.Sprintf("%dm %02ds", m, s)
	}
	return fmt.Sprintf("%ds", s)
}
