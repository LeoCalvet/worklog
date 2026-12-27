package domain

import "time"

const (
	ModeStopwatch = "stopwatch"
	ModePomodoro  = "pomodoro"

	PhaseFocus      = "focus"
	PhaseShortBreak = "short_break"
	PhaseLongBreak  = "long_break"

	GoalTypeMinutes   = "minutes"
	GoalTypePomodoros = "pomodoros"

	TimerStatusIdle     = "idle"
	TimerStatusRunning  = "running"
	TimerStatusPaused   = "paused"
	TimerStatusFinished = "finished"

	PomodoroCalendarPerCycle     = "per_cycle"
	PomodoroCalendarConsolidated = "consolidated"

	SyncStatusLocal         = "local"
	SyncStatusPendingCreate = "pending_create"
	SyncStatusPendingUpdate = "pending_update"
	SyncStatusPendingDelete = "pending_delete"
	SyncStatusSynced        = "synced"

	LangEN   = "en"
	LangPTBR = "pt-BR"
)

// FormatTime formats a time value consistently in RFC3339 local time.
func FormatTime(t time.Time) string {
	return t.Format(time.RFC3339)
}

// ParseTime parses an RFC3339 timestamp string.
func ParseTime(value string) (time.Time, error) {
	return time.Parse(time.RFC3339, value)
}

type Project struct {
	ID        int64  `json:"id"`
	Name      string `json:"name"`
	Color     string `json:"color"`
	Archived  bool   `json:"archived"`
	CreatedAt string `json:"createdAt"`
	UpdatedAt string `json:"updatedAt"`
}

type Tag struct {
	ID        int64  `json:"id"`
	Name      string `json:"name"`
	Color     string `json:"color"`
	CreatedAt string `json:"createdAt"`
}

type TimeEntry struct {
	ID              int64  `json:"id"`
	Description     string `json:"description"`
	ProjectID       *int64 `json:"projectId"`
	ProjectName     string `json:"projectName"`
	ProjectColor    string `json:"projectColor"`
	Mode            string `json:"mode"`
	StartedAt       string `json:"startedAt"`
	EndedAt         string `json:"endedAt"`
	DurationSeconds int    `json:"durationSeconds"`
	PomodoroCount   int    `json:"pomodoroCount"`
	SessionGroupID  string `json:"sessionGroupId"`
	Tags            []Tag  `json:"tags"`
	GoogleEventID   string `json:"googleEventId"`
	SyncStatus      string `json:"syncStatus"`
	DeletedAt       string `json:"deletedAt"`
	CreatedAt       string `json:"createdAt"`
	UpdatedAt       string `json:"updatedAt"`
}

type EntryFilter struct {
	FromDate  string `json:"fromDate"`  // YYYY-MM-DD (local)
	ToDate    string `json:"toDate"`    // YYYY-MM-DD (local)
	ProjectID *int64 `json:"projectId"` // optional
	TagID     *int64 `json:"tagId"`     // optional
	Search    string `json:"search"`    // optional description match
	Limit     int    `json:"limit"`
}

type ManualEntryInput struct {
	Description   string  `json:"description"`
	ProjectID     *int64  `json:"projectId"`
	Mode          string  `json:"mode"`
	StartedAt     string  `json:"startedAt"`
	EndedAt       string  `json:"endedAt"`
	PomodoroCount int     `json:"pomodoroCount"`
	TagIDs        []int64 `json:"tagIds"`
}

type UpdateEntryInput struct {
	ID            int64   `json:"id"`
	Description   string  `json:"description"`
	ProjectID     *int64  `json:"projectId"`
	StartedAt     string  `json:"startedAt"`
	EndedAt       string  `json:"endedAt"`
	PomodoroCount int     `json:"pomodoroCount"`
	TagIDs        []int64 `json:"tagIds"`
}

type Goal struct {
	ID           int64  `json:"id"`
	ProjectID    *int64 `json:"projectId"`
	ProjectName  string `json:"projectName"`
	ProjectColor string `json:"projectColor"`
	TargetType   string `json:"targetType"`
	TargetValue  int    `json:"targetValue"`
	Active       bool   `json:"active"`
	CreatedAt    string `json:"createdAt"`
	UpdatedAt    string `json:"updatedAt"`
}

type GoalProgress struct {
	Goal         Goal    `json:"goal"`
	CurrentValue int     `json:"currentValue"`
	Percent      float64 `json:"percent"`
	Completed    bool    `json:"completed"`
}

