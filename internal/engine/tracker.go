package engine

import (
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/LeoCalvet/worklog/internal/domain"
	"github.com/LeoCalvet/worklog/internal/storage"
)

// TrackerEngine manages both stopwatch and Pomodoro tracking sessions in Go.
type TrackerEngine struct {
	mu       sync.Mutex
	store    *storage.Store
	notifier Notifier
	audio    AudioPlayer
	sink     EventSink
	nowFn    func() time.Time

	active                bool
	paused                bool
	mode                  string
	phase                 string
	description           string
	projectID             *int64
	projectName           string
	projectColor          string
	tagIDs                []int64
	sessionGroupID        string
	consolidatedEntryID   int64
	sessionStartedAt      time.Time
	phaseStartedAt        time.Time
	segmentStartedAt      time.Time
	accumulatedPhaseSec   int
	targetSec             int
	completedPomodoros    int
	cycleInSet            int
	cyclesBeforeLongBreak int
	pendingIdle           *domain.IdlePrompt

	stopCh chan struct{}
	wg     sync.WaitGroup
}

func NewTrackerEngine(store *storage.Store, notifier Notifier, audio AudioPlayer, sink EventSink) *TrackerEngine {
	if notifier == nil {
		notifier = NopNotifier{}
	}
	if audio == nil {
		audio = NopAudioPlayer{}
	}
	if sink == nil {
		sink = NopEventSink{}
	}
	return &TrackerEngine{
		store:    store,
		notifier: notifier,
		audio:    audio,
		sink:     sink,
		nowFn:    time.Now,
	}
}

// SetClock overrides the time source for deterministic testing.
func (e *TrackerEngine) SetClock(fn func() time.Time) {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.nowFn = fn
}

// StartLoop launches the background 1-second ticker goroutine.
func (e *TrackerEngine) StartLoop() {
	e.mu.Lock()
	if e.stopCh != nil {
		e.mu.Unlock()
		return
	}
	ch := make(chan struct{})
	e.stopCh = ch
	e.mu.Unlock()

	e.wg.Add(1)
	go func() {
		defer e.wg.Done()
		ticker := time.NewTicker(time.Second)
		defer ticker.Stop()
		for {
			select {
			case <-ch:
				return
			case <-ticker.C:
				e.Step(e.now())
			}
		}
	}()
}

// Shutdown stops the ticker goroutine cleanly.
func (e *TrackerEngine) Shutdown() {
	e.mu.Lock()
	ch := e.stopCh
	e.stopCh = nil
	e.mu.Unlock()
	if ch != nil {
		close(ch)
		e.wg.Wait()
	}
}

func (e *TrackerEngine) now() time.Time {
	e.mu.Lock()
	fn := e.nowFn
	e.mu.Unlock()
	return fn()
}

func (e *TrackerEngine) loadSettingsLocked() domain.Settings {
	cfg, err := e.store.GetSettings()
	if err != nil {
		return domain.DefaultSettings()
	}
	return cfg
}

func (e *TrackerEngine) resolveProjectLocked(projectID *int64) (string, string) {
	if projectID == nil || *projectID <= 0 {
		return "", ""
	}
	p, err := e.store.GetProject(*projectID)
	if err != nil || p == nil {
		return "", ""
	}
	return p.Name, p.Color
}

func (e *TrackerEngine) elapsedLocked(now time.Time) int {
	if !e.active {
		return 0
	}
	sec := e.accumulatedPhaseSec
	if !e.paused && !e.segmentStartedAt.IsZero() {
		diff := int(now.Sub(e.segmentStartedAt).Seconds())
		if diff > 0 {
			sec += diff
		}
	}
	return sec
}

