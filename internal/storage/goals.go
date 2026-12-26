package storage

import (
	"database/sql"
	"fmt"
	"math"
	"time"

	"github.com/LeoCalvet/worklog/internal/domain"
)

func (s *Store) ListGoals() ([]domain.Goal, error) {
	rows, err := s.db.Query(`
		SELECT g.id, g.project_id, COALESCE(p.name, ''), COALESCE(p.color, ''),
		       g.target_type, g.target_value, g.active, g.created_at, g.updated_at
		FROM goals g
		LEFT JOIN projects p ON p.id = g.project_id
		ORDER BY g.project_id IS NOT NULL ASC, g.id ASC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	goals := make([]domain.Goal, 0)
	for rows.Next() {
		var g domain.Goal
		var projID sql.NullInt64
		var active int
		if err := rows.Scan(
			&g.ID, &projID, &g.ProjectName, &g.ProjectColor,
			&g.TargetType, &g.TargetValue, &active, &g.CreatedAt, &g.UpdatedAt,
		); err != nil {
			return nil, err
		}
		if projID.Valid {
			v := projID.Int64
			g.ProjectID = &v
		}
		g.Active = active != 0
		goals = append(goals, g)
	}
	return goals, rows.Err()
}

func (s *Store) UpsertGoal(id int64, projectID *int64, targetType string, targetValue int, active bool) (domain.Goal, error) {
	if targetType != domain.GoalTypeMinutes && targetType != domain.GoalTypePomodoros {
		return domain.Goal{}, fmt.Errorf("invalid goal target type: %s", targetType)
	}
	if targetValue <= 0 {
		return domain.Goal{}, fmt.Errorf("goal target value must be greater than zero")
	}

	now := domain.FormatTime(time.Now())
	activeInt := 0
	if active {
		activeInt = 1
	}
	var proj any
	if projectID != nil && *projectID > 0 {
		proj = *projectID
	}

	if id > 0 {
		_, err := s.db.Exec(
			`UPDATE goals SET project_id = ?, target_type = ?, target_value = ?, active = ?, updated_at = ? WHERE id = ?`,
			proj, targetType, targetValue, activeInt, now, id,
		)
		if err != nil {
			return domain.Goal{}, err
		}
	} else {
		res, err := s.db.Exec(
			`INSERT INTO goals (project_id, target_type, target_value, active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
			proj, targetType, targetValue, activeInt, now, now,
		)
		if err != nil {
			return domain.Goal{}, err
		}
		id, err = res.LastInsertId()
		if err != nil {
			return domain.Goal{}, err
		}
	}

	goals, err := s.ListGoals()
	if err != nil {
		return domain.Goal{}, err
	}
	for _, g := range goals {
		if g.ID == id {
			return g, nil
		}
	}
	return domain.Goal{}, fmt.Errorf("goal not found")
}

func (s *Store) DeleteGoal(id int64) error {
	_, err := s.db.Exec(`DELETE FROM goals WHERE id = ?`, id)
	return err
}

// GetDailyGoalProgress computes today's progress for all active goals.
// Optional activeElapsedSec and activeProjectID allow including an in-progress focus session in live progress.
func (s *Store) GetDailyGoalProgress(day time.Time, activeElapsedSec int, activeProjectID *int64) ([]domain.GoalProgress, error) {
	goals, err := s.ListGoals()
	if err != nil {
		return nil, err
	}
	dateStr := day.In(time.Local).Format("2006-01-02")
	entries, err := s.ListEntries(domain.EntryFilter{
		FromDate: dateStr,
		ToDate:   dateStr,
	})
	if err != nil {
		return nil, err
	}

	result := make([]domain.GoalProgress, 0, len(goals))
	for _, g := range goals {
		if !g.Active {
			continue
		}
		totalSeconds := 0
		totalPomos := 0
		for _, e := range entries {
			if g.ProjectID != nil {
				if e.ProjectID == nil || *e.ProjectID != *g.ProjectID {
					continue
				}
			}
			totalSeconds += e.DurationSeconds
			totalPomos += e.PomodoroCount
		}
		if activeElapsedSec > 0 {
			if g.ProjectID == nil || (activeProjectID != nil && *activeProjectID == *g.ProjectID) {
				totalSeconds += activeElapsedSec
			}
		}

		current := 0
		if g.TargetType == domain.GoalTypeMinutes {
			current = totalSeconds / 60
		} else {
			current = totalPomos
		}

		pct := 0.0
		if g.TargetValue > 0 {
			pct = math.Round((float64(current)/float64(g.TargetValue))*1000) / 10
		}

		result = append(result, domain.GoalProgress{
			Goal:         g,
			CurrentValue: current,
			Percent:      pct,
			Completed:    current >= g.TargetValue,
		})
	}
	return result, nil
}
