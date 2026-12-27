# Worklog

Personal local-first productivity app for **Linux (Pop!_OS 24.04 / COSMIC / Wayland)** and **Android**, built with **Go**, **Wails v3 (GTK4 + WebKitGTK 6.0 / Android WebView)**, **React + TypeScript**, and **SQLite**. Distributed as a Linux **AppImage** and an **Android APK** built via GitHub Actions.

## Features

- **Time Tracking & Pomodoro**
  - Switch between **Stopwatch** and **Pomodoro** (focus, short break, long break, `25/5/15` and `50/10/20` presets, optional auto-start).
  - Organize sessions with color-coded **Projects**, **Tags**, and live-editable descriptions.
  - **1-click continue** from previous entries, manual entries, editing, deletion, and configurable minimum duration filter.
  - Configurable Pomodoro grouping mode (`per_cycle` or `consolidated`).
- **One-Way Google Calendar Sync (`Worklog → Google Calendar`)**
  - Built entirely with the Go standard library (OAuth 2.0 PKCE loopback on `127.0.0.1` + Google Calendar REST API v3 — zero extra Go dependencies).
  - Configure your own OAuth Client ID / Secret (or import `credentials.json`) in **Settings**; credentials and tokens are stored locally only (`0600` in your app data folder, never in Git).
  - Pick a single destination calendar; events are formatted as `[Project] Description`.
  - Automatic push on new sessions, mirrored edits and deletes, offline SQLite queue, and a **Sync pending** button.
- **Unified Calendar, List & Phone Fullscreen Focus Mode**
  - Weekly and daily time-grid **Calendar** view (click/drag to create entries, click blocks to edit, live running block, zoom controls, project filter).
  - Unified **List** view grouped by day with search, tag, project, and date-range filters.
  - Wide-screen right panel with **Daily Goals**, **Weekly Summary**, **Quick Timers**, and **Alarms** on one screen.
  - **Phone Mode & Android Fullscreen Focus Mode:** automatic mobile layout (`< 720px` / Android) with bottom navigation, single-day calendar, slide-over drawer, and a distraction-free fullscreen **Focus Mode** supporting both Pomodoro countdown and Stopwatch count-up (hides Android status bar and keeps screen awake while active).
- **Standalone System Clock (isolated from productivity history & Google Calendar)**
  - Multiple simultaneous **Countdown Timers** (quick presets + custom `hh:mm:ss`).
  - One-shot and recurring **Alarms** with snooze, dismiss, and looping WAV alerts (desktop Linux).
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

*(No local Android SDK/NDK is required — Android APKs are compiled automatically in GitHub Actions.)*

---

## Running

### Linux AppImage
```bash
./scripts/package-appimage.sh
./bin/worklog-0.2.0-amd64.AppImage
```

### Native Linux Binary
```bash
cd frontend && npm ci && npm run build && cd ..
go build -tags production -trimpath -buildvcs=false -o bin/worklog .
./bin/worklog
```

### Android APK
Download `worklog-0.2.0-arm64.apk` from the **CI - Android APK** workflow artifacts on GitHub Actions and install it on your Android device.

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

# Android build-tag cross-compile check (no NDK required)
GOOS=android GOARCH=arm64 CGO_ENABLED=0 go build -tags production,android -o /tmp/worklog-android-check .
rm -f /tmp/worklog-android-check

# Frontend typecheck and Vitest suite
cd frontend && npm run typecheck && npm test
```

---

## CI/CD (`production` branch)

Four separate GitHub Actions workflows run automatically on every `push` or `pull_request` to **`production`** (and manually via `workflow_dispatch`):

| Workflow | File | Checks |
| --- | --- | --- |
| **CI - Unit Tests** | `.github/workflows/ci-unit-tests.yml` | Go unit tests (`-race` + coverage) for `assets`, `domain`, `storage`, `engine`, `gcal`, `services`; Frontend TypeScript typecheck, Vitest suite, and Vite production build |
| **CI - Linux Integrations** | `.github/workflows/ci-linux-integrations.yml` | Full `go vet ./...`, isolated `dbus-run-session` tests (D-Bus notifications, D-Bus ScreenSaver idle query, Wayland `ext-idle-notify-v1` socket handshake, embedded WAV extraction, tray labels), and GTK4/WebKitGTK 6.0 native build + `ldd` check |
| **CI - Linux AppImage** | `.github/workflows/ci-appimage.yml` | Packages `worklog-0.2.0-amd64.AppImage`, extracts and validates bundle layout + clean WebKit helper path relocation (`././webkitgtk-6.0/`), and uploads the AppImage artifact |
| **CI - Android APK** | `.github/workflows/ci-android.yml` | Generates Wails Android overlay, compiles Go `arm64-v8a` `libwails.so` via Android NDK, assembles `worklog-0.2.0-arm64.apk` via Gradle, verifies APK contents, and uploads the APK artifact |

---

## Local Data Location

- SQLite database: `~/.local/share/worklog/worklog.db` (or `$XDG_DATA_HOME/worklog/worklog.db`, and app internal storage on Android).
- Google OAuth credentials & tokens (mode `0600`): `~/.local/share/worklog/google_oauth.json` (stored alongside `worklog.db`).
