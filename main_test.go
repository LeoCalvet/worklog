package main

import (
	"testing"

	"github.com/LeoCalvet/worklog/internal/domain"
)

func TestFormatTrayLabel(t *testing.T) {
	if got := formatTrayLabel(domain.TrackerState{Active: false}, domain.LangEN); got != "Worklog — Idle" {
		t.Fatalf("unexpected idle tray label (en): %q", got)
	}
	if got := formatTrayLabel(domain.TrackerState{Active: false}, domain.LangPTBR); got != "Worklog — Parado" {
		t.Fatalf("unexpected idle tray label (pt-BR): %q", got)
	}

	gotPomo := formatTrayLabel(domain.TrackerState{
		Active:           true,
		Mode:             domain.ModePomodoro,
		Phase:            domain.PhaseFocus,
		RemainingSeconds: 125,
		Description:      "Study Go",
	}, domain.LangEN)
	if gotPomo != "Pomodoro • 02:05 — Study Go" {
		t.Fatalf("unexpected pomodoro tray label: %q", gotPomo)
	}

	gotBreakEN := formatTrayLabel(domain.TrackerState{
		Active:           true,
		Paused:           true,
		Mode:             domain.ModePomodoro,
		Phase:            domain.PhaseShortBreak,
		RemainingSeconds: 300,
	}, domain.LangEN)
	if gotBreakEN != "Short break (paused) • 05:00" {
		t.Fatalf("unexpected break tray label (en): %q", gotBreakEN)
	}

	gotBreakPT := formatTrayLabel(domain.TrackerState{
		Active:           true,
		Paused:           true,
		Mode:             domain.ModePomodoro,
		Phase:            domain.PhaseShortBreak,
		RemainingSeconds: 300,
	}, domain.LangPTBR)
	if gotBreakPT != "Pausa curta (pausado) • 05:00" {
		t.Fatalf("unexpected break tray label (pt-BR): %q", gotBreakPT)
	}

	gotSw := formatTrayLabel(domain.TrackerState{
		Active:         true,
		Mode:           domain.ModeStopwatch,
		ElapsedSeconds: 3665,
		Description:    "Very long activity description that should be truncated cleanly",
	}, domain.LangEN)
	if len([]rune(gotSw)) > 55 {
		t.Fatalf("expected truncated tray label, got %q", gotSw)
	}
}
