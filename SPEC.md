# SPEC — Worklog

Personal **local-first** productivity application for **Linux (Pop!_OS 24.04 / COSMIC / Wayland)** and **Android**, distributed as a Linux **AppImage** and an **Android APK** (built via GitHub Actions), combining:
1. **Toggl-style Time Tracking** (stopwatch, calendar timeline, editable history, projects, tags, daily goals).
2. **Integrated Pomodoro Timer** tied directly into time entries, goals, and fullscreen phone Focus Mode.
3. **One-way Google Calendar Sync (`Worklog → Google Calendar`)** with mirrored edits/deletes and an offline SQLite queue.
4. **Standalone System Clock** (multiple countdown timers and recurring/one-shot alarms with audio), strictly isolated from productivity logs and Google Calendar.

---

## 1. Functional Scope

### A. Focus & Time Tracking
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
- **Wayland Idle Detection (Desktop Linux):**
  - When a stopwatch is active and user inactivity exceeds the configured threshold (default `5 min`), or the screen locks / system suspends:
  - Upon return, an in-app banner lets the user **Keep time**, **Discard & continue**, or **Discard & stop**.

### B. One-Way Google Calendar Sync (`Worklog → Google Calendar`)
- **Pure Go `stdlib` implementation:** OAuth 2.0 PKCE loopback (`127.0.0.1`) + Google Calendar REST API v3 with zero third-party OAuth/Google SDK dependencies.
- **Local-only credentials & tokens:** user pastes OAuth Client ID / Secret or imports `credentials.json` in **Settings**; saved exclusively to `google_oauth.json` (mode `0600`) next to `worklog.db`.
- **Single destination calendar:** user selects one writable calendar from `calendarList`.
- **Event formatting:**
  - Title: `[Project] Description` (or `[Project]` / `Description` / `Worklog session` when fields are empty).
  - Body: mode (including Pomodoro cycle count), project, tags, and `Logged by Worklog`.
  - Respects `per_cycle` vs `consolidated` Pomodoro mode (consolidated cycles update the same remote event via `PATCH`).
- **Mirrored edits & deletes + offline queue:**
  - Editing a synced entry transitions `sync_status` to `pending_update` and `PATCH`es the Google event (self-healing via `POST` if remote returns 404/410).
  - Deleting a synced entry writes a tombstone (`pending_delete`), sends `DELETE` to Google Calendar, and purges the tombstone upon confirmation.
  - **Sync pending** button pushes all queued changes plus unsynced local entries.

### C. Standalone System Clock (Isolated from Worklog Entries)
> Timers and alarms are never written to `time_entries` and are never pushed to Google Calendar.

- **Countdown Timers:** quick presets (`5m`, `10m`, `15m`, `30m`), custom `hh:mm:ss`, optional label, multiple simultaneous timers, desktop notification + WAV chime.
- **Alarms (Desktop Linux):** fixed `HH:MM` schedule, optional label, one-shot or weekday recurrence (`Sun–Sat`), looping WAV alert until **Dismiss** or **Snooze**.

### D. Calendar, History, Daily Goals, Summary & Phone Focus Mode
- **Unified Focus & Calendar Workspace:**
  - **Calendar view:** weekly (Mon–Sun) and single-day hourly grids with project-colored blocks, day/week totals, zoom controls, current-time indicator, live running block, and drag-to-create slots.
  - **List view:** entries grouped by day with daily totals, pomodoro counts, search, tag/project filters, and date ranges (`Today`, `7d`, `30d`, `All`).
  - **Wide-screen context panel (`>= 1280px`):** displays **Daily Goals**, **This Week** breakdown, **Quick Timers**, and **Alarms** alongside the calendar without switching screens.
- **Phone Mode & Android Fullscreen Focus Mode (`< 720px` / Android APK):**
  - Compact header, bottom tab bar, single-day calendar, and slide-over Projects & Tags drawer.
  - **Fullscreen Focus Mode** (strictly in Phone Mode / Android APK): distraction-free full-viewport screen displaying either **Pomodoro countdown** or **Stopwatch count-up**, editable description/project, and thumb-friendly Start/Pause/Skip/Stop controls. On Android, activates native `SetKeepAwake(true)` and hides the system status bar (`SetStatusBar(hidden: true)`).
