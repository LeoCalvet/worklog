package services

import (
	"context"
	"fmt"
	"time"

	"github.com/LeoCalvet/worklog/internal/domain"
	"github.com/LeoCalvet/worklog/internal/engine"
	"github.com/LeoCalvet/worklog/internal/gcal"
	"github.com/LeoCalvet/worklog/internal/storage"
)

// --- TrackerService ---

type TrackerService struct {
	engine      *engine.TrackerEngine
	store       *storage.Store
	onFocusMode func(active bool)
}

func NewTrackerService(eng *engine.TrackerEngine, store *storage.Store, onFocusMode func(active bool)) *TrackerService {
	return &TrackerService{
		engine:      eng,
		store:       store,
		onFocusMode: onFocusMode,
	}
}

func (s *TrackerService) GetState() domain.TrackerState {
	return s.engine.State()
}

func (s *TrackerService) Start(input domain.StartTrackerInput) (domain.TrackerState, error) {
	return s.engine.Start(input)
}

func (s *TrackerService) ContinueEntry(entryID int64) (domain.TrackerState, error) {
	entry, err := s.store.GetEntry(entryID)
	if err != nil {
		return domain.TrackerState{}, err
	}
	if entry == nil {
		return domain.TrackerState{}, fmt.Errorf("entry not found")
	}
	tagIDs := make([]int64, 0, len(entry.Tags))
	for _, t := range entry.Tags {
		tagIDs = append(tagIDs, t.ID)
	}
	return s.engine.Start(domain.StartTrackerInput{
		Mode:        entry.Mode,
		Description: entry.Description,
		ProjectID:   entry.ProjectID,
		TagIDs:      tagIDs,
	})
}

func (s *TrackerService) UpdateActive(description string, projectID *int64, tagIDs []int64) domain.TrackerState {
	return s.engine.UpdateActive(description, projectID, tagIDs)
}

func (s *TrackerService) Pause() domain.TrackerState {
	return s.engine.Pause()
}

func (s *TrackerService) Resume() domain.TrackerState {
	return s.engine.Resume()
}

func (s *TrackerService) SkipPhase() (domain.TrackerState, error) {
	return s.engine.SkipPhase()
}

func (s *TrackerService) Stop() (*domain.TimeEntry, error) {
	saved, _, err := s.engine.Stop()
	return saved, err
}

func (s *TrackerService) Discard() domain.TrackerState {
	return s.engine.Discard()
}

func (s *TrackerService) ResolveIdle(action string) (domain.TrackerState, error) {
	_, st, err := s.engine.ResolveIdle(action)
	return st, err
}

// SetFocusMode toggles native immersive focus mode (Android fullscreen + keep-awake; no-op on desktop).
func (s *TrackerService) SetFocusMode(active bool) {
	if s.onFocusMode != nil {
		s.onFocusMode(active)
	}
}

// --- EntryService ---

type EntryService struct {
	store         *storage.Store
	onEntryChange func(entryID int64)
}

func NewEntryService(store *storage.Store, onEntryChange func(entryID int64)) *EntryService {
	return &EntryService{
		store:         store,
		onEntryChange: onEntryChange,
	}
}

func (s *EntryService) List(filter domain.EntryFilter) ([]domain.TimeEntry, error) {
	return s.store.ListEntries(filter)
}

func (s *EntryService) CreateManual(input domain.ManualEntryInput) (domain.TimeEntry, error) {
	mode := input.Mode
	if mode != domain.ModePomodoro {
		mode = domain.ModeStopwatch
	}
	created, err := s.store.CreateEntry(domain.TimeEntry{
		Description:   input.Description,
		ProjectID:     input.ProjectID,
		Mode:          mode,
		StartedAt:     input.StartedAt,
		EndedAt:       input.EndedAt,
		PomodoroCount: input.PomodoroCount,
		SyncStatus:    domain.SyncStatusLocal,
	}, input.TagIDs)
	if err != nil {
		return domain.TimeEntry{}, err
	}
	if s.onEntryChange != nil {
		s.onEntryChange(created.ID)
	}
	return created, nil
}

