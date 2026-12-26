# Worklog

Personal local-first desktop app for Linux (**Pop!_OS 24.04 / COSMIC / Wayland**) built with **Go**, **Wails v3 (GTK4 + WebKitGTK 6.0)**, **React + TypeScript**, and **SQLite**. Distributed as a Linux **AppImage** (with a built-in web server mode and preserved Android template for future mobile builds).

## Features

- **Time Tracking & Pomodoro**
  - Switch between **Stopwatch** and **Pomodoro** (focus, short break, long break, `25/5/15` and `50/10/20` presets, optional auto-start).
  - Organize sessions with color-coded **Projects**, **Tags**, and live-editable descriptions.
  - **1-click continue** from previous entries, manual entries, editing, deletion, and configurable minimum duration filter.
  - Configurable Pomodoro grouping mode (`per_cycle` or `consolidated`), with SQLite sync columns already in place for future Google Calendar push sync.
- **Unified Calendar, List & Responsive Layout**
  - Weekly and daily time-grid **Calendar** view (click/drag to create entries, click blocks to edit, live running block, zoom controls, project filter).
  - Unified **List** view grouped by day with search, tag, project, and date-range filters.
  - Wide-screen right panel with **Daily Goals**, **Weekly Summary**, **Quick Timers**, and **Alarms** on one screen.
  - Automatic **Phone Mode** (`< 720px`) for narrow tiling panes (bottom navigation, single-day calendar, slide-over drawer).
- **Standalone System Clock (isolated from productivity history)**
  - Multiple simultaneous **Countdown Timers** (quick presets + custom `hh:mm:ss`).
  - One-shot and recurring **Alarms** with snooze, dismiss, and looping WAV alerts.
- **Linux / Wayland Desktop Integration**
  - Pure-Go Wayland **`ext-idle-notify-v1`** client for inactivity detection (with D-Bus fallback via `org.gnome.Mutter.IdleMonitor` / `org.freedesktop.ScreenSaver` and screen-lock/sleep hooks).
  - Native Wails v3 **System Tray** with live status, pause/resume, stop, and close-to-tray behavior.
  - Native D-Bus notifications (`org.freedesktop.Notifications`) and embedded WAV audio cues via `pw-play` / `paplay` / `aplay`.
- **Interface & Localization**
  - Light-only Todoist-inspired theme (`#FFFFFF` canvas, `#FCFAF8` sidebar, `#DC4C3E` accent).
  - **English** default UI, notifications, and tray menu, with live **Portuguese (`pt-BR`)** switching in **Settings**.

---

## Requirements (Linux Build)

On Pop!_OS / Ubuntu 24.04 LTS:

- **Go** `1.26+`
- **Node.js** `24+` & **npm**
- **Wails v3 CLI** (`v3.2.0`): `go install github.com/wailsapp/wails/v3/cmd/wails3@v3.2.0`
- System libraries: `build-essential pkg-config libgtk-4-dev libwebkitgtk-6.0-dev`

---

## Running

### AppImage
```bash
./scripts/package-appimage.sh
./bin/worklog-0.1.0-amd64.AppImage
```

### Native Linux Binary
```bash
cd frontend && npm ci && npm run build && cd ..
go build -tags production -trimpath -buildvcs=false -o bin/worklog .
./bin/worklog
```

### Local Web Server Mode
```bash
./scripts/build-web.sh
WAILS_SERVER_HOST=127.0.0.1 WAILS_SERVER_PORT=8080 ./bin/worklog-server
# Open http://127.0.0.1:8080
```

### Development Mode
```bash
wails3 dev -config ./build/config.yml
```

---

## Testing

```bash
# Go backend tests (with race detector)
go vet ./...
go test -count=1 -race ./...

# Go Linux D-Bus + Wayland integration tests in an isolated D-Bus session
dbus-run-session -- go test -v -count=1 -race . ./internal/desktop/...

# Frontend typecheck and Vitest suite
cd frontend && npm run typecheck && npm test
```

---

## CI/CD (`production` branch)

Three separate GitHub Actions workflows run automatically on every `push` or `pull_request` to **`production`** (and manually via `workflow_dispatch`):

| Workflow | File | Checks |
| --- | --- | --- |
| **CI - Unit Tests** | `.github/workflows/ci-unit-tests.yml` | Go unit tests (`-race` + coverage) for `assets`, `domain`, `storage`, `engine`, `services`; Frontend TypeScript typecheck, Vitest suite, and Vite production build |
| **CI - Linux Integrations** | `.github/workflows/ci-linux-integrations.yml` | Full `go vet ./...`, isolated `dbus-run-session` tests (D-Bus notifications, D-Bus ScreenSaver idle query, Wayland `ext-idle-notify-v1` socket handshake, embedded WAV extraction, tray labels), GTK4/WebKitGTK 6.0 native build + `ldd` check, and live `worklog-server` HTTP + SQLite smoke test |
| **CI - Linux AppImage** | `.github/workflows/ci-appimage.yml` | Packages `worklog-0.1.0-amd64.AppImage`, extracts and validates bundle layout + clean WebKit helper path relocation (`././webkitgtk-6.0/`), and uploads the AppImage artifact |

---

## Local Data Location

- SQLite database: `~/.local/share/worklog/worklog.db` (or `$XDG_DATA_HOME/worklog/worklog.db`).

## Roadmap

- One-way Google Calendar sync (`Worklog → Google Calendar`) with offline SQLite queue and mirrored edits/deletes.
- Android APK build & CI workflow (using the preserved `build/android` Wails v3 template).