- **Daily Goals & Summary:** global or per-project daily goals (minutes or pomodoros) with live progress; Today/Week/Month stats by day, project, and tag.

### E. Desktop & Mobile Experience & Localization
- **Light-only Todoist-inspired aesthetic:** `#FFFFFF` canvas, `#FCFAF8` sidebar, `#E6E6E6` dividers, `#202020` / `#666666` typography with `tabular-nums`, `#DC4C3E` accent, `#299F4A` completion/break green.
- **Localization:** **English (`en`)** default across UI, notifications, and tray menu, with live **Portuguese (`pt-BR`)** switching in **Settings**.
- **Desktop Linux (`!android`):** Wails v3 native System Tray, close-to-tray, D-Bus notifications, backend WAV playback (`pw-play`/`paplay`/`aplay`), Wayland `ext-idle-notify-v1` + D-Bus idle fallback.
- **Android (`android`):** native Android notifications, haptics, foreground service while tracking, `OpenURL` for Google OAuth, immersive fullscreen + keep-awake in Focus Mode.

---

## 2. Technical Architecture

- **Backend & Runtime:** **Go 1.26+** + **Wails v3.2** (**GTK4 + WebKitGTK 6.0** on Linux; **Android WebView + JNI `libwails.so`** on Android).
- **Frontend:** **React 19 + TypeScript + Vite 8 + Tailwind CSS v4**.
- **Local Persistence:** Pure-Go **SQLite** (`modernc.org/sqlite`, WAL mode, foreign keys enabled) at `$XDG_DATA_HOME/worklog/worklog.db` (Linux) or `activity.getFilesDir()/.local/share/worklog/worklog.db` (Android).

```text
worklog/
├── main.go                    # Cross-platform Wails v3 bootstrap
├── platform_desktop.go        # //go:build !android — Linux tray, D-Bus, Wayland idle, WAV audio
├── platform_android.go        # //go:build android  — Android fullscreen, keep-awake, notify, haptics, FGS
├── Taskfile.yml               # Wails v3 Linux & Android tasks
├── scripts/
│   ├── package-appimage.sh    # Linux production build + AppImage packaging + usrmerge fix
│   └── gen_assets.go          # Generates desktop, tray, Android mipmap PNG icons & embedded WAVs
├── build/
│   ├── config.yml             # Project metadata
│   ├── linux/                 # AppImage config, desktop entry, nfpm metadata
│   └── android/               # Wails v3 Android Gradle project (dev.calvet.worklog)
├── .github/workflows/
│   ├── ci-unit-tests.yml      # Go & frontend unit tests (production branch)
│   ├── ci-linux-integrations.yml # D-Bus, Wayland, audio, GTK4 build check
│   ├── ci-appimage.yml        # Linux AppImage build, verification & artifact upload
│   └── ci-android.yml         # Android arm64 APK build, verification & artifact upload
├── internal/
│   ├── assets/                # Embedded tray PNG and synthesized WAV cues
│   ├── domain/                # Pure data models, constants, and settings normalization
│   ├── storage/               # SQLite migrations, CRUD repositories, sync queue queries, stats & goals
│   ├── engine/                # TrackerEngine (Stopwatch/Pomodoro/Idle) & ClockEngine (Timers/Alarms)
│   ├── gcal/                  # Pure-stdlib Google OAuth 2.0 PKCE + Calendar v3 push syncer
│   ├── desktop/               # //go:build !android — Wayland idle, D-Bus notify/idle, Linux audio player
│   └── services/              # Wails v3 bound service facades (8 services)
└── frontend/
    ├── bindings/              # Generated Wails v3 TypeScript bindings
    └── src/
        ├── api/               # Thin typed wrapper over Wails bindings & events
        ├── i18n/              # Typed English (en) & Portuguese (pt-BR) dictionaries + provider
        ├── components/        # Sidebar, MobileNav, TrackerBar, FocusModeOverlay, AlertBanners, EntryRow, Modal
        ├── features/          # workspace/, calendar/, clock/, stats/, settings/, modals/
        ├── hooks/             # useViewport (mobile / compact / wide breakpoints)
        └── lib/               # Locale-aware formatting helpers
```