func (e *TrackerEngine) stateLocked(now time.Time) domain.TrackerState {
	cfg := e.loadSettingsLocked()
	if !e.active {
		return domain.TrackerState{
			Active:                false,
			Mode:                  domain.ModeStopwatch,
			Phase:                 domain.PhaseFocus,
			TagIDs:                []int64{},
			TargetSeconds:         cfg.PomodoroFocusMinutes * 60,
			RemainingSeconds:      cfg.PomodoroFocusMinutes * 60,
			CyclesBeforeLongBreak: cfg.PomodoroCyclesBeforeLongBreak,
		}
	}

	elapsed := e.elapsedLocked(now)
	remaining := 0
	if e.mode == domain.ModePomodoro {
		remaining = e.targetSec - elapsed
		if remaining < 0 {
			remaining = 0
		}
	}

	var projCopy *int64
	if e.projectID != nil {
		v := *e.projectID
		projCopy = &v
	}
	tagsCopy := make([]int64, len(e.tagIDs))
	copy(tagsCopy, e.tagIDs)

	var idleCopy *domain.IdlePrompt
	if e.pendingIdle != nil {
		cp := *e.pendingIdle
		idleCopy = &cp
	}

	return domain.TrackerState{
		Active:                e.active,
		Paused:                e.paused,
		Mode:                  e.mode,
		Phase:                 e.phase,
		Description:           e.description,
		ProjectID:             projCopy,
		ProjectName:           e.projectName,
		ProjectColor:          e.projectColor,
		TagIDs:                tagsCopy,
		StartedAt:             domain.FormatTime(e.sessionStartedAt),
		ElapsedSeconds:        elapsed,
		RemainingSeconds:      remaining,
		TargetSeconds:         e.targetSec,
		CompletedPomodoros:    e.completedPomodoros,
		CycleInSet:            e.cycleInSet,
		CyclesBeforeLongBreak: e.cyclesBeforeLongBreak,
		SessionGroupID:        e.sessionGroupID,
		PendingIdle:           idleCopy,
	}
}

// State returns a snapshot of the current tracking session.
func (e *TrackerEngine) State() domain.TrackerState {
	e.mu.Lock()
	defer e.mu.Unlock()
	return e.stateLocked(e.nowFn())
}

// Start starts a new stopwatch or Pomodoro session. If another session is active, it is stopped and saved first.
func (e *TrackerEngine) Start(input domain.StartTrackerInput) (domain.TrackerState, error) {
	e.mu.Lock()
	now := e.nowFn()
	var savedPrev *domain.TimeEntry
	if e.active {
		var err error
		savedPrev, err = e.finalizeSessionLocked(now)
		if err != nil {
			e.mu.Unlock()
			return domain.TrackerState{}, err
		}
	}

	cfg := e.loadSettingsLocked()
	mode := input.Mode
	if mode != domain.ModePomodoro {
		mode = domain.ModeStopwatch
	}

	var projID *int64
	if input.ProjectID != nil && *input.ProjectID > 0 {
		v := *input.ProjectID
		projID = &v
	}
	pName, pColor := e.resolveProjectLocked(projID)

	tagsCopy := make([]int64, len(input.TagIDs))
	copy(tagsCopy, input.TagIDs)

	e.active = true
	e.paused = false
	e.mode = mode
	e.phase = domain.PhaseFocus
	e.description = strings.TrimSpace(input.Description)
	e.projectID = projID
	e.projectName = pName
	e.projectColor = pColor
	e.tagIDs = tagsCopy
	e.sessionGroupID = fmt.Sprintf("sess-%d", now.UnixNano())
	e.consolidatedEntryID = 0
	e.sessionStartedAt = now
	e.phaseStartedAt = now
	e.segmentStartedAt = now
	e.accumulatedPhaseSec = 0
	e.completedPomodoros = 0
	e.cycleInSet = 1
	e.cyclesBeforeLongBreak = cfg.PomodoroCyclesBeforeLongBreak
	e.pendingIdle = nil

	if mode == domain.ModePomodoro {
		e.targetSec = cfg.PomodoroFocusMinutes * 60
	} else {
		e.targetSec = 0
	}

	st := e.stateLocked(now)
	e.mu.Unlock()

	if savedPrev != nil {
		e.sink.OnTrackerEntrySaved(*savedPrev)
	}
	e.sink.OnTrackerTick(st)
	return st, nil
}

