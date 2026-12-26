package storage

import (
	"database/sql"
	"encoding/json"
	"errors"
	"time"

	"github.com/LeoCalvet/worklog/internal/domain"
)

const settingsKey = "app.settings"

func (s *Store) GetSettings() (domain.Settings, error) {
	var raw string
	err := s.db.QueryRow(`SELECT value_json FROM settings WHERE key = ?`, settingsKey).Scan(&raw)
	if errors.Is(err, sql.ErrNoRows) {
		return domain.DefaultSettings(), nil
	}
	if err != nil {
		return domain.DefaultSettings(), err
	}

	cfg := domain.DefaultSettings()
	if err := json.Unmarshal([]byte(raw), &cfg); err != nil {
		return domain.DefaultSettings(), err
	}
	return cfg.Normalize(), nil
}

func (s *Store) SaveSettings(cfg domain.Settings) error {
	cfg = cfg.Normalize()
	data, err := json.Marshal(cfg)
	if err != nil {
		return err
	}
	_, err = s.db.Exec(
		`INSERT OR REPLACE INTO settings (key, value_json, updated_at) VALUES (?, ?, ?)`,
		settingsKey, string(data), domain.FormatTime(time.Now()),
	)
	return err
}
