package storage

import (
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/LeoCalvet/worklog/internal/domain"
)

// --- Alarms ---

func (s *Store) ListAlarms() ([]domain.Alarm, error) {
	rows, err := s.db.Query(`
		SELECT id, label, hour, minute, weekdays_mask, enabled, snooze_minutes, sound, created_at, updated_at
		FROM alarms
		ORDER BY hour ASC, minute ASC, id ASC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	alarms := make([]domain.Alarm, 0)
	for rows.Next() {
		var a domain.Alarm
		var enabled int
		if err := rows.Scan(
			&a.ID, &a.Label, &a.Hour, &a.Minute, &a.WeekdaysMask,
			&enabled, &a.SnoozeMinutes, &a.Sound, &a.CreatedAt, &a.UpdatedAt,
		); err != nil {
			return nil, err
		}
		a.Enabled = enabled != 0
		alarms = append(alarms, a)
	}
	return alarms, rows.Err()
}

func (s *Store) GetAlarm(id int64) (*domain.Alarm, error) {
	var a domain.Alarm
	var enabled int
	err := s.db.QueryRow(`
		SELECT id, label, hour, minute, weekdays_mask, enabled, snooze_minutes, sound, created_at, updated_at
		FROM alarms WHERE id = ?
	`, id).Scan(
		&a.ID, &a.Label, &a.Hour, &a.Minute, &a.WeekdaysMask,
		&enabled, &a.SnoozeMinutes, &a.Sound, &a.CreatedAt, &a.UpdatedAt,
	)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	a.Enabled = enabled != 0
	return &a, nil
}

func (s *Store) SaveAlarm(alarm domain.Alarm) (domain.Alarm, error) {
	if alarm.Hour < 0 || alarm.Hour > 23 {
		return domain.Alarm{}, fmt.Errorf("invalid hour: %d", alarm.Hour)
	}
	if alarm.Minute < 0 || alarm.Minute > 59 {
		return domain.Alarm{}, fmt.Errorf("invalid minute: %d", alarm.Minute)
	}
	if alarm.SnoozeMinutes < 1 || alarm.SnoozeMinutes > 60 {
		alarm.SnoozeMinutes = 5
	}
	if alarm.Sound == "" {
		alarm.Sound = "alarm"
	}
	alarm.Label = strings.TrimSpace(alarm.Label)
	alarm.WeekdaysMask = alarm.WeekdaysMask & 0x7F

	now := domain.FormatTime(time.Now())
	enabledInt := 0
	if alarm.Enabled {
		enabledInt = 1
	}

	if alarm.ID > 0 {
		_, err := s.db.Exec(`
			UPDATE alarms
			SET label = ?, hour = ?, minute = ?, weekdays_mask = ?,
			    enabled = ?, snooze_minutes = ?, sound = ?, updated_at = ?
			WHERE id = ?
		`, alarm.Label, alarm.Hour, alarm.Minute, alarm.WeekdaysMask, enabledInt, alarm.SnoozeMinutes, alarm.Sound, now, alarm.ID)
		if err != nil {
			return domain.Alarm{}, err
		}
	} else {
		res, err := s.db.Exec(`
			INSERT INTO alarms (label, hour, minute, weekdays_mask, enabled, snooze_minutes, sound, created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
		`, alarm.Label, alarm.Hour, alarm.Minute, alarm.WeekdaysMask, enabledInt, alarm.SnoozeMinutes, alarm.Sound, now, now)
		if err != nil {
			return domain.Alarm{}, err
		}
		alarm.ID, err = res.LastInsertId()
		if err != nil {
			return domain.Alarm{}, err
		}
	}

	saved, err := s.GetAlarm(alarm.ID)
	if err != nil {
		return domain.Alarm{}, err
	}
	if saved == nil {
		return domain.Alarm{}, fmt.Errorf("alarm not found")
	}
	return *saved, nil
}

func (s *Store) SetAlarmEnabled(id int64, enabled bool) (domain.Alarm, error) {
	a, err := s.GetAlarm(id)
	if err != nil {
		return domain.Alarm{}, err
	}
	if a == nil {
		return domain.Alarm{}, fmt.Errorf("alarm not found")
	}
	a.Enabled = enabled
	return s.SaveAlarm(*a)
}

func (s *Store) DeleteAlarm(id int64) error {
	_, err := s.db.Exec(`DELETE FROM alarms WHERE id = ?`, id)
	return err
}

// --- Countdown Timers ---

func (s *Store) ListCountdownTimers() ([]domain.CountdownTimer, error) {
	rows, err := s.db.Query(`
		SELECT id, label, duration_seconds, remaining_seconds, status, sound, created_at, updated_at
		FROM countdown_timers
		ORDER BY id DESC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	timers := make([]domain.CountdownTimer, 0)
	for rows.Next() {
		var t domain.CountdownTimer
		if err := rows.Scan(
			&t.ID, &t.Label, &t.DurationSeconds, &t.RemainingSeconds,
			&t.Status, &t.Sound, &t.CreatedAt, &t.UpdatedAt,
		); err != nil {
			return nil, err
		}
		timers = append(timers, t)
	}
	return timers, rows.Err()
}

func (s *Store) CreateCountdownTimer(label string, durationSeconds int) (domain.CountdownTimer, error) {
	if durationSeconds <= 0 {
		return domain.CountdownTimer{}, fmt.Errorf("timer duration must be greater than zero")
	}
	now := domain.FormatTime(time.Now())
	label = strings.TrimSpace(label)

	res, err := s.db.Exec(`
		INSERT INTO countdown_timers (label, duration_seconds, remaining_seconds, status, sound, created_at, updated_at)
		VALUES (?, ?, ?, ?, 'timer', ?, ?)
	`, label, durationSeconds, durationSeconds, domain.TimerStatusIdle, now, now)
	if err != nil {
		return domain.CountdownTimer{}, err
	}
	id, err := res.LastInsertId()
	if err != nil {
		return domain.CountdownTimer{}, err
	}
	return domain.CountdownTimer{
		ID:               id,
		Label:            label,
		DurationSeconds:  durationSeconds,
		RemainingSeconds: durationSeconds,
		Status:           domain.TimerStatusIdle,
		Sound:            "timer",
		CreatedAt:        now,
		UpdatedAt:        now,
	}, nil
}

func (s *Store) UpdateCountdownTimerState(id int64, remainingSeconds int, status string) error {
	now := domain.FormatTime(time.Now())
	_, err := s.db.Exec(`
		UPDATE countdown_timers
		SET remaining_seconds = ?, status = ?, updated_at = ?
		WHERE id = ?
	`, remainingSeconds, status, now, id)
	return err
}

func (s *Store) DeleteCountdownTimer(id int64) error {
	_, err := s.db.Exec(`DELETE FROM countdown_timers WHERE id = ?`, id)
	return err
}
