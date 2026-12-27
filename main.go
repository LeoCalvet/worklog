package main

import (
	"embed"
	"fmt"
	"log"
	"path/filepath"
	"sync"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/LeoCalvet/worklog/internal/assets"
	"github.com/LeoCalvet/worklog/internal/domain"
	"github.com/LeoCalvet/worklog/internal/engine"
	"github.com/LeoCalvet/worklog/internal/gcal"
	"github.com/LeoCalvet/worklog/internal/services"
	"github.com/LeoCalvet/worklog/internal/storage"
)

//go:embed all:frontend/dist
var frontendAssets embed.FS

// PhaseCompletedPayload is emitted whenever a Pomodoro focus or break phase finishes.
type PhaseCompletedPayload struct {
	Phase              string              `json:"phase"`
	CompletedPomodoros int                 `json:"completedPomodoros"`
	State              domain.TrackerState `json:"state"`
}

// AlarmResolvedPayload is emitted when a ringing alarm is dismissed or snoozed.
type AlarmResolvedPayload struct {
	AlarmID int64  `json:"alarmId"`
	Action  string `json:"action"`
}

func init() {
	application.RegisterEvent[domain.TrackerState]("tracker:tick")
	application.RegisterEvent[domain.TimeEntry]("tracker:entry-saved")
	application.RegisterEvent[PhaseCompletedPayload]("tracker:phase-completed")
	application.RegisterEvent[domain.IdlePrompt]("tracker:idle-detected")
	application.RegisterEvent[[]domain.CountdownTimer]("clock:timers-updated")
	application.RegisterEvent[domain.CountdownTimer]("clock:timer-finished")
	application.RegisterEvent[domain.RingingAlarm]("clock:alarm-triggered")
	application.RegisterEvent[AlarmResolvedPayload]("clock:alarm-resolved")
	application.RegisterEvent[domain.GoogleSyncStatus]("gcal:status-changed")
}

// platformBackend abstracts Linux desktop (D-Bus, Wayland, System Tray) vs Android mobile capabilities.
type platformBackend interface {
	Name() string
	Audio() engine.AudioPlayer
	Notifier() engine.Notifier
	StartIdle(threshold time.Duration, onIdle func(idleStart, resumedAt time.Time, reason string))
	UpdateIdleThreshold(threshold time.Duration)
	ConfigureApp(app *application.App, win *application.WebviewWindow, store *storage.Store, trackerEng *engine.TrackerEngine, sink *wailsEventSink, lang string)
	OpenURL(app *application.App, rawURL string) error
	SetFocusFullscreen(active bool)
	OnTrackerStateChanged(state domain.TrackerState, lang string)
	Shutdown()
}

type trayStrings struct {
	idle       string
	open       string
	pause      string
	resume     string
	stop       string
	quit       string
	stopwatch  string
	pomodoro   string
	shortBreak string
	longBreak  string
	pausedTag  string
}

func trayStringsFor(lang string) trayStrings {
	if lang == domain.LangPTBR {
		return trayStrings{
			idle:       "Worklog — Parado",
			open:       "Abrir Worklog",
			pause:      "Pausar",
			resume:     "Retomar",
			stop:       "Parar sessão",
			quit:       "Sair do Worklog",
			stopwatch:  "Cronômetro",
			pomodoro:   "Pomodoro",
			shortBreak: "Pausa curta",
			longBreak:  "Pausa longa",
			pausedTag:  " (pausado)",
		}
	}
	return trayStrings{
		idle:       "Worklog — Idle",
		open:       "Open Worklog",
		pause:      "Pause",
		resume:     "Resume",
		stop:       "Stop session",
		quit:       "Quit Worklog",
		stopwatch:  "Stopwatch",
		pomodoro:   "Pomodoro",
		shortBreak: "Short break",
		longBreak:  "Long break",
		pausedTag:  " (paused)",
	}
}

// wailsEventSink bridges Go engines to Wails frontend events, tray/platform updates, and Google sync.
type wailsEventSink struct {
	mu          sync.Mutex
	app         *application.App
	platform    platformBackend
	gcalSyncer  *gcal.Syncer
	tray        *application.SystemTray
	statusItem  *application.MenuItem
	openItem    *application.MenuItem
	pauseItem   *application.MenuItem
	stopItem    *application.MenuItem
	quitItem    *application.MenuItem
	lang        string
	lastState   domain.TrackerState
	lastLabel   string
	lastActive  bool
	lastPaused  bool
	initialized bool
}

func (s *wailsEventSink) bindApp(
	app *application.App,
	tray *application.SystemTray,
	statusItem, openItem, pauseItem, stopItem, quitItem *application.MenuItem,
	lang string,
) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.app = app
	s.tray = tray
	s.statusItem = statusItem
	s.openItem = openItem
	s.pauseItem = pauseItem
	s.stopItem = stopItem
	s.quitItem = quitItem
	s.lang = lang
}

