//go:build !android

package desktop

import (
	"context"
	"encoding/binary"
	"errors"
	"fmt"
	"io"
	"net"
	"os"
	"path/filepath"
	"time"
)

// WaylandIdleClient implements the Wayland ext-idle-notify-v1 protocol in pure Go
// over the compositor Unix socket ($XDG_RUNTIME_DIR/$WAYLAND_DISPLAY).
// Supported natively by Pop!_OS 24.04 COSMIC (cosmic-comp), Sway, Hyprland, and KDE Wayland.
type WaylandIdleClient struct {
	socketPath string
}

func NewWaylandIdleClient() (*WaylandIdleClient, error) {
	sock := resolveWaylandSocket()
	if sock == "" {
		return nil, errors.New("wayland display socket not available")
	}
	if _, err := os.Stat(sock); err != nil {
		return nil, err
	}
	return &WaylandIdleClient{socketPath: sock}, nil
}

func resolveWaylandSocket() string {
	display := os.Getenv("WAYLAND_DISPLAY")
	if display == "" {
		return ""
	}
	if filepath.IsAbs(display) {
		return display
	}
	runtimeDir := os.Getenv("XDG_RUNTIME_DIR")
	if runtimeDir == "" {
		return ""
	}
	return filepath.Join(runtimeDir, display)
}

// Run listens for ext_idle_notification_v1 idled/resumed events until ctx is canceled.
// When the user returns from an idle period, onResumed is called with the idle start time and resume time.
func (w *WaylandIdleClient) Run(ctx context.Context, timeout time.Duration, onResumed func(idleStartedAt, resumedAt time.Time)) error {
	if timeout < time.Second {
		timeout = time.Second
	}

	var d net.Dialer
	conn, err := d.DialContext(ctx, "unix", w.socketPath)
	if err != nil {
		return fmt.Errorf("dial wayland socket: %w", err)
	}
	defer conn.Close()

	go func() {
		<-ctx.Done()
		_ = conn.Close()
	}()

	const (
		idDisplay      uint32 = 1
		idRegistry     uint32 = 2
		idSyncCallback uint32 = 3
		idSeat         uint32 = 4
		idIdleNotifier uint32 = 5
		idIdleNotify   uint32 = 6
	)

	// 1. wl_display.get_registry(id=2) and wl_display.sync(id=3)
	if err := wlSend(conn, idDisplay, 1, wlUint32(idRegistry)); err != nil {
		return err
	}
	if err := wlSend(conn, idDisplay, 0, wlUint32(idSyncCallback)); err != nil {
		return err
	}

	var (
		seatName, seatVer         uint32
		notifierName, notifierVer uint32
		hasSeat, hasNotifier      bool
		registered                bool
	)

	for !registered {
		objID, opcode, payload, err := wlRecv(conn)
		if err != nil {
			return err
		}
		switch {
		case objID == idDisplay && opcode == 0:
			// wl_display.error
			return fmt.Errorf("wayland protocol error: %s", parseWlError(payload))
		case objID == idRegistry && opcode == 0:
			// wl_registry.global(name uint32, interface string, version uint32)
			name, iface, ver, ok := parseRegistryGlobal(payload)
			if !ok {
				continue
			}
			if iface == "wl_seat" && !hasSeat {
				seatName, seatVer, hasSeat = name, ver, true
			}
			if iface == "ext_idle_notifier_v1" && !hasNotifier {
				notifierName, notifierVer, hasNotifier = name, ver, true
			}
		case objID == idSyncCallback && opcode == 0:
			registered = true
		}
	}

	if !hasSeat || !hasNotifier {
		return errors.New("compositor does not advertise wl_seat and ext_idle_notifier_v1")
	}

	// Bind wl_seat (v1 is enough for idle notification) and ext_idle_notifier_v1 (v1)
	if seatVer > 1 {
		seatVer = 1
	}
	if notifierVer > 1 {
		notifierVer = 1
	}
	if err := wlSend(conn, idRegistry, 0, wlBindPayload(seatName, "wl_seat", seatVer, idSeat)); err != nil {
		return err
	}
	if err := wlSend(conn, idRegistry, 0, wlBindPayload(notifierName, "ext_idle_notifier_v1", notifierVer, idIdleNotifier)); err != nil {
		return err
	}

	// ext_idle_notifier_v1.get_idle_notification(id=6, timeout_ms, seat=4) -> opcode 1
	timeoutMs := uint32(timeout.Milliseconds())
	reqPayload := make([]byte, 12)
	binary.LittleEndian.PutUint32(reqPayload[0:4], idIdleNotify)
	binary.LittleEndian.PutUint32(reqPayload[4:8], timeoutMs)
	binary.LittleEndian.PutUint32(reqPayload[8:12], idSeat)
	if err := wlSend(conn, idIdleNotifier, 1, reqPayload); err != nil {
		return err
	}

	var idleStartedAt time.Time
	isIdle := false

	for {
		objID, opcode, payload, err := wlRecv(conn)
		if err != nil {
			if ctx.Err() != nil {
				return nil
			}
			return err
		}
		if objID == idDisplay && opcode == 0 {
			return fmt.Errorf("wayland protocol error: %s", parseWlError(payload))
		}
		if objID == idIdleNotify {
			switch opcode {
			case 0: // idled
				isIdle = true
				idleStartedAt = time.Now().Add(-timeout)
			case 1: // resumed
				if isIdle {
					isIdle = false
					resumedAt := time.Now()
					if onResumed != nil {
						onResumed(idleStartedAt, resumedAt)
					}
				}
			}
		}
	}
}

