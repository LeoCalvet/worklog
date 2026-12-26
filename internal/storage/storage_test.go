package storage

import (
	"path/filepath"
	"testing"
	"time"

	"github.com/LeoCalvet/worklog/internal/domain"
)

func openTestStore(t *testing.T) *Store {
	t.Helper()
	dbPath := filepath.Join(t.TempDir(), "test.db")
	store, err := Open(dbPath)
	if err != nil {
		t.Fatalf("open test store: %v", err)
	}
	t.Cleanup(func() { _ = store.Close() })
	return store
}

func TestOpenSeedsOnceAndPersists(t *testing.T) {
	dbPath := filepath.Join(t.TempDir(), "persist.db")
	s1, err := Open(dbPath)
	if err != nil {
		t.Fatalf("first open: %v", err)
	}
	projects1, err := s1.ListProjects(true)
	if err != nil {
		t.Fatalf("list projects: %v", err)
	}
	if len(projects1) != 3 {
		t.Fatalf("expected 3 seeded projects, got %d", len(projects1))
	}
	_ = s1.Close()

	// Reopen must not duplicate seed data
	s2, err := Open(dbPath)
	if err != nil {
		t.Fatalf("second open: %v", err)
	}
	defer s2.Close()
	projects2, err := s2.ListProjects(true)
	if err != nil {
		t.Fatalf("list projects second open: %v", err)
	}
	if len(projects2) != 3 {
		t.Fatalf("expected still 3 projects after reopen, got %d", len(projects2))
	}
}

func TestProjectsAndTagsCRUD(t *testing.T) {
	s := openTestStore(t)

	proj, err := s.CreateProject("University", "#884dff")
	if err != nil {
		t.Fatalf("create project: %v", err)
	}
	if proj.Color != "#884DFF" {
		t.Fatalf("expected normalized uppercase hex color, got %s", proj.Color)
	}

	updated, err := s.UpdateProject(proj.ID, "Postgrad", "#246FE0", true)
	if err != nil {
		t.Fatalf("update project: %v", err)
	}
	if !updated.Archived || updated.Name != "Postgrad" {
		t.Fatalf("unexpected updated project: %+v", updated)
	}

	activeOnly, err := s.ListProjects(false)
	if err != nil {
		t.Fatalf("list active projects: %v", err)
	}
	for _, p := range activeOnly {
		if p.ID == proj.ID {
			t.Fatalf("archived project should not appear when includeArchived=false")
		}
	}

	if err := s.DeleteProject(proj.ID); err != nil {
		t.Fatalf("delete project: %v", err)
	}

	tag, err := s.CreateTag("#golang", "#158FAD")
	if err != nil {
		t.Fatalf("create tag: %v", err)
	}
	if tag.Name != "golang" {
		t.Fatalf("expected leading # trimmed, got %q", tag.Name)
	}
	if err := s.DeleteTag(tag.ID); err != nil {
		t.Fatalf("delete tag: %v", err)
	}
}

func TestEntriesCRUDFilteringAndSyncFlags(t *testing.T) {
	s := openTestStore(t)
	projects, _ := s.ListProjects(false)
	tags, _ := s.ListTags()
	projID := projects[0].ID
	tagID := tags[0].ID

	base := time.Date(2026, 12, 26, 9, 0, 0, 0, time.Local)
	created, err := s.CreateEntry(domain.TimeEntry{
		Description:   "Read chapter 4",
		ProjectID:     &projID,
		Mode:          domain.ModePomodoro,
		StartedAt:     domain.FormatTime(base),
		EndedAt:       domain.FormatTime(base.Add(25 * time.Minute)),
		PomodoroCount: 1,
	}, []int64{tagID})
	if err != nil {
		t.Fatalf("create entry: %v", err)
	}
	if created.DurationSeconds != 1500 || len(created.Tags) != 1 || created.ProjectName == "" {
		t.Fatalf("unexpected created entry: %+v", created)
	}

	// Filter by search + tag + project + date
	list, err := s.ListEntries(domain.EntryFilter{
		FromDate:  "2026-12-26",
		ToDate:    "2026-12-26",
		ProjectID: &projID,
		TagID:     &tagID,
		Search:    "chapter",
	})
	if err != nil || len(list) != 1 {
		t.Fatalf("expected 1 filtered entry, got %d (err=%v)", len(list), err)
	}

	// Simulate future synced Google event and verify update/delete set sync flags
	_, err = s.db.Exec(`UPDATE time_entries SET google_event_id = 'evt_123', sync_status = ? WHERE id = ?`, domain.SyncStatusSynced, created.ID)
	if err != nil {
		t.Fatalf("seed google_event_id: %v", err)
	}

	updated, err := s.UpdateEntry(domain.UpdateEntryInput{
		ID:            created.ID,
		Description:   "Read chapters 4 and 5",
		ProjectID:     &projID,
		StartedAt:     domain.FormatTime(base),
		EndedAt:       domain.FormatTime(base.Add(50 * time.Minute)),
		PomodoroCount: 2,
		TagIDs:        []int64{tagID},
	})
	if err != nil {
		t.Fatalf("update entry: %v", err)
	}
	if updated.DurationSeconds != 3000 || updated.SyncStatus != domain.SyncStatusPendingUpdate {
		t.Fatalf("expected duration 3000 and pending_update, got %+v", updated)
	}

	if err := s.DeleteEntry(created.ID); err != nil {
		t.Fatalf("delete synced entry: %v", err)
	}
	got, err := s.GetEntry(created.ID)
	if err != nil || got != nil {
		t.Fatalf("expected tombstoned entry hidden from GetEntry, got %+v err=%v", got, err)
	}
	// Verify tombstone exists in DB for future sync
	var syncStatus string
	if err := s.db.QueryRow(`SELECT sync_status FROM time_entries WHERE id = ?`, created.ID).Scan(&syncStatus); err != nil {
		t.Fatalf("expected tombstone row for synced entry: %v", err)
	}
	if syncStatus != domain.SyncStatusPendingDelete {
		t.Fatalf("expected pending_delete, got %s", syncStatus)
	}
}