func (s *wailsEventSink) EmitGoogleStatus(status domain.GoogleSyncStatus) {
	s.mu.Lock()
	app := s.app
	s.mu.Unlock()
	if app != nil {
		app.Event.Emit("gcal:status-changed", status)
	}
}

func (s *wailsEventSink) SetLanguage(lang string) {
	s.mu.Lock()
	s.lang = lang
	tr := trayStringsFor(lang)
	tray := s.tray
	statusItem := s.statusItem
	openItem := s.openItem
	pauseItem := s.pauseItem
	stopItem := s.stopItem
	quitItem := s.quitItem
	st := s.lastState
	label := formatTrayLabel(st, lang)
	s.lastLabel = label
	s.mu.Unlock()

	if tray != nil {
		tray.SetTooltip(label)
	}
	if statusItem != nil {
		statusItem.SetLabel(label)
	}
	if openItem != nil {
		openItem.SetLabel(tr.open)
	}
	if pauseItem != nil {
		if st.Paused {
			pauseItem.SetLabel(tr.resume)
		} else {
			pauseItem.SetLabel(tr.pause)
		}
	}
	if stopItem != nil {
		stopItem.SetLabel(tr.stop)
	}
	if quitItem != nil {
		quitItem.SetLabel(tr.quit)
	}
}

func (s *wailsEventSink) OnTrackerTick(state domain.TrackerState) {
	s.mu.Lock()
	app := s.app
	plat := s.platform
	tray := s.tray
	statusItem := s.statusItem
	pauseItem := s.pauseItem
	stopItem := s.stopItem
	lang := s.lang
	tr := trayStringsFor(lang)
	label := formatTrayLabel(state, lang)
	labelChanged := !s.initialized || label != s.lastLabel
	stateChanged := !s.initialized || state.Active != s.lastActive || state.Paused != s.lastPaused
	s.lastState = state
	s.lastLabel = label
	s.lastActive = state.Active
	s.lastPaused = state.Paused
	s.initialized = true
	s.mu.Unlock()

	if app != nil {
		app.Event.Emit("tracker:tick", state)
	}
	if tray != nil && labelChanged {
		tray.SetTooltip(label)
		if statusItem != nil {
			statusItem.SetLabel(label)
		}
	}
	if stateChanged {
		if pauseItem != nil {
			pauseItem.SetEnabled(state.Active)
			if state.Paused {
				pauseItem.SetLabel(tr.resume)
			} else {
				pauseItem.SetLabel(tr.pause)
			}
		}
		if stopItem != nil {
			stopItem.SetEnabled(state.Active)
		}
		if plat != nil {
			plat.OnTrackerStateChanged(state, lang)
		}
	}
}

func (s *wailsEventSink) OnTrackerEntrySaved(entry domain.TimeEntry) {
	s.mu.Lock()
	app := s.app
	syncer := s.gcalSyncer
	s.mu.Unlock()
	if app != nil {
		app.Event.Emit("tracker:entry-saved", entry)
	}
	if syncer != nil {
		syncer.OnEntryMutated(entry.ID)
	}
}

func (s *wailsEventSink) OnTrackerPhaseCompleted(phase string, completedPomodoros int, state domain.TrackerState) {
	s.mu.Lock()
	app := s.app
	s.mu.Unlock()
	if app != nil {
		app.Event.Emit("tracker:phase-completed", PhaseCompletedPayload{
			Phase:              phase,
			CompletedPomodoros: completedPomodoros,
			State:              state,
		})
	}
}

func (s *wailsEventSink) OnIdleDetected(prompt domain.IdlePrompt, _ domain.TrackerState) {
	s.mu.Lock()
	app := s.app
	s.mu.Unlock()
	if app != nil {
		app.Event.Emit("tracker:idle-detected", prompt)
	}
}

func (s *wailsEventSink) OnTimersUpdated(timers []domain.CountdownTimer) {
	s.mu.Lock()
	app := s.app
	s.mu.Unlock()
	if app != nil {
		app.Event.Emit("clock:timers-updated", timers)
	}
}

func (s *wailsEventSink) OnTimerFinished(timer domain.CountdownTimer) {
	s.mu.Lock()
	app := s.app
	s.mu.Unlock()
	if app != nil {
		app.Event.Emit("clock:timer-finished", timer)
	}
}

func (s *wailsEventSink) OnAlarmTriggered(alarm domain.RingingAlarm) {
	s.mu.Lock()
	app := s.app
	s.mu.Unlock()
	if app != nil {
		app.Event.Emit("clock:alarm-triggered", alarm)
	}
}

func (s *wailsEventSink) OnAlarmResolved(alarmID int64, action string) {
	s.mu.Lock()
	app := s.app
	s.mu.Unlock()
	if app != nil {
		app.Event.Emit("clock:alarm-resolved", AlarmResolvedPayload{
			AlarmID: alarmID,
			Action:  action,
		})
	}
}

