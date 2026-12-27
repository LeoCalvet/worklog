package storage

import (
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/LeoCalvet/worklog/internal/domain"
)

func (s *Store) CreateEntry(entry domain.TimeEntry, tagIDs []int64) (domain.TimeEntry, error) {
	startT, err := domain.ParseTime(entry.StartedAt)
	if err != nil {
		return domain.TimeEntry{}, fmt.Errorf("invalid started_at: %w", err)
	}
	endT, err := domain.ParseTime(entry.EndedAt)
	if err != nil {
		return domain.TimeEntry{}, fmt.Errorf("invalid ended_at: %w", err)
	}
	if endT.Before(startT) {
		return domain.TimeEntry{}, fmt.Errorf("end time cannot be before start time")
	}
	duration := entry.DurationSeconds
	if duration <= 0 {
		duration = int(endT.Sub(startT).Seconds())
	}
	if entry.Mode != domain.ModePomodoro {
		entry.Mode = domain.ModeStopwatch
	}
	if entry.SyncStatus == "" {
		entry.SyncStatus = domain.SyncStatusLocal
	}
	now := domain.FormatTime(time.Now())

	tx, err := s.db.Begin()
	if err != nil {
		return domain.TimeEntry{}, err
	}

	var projID any
	if entry.ProjectID != nil && *entry.ProjectID > 0 {
		projID = *entry.ProjectID
	}

	res, err := tx.Exec(`
		INSERT INTO time_entries (
			description, project_id, mode, started_at, ended_at,
			duration_seconds, pomodoro_count, session_group_id,
			google_event_id, sync_status, deleted_at, created_at, updated_at
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?)`,
		strings.TrimSpace(entry.Description),
		projID,
		entry.Mode,
		domain.FormatTime(startT),
		domain.FormatTime(endT),
		duration,
		entry.PomodoroCount,
		entry.SessionGroupID,
		entry.GoogleEventID,
		entry.SyncStatus,
		now,
		now,
	)
	if err != nil {
		_ = tx.Rollback()
		return domain.TimeEntry{}, fmt.Errorf("insert time entry: %w", err)
	}

	id, err := res.LastInsertId()
	if err != nil {
		_ = tx.Rollback()
		return domain.TimeEntry{}, err
	}

	if err := replaceEntryTagsTx(tx, id, tagIDs); err != nil {
		_ = tx.Rollback()
		return domain.TimeEntry{}, err
	}

	if err := tx.Commit(); err != nil {
		return domain.TimeEntry{}, err
	}

	created, err := s.GetEntry(id)
	if err != nil {
		return domain.TimeEntry{}, err
	}
	if created == nil {
		return domain.TimeEntry{}, fmt.Errorf("created entry not found")
	}
	return *created, nil
}

func (s *Store) GetEntry(id int64) (*domain.TimeEntry, error) {
	row := s.db.QueryRow(`
		SELECT e.id, e.description, e.project_id, COALESCE(p.name, ''), COALESCE(p.color, ''),
		       e.mode, e.started_at, e.ended_at, e.duration_seconds, e.pomodoro_count,
		       e.session_group_id, e.google_event_id, e.sync_status, e.deleted_at,
		       e.created_at, e.updated_at
		FROM time_entries e
		LEFT JOIN projects p ON p.id = e.project_id
		WHERE e.id = ? AND e.deleted_at = ''
	`, id)

	entry, err := scanEntry(row)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	tags, err := s.loadTagsForEntries([]int64{entry.ID})
	if err != nil {
		return nil, err
	}
	entry.Tags = tags[entry.ID]
	if entry.Tags == nil {
		entry.Tags = []domain.Tag{}
	}
	return &entry, nil
}

