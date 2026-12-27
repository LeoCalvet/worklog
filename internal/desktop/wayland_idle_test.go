//go:build !android

package desktop

import (
	"bytes"
	"context"
	"encoding/binary"
	"net"
	"path/filepath"
	"testing"
	"time"

	"github.com/LeoCalvet/worklog/internal/assets"
)

func TestEmbeddedAssetsValidHeaders(t *testing.T) {
	if len(assets.TrayIcon) < 8 || !bytes.Equal(assets.TrayIcon[:8], []byte{0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n'}) {
		t.Fatalf("tray_icon.png is not a valid PNG")
	}
	for _, cue := range []string{"pomodoro", "timer", "alarm"} {
		wav := assets.SoundBytes(cue)
		if len(wav) < 44 || string(wav[0:4]) != "RIFF" || string(wav[8:12]) != "WAVE" {
			t.Fatalf("embedded sound %q is not a valid WAV file", cue)
		}
	}
}

func TestWaylandIdleClientProtocolHandshakeAndEvents(t *testing.T) {
	sockPath := filepath.Join(t.TempDir(), "wayland-test")
	ln, err := net.Listen("unix", sockPath)
	if err != nil {
		t.Fatalf("listen unix: %v", err)
	}
	defer ln.Close()

	serverErr := make(chan error, 1)
	go func() {
		conn, err := ln.Accept()
		if err != nil {
			serverErr <- err
			return
		}
		defer conn.Close()

		// 1. Expect wl_display.get_registry (obj=1, opcode=1) and wl_display.sync (obj=1, opcode=0)
		var registryID, syncID uint32
		for i := 0; i < 2; i++ {
			obj, op, payload, err := wlRecv(conn)
			if err != nil {
				serverErr <- err
				return
			}
			if obj == 1 && op == 1 && len(payload) == 4 {
				registryID = binary.LittleEndian.Uint32(payload)
			} else if obj == 1 && op == 0 && len(payload) == 4 {
				syncID = binary.LittleEndian.Uint32(payload)
			}
		}

		// 2. Send wl_registry.global for wl_seat and ext_idle_notifier_v1, then wl_callback.done
		sendGlobal := func(name uint32, iface string, ver uint32) error {
			buf := append(wlUint32(name), wlString(iface)...)
			buf = append(buf, wlUint32(ver)...)
			return wlSend(conn, registryID, 0, buf)
		}
		if err := sendGlobal(10, "wl_seat", 7); err != nil {
			serverErr <- err
			return
		}
		if err := sendGlobal(11, "ext_idle_notifier_v1", 2); err != nil {
			serverErr <- err
			return
		}
		if err := wlSend(conn, syncID, 0, wlUint32(1)); err != nil {
			serverErr <- err
			return
		}

		// 3. Receive 2 binds + get_idle_notification(id, timeout, seat)
		var idleNotifID uint32
		for i := 0; i < 3; i++ {
			obj, op, payload, err := wlRecv(conn)
			if err != nil {
				serverErr <- err
				return
			}
			if obj == 5 && op == 1 && len(payload) == 12 {
				idleNotifID = binary.LittleEndian.Uint32(payload[0:4])
			}
		}

		// 4. Emit ext_idle_notification_v1.idled (opcode 0), then resumed (opcode 1)
		if err := wlSend(conn, idleNotifID, 0, nil); err != nil {
			serverErr <- err
			return
		}
		time.Sleep(25 * time.Millisecond)
		if err := wlSend(conn, idleNotifID, 1, nil); err != nil {
			serverErr <- err
			return
		}
		serverErr <- nil
	}()

	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	resumedCh := make(chan time.Duration, 1)
	client := &WaylandIdleClient{socketPath: sockPath}
	go func() {
		_ = client.Run(ctx, 2*time.Second, func(idleStartedAt, resumedAt time.Time) {
			resumedCh <- resumedAt.Sub(idleStartedAt)
			cancel()
		})
	}()

	select {
	case dur := <-resumedCh:
		if dur < 2*time.Second {
			t.Fatalf("expected reported idle duration >= 2s, got %v", dur)
		}
	case <-time.After(2 * time.Second):
		t.Fatalf("timed out waiting for Wayland ext-idle-notify-v1 resumed callback")
	}

	if err := <-serverErr; err != nil {
		t.Fatalf("mock wayland server error: %v", err)
	}
}
