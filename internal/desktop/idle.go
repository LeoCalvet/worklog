//go:build !android

package desktop

import (
	"context"
	"sync"
	"time"

	"github.com/godbus/dbus/v5"
)

// IdleMonitor detects user inactivity on Linux Wayland/COSMIC/GNOME/KDE.
// Strategy chain:
// 1. Wayland ext-idle-notify-v1 (native on Pop!_OS 24.04 COSMIC, Sway, Hyprland, KDE Wayland)
// 2. D-Bus fallback (org.gnome.Mutter.IdleMonitor / org.freedesktop.ScreenSaver)
type IdleMonitor struct {
	mu        sync.Mutex
	onResumed func(idleStartedAt, resumedAt time.Time, reason string)
	threshold time.Duration
	cancel    context.CancelFunc
	wg        sync.WaitGroup
}

func NewIdleMonitor(threshold time.Duration, onResumed func(idleStartedAt, resumedAt time.Time, reason string)) *IdleMonitor {
	if threshold < time.Minute {
		threshold = 5 * time.Minute
	}
	return &IdleMonitor{
		threshold: threshold,
		onResumed: onResumed,
	}
}

func (m *IdleMonitor) Start() {
	m.mu.Lock()
	if m.cancel != nil {
		m.mu.Unlock()
		return
	}
	ctx, cancel := context.WithCancel(context.Background())
	m.cancel = cancel
	threshold := m.threshold
	m.mu.Unlock()

	m.wg.Add(1)
	go func() {
		defer m.wg.Done()
		m.run(ctx, threshold)
	}()
}

// UpdateThreshold restarts the idle watcher with a new inactivity threshold.
func (m *IdleMonitor) UpdateThreshold(threshold time.Duration) {
	if threshold < time.Minute {
		threshold = time.Minute
	}
	m.mu.Lock()
	if m.threshold == threshold {
		m.mu.Unlock()
		return
	}
	m.threshold = threshold
	running := m.cancel != nil
	m.mu.Unlock()

	if running {
		m.Stop()
		m.Start()
	}
}

func (m *IdleMonitor) Stop() {
	m.mu.Lock()
	cancel := m.cancel
	m.cancel = nil
	m.mu.Unlock()
	if cancel != nil {
		cancel()
		m.wg.Wait()
	}
}

func (m *IdleMonitor) run(ctx context.Context, threshold time.Duration) {
	// 1. Try native Wayland ext-idle-notify-v1 first (Pop!_OS 24.04 COSMIC)
	if wl, err := NewWaylandIdleClient(); err == nil {
		err = wl.Run(ctx, threshold, func(idleStart, resumedAt time.Time) {
			if m.onResumed != nil {
				m.onResumed(idleStart, resumedAt, "inactivity")
			}
		})
		if ctx.Err() != nil || err == nil {
			return
		}
	}

	// 2. Fallback to D-Bus idle polling (GNOME Mutter / Freedesktop ScreenSaver)
	m.runDBusFallback(ctx, threshold)
}

func (m *IdleMonitor) runDBusFallback(ctx context.Context, threshold time.Duration) {
	conn, err := dbus.ConnectSessionBus()
	if err != nil {
		return
	}
	defer conn.Close()

	ticker := time.NewTicker(10 * time.Second)
	defer ticker.Stop()

	wasIdle := false
	var idleStartedAt time.Time

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			idleDur, ok := queryDBusIdleTime(conn)
			if !ok {
				continue
			}
			now := time.Now()
			if idleDur >= threshold {
				if !wasIdle {
					wasIdle = true
					idleStartedAt = now.Add(-idleDur)
				}
			} else if wasIdle {
				wasIdle = false
				if m.onResumed != nil {
					m.onResumed(idleStartedAt, now, "inactivity")
				}
			}
		}
	}
}

func queryDBusIdleTime(conn *dbus.Conn) (time.Duration, bool) {
	// GNOME Mutter IdleMonitor (returns milliseconds as uint64)
	var ms uint64
	if err := conn.Object("org.gnome.Mutter.IdleMonitor", "/org/gnome/Mutter/IdleMonitor/Core").
		Call("org.gnome.Mutter.IdleMonitor.GetIdletime", 0).Store(&ms); err == nil {
		return time.Duration(ms) * time.Millisecond, true
	}

	// Freedesktop ScreenSaver (KDE / XFCE / Cinnamon - returns ms or s depending on impl, standard is ms as uint32)
	var ssMs uint32
	if err := conn.Object("org.freedesktop.ScreenSaver", "/ScreenSaver").
		Call("org.freedesktop.ScreenSaver.GetSessionIdleTime", 0).Store(&ssMs); err == nil {
		return time.Duration(ssMs) * time.Millisecond, true
	}

	return 0, false
}
