//go:build !android

package main

import (
	"sync"
	"sync/atomic"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"

	"github.com/LeoCalvet/worklog/internal/assets"
	"github.com/LeoCalvet/worklog/internal/desktop"
	"github.com/LeoCalvet/worklog/internal/domain"
	"github.com/LeoCalvet/worklog/internal/engine"
	"github.com/LeoCalvet/worklog/internal/storage"
)

type desktopBackend struct {
	audio    *desktop.LinuxAudioPlayer
	notifier *desktop.DBusNotifier
	mu       sync.Mutex
	idleMon  *desktop.IdleMonitor
}

func newPlatformBackend() platformBackend {
	return &desktopBackend{
		audio:    desktop.NewLinuxAudioPlayer(),
		notifier: desktop.NewDBusNotifier(),
	}
}

func (d *desktopBackend) Name() string               { return "linux" }
func (d *desktopBackend) Audio() engine.AudioPlayer  { return d.audio }
func (d *desktopBackend) Notifier() engine.Notifier  { return d.notifier }

func (d *desktopBackend) StartIdle(threshold time.Duration, onIdle func(idleStart, resumedAt time.Time, reason string)) {
	d.mu.Lock()
	d.idleMon = desktop.NewIdleMonitor(threshold, onIdle)
	mon := d.idleMon
	d.mu.Unlock()
	mon.Start()
}

func (d *desktopBackend) UpdateIdleThreshold(threshold time.Duration) {
	d.mu.Lock()
	mon := d.idleMon
	d.mu.Unlock()
	if mon != nil {
		mon.UpdateThreshold(threshold)
	}
}

func (d *desktopBackend) ConfigureApp(
	app *application.App,
	win *application.WebviewWindow,
	store *storage.Store,
	trackerEng *engine.TrackerEngine,
	sink *wailsEventSink,
	lang string,
) {
	var quitting atomic.Bool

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
	tr := trayStringsFor(lang)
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

	sink.bindApp(app, tray, statusItem, openItem, pauseItem, stopItem, quitItem, lang)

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
}

func (d *desktopBackend) OpenURL(app *application.App, rawURL string) error {
	return app.Browser.OpenURL(rawURL)
}

// SetFocusFullscreen is intentionally a no-op on desktop; fullscreen focus mode is mobile/Android only.
func (d *desktopBackend) SetFocusFullscreen(_ bool) {}

func (d *desktopBackend) OnTrackerStateChanged(_ domain.TrackerState, _ string) {}

func (d *desktopBackend) Shutdown() {
	d.mu.Lock()
	mon := d.idleMon
	d.idleMon = nil
	d.mu.Unlock()
	if mon != nil {
		mon.Stop()
	}
	d.audio.StopAll()
	d.notifier.Close()
}
