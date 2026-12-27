//go:build !android

package desktop

import (
	"os"
	"path/filepath"
	"sync"
	"testing"
	"time"

	"github.com/godbus/dbus/v5"
)

func TestLinuxAudioPlayerExtractsWAVsAndCleansUp(t *testing.T) {
	player := NewLinuxAudioPlayer()
	if player.tempDir == "" {
		t.Fatalf("expected LinuxAudioPlayer to create temporary WAV directory")
	}
	tempDir := player.tempDir

	for _, cue := range []string{"pomodoro", "timer", "alarm"} {
		path := player.fileFor(cue)
		if path == "" {
			t.Fatalf("expected extracted file path for cue %q", cue)
		}
		if filepath.Dir(path) != tempDir {
			t.Fatalf("expected cue %q inside %q, got %q", cue, tempDir, path)
		}
		data, err := os.ReadFile(path)
		if err != nil {
			t.Fatalf("read extracted WAV %q: %v", path, err)
		}
		if len(data) < 44 || string(data[0:4]) != "RIFF" || string(data[8:12]) != "WAVE" {
			t.Fatalf("cue %q is not a valid WAV file", cue)
		}
	}

	if fallback := player.fileFor("unknown"); fallback != player.fileFor("timer") {
		t.Fatalf("expected unknown cue to fall back to timer path")
	}

	if backend := player.BackendName(); backend == "" {
		t.Fatalf("expected non-empty BackendName")
	}

	// StopAll must clean up the temporary directory and cancel any loops cleanly.
	player.StopAll()
	if _, err := os.Stat(tempDir); !os.IsNotExist(err) {
		t.Fatalf("expected tempDir %q to be removed after StopAll, stat err=%v", tempDir, err)
	}
}

type mockNotificationCall struct {
	AppName string
	AppIcon string
	Summary string
	Body    string
}

type mockNotificationsService struct {
	mu    sync.Mutex
	calls []mockNotificationCall
}

func (m *mockNotificationsService) Notify(
	appName string,
	replacesID uint32,
	appIcon string,
	summary string,
	body string,
	actions []string,
	hints map[string]dbus.Variant,
	expireTimeout int32,
) (uint32, *dbus.Error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.calls = append(m.calls, mockNotificationCall{
		AppName: appName,
		AppIcon: appIcon,
		Summary: summary,
		Body:    body,
	})
	return uint32(len(m.calls)), nil
}

func TestDBusNotifierSessionBusIntegration(t *testing.T) {
	conn, err := dbus.ConnectSessionBus()
	if err != nil {
		// Still ensure DBusNotifier degrades gracefully without a session bus.
		n := NewDBusNotifier()
		n.Notify("Worklog", "No bus check")
		n.Close()
		t.Skipf("D-Bus session bus unavailable (%v); verified graceful no-op", err)
	}
	defer conn.Close()

	// Check whether a real desktop notification daemon already owns org.freedesktop.Notifications
	// so running tests on a live developer desktop never spams popup notifications.
	var hasOwner bool
	if err := conn.BusObject().Call("org.freedesktop.DBus.NameHasOwner", 0, "org.freedesktop.Notifications").Store(&hasOwner); err != nil {
		t.Fatalf("query D-Bus NameHasOwner: %v", err)
	}

	if hasOwner {
		n := NewDBusNotifier()
		n.Close()
		return
	}

	// Isolated session bus (e.g. CI dbus-run-session): register a mock notification daemon
	// and verify the real D-Bus wire call end to end.
	mockSvc := &mockNotificationsService{}
	if err := conn.Export(mockSvc, "/org/freedesktop/Notifications", "org.freedesktop.Notifications"); err != nil {
		t.Fatalf("export mock notifications service: %v", err)
	}
	reply, err := conn.RequestName("org.freedesktop.Notifications", dbus.NameFlagDoNotQueue)
	if err != nil || reply != dbus.RequestNameReplyPrimaryOwner {
		t.Fatalf("request org.freedesktop.Notifications name: reply=%v err=%v", reply, err)
	}

	notifier := NewDBusNotifier()
	defer notifier.Close()
	notifier.Notify("Worklog CI", "Integration message")

	mockSvc.mu.Lock()
	defer mockSvc.mu.Unlock()
	if len(mockSvc.calls) != 1 {
		t.Fatalf("expected 1 D-Bus notification call, got %d", len(mockSvc.calls))
	}
	got := mockSvc.calls[0]
	if got.AppName != "Worklog" || got.AppIcon != "worklog" || got.Summary != "Worklog CI" || got.Body != "Integration message" {
		t.Fatalf("unexpected notification payload: %+v", got)
	}
}

type mockScreenSaverService struct {
	idleMs uint32
}

func (m *mockScreenSaverService) GetSessionIdleTime() (uint32, *dbus.Error) {
	return m.idleMs, nil
}

func TestDBusIdleQueryIntegration(t *testing.T) {
	conn, err := dbus.ConnectSessionBus()
	if err != nil {
		t.Skipf("D-Bus session bus unavailable: %v", err)
	}
	defer conn.Close()

	var hasOwner bool
	if err := conn.BusObject().Call("org.freedesktop.DBus.NameHasOwner", 0, "org.freedesktop.ScreenSaver").Store(&hasOwner); err != nil {
		t.Fatalf("query ScreenSaver NameHasOwner: %v", err)
	}
	if hasOwner {
		// On a live desktop, simply ensure queryDBusIdleTime runs without panicking.
		_, _ = queryDBusIdleTime(conn)
		return
	}

	mockSS := &mockScreenSaverService{idleMs: 125_000}
	if err := conn.Export(mockSS, "/ScreenSaver", "org.freedesktop.ScreenSaver"); err != nil {
		t.Fatalf("export mock ScreenSaver: %v", err)
	}
	reply, err := conn.RequestName("org.freedesktop.ScreenSaver", dbus.NameFlagDoNotQueue)
	if err != nil || reply != dbus.RequestNameReplyPrimaryOwner {
		t.Fatalf("request org.freedesktop.ScreenSaver: reply=%v err=%v", reply, err)
	}

	dur, ok := queryDBusIdleTime(conn)
	if !ok {
		t.Fatalf("expected queryDBusIdleTime to succeed against mock org.freedesktop.ScreenSaver")
	}
	if dur != 125*time.Second {
		t.Fatalf("expected 125s idle duration, got %v", dur)
	}
}

func TestIdleMonitorLifecycleAndThresholdUpdate(t *testing.T) {
	// Point WAYLAND_DISPLAY to a non-existent socket so IdleMonitor exercises fallback cleanly.
	t.Setenv("WAYLAND_DISPLAY", "nonexistent-wayland-socket-test")

	m := NewIdleMonitor(5*time.Minute, func(idleStart, resumedAt time.Time, reason string) {})
	m.Start()
	// Idempotent second Start
	m.Start()
	// Updating threshold restarts watcher without race or hang
	m.UpdateThreshold(10 * time.Minute)
	m.Stop()
	// Idempotent second Stop
	m.Stop()
}
