# SPEC — Worklog

Personal **local-first** desktop productivity application for Linux (**Pop!_OS 24.04 / COSMIC / Wayland**), packaged as an **AppImage**, combining:
1. **Toggl-style Time Tracking** (stopwatch, calendar timeline, editable history, projects, tags, daily goals).
2. **Integrated Pomodoro Timer** tied directly into time entries and goals.
3. **Standalone System Clock** (multiple countdown timers and recurring/one-shot alarms with audio), strictly isolated from productivity logs.
4. *(Planned v2)* **One-way Google Calendar sync (`Worklog → Calendar`)**, **Android APK builds**, and optional self-hosted web access.

---

## 1. Functional Scope

### 1.1 v1 (Local-First Core)

#### A. Focus & Time Tracking
- **Two modes in a single persistent top bar:**
  - **Stopwatch:** counts upward (`00:00:00`) for open-ended work.
  - **Pomodoro:** **Focus → Short Break → Long Break** cycles (e.g., after 4 focus cycles).
    - Presets (`25/5/15`, `50/10/20`) plus custom durations.
    - Configurable auto-start for breaks and/or next focus cycle.
    - Skip phase or stop early (logging focused time when above the minimum threshold).
- **Entry metadata:**
  - Short activity **description** (live-editable while running).
  - Color-coded **Project / Category** (archivable).
  - Multiple optional **Tags** per entry.
- **Productivity actions:**
  - **1-click continue** on any historical entry or calendar block.
  - **Manual entry** creation (from toolbar or by clicking/dragging a slot on the calendar grid).
  - **Edit & delete** entries (timestamps, description, project, tags, pomodoro count).
- **Minimum duration filter:** configurable (default `60s`) to prevent accidental logs.
- **Wayland Idle Detection:**
  - When a stopwatch is active and user inactivity exceeds the configured threshold (default `5 min`), or the screen locks / system suspends:
  - Upon return, an in-app banner lets the user **Keep time**, **Discard & continue**, or **Discard & stop**.

#### B. Standalone System Clock (Isolated from Worklog Entries)
> Timers and alarms are never written to `time_entries` and will never sync to Google Calendar.

- **Countdown Timers:**
  - Quick presets (`5m`, `10m`, `15m`, `30m`) plus custom `hh:mm:ss` and optional label.
  - Multiple simultaneous timers with start, pause, reset, and delete.
  - Native desktop notification and embedded WAV chime on completion.
- **Alarms:**
  - Fixed `HH:MM` schedule, optional label, enable/disable toggle.
  - One-shot or recurring weekday bitmask (`Sun–Sat`).
  - Looping audio alert until **Dismiss** or **Snooze** (configurable snooze minutes).

#### C. Calendar, History, Daily Goals & Summary
- **Unified Focus & Calendar Workspace:**
  - **Calendar view:** weekly (Mon–Sun) and single-day hourly grids with project-colored blocks, day/week totals, zoom controls, current-time indicator, live running block, and drag-to-create slots.
  - **List view:** entries grouped by day with daily totals, pomodoro counts, search, tag/project filters, and date ranges (`Today`, `7d`, `30d`, `All`).
  - **Wide-screen context panel (`>= 1280px`):** displays **Daily Goals**, **This Week** breakdown, **Quick Timers**, and **Alarms** alongside the calendar without switching screens.
  - **Phone Mode (`< 720px`):** adapts automatically for narrow COSMIC tiling windows (and future mobile viewports) with compact header, bottom tab bar, single-day calendar, and slide-over Projects & Tags drawer.
- **Daily Goals:**
  - Global daily targets or per-project targets measured in **minutes** or **pomodoros**, with live progress bars.
- **Summary / Statistics:**
  - Totals for **Today**, **This Week**, and **This Month** with daily bar breakdown, per-project breakdown, and per-tag breakdown.

#### D. Desktop Experience & Localization
- **Light-only Todoist-inspired aesthetic:** `#FFFFFF` canvas, `#FCFAF8` sidebar, `#E6E6E6` subtle dividers, `#202020` / `#666666` typography with `tabular-nums`, `#DC4C3E` accent, `#299F4A` completion state.
- **Localization:** **English (`en`)** by default across UI, desktop notifications, and system tray menu, with a live switcher in **Settings** for **Portuguese (`pt-BR`)**.
- **Background operation:** closing the window minimizes to the **System Tray** so timers, Pomodoro, and alarms keep running.
- **System Tray:** displays live status/counter and quick actions (*Show/Hide*, *Pause/Resume*, *Stop timer*, *Quit*).
- **Native notifications & backend audio:** D-Bus (`org.freedesktop.Notifications`) plus embedded WAV cues played by Go (`pw-play` / `paplay` / `aplay`), independent of WebView visibility.

---