func (s *Store) ListEntries(filter domain.EntryFilter) ([]domain.TimeEntry, error) {
	var args []any
	var conds []string
	conds = append(conds, `e.deleted_at = ''`)

	if filter.ProjectID != nil && *filter.ProjectID > 0 {
		conds = append(conds, `e.project_id = ?`)
		args = append(args, *filter.ProjectID)
	}
	if filter.TagID != nil && *filter.TagID > 0 {
		conds = append(conds, `EXISTS (SELECT 1 FROM time_entry_tags tet WHERE tet.entry_id = e.id AND tet.tag_id = ?)`)
		args = append(args, *filter.TagID)
	}
	if q := strings.TrimSpace(filter.Search); q != "" {
		conds = append(conds, `lower(e.description) LIKE ?`)
		args = append(args, "%"+strings.ToLower(q)+"%")
	}

	query := `
		SELECT e.id, e.description, e.project_id, COALESCE(p.name, ''), COALESCE(p.color, ''),
		       e.mode, e.started_at, e.ended_at, e.duration_seconds, e.pomodoro_count,
		       e.session_group_id, e.google_event_id, e.sync_status, e.deleted_at,
		       e.created_at, e.updated_at
		FROM time_entries e
		LEFT JOIN projects p ON p.id = e.project_id
		WHERE ` + strings.Join(conds, " AND ") + `
		ORDER BY e.started_at DESC, e.id DESC`

	rows, err := s.db.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var fromTime, toTime time.Time
	hasFrom := false
	hasTo := false
	if filter.FromDate != "" {
		if t, err := time.ParseInLocation("2006-01-02", filter.FromDate, time.Local); err == nil {
			fromTime = t
			hasFrom = true
		}
	}
	if filter.ToDate != "" {
		if t, err := time.ParseInLocation("2006-01-02", filter.ToDate, time.Local); err == nil {
			toTime = t.AddDate(0, 0, 1) // exclusive upper bound
			hasTo = true
		}
	}

	entries := make([]domain.TimeEntry, 0)
	ids := make([]int64, 0)
	for rows.Next() {
		entry, err := scanEntry(rows)
		if err != nil {
			return nil, err
		}
		if hasFrom || hasTo {
			st, err := domain.ParseTime(entry.StartedAt)
			if err != nil {
				continue
			}
			localSt := st.In(time.Local)
			if hasFrom && localSt.Before(fromTime) {
				continue
			}
			if hasTo && !localSt.Before(toTime) {
				continue
			}
		}
		entries = append(entries, entry)
		ids = append(ids, entry.ID)
		if filter.Limit > 0 && len(entries) >= filter.Limit {
			break
		}
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	tagMap, err := s.loadTagsForEntries(ids)
	if err != nil {
		return nil, err
	}
	for i := range entries {
		if tags, ok := tagMap[entries[i].ID]; ok {
			entries[i].Tags = tags
		} else {
			entries[i].Tags = []domain.Tag{}
		}
	}

	return entries, nil
}

func (s *Store) UpdateEntry(input domain.UpdateEntryInput) (domain.TimeEntry, error) {
	existing, err := s.GetEntry(input.ID)
	if err != nil {
		return domain.TimeEntry{}, err
	}
	if existing == nil {
		return domain.TimeEntry{}, fmt.Errorf("entry not found")
	}

	startT, err := domain.ParseTime(input.StartedAt)
	if err != nil {
		return domain.TimeEntry{}, fmt.Errorf("invalid started_at: %w", err)
	}
	endT, err := domain.ParseTime(input.EndedAt)
	if err != nil {
		return domain.TimeEntry{}, fmt.Errorf("invalid ended_at: %w", err)
	}
	if endT.Before(startT) {
		return domain.TimeEntry{}, fmt.Errorf("end time cannot be before start time")
	}

	duration := int(endT.Sub(startT).Seconds())
	now := domain.FormatTime(time.Now())

	// Prepare sync status transition for future Google Calendar mirroring
	nextSync := existing.SyncStatus
	if existing.GoogleEventID != "" && existing.SyncStatus == domain.SyncStatusSynced {
		nextSync = domain.SyncStatusPendingUpdate
	}

	tx, err := s.db.Begin()
	if err != nil {
		return domain.TimeEntry{}, err
	}

	var projID any
	if input.ProjectID != nil && *input.ProjectID > 0 {
		projID = *input.ProjectID
	}

	if _, err := tx.Exec(`
		UPDATE time_entries
		SET description = ?, project_id = ?, started_at = ?, ended_at = ?,
		    duration_seconds = ?, pomodoro_count = ?, sync_status = ?, updated_at = ?
		WHERE id = ? AND deleted_at = ''
	`,
		strings.TrimSpace(input.Description),
		projID,
		domain.FormatTime(startT),
		domain.FormatTime(endT),
		duration,
		input.PomodoroCount,
		nextSync,
		now,
		input.ID,
	); err != nil {
		_ = tx.Rollback()
		return domain.TimeEntry{}, err
	}

	if err := replaceEntryTagsTx(tx, input.ID, input.TagIDs); err != nil {
		_ = tx.Rollback()
		return domain.TimeEntry{}, err
	}

	if err := tx.Commit(); err != nil {
		return domain.TimeEntry{}, err
	}

	updated, err := s.GetEntry(input.ID)
	if err != nil {
		return domain.TimeEntry{}, err
	}
	if updated == nil {
		return domain.TimeEntry{}, fmt.Errorf("updated entry not found")
	}
	return *updated, nil
}

func (s *Store) UpdateConsolidatedEntry(id int64, description string, projectID *int64, endedAt string, durationSeconds int, pomodoroCount int, tagIDs []int64) (domain.TimeEntry, error) {
	existing, err := s.GetEntry(id)
	if err != nil {
		return domain.TimeEntry{}, err
	}
	if existing == nil {
		return domain.TimeEntry{}, fmt.Errorf("entry not found")
	}
	endT, err := domain.ParseTime(endedAt)
	if err != nil {
		return domain.TimeEntry{}, fmt.Errorf("invalid ended_at: %w", err)
	}
	now := domain.FormatTime(time.Now())
	nextSync := existing.SyncStatus
	if existing.GoogleEventID != "" && existing.SyncStatus == domain.SyncStatusSynced {
		nextSync = domain.SyncStatusPendingUpdate
	}

	tx, err := s.db.Begin()
	if err != nil {
		return domain.TimeEntry{}, err
	}
	var projID any
	if projectID != nil && *projectID > 0 {
		projID = *projectID
	}
	if _, err := tx.Exec(`
		UPDATE time_entries
		SET description = ?, project_id = ?, ended_at = ?, duration_seconds = ?,
		    pomodoro_count = ?, sync_status = ?, updated_at = ?
		WHERE id = ? AND deleted_at = ''
	`, strings.TrimSpace(description), projID, domain.FormatTime(endT), durationSeconds, pomodoroCount, nextSync, now, id); err != nil {
		_ = tx.Rollback()
		return domain.TimeEntry{}, err
	}
	if err := replaceEntryTagsTx(tx, id, tagIDs); err != nil {
		_ = tx.Rollback()
		return domain.TimeEntry{}, err
	}
	if err := tx.Commit(); err != nil {
		return domain.TimeEntry{}, err
	}
	updated, err := s.GetEntry(id)
	if err != nil {
		return domain.TimeEntry{}, err
	}
	if updated == nil {
		return domain.TimeEntry{}, fmt.Errorf("updated entry not found")
	}
	return *updated, nil
}

func (s *Store) DeleteEntry(id int64) error {
	existing, err := s.GetEntry(id)
	if err != nil {
		return err
	}
	if existing == nil {
		return nil
	}

	// If this entry was previously synced with Google Calendar, keep a tombstone for future sync mirroring.
	if existing.GoogleEventID != "" {
		now := domain.FormatTime(time.Now())
		_, err = s.db.Exec(
			`UPDATE time_entries SET deleted_at = ?, sync_status = ?, updated_at = ? WHERE id = ?`,
			now, domain.SyncStatusPendingDelete, now, id,
		)
		return err
	}

	_, err = s.db.Exec(`DELETE FROM time_entries WHERE id = ?`, id)
	return err
}

// MarkEntryPendingCreate transitions a non-deleted "local" entry to "pending_create" for push sync.
func (s *Store) MarkEntryPendingCreate(id int64) error {
	now := domain.FormatTime(time.Now())
	_, err := s.db.Exec(
		`UPDATE time_entries SET sync_status = ?, updated_at = ? WHERE id = ? AND deleted_at = '' AND sync_status = ?`,
		domain.SyncStatusPendingCreate, now, id, domain.SyncStatusLocal,
	)
	return err
}

// ListEntriesForSync returns entries queued for Google Calendar push sync (creates, updates, deletes).
// When includeLocal is true, non-deleted entries with sync_status='local' are also included.
func (s *Store) ListEntriesForSync(includeLocal bool) ([]domain.TimeEntry, error) {
	where := `(
		(e.deleted_at = '' AND e.sync_status IN ('pending_create', 'pending_update'))
		OR (e.deleted_at != '' AND e.sync_status = 'pending_delete' AND e.google_event_id != '')
	)`
	if includeLocal {
		where = `(
			(e.deleted_at = '' AND e.sync_status IN ('local', 'pending_create', 'pending_update'))
			OR (e.deleted_at != '' AND e.sync_status = 'pending_delete' AND e.google_event_id != '')
		)`
	}

	rows, err := s.db.Query(`
		SELECT e.id, e.description, e.project_id, COALESCE(p.name, ''), COALESCE(p.color, ''),
		       e.mode, e.started_at, e.ended_at, e.duration_seconds, e.pomodoro_count,
		       e.session_group_id, e.google_event_id, e.sync_status, e.deleted_at,
		       e.created_at, e.updated_at
		FROM time_entries e
		LEFT JOIN projects p ON p.id = e.project_id
		WHERE ` + where + `
		ORDER BY e.started_at ASC, e.id ASC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	entries := make([]domain.TimeEntry, 0)
	ids := make([]int64, 0)
	for rows.Next() {
		entry, err := scanEntry(rows)
		if err != nil {
			return nil, err
		}
		entries = append(entries, entry)
		ids = append(ids, entry.ID)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	tagMap, err := s.loadTagsForEntries(ids)
	if err != nil {
		return nil, err
	}
	for i := range entries {
		if tags, ok := tagMap[entries[i].ID]; ok {
			entries[i].Tags = tags
		} else {
			entries[i].Tags = []domain.Tag{}
		}
	}
	return entries, nil
}

// CountPendingSync counts entries awaiting push sync (including unsynced local entries when includeLocal is true).
func (s *Store) CountPendingSync(includeLocal bool) (int, error) {
	where := `(
		(deleted_at = '' AND sync_status IN ('pending_create', 'pending_update'))
		OR (deleted_at != '' AND sync_status = 'pending_delete' AND google_event_id != '')
	)`
	if includeLocal {
		where = `(
			(deleted_at = '' AND sync_status IN ('local', 'pending_create', 'pending_update'))
			OR (deleted_at != '' AND sync_status = 'pending_delete' AND google_event_id != '')
		)`
	}
	var count int
	err := s.db.QueryRow(`SELECT COUNT(1) FROM time_entries WHERE ` + where).Scan(&count)
	return count, err
}

// MarkEntrySynced stores the remote Google Calendar event ID and marks an entry synced.
func (s *Store) MarkEntrySynced(id int64, googleEventID string) error {
	now := domain.FormatTime(time.Now())
	_, err := s.db.Exec(
		`UPDATE time_entries SET google_event_id = ?, sync_status = ?, updated_at = ? WHERE id = ? AND deleted_at = ''`,
		googleEventID, domain.SyncStatusSynced, now, id,
	)
	return err
}

// PurgeDeletedEntry permanently removes a soft-deleted entry once Google Calendar deletion is confirmed.
func (s *Store) PurgeDeletedEntry(id int64) error {
	_, err := s.db.Exec(
		`DELETE FROM time_entries WHERE id = ? AND deleted_at != '' AND sync_status = ?`,
		id, domain.SyncStatusPendingDelete,
	)
	return err
}

func replaceEntryTagsTx(tx *sql.Tx, entryID int64, tagIDs []int64) error {
	if _, err := tx.Exec(`DELETE FROM time_entry_tags WHERE entry_id = ?`, entryID); err != nil {
		return err
	}
	seen := make(map[int64]struct{}, len(tagIDs))
	for _, tid := range tagIDs {
		if tid <= 0 {
			continue
		}
		if _, dup := seen[tid]; dup {
			continue
		}
		seen[tid] = struct{}{}
		if _, err := tx.Exec(`INSERT OR IGNORE INTO time_entry_tags (entry_id, tag_id) VALUES (?, ?)`, entryID, tid); err != nil {
			return err
		}
	}
	return nil
}

func (s *Store) loadTagsForEntries(entryIDs []int64) (map[int64][]domain.Tag, error) {
	result := make(map[int64][]domain.Tag, len(entryIDs))
	if len(entryIDs) == 0 {
		return result, nil
	}

	placeholders := make([]string, len(entryIDs))
	args := make([]any, len(entryIDs))
	for i, id := range entryIDs {
		placeholders[i] = "?"
		args[i] = id
	}

	query := `
		SELECT tet.entry_id, t.id, t.name, t.color, t.created_at
		FROM time_entry_tags tet
		JOIN tags t ON t.id = tet.tag_id
		WHERE tet.entry_id IN (` + strings.Join(placeholders, ",") + `)
		ORDER BY lower(t.name) ASC`

	rows, err := s.db.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	for rows.Next() {
		var entryID int64
		var tag domain.Tag
		if err := rows.Scan(&entryID, &tag.ID, &tag.Name, &tag.Color, &tag.CreatedAt); err != nil {
			return nil, err
		}
		result[entryID] = append(result[entryID], tag)
	}
	return result, rows.Err()
}

type rowScanner interface {
	Scan(dest ...any) error
}

func scanEntry(r rowScanner) (domain.TimeEntry, error) {
	var e domain.TimeEntry
	var projID sql.NullInt64
	err := r.Scan(
		&e.ID,
		&e.Description,
		&projID,
		&e.ProjectName,
		&e.ProjectColor,
		&e.Mode,
		&e.StartedAt,
		&e.EndedAt,
		&e.DurationSeconds,
		&e.PomodoroCount,
		&e.SessionGroupID,
		&e.GoogleEventID,
		&e.SyncStatus,
		&e.DeletedAt,
		&e.CreatedAt,
		&e.UpdatedAt,
	)
	if err != nil {
		return e, err
	}
	if projID.Valid {
		v := projID.Int64
		e.ProjectID = &v
	}
	return e, nil
}