func formatTrayLabel(state domain.TrackerState, lang string) string {
	tr := trayStringsFor(lang)
	if !state.Active {
		return tr.idle
	}
	sec := state.ElapsedSeconds
	prefix := tr.stopwatch
	if state.Mode == domain.ModePomodoro {
		sec = state.RemainingSeconds
		switch state.Phase {
		case domain.PhaseShortBreak:
			prefix = tr.shortBreak
		case domain.PhaseLongBreak:
			prefix = tr.longBreak
		default:
			prefix = tr.pomodoro
		}
	}
	clockStr := formatClockHMS(sec)
	if state.Paused {
		prefix += tr.pausedTag
	}
	if state.Description != "" {
		desc := state.Description
		if len([]rune(desc)) > 28 {
			desc = string([]rune(desc)[:28]) + "…"
		}
		return fmt.Sprintf("%s • %s — %s", prefix, clockStr, desc)
	}
	return fmt.Sprintf("%s • %s", prefix, clockStr)
}

func formatClockHMS(totalSec int) string {
	if totalSec < 0 {
		totalSec = 0
	}
	h := totalSec / 3600
	m := (totalSec % 3600) / 60
	s := totalSec % 60
	if h > 0 {
		return fmt.Sprintf("%02d:%02d:%02d", h, m, s)
	}
	return fmt.Sprintf("%02d:%02d", m, s)
}

func main() {
	store, err := storage.Open("")
	if err != nil {
		log.Fatalf("open sqlite store: %v", err)
	}

	plat := newPlatformBackend()

	tokenPath := filepath.Join(filepath.Dir(store.Path()), "google_oauth.json")
	tokenStore := gcal.NewFileTokenStore(tokenPath)

	sink := &wailsEventSink{platform: plat}
	gcalSyncer := gcal.NewSyncer(store, tokenStore, gcal.NewClient(), nil, func(st domain.GoogleSyncStatus) {
		sink.EmitGoogleStatus(st)
	})
	sink.gcalSyncer = gcalSyncer

	trackerEng := engine.NewTrackerEngine(store, plat.Notifier(), plat.Audio(), sink)
	clockEng, err := engine.NewClockEngine(store, plat.Notifier(), plat.Audio(), sink)
	if err != nil {
		log.Fatalf("start clock engine: %v", err)
	}

	cfg, err := store.GetSettings()
	if err != nil {
		cfg = domain.DefaultSettings()
	}

	trackerSvc := services.NewTrackerService(trackerEng, store, func(active bool) {
		plat.SetFocusFullscreen(active)
	})
	entrySvc := services.NewEntryService(store, func(entryID int64) {
		gcalSyncer.OnEntryMutated(entryID)
	})
	projectSvc := services.NewProjectService(store)
	goalSvc := services.NewGoalService(store, trackerEng)
	clockSvc := services.NewClockService(clockEng, store, plat.Audio())
	statsSvc := services.NewStatsService(store)
	settingsSvc := services.NewSettingsService(store, plat.Name(), func(updated domain.Settings) {
		plat.UpdateIdleThreshold(time.Duration(updated.IdleThresholdMinutes) * time.Minute)
		sink.SetLanguage(updated.Language)
	})
	gcalSvc := services.NewGoogleCalendarService(gcalSyncer)

	app := application.New(application.Options{
		Name:        "Worklog",
		Description: "Local-first time tracker, Pomodoro, calendar timeline, timers, and alarms",
		Icon:        assets.TrayIcon,
		Services: []application.Service{
			application.NewService(trackerSvc),
			application.NewService(entrySvc),
			application.NewService(projectSvc),
			application.NewService(goalSvc),
			application.NewService(clockSvc),
			application.NewService(statsSvc),
			application.NewService(settingsSvc),
			application.NewService(gcalSvc),
		},
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(frontendAssets),
		},
		Linux: application.LinuxOptions{
			ProgramName: "worklog",
		},
	})

	gcalSyncer.SetOpenURL(func(rawURL string) error {
		return plat.OpenURL(app, rawURL)
	})

	win := app.Window.NewWithOptions(application.WebviewWindowOptions{
		Title:            "Worklog",
		Width:            1280,
		Height:           800,
		MinWidth:         320,
		MinHeight:        480,
		BackgroundColour: application.NewRGB(255, 255, 255),
		URL:              "/",
	})

	plat.ConfigureApp(app, win, store, trackerEng, sink, cfg.Language)
	plat.StartIdle(time.Duration(cfg.IdleThresholdMinutes)*time.Minute, func(idleStart, resumedAt time.Time, reason string) {
		trackerEng.ReportIdle(idleStart, resumedAt, reason)
	})

	trackerEng.StartLoop()
	clockEng.StartLoop()

	app.OnShutdown(func() {
		gcalSyncer.Shutdown()
		plat.Shutdown()
		trackerEng.Shutdown()
		clockEng.Shutdown()
		_ = store.Close()
	})

	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}
