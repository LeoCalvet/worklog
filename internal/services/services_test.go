package services

import (
	"path/filepath"
	"testing"
	"time"

	"github.com/LeoCalvet/worklog/internal/domain"
	"github.com/LeoCalvet/worklog/internal/engine"
	"github.com/LeoCalvet/worklog/internal/storage"
)

func TestServicesEndToEndFlow(t *testing.T) {
	store, err := storage.Open(filepath.Join(t.TempDir(), "svc.db"))
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	defer store.Close()

	trackerEng := engine.NewTrackerEngine(store, engine.NopNotifier{}, engine.NopAudioPlayer{}, engine.NopEventSink{})
	clockEng, err := engine.NewClockEngine(store, engine.NopNotifier{}, engine.NopAudioPlayer{}, engine.NopEventSink{})
	if err != nil {
		t.Fatalf("new clock engine: %v", err)
	}

	var updatedCfg domain.Settings
	trackerSvc := NewTrackerService(trackerEng, store)
	entrySvc := NewEntryService(store)
	projectSvc := NewProjectService(store)
	goalSvc := NewGoalService(store, trackerEng)
	clockSvc := NewClockService(clockEng, store, engine.NopAudioPlayer{})
	statsSvc := NewStatsService(store)
	settingsSvc := NewSettingsService(store, func(cfg domain.Settings) {
		updatedCfg = cfg
	})

	// 1. Create manual entry and continue it with 1 click
	projects, _ := projectSvc.ListProjects(false)
	tags, _ := projectSvc.ListTags()
	pid := projects[0].ID

	now := time.Now()
	manual, err := entrySvc.CreateManual(domain.ManualEntryInput{
		Description:   "Review algorithms",
		ProjectID:     &pid,
		Mode:          domain.ModePomodoro,
		StartedAt:     domain.FormatTime(now.Add(-30 * time.Minute)),
		EndedAt:       domain.FormatTime(now.Add(-5 * time.Minute)),
		PomodoroCount: 1,
		TagIDs:        []int64{tags[0].ID},
	})
	if err != nil {
		t.Fatalf("create manual entry: %v", err)
	}

	st, err := trackerSvc.ContinueEntry(manual.ID)
	if err != nil {
		t.Fatalf("continue entry: %v", err)
	}
	if !st.Active || st.Description != "Review algorithms" || st.Mode != domain.ModePomodoro || len(st.TagIDs) != 1 {
		t.Fatalf("unexpected continued tracker state: %+v", st)
	}
	trackerSvc.Discard()

	// 2. Goals & Stats reflect created entry
	progress, err := goalSvc.GetTodayProgress()
	if err != nil || len(progress) == 0 || progress[0].CurrentValue < 25 {
		t.Fatalf("expected goal progress >= 25m, got %+v err=%v", progress, err)
	}
	summary, err := statsSvc.GetSummary("today")
	if err != nil || summary.TotalSeconds != 25*60 || summary.TotalPomodoros != 1 {
		t.Fatalf("unexpected stats summary: %+v err=%v", summary, err)
	}

	// 3. Settings update triggers callback with normalized idle threshold and language
	cfg, _ := settingsSvc.Get()
	cfg.IdleThresholdMinutes = 12
	cfg.Language = domain.LangPTBR
	if _, err := settingsSvc.Save(cfg); err != nil {
		t.Fatalf("save settings: %v", err)
	}
	if updatedCfg.IdleThresholdMinutes != 12 || updatedCfg.Language != domain.LangPTBR {
		t.Fatalf("unexpected settings callback payload: %+v", updatedCfg)
	}

	// 4. Standalone clock service works independently
	tm, err := clockSvc.CreateTimer("Tea", 180, false)
	if err != nil || tm.DurationSeconds != 180 {
		t.Fatalf("create standalone timer failed: %+v err=%v", tm, err)
	}
}
