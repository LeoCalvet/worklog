package engine

import (
	"testing"
	"time"

	"github.com/LeoCalvet/worklog/internal/domain"
)

func TestCountdownTimersIsolatedFromWorkLog(t *testing.T) {
	store := newTestStore(t)
	notifier := &spyNotifier{}
	audio := newSpyAudio()
	clock, err := NewClockEngine(store, notifier, audio, NopEventSink{})
	if err != nil {
		t.Fatalf("new clock engine: %v", err)
	}

	t1, err := clock.CreateTimer("Coffee", 3, true)
	if err != nil {
		t.Fatalf("create timer 1: %v", err)
	}
	t2, err := clock.CreateTimer("Break", 10, true)
	if err != nil {
		t.Fatalf("create timer 2: %v", err)
	}

	// Pause timer 2 after 1 second
	now := time.Date(2026, 12, 26, 16, 0, 0, 0, time.Local)
	clock.Step(now)
	if _, err := clock.PauseTimer(t2.ID); err != nil {
		t.Fatalf("pause t2: %v", err)
	}

	// Tick 2 more seconds so t1 finishes while t2 stays paused at 9s
	clock.Step(now.Add(1 * time.Second))
	clock.Step(now.Add(2 * time.Second))

	timers := clock.ListTimers()
	var got1, got2 domain.CountdownTimer
	for _, tm := range timers {
		if tm.ID == t1.ID {
			got1 = tm
		}
		if tm.ID == t2.ID {
			got2 = tm
		}
	}
	if got1.Status != domain.TimerStatusFinished || got1.RemainingSeconds != 0 {
		t.Fatalf("expected timer 1 finished, got %+v", got1)
	}
	if got2.Status != domain.TimerStatusPaused || got2.RemainingSeconds != 9 {
		t.Fatalf("expected timer 2 paused at 9s, got %+v", got2)
	}
	if notifier.count() != 1 || len(audio.playedOnce) != 1 || audio.playedOnce[0] != "timer" {
		t.Fatalf("expected timer notification and sound")
	}

	// Standalone timers MUST NEVER create time_entries
	entries, err := store.ListEntries(domain.EntryFilter{})
	if err != nil {
		t.Fatalf("list entries: %v", err)
	}
	if len(entries) != 0 {
		t.Fatalf("expected 0 work log entries from standalone timers, got %d", len(entries))
	}

	// Reset finished timer restores duration
	reset, err := clock.ResetTimer(t1.ID)
	if err != nil {
		t.Fatalf("reset timer: %v", err)
	}
	if reset.Status != domain.TimerStatusIdle || reset.RemainingSeconds != 3 {
		t.Fatalf("unexpected reset timer: %+v", reset)
	}
}

func TestAlarmsOneShotRecurringSnoozeAndDismiss(t *testing.T) {
	store := newTestStore(t)
	notifier := &spyNotifier{}
	audio := newSpyAudio()
	clock, err := NewClockEngine(store, notifier, audio, NopEventSink{})
	if err != nil {
		t.Fatalf("new clock engine: %v", err)
	}

	// 2026-12-26 is Saturday (time.Saturday == 6)
	now := time.Date(2026, 12, 26, 8, 30, 0, 0, time.Local)
	clock.SetClock(func() time.Time { return now })

	oneShot, err := store.SaveAlarm(domain.Alarm{
		Label:         "Drink water",
		Hour:          8,
		Minute:        30,
		WeekdaysMask:  0,
		Enabled:       true,
		SnoozeMinutes: 5,
	})
	if err != nil {
		t.Fatalf("save one-shot alarm: %v", err)
	}

	// Monday-only recurring alarm should NOT trigger on Saturday
	mondayOnly, err := store.SaveAlarm(domain.Alarm{
		Label:        "Daily",
		Hour:         8,
		Minute:       30,
		WeekdaysMask: 1 << uint(time.Monday),
		Enabled:      true,
	})
	if err != nil {
		t.Fatalf("save recurring alarm: %v", err)
	}

	clock.Step(now)
	ringing := clock.ListRingingAlarms()
	if len(ringing) != 1 || ringing[0].AlarmID != oneShot.ID {
		t.Fatalf("expected only oneShot alarm ringing, got %+v", ringing)
	}
	if len(audio.activeLoops) != 1 {
		t.Fatalf("expected active audio loop for ringing alarm")
	}

	// One-shot alarm must auto-disable in DB; Monday alarm stays enabled
	gotOneShot, _ := store.GetAlarm(oneShot.ID)
	gotMonday, _ := store.GetAlarm(mondayOnly.ID)
	if gotOneShot.Enabled {
		t.Fatalf("expected one-shot alarm to be disabled after firing")
	}
	if !gotMonday.Enabled {
		t.Fatalf("expected monday alarm to remain enabled")
	}

	// Snooze for 5 minutes -> audio stops immediately
	clock.SnoozeAlarm(oneShot.ID)
	if len(clock.ListRingingAlarms()) != 0 || len(audio.activeLoops) != 0 {
		t.Fatalf("expected ringing cleared and audio stopped after snooze")
	}

	// Advance 4 minutes -> still snoozed
	now = now.Add(4 * time.Minute)
	clock.Step(now)
	if len(clock.ListRingingAlarms()) != 0 {
		t.Fatalf("alarm should not ring before snooze duration")
	}

	// Advance 1 more minute -> triggers snoozed alarm
	now = now.Add(1 * time.Minute)
	clock.Step(now)
	ringing = clock.ListRingingAlarms()
	if len(ringing) != 1 || !ringing[0].IsSnoozed {
		t.Fatalf("expected snoozed alarm to fire, got %+v", ringing)
	}

	// Dismiss stops sound and clears state
	clock.DismissAlarm(oneShot.ID)
	if len(clock.ListRingingAlarms()) != 0 || len(audio.activeLoops) != 0 {
		t.Fatalf("expected clean dismiss")
	}
}
