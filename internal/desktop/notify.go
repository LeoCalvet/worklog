//go:build !android

package desktop

import (
	"sync"

	"github.com/godbus/dbus/v5"
)

// DBusNotifier sends native desktop notifications via org.freedesktop.Notifications.
type DBusNotifier struct {
	mu   sync.Mutex
	conn *dbus.Conn
}

func NewDBusNotifier() *DBusNotifier {
	return &DBusNotifier{}
}

func (n *DBusNotifier) connectLocked() (*dbus.Conn, error) {
	if n.conn != nil {
		return n.conn, nil
	}
	conn, err := dbus.ConnectSessionBus()
	if err != nil {
		return nil, err
	}
	n.conn = conn
	return conn, nil
}

func (n *DBusNotifier) Notify(title, body string) {
	n.mu.Lock()
	conn, err := n.connectLocked()
	n.mu.Unlock()
	if err != nil || conn == nil {
		return
	}

	obj := conn.Object("org.freedesktop.Notifications", "/org/freedesktop/Notifications")
	call := obj.Call(
		"org.freedesktop.Notifications.Notify",
		0,
		"Worklog",                 // app_name
		uint32(0),           // replaces_id
		"worklog",           // app_icon
		title,               // summary
		body,                // body
		[]string{},          // actions
		map[string]dbus.Variant{}, // hints
		int32(5000),         // expire_timeout ms
	)
	if call.Err != nil {
		// Drop broken connection so next call can reconnect cleanly.
		n.mu.Lock()
		if n.conn != nil {
			_ = n.conn.Close()
			n.conn = nil
		}
		n.mu.Unlock()
	}
}

func (n *DBusNotifier) Close() {
	n.mu.Lock()
	defer n.mu.Unlock()
	if n.conn != nil {
		_ = n.conn.Close()
		n.conn = nil
	}
}