func (s *EntryService) Update(input domain.UpdateEntryInput) (domain.TimeEntry, error) {
	updated, err := s.store.UpdateEntry(input)
	if err != nil {
		return domain.TimeEntry{}, err
	}
	if s.onEntryChange != nil {
		s.onEntryChange(updated.ID)
	}
	return updated, nil
}

func (s *EntryService) Delete(id int64) error {
	if err := s.store.DeleteEntry(id); err != nil {
		return err
	}
	if s.onEntryChange != nil {
		s.onEntryChange(0)
	}
	return nil
}

// --- ProjectService ---

type ProjectService struct {
	store *storage.Store
}

func NewProjectService(store *storage.Store) *ProjectService {
	return &ProjectService{store: store}
}

func (s *ProjectService) ListProjects(includeArchived bool) ([]domain.Project, error) {
	return s.store.ListProjects(includeArchived)
}

func (s *ProjectService) CreateProject(name, color string) (domain.Project, error) {
	return s.store.CreateProject(name, color)
}

func (s *ProjectService) UpdateProject(id int64, name, color string, archived bool) (domain.Project, error) {
	return s.store.UpdateProject(id, name, color, archived)
}

func (s *ProjectService) DeleteProject(id int64) error {
	return s.store.DeleteProject(id)
}

func (s *ProjectService) ListTags() ([]domain.Tag, error) {
	return s.store.ListTags()
}

func (s *ProjectService) CreateTag(name, color string) (domain.Tag, error) {
	return s.store.CreateTag(name, color)
}

func (s *ProjectService) DeleteTag(id int64) error {
	return s.store.DeleteTag(id)
}

// --- GoalService ---

type GoalService struct {
	store   *storage.Store
	tracker *engine.TrackerEngine
}

func NewGoalService(store *storage.Store, tracker *engine.TrackerEngine) *GoalService {
	return &GoalService{store: store, tracker: tracker}
}

func (s *GoalService) ListGoals() ([]domain.Goal, error) {
	return s.store.ListGoals()
}

func (s *GoalService) SaveGoal(id int64, projectID *int64, targetType string, targetValue int, active bool) (domain.Goal, error) {
	return s.store.UpsertGoal(id, projectID, targetType, targetValue, active)
}

func (s *GoalService) DeleteGoal(id int64) error {
	return s.store.DeleteGoal(id)
}

func (s *GoalService) GetTodayProgress() ([]domain.GoalProgress, error) {
	activeElapsed := 0
	var activeProj *int64
	if s.tracker != nil {
		st := s.tracker.State()
		if st.Active && (st.Mode == domain.ModeStopwatch || st.Phase == domain.PhaseFocus) {
			activeElapsed = st.ElapsedSeconds
			activeProj = st.ProjectID
		}
	}
	return s.store.GetDailyGoalProgress(time.Now(), activeElapsed, activeProj)
}

// --- ClockService ---

type ClockService struct {
	clock *engine.ClockEngine
	store *storage.Store
	audio engine.AudioPlayer
}

func NewClockService(clock *engine.ClockEngine, store *storage.Store, audio engine.AudioPlayer) *ClockService {
	return &ClockService{clock: clock, store: store, audio: audio}
}

func (s *ClockService) ListTimers() []domain.CountdownTimer {
	return s.clock.ListTimers()
}

func (s *ClockService) CreateTimer(label string, durationSeconds int, autoStart bool) (domain.CountdownTimer, error) {
	return s.clock.CreateTimer(label, durationSeconds, autoStart)
}

func (s *ClockService) StartTimer(id int64) (domain.CountdownTimer, error) {
	return s.clock.StartTimer(id)
}

func (s *ClockService) PauseTimer(id int64) (domain.CountdownTimer, error) {
	return s.clock.PauseTimer(id)
}

func (s *ClockService) ResetTimer(id int64) (domain.CountdownTimer, error) {
	return s.clock.ResetTimer(id)
}

func (s *ClockService) DeleteTimer(id int64) error {
	return s.clock.DeleteTimer(id)
}

func (s *ClockService) ListAlarms() ([]domain.Alarm, error) {
	return s.store.ListAlarms()
}

