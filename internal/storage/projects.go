package storage

import (
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/LeoCalvet/worklog/internal/domain"
)

func (s *Store) ListProjects(includeArchived bool) ([]domain.Project, error) {
	query := `SELECT id, name, color, archived, created_at, updated_at FROM projects`
	if !includeArchived {
		query += ` WHERE archived = 0`
	}
	query += ` ORDER BY archived ASC, lower(name) ASC`

	rows, err := s.db.Query(query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	projects := make([]domain.Project, 0)
	for rows.Next() {
		var p domain.Project
		var archived int
		if err := rows.Scan(&p.ID, &p.Name, &p.Color, &archived, &p.CreatedAt, &p.UpdatedAt); err != nil {
			return nil, err
		}
		p.Archived = archived != 0
		projects = append(projects, p)
	}
	return projects, rows.Err()
}

func (s *Store) GetProject(id int64) (*domain.Project, error) {
	var p domain.Project
	var archived int
	err := s.db.QueryRow(
		`SELECT id, name, color, archived, created_at, updated_at FROM projects WHERE id = ?`, id,
	).Scan(&p.ID, &p.Name, &p.Color, &archived, &p.CreatedAt, &p.UpdatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	p.Archived = archived != 0
	return &p, nil
}

func (s *Store) CreateProject(name, color string) (domain.Project, error) {
	name = strings.TrimSpace(name)
	if name == "" {
		return domain.Project{}, fmt.Errorf("project name is required")
	}
	color = normalizeHexColor(color, "#DC4C3E")
	now := domain.FormatTime(time.Now())

	res, err := s.db.Exec(
		`INSERT INTO projects (name, color, archived, created_at, updated_at) VALUES (?, ?, 0, ?, ?)`,
		name, color, now, now,
	)
	if err != nil {
		return domain.Project{}, fmt.Errorf("create project: %w", err)
	}
	id, err := res.LastInsertId()
	if err != nil {
		return domain.Project{}, err
	}
	return domain.Project{
		ID:        id,
		Name:      name,
		Color:     color,
		Archived:  false,
		CreatedAt: now,
		UpdatedAt: now,
	}, nil
}

func (s *Store) UpdateProject(id int64, name, color string, archived bool) (domain.Project, error) {
	name = strings.TrimSpace(name)
	if name == "" {
		return domain.Project{}, fmt.Errorf("project name is required")
	}
	color = normalizeHexColor(color, "#DC4C3E")
	now := domain.FormatTime(time.Now())
	archInt := 0
	if archived {
		archInt = 1
	}

	res, err := s.db.Exec(
		`UPDATE projects SET name = ?, color = ?, archived = ?, updated_at = ? WHERE id = ?`,
		name, color, archInt, now, id,
	)
	if err != nil {
		return domain.Project{}, fmt.Errorf("update project: %w", err)
	}
	affected, _ := res.RowsAffected()
	if affected == 0 {
		return domain.Project{}, fmt.Errorf("project not found")
	}
	p, err := s.GetProject(id)
	if err != nil {
		return domain.Project{}, err
	}
	if p == nil {
		return domain.Project{}, fmt.Errorf("project not found")
	}
	return *p, nil
}

func (s *Store) DeleteProject(id int64) error {
	_, err := s.db.Exec(`DELETE FROM projects WHERE id = ?`, id)
	return err
}

func (s *Store) ListTags() ([]domain.Tag, error) {
	rows, err := s.db.Query(`SELECT id, name, color, created_at FROM tags ORDER BY lower(name) ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	tags := make([]domain.Tag, 0)
	for rows.Next() {
		var t domain.Tag
		if err := rows.Scan(&t.ID, &t.Name, &t.Color, &t.CreatedAt); err != nil {
			return nil, err
		}
		tags = append(tags, t)
	}
	return tags, rows.Err()
}

func (s *Store) CreateTag(name, color string) (domain.Tag, error) {
	name = strings.TrimSpace(strings.TrimPrefix(name, "#"))
	if name == "" {
		return domain.Tag{}, fmt.Errorf("tag name is required")
	}
	color = normalizeHexColor(color, "#666666")
	now := domain.FormatTime(time.Now())

	res, err := s.db.Exec(
		`INSERT INTO tags (name, color, created_at) VALUES (?, ?, ?)`,
		name, color, now,
	)
	if err != nil {
		return domain.Tag{}, fmt.Errorf("create tag: %w", err)
	}
	id, err := res.LastInsertId()
	if err != nil {
		return domain.Tag{}, err
	}
	return domain.Tag{
		ID:        id,
		Name:      name,
		Color:     color,
		CreatedAt: now,
	}, nil
}

func (s *Store) DeleteTag(id int64) error {
	_, err := s.db.Exec(`DELETE FROM tags WHERE id = ?`, id)
	return err
}

func normalizeHexColor(c, fallback string) string {
	c = strings.TrimSpace(c)
	if len(c) == 7 && c[0] == '#' {
		return strings.ToUpper(c)
	}
	return fallback
}