// UpdateActive edits metadata (description, project, tags) of the currently running session.
func (e *TrackerEngine) UpdateActive(description string, projectID *int64, tagIDs []int64) domain.TrackerState {
	e.mu.Lock()
	now := e.nowFn()
	if e.active {
		e.description = strings.TrimSpace(description)
		if projectID != nil && *projectID > 0 {
			v := *projectID
			e.projectID = &v
		} else {
			e.projectID = nil
		}
		e.projectName, e.projectColor = e.resolveProjectLocked(e.projectID)
		e.tagIDs = make([]int64, len(tagIDs))
		copy(e.tagIDs, tagIDs)
	}
	st := e.stateLocked(now)
	e.mu.Unlock()

	e.sink.OnTrackerTick(st)
	return st
}

// Pause pauses the active session.
func (e *TrackerEngine) Pause() domain.TrackerState {
	e.mu.Lock()
	now := e.nowFn()
	if e.active && !e.paused {
		e.accumulatedPhaseSec = e.elapsedLocked(now)
		e.segmentStartedAt = time.Time{}
		e.paused = true
	}
	st := e.stateLocked(now)
	e.mu.Unlock()

	e.sink.OnTrackerTick(st)
	return st
}

// Resume resumes a paused session (or starts the waiting Pomodoro phase).
func (e *TrackerEngine) Resume() domain.TrackerState {
	e.mu.Lock()
	now := e.nowFn()
	if e.active && e.paused {
		if e.accumulatedPhaseSec == 0 {
			e.phaseStartedAt = now
		}
		e.segmentStartedAt = now
		e.paused = false
	}
	st := e.stateLocked(now)
	e.mu.Unlock()

	e.sink.OnTrackerTick(st)
	return st
}

// SkipPhase skips the current Pomodoro break (or ends focus early to move to break).
func (e *TrackerEngine) SkipPhase() (domain.TrackerState, error) {
	e.mu.Lock()
	now := e.nowFn()
	if !e.active || e.mode != domain.ModePomodoro {
		st := e.stateLocked(now)
		e.mu.Unlock()
		return st, nil
	}

	cfg := e.loadSettingsLocked()
	var savedEntry *domain.TimeEntry

	if e.phase == domain.PhaseFocus {
		// Save partial focus time if above minimum threshold
		elapsed := e.elapsedLocked(now)
		if elapsed >= cfg.MinEntryDurationSeconds && elapsed > 0 {
			entry, err := e.saveFocusBlockLocked(now, elapsed, 0, cfg)
			if err != nil {
				e.mu.Unlock()
				return domain.TrackerState{}, err
			}
			savedEntry = entry
		}
		e.transitionToBreakLocked(now, cfg, false)
	} else {
		e.transitionToFocusLocked(now, cfg, true)
	}

	st := e.stateLocked(now)
	e.mu.Unlock()

	if savedEntry != nil {
		e.sink.OnTrackerEntrySaved(*savedEntry)
	}
	e.sink.OnTrackerTick(st)
	return st, nil
}

// Stop ends the current session and saves any unsaved focus time >= MinEntryDurationSeconds.
func (e *TrackerEngine) Stop() (*domain.TimeEntry, domain.TrackerState, error) {
	e.mu.Lock()
	now := e.nowFn()
	if !e.active {
		st := e.stateLocked(now)
		e.mu.Unlock()
		return nil, st, nil
	}

	saved, err := e.finalizeSessionLocked(now)
	if err != nil {
		e.mu.Unlock()
		return nil, domain.TrackerState{}, err
	}
	st := e.stateLocked(now)
	e.mu.Unlock()

	if saved != nil {
		e.sink.OnTrackerEntrySaved(*saved)
	}
	e.sink.OnTrackerTick(st)
	return saved, st, nil
}

// Discard cancels the current session without recording any unsaved focus block.
func (e *TrackerEngine) Discard() domain.TrackerState {
	e.mu.Lock()
	now := e.nowFn()
	e.resetLocked()
	st := e.stateLocked(now)
	e.mu.Unlock()

	e.sink.OnTrackerTick(st)
	return st
}

