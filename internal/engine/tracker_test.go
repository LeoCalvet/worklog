package engine

import (
	"path/filepath"
	"sync"
	"testing"
	"time"

	"github.com/LeoCalvet/worklog/internal/domain"
	"github.com/LeoCalvet/worklog/internal/storage"
)

type spyNotifier struct {
	mu    sync.Mutex
	calls [][2]string
}

func (n *spyNotifier) Notify(title, body string) {
	n.mu.Lock()
	defer n.mu.Unlock()
	n.calls = append(n.calls, [2]string{title, body})
}

func (n *spyNotifier) count() int {
	n.mu.Lock()
	defer n.mu.Unlock()
	return len(n.calls)
}

type spyAudio struct {
	mu          sync.Mutex
	playedOnce  []string
	activeLoops map[string]string
}

func newSpyAudio() *spyAudio {
	return &spyAudio{activeLoops: make(map[string]string)}
}

func (a *spyAudio) PlayOnce(cue string) {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.playedOnce = append(a.playedOnce, cue)
}

func (a *spyAudio) StartLoop(key, cue string) {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.activeLoops[key] = cue
}

func (a *spyAudio) StopLoop(key string) {
	a.mu.Lock()
	defer a.mu.Unlock()
	delete(a.activeLoops, key)
}

func (a *spyAudio) StopAll() {
	a.mu.Lock()
	defer a.mu.Unlock()
	clear(a.activeLoops)
}

func newTestStore(t *testing.T) *storage.Store {
	t.Helper()
	store, err := storage.Open(filepath.Join(t.TempDir(), "engine.db"))
	if err != nil {
		t.Fatalf("open test store: %v", err)
	}
	t.Cleanup(func() { _ = store.Close() })
	return store
}

func TestStopwatchPauseResumeAndMinDuration(t *testing.T) {
	store := newTestStore(t)
	now := time.Date(2026, 12, 26, 10, 0, 0, 0, time.Local)
	eng := NewTrackerEngine(store, &spyNotifier{}, newSpyAudio(), NopEventSink{})
	eng.SetClock(func() time.Time { return now })

	projects, _ := store.ListProjects(false)
	pid := projects[0].ID

	// Short run below minimum (60s) should not save
	if _, err := eng.Start(domain.StartTrackerInput{
		Mode:        domain.ModeStopwatch,
		Description: "Quick test",
		ProjectID:   &pid,
	}); err != nil {
		t.Fatalf("start: %v", err)
	}
	now = now.Add(20 * time.Second)
	saved, _, err := eng.Stop()
	if err != nil {
		t.Fatalf("stop: %v", err)
	}
	if saved != nil {
		t.Fatalf("expected nil saved entry below min duration, got %+v", saved)
	}

	// Normal run with pause and live metadata update
	if _, err := eng.Start(domain.StartTrackerInput{
		Mode:        domain.ModeStopwatch,
		Description: "Initial",
	}); err != nil {
		t.Fatalf("start 2: %v", err)
	}
	now = now.Add(90 * time.Second)
	eng.Pause()
	now = now.Add(5 * time.Minute) // paused time must not count
	eng.Resume()
	eng.UpdateActive("Implement SQLite", &pid, []int64{1})
	now = now.Add(30 * time.Second)

	saved, st, err := eng.Stop()
	if err != nil {
		t.Fatalf("stop 2: %v", err)
	}
	if st.Active {
		t.Fatalf("expected inactive state after stop")
	}
	if saved == nil || saved.DurationSeconds != 120 || saved.Description != "Implement SQLite" || len(saved.Tags) != 1 {
		t.Fatalf("unexpected saved entry: %+v", saved)
	}
}

func TestPomodoroPerCycleAndLongBreak(t *testing.T) {
	store := newTestStore(t)
	cfg := domain.DefaultSettings()
	cfg.PomodoroFocusMinutes = 25
	cfg.PomodoroShortBreakMinutes = 5
	cfg.PomodoroLongBreakMinutes = 15
	cfg.PomodoroCyclesBeforeLongBreak = 2
	cfg.PomodoroAutoStartBreak = false
	cfg.PomodoroAutoStartFocus = false
	cfg.PomodoroCalendarMode = domain.PomodoroCalendarPerCycle
	if err := store.SaveSettings(cfg); err != nil {
		t.Fatalf("save settings: %v", err)
	}

	now := time.Date(2026, 12, 26, 14, 0, 0, 0, time.Local)
	notifier := &spyNotifier{}
	audio := newSpyAudio()
	eng := NewTrackerEngine(store, notifier, audio, NopEventSink{})
	eng.SetClock(func() time.Time { return now })

	if _, err := eng.Start(domain.StartTrackerInput{
		Mode:        domain.ModePomodoro,
		Description: "Study Go",
	}); err != nil {
		t.Fatalf("start pomodoro: %v", err)
	}

	// Complete focus cycle 1
	now = now.Add(25 * time.Minute)
	eng.Step(now)
	st := eng.State()
	if st.Phase != domain.PhaseShortBreak || !st.Paused || st.CompletedPomodoros != 1 {
		t.Fatalf("expected paused short_break after cycle 1, got %+v", st)
	}
	if notifier.count() != 1 || len(audio.playedOnce) != 1 || audio.playedOnce[0] != "pomodoro" {
		t.Fatalf("expected notification and pomodoro sound after cycle 1")
	}

	// Start and complete short break
	eng.Resume()
	now = now.Add(5 * time.Minute)
	eng.Step(now)
	st = eng.State()
	if st.Phase != domain.PhaseFocus || st.CycleInSet != 2 || !st.Paused {
		t.Fatalf("expected paused focus cycle 2 after break, got %+v", st)
	}

	// Start and complete focus cycle 2 -> must enter long break
	eng.Resume()
	now = now.Add(25 * time.Minute)
	eng.Step(now)
	st = eng.State()
	if st.Phase != domain.PhaseLongBreak || st.CompletedPomodoros != 2 {
		t.Fatalf("expected long_break after cycle 2, got %+v", st)
	}

	// Per-cycle mode should have created 2 separate entries in SQLite
	entries, err := store.ListEntries(domain.EntryFilter{})
	if err != nil {
		t.Fatalf("list entries: %v", err)
	}
	if len(entries) != 2 {
		t.Fatalf("expected 2 per-cycle entries, got %d", len(entries))
	}
	if entries[0].PomodoroCount != 1 || entries[1].PomodoroCount != 1 {
		t.Fatalf("expected pomodoro_count=1 on each entry, got %+v", entries)
	}
}

