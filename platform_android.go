//go:build android

package main

import (
	"encoding/json"
	"sync"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/LeoCalvet/worklog/internal/domain"
	"github.com/LeoCalvet/worklog/internal/engine"
	"github.com/LeoCalvet/worklog/internal/storage"
)

type androidNotifier struct{}

func (androidNotifier) Notify(title, body string) {
	payload, _ := json.Marshal(map[string]any{
		"title": title,
		"body":  body,
		"delay": 0,
	})
	application.Android.Notify(string(payload))
}

type androidAudio struct{}

func (androidAudio) PlayOnce(cue string) {
	switch cue {
	case "alarm":
		application.Android.Haptic("warning")
	default:
		application.Android.Haptic("success")
	}
}

func (androidAudio) StartLoop(_ string, _ string) {
	application.Android.Haptic("warning")
}

func (androidAudio) StopLoop(_ string) {}
func (androidAudio) StopAll()          {}

type androidBackend struct {
	mu               sync.Mutex
	fgServiceRunning bool
}

func newPlatformBackend() platformBackend {
	return &androidBackend{}
}

func (a *androidBackend) Name() string              { return "android" }
func (a *androidBackend) Audio() engine.AudioPlayer { return androidAudio{} }
func (a *androidBackend) Notifier() engine.Notifier { return androidNotifier{} }

func (a *androidBackend) StartIdle(_ time.Duration, _ func(idleStart, resumedAt time.Time, reason string)) {}
func (a *androidBackend) UpdateIdleThreshold(_ time.Duration)                                            {}

func (a *androidBackend) ConfigureApp(
	app *application.App,
	_ *application.WebviewWindow,
	_ *storage.Store,
	_ *engine.TrackerEngine,
	sink *wailsEventSink,
	lang string,
) {
	sink.bindApp(app, nil, nil, nil, nil, nil, nil, lang)
	// Match Worklog's light Todoist-inspired surface on Android status bar.
	application.Android.SetStatusBar(`{"style":"dark","hidden":false,"color":"#FFFFFF"}`)
}

func (a *androidBackend) OpenURL(_ *application.App, rawURL string) error {
	application.Android.OpenURL(rawURL)
	return nil
}

// SetFocusFullscreen toggles true Android fullscreen (hides status bar + keeps screen awake).
func (a *androidBackend) SetFocusFullscreen(active bool) {
	application.Android.SetKeepAwake(active)
	if active {
		application.Android.SetStatusBar(`{"style":"dark","hidden":true,"color":"#FFFFFF"}`)
	} else {
		application.Android.SetStatusBar(`{"style":"dark","hidden":false,"color":"#FFFFFF"}`)
	}
}

// OnTrackerStateChanged keeps the Android foreground service active while tracking so timers stay alive.
func (a *androidBackend) OnTrackerStateChanged(state domain.TrackerState, lang string) {
	a.mu.Lock()
	running := a.fgServiceRunning
	if state.Active && !running {
		a.fgServiceRunning = true
		a.mu.Unlock()
		title := "Worklog"
		text := formatTrayLabel(state, lang)
		payload, _ := json.Marshal(map[string]string{
			"title": title,
			"text":  text,
		})
		application.Android.StartForegroundService(string(payload))
		return
	}
	if !state.Active && running {
		a.fgServiceRunning = false
		a.mu.Unlock()
		application.Android.StopForegroundService()
		return
	}
	a.mu.Unlock()
}

func (a *androidBackend) Shutdown() {
	a.mu.Lock()
	running := a.fgServiceRunning
	a.fgServiceRunning = false
	a.mu.Unlock()
	if running {
		application.Android.StopForegroundService()
	}
	application.Android.SetKeepAwake(false)
}