func wlUint32(v uint32) []byte {
	b := make([]byte, 4)
	binary.LittleEndian.PutUint32(b, v)
	return b
}

func wlString(s string) []byte {
	rawLen := len(s) + 1
	padded := (rawLen + 3) &^ 3
	b := make([]byte, 4+padded)
	binary.LittleEndian.PutUint32(b[0:4], uint32(rawLen))
	copy(b[4:], s)
	return b
}

func wlBindPayload(name uint32, iface string, version, newID uint32) []byte {
	strBytes := wlString(iface)
	buf := make([]byte, 0, 4+len(strBytes)+8)
	buf = append(buf, wlUint32(name)...)
	buf = append(buf, strBytes...)
	buf = append(buf, wlUint32(version)...)
	buf = append(buf, wlUint32(newID)...)
	return buf
}

func wlSend(w io.Writer, objID uint32, opcode uint16, payload []byte) error {
	size := uint32(8 + len(payload))
	header := make([]byte, 8)
	binary.LittleEndian.PutUint32(header[0:4], objID)
	binary.LittleEndian.PutUint32(header[4:8], (size<<16)|uint32(opcode))
	if _, err := w.Write(header); err != nil {
		return err
	}
	if len(payload) > 0 {
		if _, err := w.Write(payload); err != nil {
			return err
		}
	}
	return nil
}

func wlRecv(r io.Reader) (uint32, uint16, []byte, error) {
	var header [8]byte
	if _, err := io.ReadFull(r, header[:]); err != nil {
		return 0, 0, nil, err
	}
	objID := binary.LittleEndian.Uint32(header[0:4])
	word := binary.LittleEndian.Uint32(header[4:8])
	size := int(word >> 16)
	opcode := uint16(word & 0xFFFF)
	if size < 8 {
		return 0, 0, nil, fmt.Errorf("invalid wayland message size %d", size)
	}
	payloadLen := size - 8
	var payload []byte
	if payloadLen > 0 {
		payload = make([]byte, payloadLen)
		if _, err := io.ReadFull(r, payload); err != nil {
			return 0, 0, nil, err
		}
	}
	return objID, opcode, payload, nil
}

func parseRegistryGlobal(payload []byte) (uint32, string, uint32, bool) {
	if len(payload) < 12 {
		return 0, "", 0, false
	}
	name := binary.LittleEndian.Uint32(payload[0:4])
	strLen := int(binary.LittleEndian.Uint32(payload[4:8]))
	if strLen <= 0 {
		return 0, "", 0, false
	}
	padded := (strLen + 3) &^ 3
	if len(payload) < 8+padded+4 {
		return 0, "", 0, false
	}
	iface := string(payload[8 : 8+strLen-1])
	ver := binary.LittleEndian.Uint32(payload[8+padded : 12+padded])
	return name, iface, ver, true
}

func parseWlError(payload []byte) string {
	if len(payload) < 12 {
		return "unknown"
	}
	code := binary.LittleEndian.Uint32(payload[4:8])
	strLen := int(binary.LittleEndian.Uint32(payload[8:12]))
	if strLen > 1 && len(payload) >= 12+strLen-1 {
		return fmt.Sprintf("code=%d %s", code, string(payload[12:12+strLen-1]))
	}
	return fmt.Sprintf("code=%d", code)
}