// Step advances timers by evaluating elapsed time at `now`.
func (e *TrackerEngine) Step(now time.Time) {
	e.mu.Lock()
	if !e.active {
		e.mu.Unlock()
		return
	}
	if e.paused {
		e.mu.Unlock()
		return
	}

	if e.mode == domain.ModeStopwatch {
		st := e.stateLocked(now)
		e.mu.Unlock()
		e.sink.OnTrackerTick(st)
		return
	}

	// Pomodoro mode
	elapsed := e.elapsedLocked(now)
	if elapsed < e.targetSec {
		st := e.stateLocked(now)
		e.mu.Unlock()
		e.sink.OnTrackerTick(st)
		return
	}

	cfg := e.loadSettingsLocked()
	finishedPhase := e.phase
	var savedEntry *domain.TimeEntry
	var notifyTitle, notifyBody string

	if finishedPhase == domain.PhaseFocus {
		e.completedPomodoros++
		entry, err := e.saveFocusBlockLocked(now, e.targetSec, 1, cfg)
		if err == nil {
			savedEntry = entry
		}
		e.transitionToBreakLocked(now, cfg, true)
		if e.phase == domain.PhaseLongBreak {
			if cfg.Language == domain.LangPTBR {
				notifyTitle = "Pomodoro concluído!"
				notifyBody = fmt.Sprintf("Bloco #%d finalizado. Hora da pausa longa (%d min).", e.completedPomodoros, cfg.PomodoroLongBreakMinutes)
			} else {
				notifyTitle = "Pomodoro complete!"
				notifyBody = fmt.Sprintf("Cycle #%d finished. Time for a long break (%d min).", e.completedPomodoros, cfg.PomodoroLongBreakMinutes)
			}
		} else {
			if cfg.Language == domain.LangPTBR {
				notifyTitle = "Pomodoro concluído!"
				notifyBody = fmt.Sprintf("Bloco #%d finalizado. Faça uma pausa de %d min.", e.completedPomodoros, cfg.PomodoroShortBreakMinutes)
			} else {
				notifyTitle = "Pomodoro complete!"
				notifyBody = fmt.Sprintf("Cycle #%d finished. Take a %d min break.", e.completedPomodoros, cfg.PomodoroShortBreakMinutes)
			}
		}
	} else {
		e.transitionToFocusLocked(now, cfg, false)
		if cfg.Language == domain.LangPTBR {
			notifyTitle = "Pausa encerrada"
			notifyBody = fmt.Sprintf("Pronto para mais %d min de foco.", cfg.PomodoroFocusMinutes)
		} else {
			notifyTitle = "Break finished"
			notifyBody = fmt.Sprintf("Ready for another %d min focus block.", cfg.PomodoroFocusMinutes)
		}
	}

	pomos := e.completedPomodoros
	st := e.stateLocked(now)
	soundOn := cfg.SoundEnabled
	notifyOn := cfg.NotificationsEnabled
	e.mu.Unlock()

	if savedEntry != nil {
		e.sink.OnTrackerEntrySaved(*savedEntry)
	}
	if soundOn {
		e.audio.PlayOnce("pomodoro")
	}
	if notifyOn {
		e.notifier.Notify(notifyTitle, notifyBody)
	}
	e.sink.OnTrackerPhaseCompleted(finishedPhase, pomos, st)
	e.sink.OnTrackerTick(st)
}