func TestGoalsAndStatsSummary(t *testing.T) {
	s := openTestStore(t)
	projects, _ := s.ListProjects(false)
	tags, _ := s.ListTags()
	p1 := projects[0].ID
	p2 := projects[1].ID

	// Add project-specific pomodoro goal
	_, err := s.UpsertGoal(0, &p1, domain.GoalTypePomodoros, 2, true)
	if err != nil {
		t.Fatalf("upsert goal: %v", err)
	}

	day := time.Date(2026, 12, 26, 10, 0, 0, 0, time.Local)
	_, err = s.CreateEntry(domain.TimeEntry{
		Description:   "Block 1",
		ProjectID:     &p1,
		Mode:          domain.ModePomodoro,
		StartedAt:     domain.FormatTime(day),
		EndedAt:       domain.FormatTime(day.Add(50 * time.Minute)),
		PomodoroCount: 2,
	}, []int64{tags[0].ID})
	if err != nil {
		t.Fatalf("create entry 1: %v", err)
	}
	_, err = s.CreateEntry(domain.TimeEntry{
		Description: "Block 2",
		ProjectID:   &p2,
		Mode:        domain.ModeStopwatch,
		StartedAt:   domain.FormatTime(day.Add(2 * time.Hour)),
		EndedAt:     domain.FormatTime(day.Add(3 * time.Hour)),
	}, nil)
	if err != nil {
		t.Fatalf("create entry 2: %v", err)
	}

	// Include 15 minutes of active running time in global goal progress
	progress, err := s.GetDailyGoalProgress(day, 15*60, &p1)
	if err != nil {
		t.Fatalf("get daily goal progress: %v", err)
	}
	if len(progress) != 2 {
		t.Fatalf("expected 2 active goals (1 seeded global + 1 project), got %d", len(progress))
	}
	// Seeded global goal is 120m: 50 + 60 + 15 active = 125m -> completed!
	if !progress[0].Completed || progress[0].CurrentValue != 125 {
		t.Fatalf("expected global goal completed at 125m, got %+v", progress[0])
	}
	// Project pomodoro goal is 2 -> completed!
	if !progress[1].Completed || progress[1].CurrentValue != 2 {
		t.Fatalf("expected project goal completed at 2 pomodoros, got %+v", progress[1])
	}

	stats, err := s.GetStatsSummary("week", day)
	if err != nil {
		t.Fatalf("get week stats: %v", err)
	}
	if stats.TotalSeconds != (50+60)*60 || stats.TotalPomodoros != 2 || len(stats.ByDay) != 7 {
		t.Fatalf("unexpected week stats: %+v", stats)
	}
	if len(stats.ByProject) != 2 || len(stats.ByTag) != 1 {
		t.Fatalf("expected 2 projects and 1 tag in stats, got %+v", stats)
	}
}

func TestSettingsNormalization(t *testing.T) {
	s := openTestStore(t)
	bad := domain.Settings{
		PomodoroFocusMinutes:          -5,
		PomodoroShortBreakMinutes:     0,
		PomodoroLongBreakMinutes:      500,
		PomodoroCyclesBeforeLongBreak: 0,
		PomodoroCalendarMode:          "invalid",
		MinEntryDurationSeconds:       -10,
		IdleThresholdMinutes:          0,
	}
	if err := s.SaveSettings(bad); err != nil {
		t.Fatalf("save settings: %v", err)
	}
	got, err := s.GetSettings()
	if err != nil {
		t.Fatalf("get settings: %v", err)
	}
	def := domain.DefaultSettings()
	if got.PomodoroFocusMinutes != def.PomodoroFocusMinutes ||
		got.PomodoroCalendarMode != def.PomodoroCalendarMode ||
		got.IdleThresholdMinutes != def.IdleThresholdMinutes {
		t.Fatalf("expected normalized defaults, got %+v", got)
	}
}