func (s *ClockService) SaveAlarm(alarm domain.Alarm) (domain.Alarm, error) {
	return s.store.SaveAlarm(alarm)
}

func (s *ClockService) SetAlarmEnabled(id int64, enabled bool) (domain.Alarm, error) {
	return s.store.SetAlarmEnabled(id, enabled)
}

func (s *ClockService) DeleteAlarm(id int64) error {
	s.clock.DismissAlarm(id)
	return s.store.DeleteAlarm(id)
}

func (s *ClockService) ListRingingAlarms() []domain.RingingAlarm {
	return s.clock.ListRingingAlarms()
}

func (s *ClockService) DismissAlarm(alarmID int64) {
	s.clock.DismissAlarm(alarmID)
}

func (s *ClockService) SnoozeAlarm(alarmID int64) {
	s.clock.SnoozeAlarm(alarmID)
}

func (s *ClockService) TestSound(cue string) {
	if s.audio != nil {
		s.audio.PlayOnce(cue)
	}
}

// --- StatsService ---

type StatsService struct {
	store *storage.Store
}

func NewStatsService(store *storage.Store) *StatsService {
	return &StatsService{store: store}
}

func (s *StatsService) GetSummary(period string) (domain.StatsSummary, error) {
	return s.store.GetStatsSummary(period, time.Now())
}

// --- SettingsService ---

type SettingsService struct {
	store            *storage.Store
	platform         string
	onSettingsChange func(cfg domain.Settings)
}

func NewSettingsService(store *storage.Store, platform string, onSettingsChange func(cfg domain.Settings)) *SettingsService {
	if platform == "" {
		platform = "linux"
	}
	return &SettingsService{
		store:            store,
		platform:         platform,
		onSettingsChange: onSettingsChange,
	}
}

func (s *SettingsService) Get() (domain.Settings, error) {
	return s.store.GetSettings()
}

func (s *SettingsService) Save(cfg domain.Settings) (domain.Settings, error) {
	norm := cfg.Normalize()
	if err := s.store.SaveSettings(norm); err != nil {
		return domain.Settings{}, err
	}
	if s.onSettingsChange != nil {
		s.onSettingsChange(norm)
	}
	return norm, nil
}

func (s *SettingsService) GetPlatform() string {
	return s.platform
}

// --- GoogleCalendarService ---

type GoogleCalendarService struct {
	syncer *gcal.Syncer
}

func NewGoogleCalendarService(syncer *gcal.Syncer) *GoogleCalendarService {
	return &GoogleCalendarService{syncer: syncer}
}

func (s *GoogleCalendarService) GetStatus() (domain.GoogleSyncStatus, error) {
	return s.syncer.Status()
}

func (s *GoogleCalendarService) SaveCredentials(clientID, clientSecret string) (domain.GoogleSyncStatus, error) {
	return s.syncer.SaveCredentials(clientID, clientSecret)
}

func (s *GoogleCalendarService) ImportCredentialsJSON(rawJSON string) (domain.GoogleSyncStatus, error) {
	return s.syncer.ImportCredentialsJSON(rawJSON)
}

func (s *GoogleCalendarService) StartAuth() (string, error) {
	return s.syncer.StartAuth()
}

func (s *GoogleCalendarService) CancelAuth() {
	s.syncer.CancelAuth()
}

func (s *GoogleCalendarService) Disconnect() (domain.GoogleSyncStatus, error) {
	return s.syncer.Disconnect()
}

func (s *GoogleCalendarService) ListCalendars() ([]domain.GoogleCalendarInfo, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	return s.syncer.ListCalendars(ctx)
}

func (s *GoogleCalendarService) SelectCalendar(calendarID, calendarName string) (domain.GoogleSyncStatus, error) {
	return s.syncer.SelectCalendar(calendarID, calendarName)
}

func (s *GoogleCalendarService) SetSyncEnabled(enabled bool) (domain.GoogleSyncStatus, error) {
	return s.syncer.SetSyncEnabled(enabled)
}

func (s *GoogleCalendarService) SyncPending() (domain.GoogleSyncResult, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()
	return s.syncer.SyncPending(ctx, true)
}