// ReportIdle records an inactivity period when a stopwatch session is actively running.
func (e *TrackerEngine) ReportIdle(idleStartedAt, detectedAt time.Time, reason string) bool {
	e.mu.Lock()
	if !e.active || e.paused || e.mode != domain.ModeStopwatch {
		e.mu.Unlock()
		return false
	}
	cfg := e.loadSettingsLocked()
	if !cfg.IdleDetectionEnabled {
		e.mu.Unlock()
		return false
	}
	if idleStartedAt.Before(e.sessionStartedAt) {
		idleStartedAt = e.sessionStartedAt
	}
	idleSec := int(detectedAt.Sub(idleStartedAt).Seconds())
	if idleSec < cfg.IdleThresholdMinutes*60 {
		e.mu.Unlock()
		return false
	}
	if reason == "" {
		reason = "inactivity"
	}
	prompt := domain.IdlePrompt{
		IdleStartedAt: domain.FormatTime(idleStartedAt),
		DetectedAt:    domain.FormatTime(detectedAt),
		IdleSeconds:   idleSec,
		Reason:        reason,
	}
	e.pendingIdle = &prompt
	st := e.stateLocked(detectedAt)
	notifyOn := cfg.NotificationsEnabled
	e.mu.Unlock()

	if notifyOn {
		mins := idleSec / 60
		if cfg.Language == domain.LangPTBR {
			e.notifier.Notify("Ociosidade detectada", fmt.Sprintf("Você ficou %d min inativo com o cronômetro ligado. Manter ou descartar?", mins))
		} else {
			e.notifier.Notify("Inactivity detected", fmt.Sprintf("You were idle for %d min with the timer running. Keep or discard?", mins))
		}
	}
	e.sink.OnIdleDetected(prompt, st)
	e.sink.OnTrackerTick(st)
	return true
}

// ResolveIdle handles the user's choice for a pending idle prompt.
// action: "keep" | "discard_and_continue" | "discard_and_stop"
func (e *TrackerEngine) ResolveIdle(action string) (*domain.TimeEntry, domain.TrackerState, error) {
	e.mu.Lock()
	now := e.nowFn()
	if !e.active || e.pendingIdle == nil {
		st := e.stateLocked(now)
		e.mu.Unlock()
		return nil, st, nil
	}

	prompt := *e.pendingIdle
	e.pendingIdle = nil
	idleStart, parseErr := domain.ParseTime(prompt.IdleStartedAt)

	var saved *domain.TimeEntry
	switch action {
	case "discard_and_stop":
		endAt := now
		if parseErr == nil && !idleStart.IsZero() && idleStart.After(e.sessionStartedAt) {
			endAt = idleStart
		}
		elapsed := e.elapsedLocked(now) - prompt.IdleSeconds
		if elapsed < 0 {
			elapsed = 0
		}
		cfg := e.loadSettingsLocked()
		if elapsed >= cfg.MinEntryDurationSeconds && elapsed > 0 {
			entry, err := e.store.CreateEntry(domain.TimeEntry{
				Description:     e.description,
				ProjectID:       e.projectID,
				Mode:            e.mode,
				StartedAt:       domain.FormatTime(e.sessionStartedAt),
				EndedAt:         domain.FormatTime(endAt),
				DurationSeconds: elapsed,
				PomodoroCount:   0,
				SessionGroupID:  e.sessionGroupID,
				SyncStatus:      domain.SyncStatusLocal,
			}, e.tagIDs)
			if err != nil {
				e.mu.Unlock()
				return nil, domain.TrackerState{}, err
			}
			saved = &entry
		}
		e.resetLocked()

	case "discard_and_continue":
		// Subtract idle duration from accumulated running seconds and resume from `now`.
		currentElapsed := e.elapsedLocked(now) - prompt.IdleSeconds
		if currentElapsed < 0 {
			currentElapsed = 0
		}
		e.accumulatedPhaseSec = currentElapsed
		if !e.paused {
			e.segmentStartedAt = now
		}

	default: // "keep"
		// Keep full elapsed time untouched.
	}

	st := e.stateLocked(now)
	e.mu.Unlock()

	if saved != nil {
		e.sink.OnTrackerEntrySaved(*saved)
	}
	e.sink.OnTrackerTick(st)
	return saved, st, nil
}

func (e *TrackerEngine) transitionToBreakLocked(now time.Time, cfg domain.Settings, completedCycle bool) {
	if completedCycle && e.cycleInSet >= e.cyclesBeforeLongBreak {
		e.phase = domain.PhaseLongBreak
		e.targetSec = cfg.PomodoroLongBreakMinutes * 60
	} else {
		e.phase = domain.PhaseShortBreak
		e.targetSec = cfg.PomodoroShortBreakMinutes * 60
	}
	e.accumulatedPhaseSec = 0
	e.phaseStartedAt = now
	if cfg.PomodoroAutoStartBreak {
		e.paused = false
		e.segmentStartedAt = now
	} else {
		e.paused = true
		e.segmentStartedAt = time.Time{}
	}
}