type Alarm struct {
	ID            int64  `json:"id"`
	Label         string `json:"label"`
	Hour          int    `json:"hour"`
	Minute        int    `json:"minute"`
	WeekdaysMask  int    `json:"weekdaysMask"` // bit 0 = Sun .. bit 6 = Sat; 0 = one-shot
	Enabled       bool   `json:"enabled"`
	SnoozeMinutes int    `json:"snoozeMinutes"`
	Sound         string `json:"sound"`
	CreatedAt     string `json:"createdAt"`
	UpdatedAt     string `json:"updatedAt"`
}

// MatchesWeekday returns true if the alarm should fire on the given weekday.
// One-shot alarms (WeekdaysMask == 0) match any day while enabled.
func (a Alarm) MatchesWeekday(wd time.Weekday) bool {
	if a.WeekdaysMask == 0 {
		return true
	}
	return (a.WeekdaysMask & (1 << uint(wd))) != 0
}

type RingingAlarm struct {
	AlarmID       int64  `json:"alarmId"`
	Label         string `json:"label"`
	FiredAt       string `json:"firedAt"`
	SnoozeMinutes int    `json:"snoozeMinutes"`
	IsSnoozed     bool   `json:"isSnoozed"`
}

type CountdownTimer struct {
	ID               int64  `json:"id"`
	Label            string `json:"label"`
	DurationSeconds  int    `json:"durationSeconds"`
	RemainingSeconds int    `json:"remainingSeconds"`
	Status           string `json:"status"`
	Sound            string `json:"sound"`
	CreatedAt        string `json:"createdAt"`
	UpdatedAt        string `json:"updatedAt"`
}

type Settings struct {
	Language                      string `json:"language"`
	PomodoroFocusMinutes          int    `json:"pomodoroFocusMinutes"`
	PomodoroShortBreakMinutes     int    `json:"pomodoroShortBreakMinutes"`
	PomodoroLongBreakMinutes      int    `json:"pomodoroLongBreakMinutes"`
	PomodoroCyclesBeforeLongBreak int    `json:"pomodoroCyclesBeforeLongBreak"`
	PomodoroAutoStartBreak        bool   `json:"pomodoroAutoStartBreak"`
	PomodoroAutoStartFocus        bool   `json:"pomodoroAutoStartFocus"`
	PomodoroCalendarMode          string `json:"pomodoroCalendarMode"`
	MinEntryDurationSeconds       int    `json:"minEntryDurationSeconds"`
	IdleDetectionEnabled          bool   `json:"idleDetectionEnabled"`
	IdleThresholdMinutes          int    `json:"idleThresholdMinutes"`
	SoundEnabled                  bool   `json:"soundEnabled"`
	NotificationsEnabled          bool   `json:"notificationsEnabled"`
	CloseToTray                   bool   `json:"closeToTray"`
	GoogleSyncEnabled             bool   `json:"googleSyncEnabled"`
	GoogleCalendarID              string `json:"googleCalendarId"`
	GoogleCalendarName            string `json:"googleCalendarName"`
}

func DefaultSettings() Settings {
	return Settings{
		Language:                      LangEN,
		PomodoroFocusMinutes:          25,
		PomodoroShortBreakMinutes:     5,
		PomodoroLongBreakMinutes:      15,
		PomodoroCyclesBeforeLongBreak: 4,
		PomodoroAutoStartBreak:        false,
		PomodoroAutoStartFocus:        false,
		PomodoroCalendarMode:          PomodoroCalendarPerCycle,
		MinEntryDurationSeconds:       60,
		IdleDetectionEnabled:          true,
		IdleThresholdMinutes:          5,
		SoundEnabled:                  true,
		NotificationsEnabled:          true,
		CloseToTray:                   true,
	}
}

// Normalize clamps out-of-range settings values into safe defaults.
func (s Settings) Normalize() Settings {
	def := DefaultSettings()
	if s.Language != LangEN && s.Language != LangPTBR {
		s.Language = def.Language
	}
	if s.PomodoroFocusMinutes < 1 || s.PomodoroFocusMinutes > 180 {
		s.PomodoroFocusMinutes = def.PomodoroFocusMinutes
	}
	if s.PomodoroShortBreakMinutes < 1 || s.PomodoroShortBreakMinutes > 60 {
		s.PomodoroShortBreakMinutes = def.PomodoroShortBreakMinutes
	}
	if s.PomodoroLongBreakMinutes < 1 || s.PomodoroLongBreakMinutes > 90 {
		s.PomodoroLongBreakMinutes = def.PomodoroLongBreakMinutes
	}
	if s.PomodoroCyclesBeforeLongBreak < 1 || s.PomodoroCyclesBeforeLongBreak > 12 {
		s.PomodoroCyclesBeforeLongBreak = def.PomodoroCyclesBeforeLongBreak
	}
	if s.PomodoroCalendarMode != PomodoroCalendarPerCycle && s.PomodoroCalendarMode != PomodoroCalendarConsolidated {
		s.PomodoroCalendarMode = def.PomodoroCalendarMode
	}
	if s.MinEntryDurationSeconds < 0 || s.MinEntryDurationSeconds > 3600 {
		s.MinEntryDurationSeconds = def.MinEntryDurationSeconds
	}
	if s.IdleThresholdMinutes < 1 || s.IdleThresholdMinutes > 120 {
		s.IdleThresholdMinutes = def.IdleThresholdMinutes
	}
	return s
}

