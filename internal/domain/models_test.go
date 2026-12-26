package domain

import "testing"

func TestDefaultSettings(t *testing.T) {
	cfg := DefaultSettings()
	if cfg.Language != LangEN {
		t.Fatalf("expected default language %q, got %q", LangEN, cfg.Language)
	}
	if cfg.PomodoroFocusMinutes != 25 || cfg.PomodoroShortBreakMinutes != 5 || cfg.PomodoroLongBreakMinutes != 15 {
		t.Fatalf("unexpected default pomodoro timings: %+v", cfg)
	}
	if cfg.PomodoroCalendarMode != "per_cycle" {
		t.Fatalf("expected default calendar mode per_cycle, got %q", cfg.PomodoroCalendarMode)
	}
	if !cfg.IdleDetectionEnabled || cfg.IdleThresholdMinutes != 5 {
		t.Fatalf("unexpected default idle config: %+v", cfg)
	}
}

func TestSettingsNormalize(t *testing.T) {
	cfg := Settings{
		Language:                      "fr-FR",
		PomodoroFocusMinutes:          0,
		PomodoroShortBreakMinutes:     999,
		PomodoroLongBreakMinutes:      -5,
		PomodoroCyclesBeforeLongBreak: 0,
		PomodoroCalendarMode:          "invalid",
		MinEntryDurationSeconds:       -10,
		IdleThresholdMinutes:          0,
	}
	cfg = cfg.Normalize()

	if cfg.Language != LangEN {
		t.Fatalf("expected invalid language to normalize to %q, got %q", LangEN, cfg.Language)
	}
	if cfg.PomodoroFocusMinutes != 25 {
		t.Fatalf("expected focus clamped to default 25, got %d", cfg.PomodoroFocusMinutes)
	}
	if cfg.PomodoroShortBreakMinutes != 5 {
		t.Fatalf("expected out-of-range short break reset to 5, got %d", cfg.PomodoroShortBreakMinutes)
	}
	if cfg.PomodoroLongBreakMinutes != 15 {
		t.Fatalf("expected negative long break reset to 15, got %d", cfg.PomodoroLongBreakMinutes)
	}
	if cfg.PomodoroCyclesBeforeLongBreak != 4 {
		t.Fatalf("expected zero cycles reset to 4, got %d", cfg.PomodoroCyclesBeforeLongBreak)
	}
	if cfg.PomodoroCalendarMode != "per_cycle" {
		t.Fatalf("expected invalid calendar mode reset to per_cycle, got %q", cfg.PomodoroCalendarMode)
	}
	if cfg.MinEntryDurationSeconds != 60 {
		t.Fatalf("expected negative min entry duration reset to default 60, got %d", cfg.MinEntryDurationSeconds)
	}
	if cfg.IdleThresholdMinutes != 5 {
		t.Fatalf("expected invalid idle threshold reset to 5, got %d", cfg.IdleThresholdMinutes)
	}

	// Valid pt-BR and consolidated mode should be preserved
	ptCfg := DefaultSettings()
	ptCfg.Language = LangPTBR
	ptCfg.PomodoroCalendarMode = "consolidated"
	ptCfg = ptCfg.Normalize()
	if ptCfg.Language != LangPTBR {
		t.Fatalf("expected %q preserved, got %q", LangPTBR, ptCfg.Language)
	}
	if ptCfg.PomodoroCalendarMode != "consolidated" {
		t.Fatalf("expected consolidated mode preserved, got %q", ptCfg.PomodoroCalendarMode)
	}
}