### 1.2 Planned Phase (v2)
- **One-way Google Calendar sync (`Worklog → Google Calendar`):** OAuth sign-in, single destination calendar, configurable `per_cycle` vs `consolidated` Pomodoro events, mirrored edit/delete, and offline SQLite sync queue.
- **Android APK CI & builds:** reusing `build/android` and the existing Phone Mode UI.
- **Export:** CSV/JSON data export.

---

## 2. Technical Architecture

- **Backend & Desktop Runtime:** **Go 1.26+** + **Wails v3.2** (**GTK4 + WebKitGTK 6.0** on Linux).
- **Frontend:** **React 19 + TypeScript + Vite 8 + Tailwind CSS v4**.
- **Local Persistence:** Pure-Go **SQLite** (`modernc.org/sqlite`, WAL mode, foreign keys enabled) at `$XDG_DATA_HOME/worklog/worklog.db` (default `~/.local/share/worklog/worklog.db`).
- **Packaging:** Linux **AppImage** via `./scripts/package-appimage.sh` (using Wails v3 AppImage packager with an automated workaround for the Ubuntu/Pop!_OS 24.04 `usrmerge` WebKit helper relocation bug).

```text
worklog/
├── main.go                    # Wails v3 bootstrap: window, tray, services, desktop hooks
├── Taskfile.yml               # Wails v3 tasks
├── scripts/
│   ├── package-appimage.sh    # Production build + AppImage packaging + usrmerge fix
│   └── build-web.sh           # Wails v3 HTTP server mode binary build
├── build/
│   ├── config.yml             # Project metadata
│   ├── linux/                 # AppImage config, desktop entry, nfpm metadata
│   └── android/               # Preserved Wails v3 Android template
├── .github/workflows/
│   ├── ci-unit-tests.yml      # Go & frontend unit tests (production branch)
│   ├── ci-linux-integrations.yml # D-Bus, Wayland, GTK4 build, server smoke test
│   └── ci-appimage.yml        # AppImage build, extraction verification & artifact upload
├── internal/
│   ├── assets/                # Embedded tray PNG and synthesized WAV cues
│   ├── domain/                # Pure data models, constants, and settings normalization
│   ├── storage/               # SQLite migrations, CRUD repositories, stats & goal queries
│   ├── engine/                # TrackerEngine (Stopwatch/Pomodoro/Idle) & ClockEngine (Timers/Alarms)
│   ├── desktop/               # Wayland ext-idle-notify-v1, D-Bus notify/idle, Linux audio player
│   └── services/              # Wails v3 bound service facades
└── frontend/
    ├── bindings/              # Generated Wails v3 TypeScript bindings
    └── src/
        ├── api/               # Thin transport wrapper over Wails bindings & events
        ├── i18n/              # Typed English (en) & Portuguese (pt-BR) dictionaries + provider
        ├── components/        # Persistent shell: Sidebar, MobileNav, TrackerBar, AlertBanners, EntryRow, Modal
        ├── features/          # workspace/, calendar/, clock/, stats/, settings/, modals/
        ├── hooks/             # useViewport (mobile / compact / wide breakpoints)
        └── lib/               # Locale-aware formatting helpers
```

---

## 3. Local SQLite Schema

- `projects (id, name, color, archived, created_at, updated_at)`
- `tags (id, name, color, created_at)`
- `time_entries (id, description, project_id, mode, started_at, ended_at, duration_seconds, pomodoro_count, session_group_id, google_event_id, sync_status, deleted_at, created_at, updated_at)`
- `time_entry_tags (entry_id, tag_id)`
- `goals (id, project_id NULLABLE, target_type, target_value, active, created_at, updated_at)`
- `alarms (id, label, hour, minute, weekdays_mask, enabled, snooze_minutes, sound, created_at, updated_at)`
- `countdown_timers (id, label, duration_seconds, remaining_seconds, status, sound, created_at, updated_at)`
- `settings (key PRIMARY KEY, value_json, updated_at)`

---

## 4. Verification Strategy

1. **Unit & Component Tests:** Go backend (`go test -race ./internal/...`) + React/TypeScript (`npm run typecheck && npm test`).
2. **Linux System Integration Tests:** Real isolated `dbus-run-session` verifying `org.freedesktop.Notifications` and `org.freedesktop.ScreenSaver`, pure-Go Unix-socket mock Wayland `ext-idle-notify-v1` protocol handshake, embedded WAV extraction and cleanup, GTK4/WebKitGTK 6.0 native build + `ldd` check, and live `worklog-server` HTTP + SQLite smoke test.
3. **AppImage Build & Verification:** Full `./scripts/package-appimage.sh` run followed by `--appimage-extract` verification confirming `AppRun`, desktop entry, WebKit helpers, and clean `././webkitgtk-6.0/` path relocation (zero `/usr././` corruption).