type IdlePrompt struct {
	IdleStartedAt string `json:"idleStartedAt"`
	DetectedAt    string `json:"detectedAt"`
	IdleSeconds   int    `json:"idleSeconds"`
	Reason        string `json:"reason"`
}

type StartTrackerInput struct {
	Mode        string  `json:"mode"`
	Description string  `json:"description"`
	ProjectID   *int64  `json:"projectId"`
	TagIDs      []int64 `json:"tagIds"`
}

type TrackerState struct {
	Active                bool        `json:"active"`
	Paused                bool        `json:"paused"`
	Mode                  string      `json:"mode"`
	Phase                 string      `json:"phase"`
	Description           string      `json:"description"`
	ProjectID             *int64      `json:"projectId"`
	ProjectName           string      `json:"projectName"`
	ProjectColor          string      `json:"projectColor"`
	TagIDs                []int64     `json:"tagIds"`
	StartedAt             string      `json:"startedAt"`
	ElapsedSeconds        int         `json:"elapsedSeconds"`
	RemainingSeconds      int         `json:"remainingSeconds"`
	TargetSeconds         int         `json:"targetSeconds"`
	CompletedPomodoros    int         `json:"completedPomodoros"`
	CycleInSet            int         `json:"cycleInSet"`
	CyclesBeforeLongBreak int         `json:"cyclesBeforeLongBreak"`
	SessionGroupID        string      `json:"sessionGroupId"`
	PendingIdle           *IdlePrompt `json:"pendingIdle"`
}

type ProjectStat struct {
	ProjectID     *int64  `json:"projectId"`
	ProjectName   string  `json:"projectName"`
	ProjectColor  string  `json:"projectColor"`
	TotalSeconds  int     `json:"totalSeconds"`
	EntryCount    int     `json:"entryCount"`
	PomodoroCount int     `json:"pomodoroCount"`
	Percent       float64 `json:"percent"`
}

type TagStat struct {
	TagID        int64   `json:"tagId"`
	TagName      string  `json:"tagName"`
	TagColor     string  `json:"tagColor"`
	TotalSeconds int     `json:"totalSeconds"`
	EntryCount   int     `json:"entryCount"`
	Percent      float64 `json:"percent"`
}

type DayStat struct {
	Date          string `json:"date"`
	TotalSeconds  int    `json:"totalSeconds"`
	PomodoroCount int    `json:"pomodoroCount"`
	EntryCount    int    `json:"entryCount"`
}

type StatsSummary struct {
	Period         string        `json:"period"`
	From           string        `json:"from"`
	To             string        `json:"to"`
	TotalSeconds   int           `json:"totalSeconds"`
	TotalEntries   int           `json:"totalEntries"`
	TotalPomodoros int           `json:"totalPomodoros"`
	ByProject      []ProjectStat `json:"byProject"`
	ByTag          []TagStat     `json:"byTag"`
	ByDay          []DayStat     `json:"byDay"`
}

// GoogleCalendarInfo describes a writable Google Calendar returned by calendarList.
type GoogleCalendarInfo struct {
	ID              string `json:"id"`
	Summary         string `json:"summary"`
	Primary         bool   `json:"primary"`
	BackgroundColor string `json:"backgroundColor"`
}

// GoogleSyncStatus is the safe, non-secret Google Calendar connection snapshot exposed to the UI.
type GoogleSyncStatus struct {
	Configured           bool   `json:"configured"`
	ClientID             string `json:"clientId"`
	HasClientSecret      bool   `json:"hasClientSecret"`
	Connected            bool   `json:"connected"`
	AuthInProgress       bool   `json:"authInProgress"`
	AccountEmail         string `json:"accountEmail"`
	SelectedCalendarID   string `json:"selectedCalendarId"`
	SelectedCalendarName string `json:"selectedCalendarName"`
	SyncEnabled          bool   `json:"syncEnabled"`
	PendingCount         int    `json:"pendingCount"`
	LastSyncAt           string `json:"lastSyncAt"`
	LastSyncError        string `json:"lastSyncError"`
}

// GoogleSyncResult reports the outcome of a manual or automatic sync pass.
type GoogleSyncResult struct {
	Created int    `json:"created"`
	Updated int    `json:"updated"`
	Deleted int    `json:"deleted"`
	Failed  int    `json:"failed"`
	Error   string `json:"error"`
}
