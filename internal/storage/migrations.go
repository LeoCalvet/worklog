package storage

import (
	"fmt"
	"time"

	"github.com/LeoCalvet/worklog/internal/domain"
)

type migration struct {
	version int
	sql     string
}

var migrations = []migration{
	{
		version: 1,
		sql: `
CREATE TABLE IF NOT EXISTS projects (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	name TEXT NOT NULL UNIQUE,
	color TEXT NOT NULL DEFAULT '#DC4C3E',
	archived INTEGER NOT NULL DEFAULT 0,
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tags (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	name TEXT NOT NULL UNIQUE COLLATE NOCASE,
	color TEXT NOT NULL DEFAULT '#666666',
	created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS time_entries (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	description TEXT NOT NULL DEFAULT '',
	project_id INTEGER NULL REFERENCES projects(id) ON DELETE SET NULL,
	mode TEXT NOT NULL DEFAULT 'stopwatch',
	started_at TEXT NOT NULL,
	ended_at TEXT NOT NULL,
	duration_seconds INTEGER NOT NULL DEFAULT 0,
	pomodoro_count INTEGER NOT NULL DEFAULT 0,
	session_group_id TEXT NOT NULL DEFAULT '',
	google_event_id TEXT NOT NULL DEFAULT '',
	sync_status TEXT NOT NULL DEFAULT 'local',
	deleted_at TEXT NOT NULL DEFAULT '',
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_time_entries_started_at ON time_entries(started_at);
CREATE INDEX IF NOT EXISTS idx_time_entries_project_id ON time_entries(project_id);
CREATE INDEX IF NOT EXISTS idx_time_entries_deleted_at ON time_entries(deleted_at);

CREATE TABLE IF NOT EXISTS time_entry_tags (
	entry_id INTEGER NOT NULL REFERENCES time_entries(id) ON DELETE CASCADE,
	tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
	PRIMARY KEY (entry_id, tag_id)
);

CREATE TABLE IF NOT EXISTS goals (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	project_id INTEGER NULL REFERENCES projects(id) ON DELETE CASCADE,
	target_type TEXT NOT NULL,
	target_value INTEGER NOT NULL,
	active INTEGER NOT NULL DEFAULT 1,
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS alarms (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	label TEXT NOT NULL DEFAULT '',
	hour INTEGER NOT NULL,
	minute INTEGER NOT NULL,
	weekdays_mask INTEGER NOT NULL DEFAULT 0,
	enabled INTEGER NOT NULL DEFAULT 1,
	snooze_minutes INTEGER NOT NULL DEFAULT 5,
	sound TEXT NOT NULL DEFAULT 'alarm',
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS countdown_timers (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	label TEXT NOT NULL DEFAULT '',
	duration_seconds INTEGER NOT NULL,
	remaining_seconds INTEGER NOT NULL,
	status TEXT NOT NULL DEFAULT 'idle',
	sound TEXT NOT NULL DEFAULT 'timer',
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
	key TEXT PRIMARY KEY,
	value_json TEXT NOT NULL,
	updated_at TEXT NOT NULL
);
`,
	},
}

func (s *Store) migrate() error {
	if _, err := s.db.Exec(`
		CREATE TABLE IF NOT EXISTS schema_migrations (
			version INTEGER PRIMARY KEY,
			applied_at TEXT NOT NULL
		);
	`); err != nil {
		return err
	}

	for _, m := range migrations {
		var exists int
		err := s.db.QueryRow(`SELECT COUNT(1) FROM schema_migrations WHERE version = ?`, m.version).Scan(&exists)
		if err != nil {
			return err
		}
		if exists > 0 {
			continue
		}

		tx, err := s.db.Begin()
		if err != nil {
			return err
		}
		if _, err := tx.Exec(m.sql); err != nil {
			_ = tx.Rollback()
			return fmt.Errorf("migration v%d: %w", m.version, err)
		}
		if _, err := tx.Exec(
			`INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)`,
			m.version, domain.FormatTime(time.Now()),
		); err != nil {
			_ = tx.Rollback()
			return err
		}
		if err := tx.Commit(); err != nil {
			return err
		}
	}

	return nil
}

func (s *Store) seedDefaults() error {
	var seeded string
	err := s.db.QueryRow(`SELECT value_json FROM settings WHERE key = 'app.initialized'`).Scan(&seeded)
	if err == nil {
		return nil
	}

	now := domain.FormatTime(time.Now())
	defaultProjects := []struct {
		name  string
		color string
	}{
		{"Study", "#246FE0"},
		{"Work", "#DC4C3E"},
		{"Routine", "#299F4A"},
	}

	for _, p := range defaultProjects {
		_, _ = s.db.Exec(
			`INSERT OR IGNORE INTO projects (name, color, archived, created_at, updated_at) VALUES (?, ?, 0, ?, ?)`,
			p.name, p.color, now, now,
		)
	}

	defaultTags := []struct {
		name  string
		color string
	}{
		{"focus", "#DC4C3E"},
		{"reading", "#246FE0"},
		{"review", "#EB8909"},
	}
	for _, t := range defaultTags {
		_, _ = s.db.Exec(
			`INSERT OR IGNORE INTO tags (name, color, created_at) VALUES (?, ?, ?)`,
			t.name, t.color, now,
		)
	}

	// Default daily goal: 120 minutes (2h) global
	var goalCount int
	if err := s.db.QueryRow(`SELECT COUNT(1) FROM goals`).Scan(&goalCount); err == nil && goalCount == 0 {
		_, _ = s.db.Exec(
			`INSERT INTO goals (project_id, target_type, target_value, active, created_at, updated_at) VALUES (NULL, ?, ?, 1, ?, ?)`,
			domain.GoalTypeMinutes, 120, now, now,
		)
	}

	if err := s.SaveSettings(domain.DefaultSettings()); err != nil {
		return err
	}

	_, err = s.db.Exec(
		`INSERT OR REPLACE INTO settings (key, value_json, updated_at) VALUES ('app.initialized', 'true', ?)`,
		now,
	)
	return err
}
