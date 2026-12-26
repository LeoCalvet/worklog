package main

import (
	"embed"
	"fmt"
	"log"
	"sync"
	"sync/atomic"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"

	"github.com/LeoCalvet/worklog/internal/assets"
	"github.com/LeoCalvet/worklog/internal/desktop"
	"github.com/LeoCalvet/worklog/internal/domain"
	"github.com/LeoCalvet/worklog/internal/engine"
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

// wailsEventSink bridges Go engines to Wails frontend events and System Tray labels.
type wailsEventSink struct {
	mu          sync.Mutex
	app         *application.App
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
	}
}

func (s *wailsEventSink) OnTrackerEntrySaved(entry domain.TimeEntry) {
	s.mu.Lock()
	app := s.app
	s.mu.Unlock()
	if app != nil {
		app.Event.Emit("tracker:entry-saved", entry)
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

	audio := desktop.NewLinuxAudioPlayer()
	notifier := desktop.NewDBusNotifier()
	sink := &wailsEventSink{}

	trackerEng := engine.NewTrackerEngine(store, notifier, audio, sink)
	clockEng, err := engine.NewClockEngine(store, notifier, audio, sink)
	if err != nil {
		log.Fatalf("start clock engine: %v", err)
	}

	cfg, err := store.GetSettings()
	if err != nil {
		cfg = domain.DefaultSettings()
	}

	idleMon := desktop.NewIdleMonitor(time.Duration(cfg.IdleThresholdMinutes)*time.Minute, func(idleStart, resumedAt time.Time, reason string) {
		trackerEng.ReportIdle(idleStart, resumedAt, reason)
	})

	trackerSvc := services.NewTrackerService(trackerEng, store)
	entrySvc := services.NewEntryService(store)
	projectSvc := services.NewProjectService(store)
	goalSvc := services.NewGoalService(store, trackerEng)
	clockSvc := services.NewClockService(clockEng, store, audio)
	statsSvc := services.NewStatsService(store)
	settingsSvc := services.NewSettingsService(store, func(updated domain.Settings) {
		idleMon.UpdateThreshold(time.Duration(updated.IdleThresholdMinutes) * time.Minute)
		sink.SetLanguage(updated.Language)
	})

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
		},
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(frontendAssets),
		},
		Linux: application.LinuxOptions{
			ProgramName: "worklog",
		},
	})

	var quitting atomic.Bool

	win := app.Window.NewWithOptions(application.WebviewWindowOptions{
		Title:            "Worklog",
		Width:            1280,
		Height:           800,
		MinWidth:         320,
		MinHeight:        480,
		BackgroundColour: application.NewRGB(255, 255, 255),
		URL:              "/",
	})

	// Close-to-tray behavior so alarms, countdown timers, and tracking keep running in the background.
	win.RegisterHook(events.Common.WindowClosing, func(e *application.WindowEvent) {
		if quitting.Load() {
			return
		}
		currentCfg, err := store.GetSettings()
		if err == nil && currentCfg.CloseToTray {
			e.Cancel()
			win.Hide()
		}
	})

	// Native Wails v3 System Tray (StatusNotifierItem / AppIndicator on Pop!_OS COSMIC / Wayland)
	tr := trayStringsFor(cfg.Language)
	tray := app.SystemTray.New()
	tray.SetIcon(assets.TrayIcon)
	tray.SetTooltip(tr.idle)

	trayMenu := app.NewMenu()
	statusItem := trayMenu.Add(tr.idle)
	statusItem.SetEnabled(false)
	trayMenu.AddSeparator()

	openItem := trayMenu.Add(tr.open)
	openItem.OnClick(func(_ *application.Context) {
		win.Show()
		win.Focus()
	})

	pauseItem := trayMenu.Add(tr.pause)
	pauseItem.SetEnabled(false)
	pauseItem.OnClick(func(_ *application.Context) {
		st := trackerEng.State()
		if !st.Active {
			return
		}
		if st.Paused {
			trackerEng.Resume()
		} else {
			trackerEng.Pause()
		}
	})

	stopItem := trayMenu.Add(tr.stop)
	stopItem.SetEnabled(false)
	stopItem.OnClick(func(_ *application.Context) {
		_, _, _ = trackerEng.Stop()
	})

	trayMenu.AddSeparator()
	quitItem := trayMenu.Add(tr.quit)
	quitItem.OnClick(func(_ *application.Context) {
		quitting.Store(true)
		app.Quit()
	})

	tray.SetMenu(trayMenu)
	tray.OnClick(func() {
		if win.IsVisible() {
			win.Hide()
		} else {
			win.Show()
			win.Focus()
		}
	})

	sink.bindApp(app, tray, statusItem, openItem, pauseItem, stopItem, quitItem, cfg.Language)

	// Hook OS sleep & screen-lock events directly into idle detection.
	var awayMu sync.Mutex
	var sleepAt, lockAt time.Time

	app.Event.OnApplicationEvent(events.Common.SystemWillSleep, func(_ *application.ApplicationEvent) {
		awayMu.Lock()
		sleepAt = time.Now()
		awayMu.Unlock()
	})
	app.Event.OnApplicationEvent(events.Common.SystemDidWake, func(_ *application.ApplicationEvent) {
		awayMu.Lock()
		start := sleepAt
		sleepAt = time.Time{}
		awayMu.Unlock()
		if !start.IsZero() {
			trackerEng.ReportIdle(start, time.Now(), "sleep")
		}
	})
	app.Event.OnApplicationEvent(events.Common.ScreenLocked, func(_ *application.ApplicationEvent) {
		awayMu.Lock()
		lockAt = time.Now()
		awayMu.Unlock()
	})
	app.Event.OnApplicationEvent(events.Common.ScreenUnlocked, func(_ *application.ApplicationEvent) {
		awayMu.Lock()
		start := lockAt
		lockAt = time.Time{}
		awayMu.Unlock()
		if !start.IsZero() {
			trackerEng.ReportIdle(start, time.Now(), "screen_lock")
		}
	})

	trackerEng.StartLoop()
	clockEng.StartLoop()
	idleMon.Start()

	app.OnShutdown(func() {
		idleMon.Stop()
		trackerEng.Shutdown()
		clockEng.Shutdown()
		audio.StopAll()
		notifier.Close()
		_ = store.Close()
	})

	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}