func (e *TrackerEngine) transitionToFocusLocked(now time.Time, cfg domain.Settings, forceStart bool) {
	if e.phase == domain.PhaseLongBreak {
		e.cycleInSet = 1
	} else {
		e.cycleInSet++
	}
	e.phase = domain.PhaseFocus
	e.targetSec = cfg.PomodoroFocusMinutes * 60
	e.accumulatedPhaseSec = 0
	e.phaseStartedAt = now
	if forceStart || cfg.PomodoroAutoStartFocus {
		e.paused = false
		e.segmentStartedAt = now
	} else {
		e.paused = true
		e.segmentStartedAt = time.Time{}
	}
}

func (e *TrackerEngine) saveFocusBlockLocked(endAt time.Time, durationSec int, pomodoroInc int, cfg domain.Settings) (*domain.TimeEntry, error) {
	if durationSec <= 0 {
		return nil, nil
	}

	// Consolidated mode updates a single TimeEntry across multiple Pomodoro cycles in the same session.
	if e.mode == domain.ModePomodoro && cfg.PomodoroCalendarMode == domain.PomodoroCalendarConsolidated && e.consolidatedEntryID > 0 {
		existing, err := e.store.GetEntry(e.consolidatedEntryID)
		if err == nil && existing != nil {
			updated, err := e.store.UpdateConsolidatedEntry(
				existing.ID,
				e.description,
				e.projectID,
				domain.FormatTime(endAt),
				existing.DurationSeconds+durationSec,
				existing.PomodoroCount+pomodoroInc,
				e.tagIDs,
			)
			if err != nil {
				return nil, err
			}
			return &updated, nil
		}
	}

	startAt := e.phaseStartedAt
	if startAt.IsZero() || endAt.Before(startAt) {
		startAt = endAt.Add(-time.Duration(durationSec) * time.Second)
	}

	created, err := e.store.CreateEntry(domain.TimeEntry{
		Description:     e.description,
		ProjectID:       e.projectID,
		Mode:            e.mode,
		StartedAt:       domain.FormatTime(startAt),
		EndedAt:         domain.FormatTime(endAt),
		DurationSeconds: durationSec,
		PomodoroCount:   pomodoroInc,
		SessionGroupID:  e.sessionGroupID,
		SyncStatus:      domain.SyncStatusLocal,
	}, e.tagIDs)
	if err != nil {
		return nil, err
	}
	if e.mode == domain.ModePomodoro && cfg.PomodoroCalendarMode == domain.PomodoroCalendarConsolidated {
		e.consolidatedEntryID = created.ID
	}
	return &created, nil
}

func (e *TrackerEngine) finalizeSessionLocked(now time.Time) (*domain.TimeEntry, error) {
	cfg := e.loadSettingsLocked()
	var saved *domain.TimeEntry

	if e.mode == domain.ModeStopwatch || e.phase == domain.PhaseFocus {
		elapsed := e.elapsedLocked(now)
		if elapsed >= cfg.MinEntryDurationSeconds && elapsed > 0 {
			var err error
			saved, err = e.saveFocusBlockLocked(now, elapsed, 0, cfg)
			if err != nil {
				return nil, err
			}
		}
	}

	e.resetLocked()
	return saved, nil
}

func (e *TrackerEngine) resetLocked() {
	e.active = false
	e.paused = false
	e.mode = domain.ModeStopwatch
	e.phase = domain.PhaseFocus
	e.description = ""
	e.projectID = nil
	e.projectName = ""
	e.projectColor = ""
	e.tagIDs = nil
	e.sessionGroupID = ""
	e.consolidatedEntryID = 0
	e.sessionStartedAt = time.Time{}
	e.phaseStartedAt = time.Time{}
	e.segmentStartedAt = time.Time{}
	e.accumulatedPhaseSec = 0
	e.targetSec = 0
	e.completedPomodoros = 0
	e.cycleInSet = 0
	e.pendingIdle = nil
}