func TestPomodoroConsolidatedMode(t *testing.T) {
	store := newTestStore(t)
	cfg := domain.DefaultSettings()
	cfg.PomodoroFocusMinutes = 25
	cfg.PomodoroShortBreakMinutes = 5
	cfg.PomodoroAutoStartBreak = true
	cfg.PomodoroAutoStartFocus = true
	cfg.PomodoroCalendarMode = domain.PomodoroCalendarConsolidated
	if err := store.SaveSettings(cfg); err != nil {
		t.Fatalf("save settings: %v", err)
	}

	now := time.Date(2026, 12, 26, 15, 0, 0, 0, time.Local)
	eng := NewTrackerEngine(store, &spyNotifier{}, newSpyAudio(), NopEventSink{})
	eng.SetClock(func() time.Time { return now })

	_, err := eng.Start(domain.StartTrackerInput{
		Mode:        domain.ModePomodoro,
		Description: "Consolidated session",
	})
	if err != nil {
		t.Fatalf("start: %v", err)
	}

	// Cycle 1 focus (25m)
	now = now.Add(25 * time.Minute)
	eng.Step(now)
	// Auto-started break (5m)
	now = now.Add(5 * time.Minute)
	eng.Step(now)
	// Auto-started cycle 2 focus (25m)
	now = now.Add(25 * time.Minute)
	eng.Step(now)

	entries, err := store.ListEntries(domain.EntryFilter{})
	if err != nil {
		t.Fatalf("list entries: %v", err)
	}
	if len(entries) != 1 {
		t.Fatalf("expected 1 consolidated entry, got %d", len(entries))
	}
	if entries[0].PomodoroCount != 2 || entries[0].DurationSeconds != 50*60 {
		t.Fatalf("expected 2 pomodoros and 3000s focused duration, got %+v", entries[0])
	}
}

func TestIdleDetectionAndResolution(t *testing.T) {
	store := newTestStore(t)
	now := time.Date(2026, 12, 26, 11, 0, 0, 0, time.Local)
	eng := NewTrackerEngine(store, &spyNotifier{}, newSpyAudio(), NopEventSink{})
	eng.SetClock(func() time.Time { return now })

	_, err := eng.Start(domain.StartTrackerInput{
		Mode:        domain.ModeStopwatch,
		Description: "Refactor backend",
	})
	if err != nil {
		t.Fatalf("start: %v", err)
	}

	// Work 10 min, then idle 8 min
	idleStart := now.Add(10 * time.Minute)
	now = now.Add(18 * time.Minute)

	reported := eng.ReportIdle(idleStart, now, "inactivity")
	if !reported {
		t.Fatalf("expected idle prompt to be reported")
	}
	if eng.State().PendingIdle == nil || eng.State().PendingIdle.IdleSeconds != 8*60 {
		t.Fatalf("unexpected pending idle: %+v", eng.State().PendingIdle)
	}

	// Resolve with discard_and_continue -> elapsed should drop to 10 min
	_, st, err := eng.ResolveIdle("discard_and_continue")
	if err != nil {
		t.Fatalf("resolve idle: %v", err)
	}
	if !st.Active || st.PendingIdle != nil || st.ElapsedSeconds != 10*60 {
		t.Fatalf("expected active session with 600s elapsed, got %+v", st)
	}

	// Report another idle period of 6 min and resolve with discard_and_stop
	idleStart2 := now.Add(5 * time.Minute)
	now = now.Add(11 * time.Minute)
	if !eng.ReportIdle(idleStart2, now, "screen_lock") {
		t.Fatalf("expected second idle prompt")
	}
	saved, st, err := eng.ResolveIdle("discard_and_stop")
	if err != nil {
		t.Fatalf("resolve discard_and_stop: %v", err)
	}
	if st.Active || saved == nil || saved.DurationSeconds != 15*60 {
		t.Fatalf("expected stopped session saving 900s, got active=%v saved=%+v", st.Active, saved)
	}
}
