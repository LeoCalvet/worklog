export interface Project {
  id: number;
  name: string;
  color: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Tag {
  id: number;
  name: string;
  color: string;
  createdAt: string;
}

export interface TimeEntry {
  id: number;
  description: string;
  projectId: number | null;
  projectName: string;
  projectColor: string;
  mode: string;
  startedAt: string;
  endedAt: string;
  durationSeconds: number;
  pomodoroCount: number;
  sessionGroupId: string;
  tags: Tag[];
  googleEventId: string;
  syncStatus: string;
  deletedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface EntryFilter {
  fromDate: string;
  toDate: string;
  projectId: number | null;
  tagId: number | null;
  search: string;
  limit: number;
}

export interface ManualEntryInput {
  description: string;
  projectId: number | null;
  mode: string;
  startedAt: string;
  endedAt: string;
  pomodoroCount: number;
  tagIds: number[];
}

export interface UpdateEntryInput {
  id: number;
  description: string;
  projectId: number | null;
  startedAt: string;
  endedAt: string;
  pomodoroCount: number;
  tagIds: number[];
}

export interface Goal {
  id: number;
  projectId: number | null;
  projectName: string;
  projectColor: string;
  targetType: string; // "minutes" | "pomodoros"
  targetValue: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GoalProgress {
  goal: Goal;
  currentValue: number;
  percent: number;
  completed: boolean;
}

export interface Alarm {
  id: number;
  label: string;
  hour: number;
  minute: number;
  weekdaysMask: number;
  enabled: boolean;
  snoozeMinutes: number;
  sound: string;
  createdAt: string;
  updatedAt: string;
}

export interface RingingAlarm {
  alarmId: number;
  label: string;
  firedAt: string;
  snoozeMinutes: number;
  isSnoozed: boolean;
}

export interface CountdownTimer {
  id: number;
  label: string;
  durationSeconds: number;
  remainingSeconds: number;
  status: string; // "idle" | "running" | "paused" | "finished"
  sound: string;
  createdAt: string;
  updatedAt: string;
}

export type Language = "en" | "pt-BR";

export interface Settings {
  language: Language | string;
  pomodoroFocusMinutes: number;
  pomodoroShortBreakMinutes: number;
  pomodoroLongBreakMinutes: number;
  pomodoroCyclesBeforeLongBreak: number;
  pomodoroAutoStartBreak: boolean;
  pomodoroAutoStartFocus: boolean;
  pomodoroCalendarMode: string; // "per_cycle" | "consolidated"
  minEntryDurationSeconds: number;
  idleDetectionEnabled: boolean;
  idleThresholdMinutes: number;
  soundEnabled: boolean;
  notificationsEnabled: boolean;
  closeToTray: boolean;
  googleSyncEnabled: boolean;
  googleCalendarId: string;
  googleCalendarName: string;
}

export interface GoogleCalendarInfo {
  id: string;
  summary: string;
  primary: boolean;
  backgroundColor: string;
}

export interface GoogleSyncStatus {
  configured: boolean;
  clientId: string;
  hasClientSecret: boolean;
  connected: boolean;
  authInProgress: boolean;
  accountEmail: string;
  selectedCalendarId: string;
  selectedCalendarName: string;
  syncEnabled: boolean;
  pendingCount: number;
  lastSyncAt: string;
  lastSyncError: string;
}

export interface GoogleSyncResult {
  created: number;
  updated: number;
  deleted: number;
  failed: number;
  error: string;
}

export interface IdlePrompt {
  idleStartedAt: string;
  detectedAt: string;
  idleSeconds: number;
  reason: string;
}

export interface StartTrackerInput {
  mode: string;
  description: string;
  projectId: number | null;
  tagIds: number[];
}

export interface TrackerState {
  active: boolean;
  paused: boolean;
  mode: string;
  phase: string;
  description: string;
  projectId: number | null;
  projectName: string;
  projectColor: string;
  tagIds: number[];
  startedAt: string;
  elapsedSeconds: number;
  remainingSeconds: number;
  targetSeconds: number;
  completedPomodoros: number;
  cycleInSet: number;
  cyclesBeforeLongBreak: number;
  sessionGroupId: string;
  pendingIdle: IdlePrompt | null;
}

export interface ProjectStat {
  projectId: number | null;
  projectName: string;
  projectColor: string;
  totalSeconds: number;
  entryCount: number;
  pomodoroCount: number;
  percent: number;
}

export interface TagStat {
  tagId: number;
  tagName: string;
  tagColor: string;
  totalSeconds: number;
  entryCount: number;
  percent: number;
}

export interface DayStat {
  date: string;
  totalSeconds: number;
  pomodoroCount: number;
  entryCount: number;
}

export interface StatsSummary {
  period: string;
  from: string;
  to: string;
  totalSeconds: number;
  totalEntries: number;
  totalPomodoros: number;
  byProject: ProjectStat[];
  byTag: TagStat[];
  byDay: DayStat[];
}

export interface PhaseCompletedPayload {
  phase: string;
  completedPomodoros: number;
  state: TrackerState;
}

export interface AlarmResolvedPayload {
  alarmId: number;
  action: string;
}

export interface WorkLogEvents {
  onTrackerTick: (cb: (state: TrackerState) => void) => () => void;
  onTrackerEntrySaved: (cb: (entry: TimeEntry) => void) => () => void;
  onTrackerPhaseCompleted: (cb: (payload: PhaseCompletedPayload) => void) => () => void;
  onIdleDetected: (cb: (prompt: IdlePrompt) => void) => () => void;
  onTimersUpdated: (cb: (timers: CountdownTimer[]) => void) => () => void;
  onTimerFinished: (cb: (timer: CountdownTimer) => void) => () => void;
  onAlarmTriggered: (cb: (alarm: RingingAlarm) => void) => () => void;
  onAlarmResolved: (cb: (payload: AlarmResolvedPayload) => void) => () => void;
  onGoogleStatusChanged: (cb: (status: GoogleSyncStatus) => void) => () => void;
}

export interface WorkLogApi {
  tracker: {
    getState: () => Promise<TrackerState>;
    start: (input: StartTrackerInput) => Promise<TrackerState>;
    continueEntry: (entryId: number) => Promise<TrackerState>;
    updateActive: (description: string, projectId: number | null, tagIds: number[]) => Promise<TrackerState>;
    pause: () => Promise<TrackerState>;
    resume: () => Promise<TrackerState>;
    skipPhase: () => Promise<TrackerState>;
    stop: () => Promise<TimeEntry | null>;
    discard: () => Promise<TrackerState>;
    resolveIdle: (action: "keep" | "discard_and_continue" | "discard_and_stop") => Promise<TrackerState>;
    setFocusMode: (active: boolean) => Promise<void>;
  };
  entries: {
    list: (filter: EntryFilter) => Promise<TimeEntry[]>;
    createManual: (input: ManualEntryInput) => Promise<TimeEntry>;
    update: (input: UpdateEntryInput) => Promise<TimeEntry>;
    delete: (id: number) => Promise<void>;
  };
  projects: {
    listProjects: (includeArchived: boolean) => Promise<Project[]>;
    createProject: (name: string, color: string) => Promise<Project>;
    updateProject: (id: number, name: string, color: string, archived: boolean) => Promise<Project>;
    deleteProject: (id: number) => Promise<void>;
    listTags: () => Promise<Tag[]>;
    createTag: (name: string, color: string) => Promise<Tag>;
    deleteTag: (id: number) => Promise<void>;
  };
  goals: {
    listGoals: () => Promise<Goal[]>;
    saveGoal: (id: number, projectId: number | null, targetType: string, targetValue: number, active: boolean) => Promise<Goal>;
    deleteGoal: (id: number) => Promise<void>;
    getTodayProgress: () => Promise<GoalProgress[]>;
  };
  clock: {
    listTimers: () => Promise<CountdownTimer[]>;
    createTimer: (label: string, durationSeconds: number, autoStart: boolean) => Promise<CountdownTimer>;
    startTimer: (id: number) => Promise<CountdownTimer>;
    pauseTimer: (id: number) => Promise<CountdownTimer>;
    resetTimer: (id: number) => Promise<CountdownTimer>;
    deleteTimer: (id: number) => Promise<void>;
    listAlarms: () => Promise<Alarm[]>;
    saveAlarm: (alarm: Alarm) => Promise<Alarm>;
    setAlarmEnabled: (id: number, enabled: boolean) => Promise<Alarm>;
    deleteAlarm: (id: number) => Promise<void>;
    listRingingAlarms: () => Promise<RingingAlarm[]>;
    dismissAlarm: (alarmId: number) => Promise<void>;
    snoozeAlarm: (alarmId: number) => Promise<void>;
    testSound: (cue: "pomodoro" | "timer" | "alarm") => Promise<void>;
  };
  stats: {
    getSummary: (period: "today" | "week" | "month") => Promise<StatsSummary>;
  };
  settings: {
    get: () => Promise<Settings>;
    save: (cfg: Settings) => Promise<Settings>;
    getPlatform: () => Promise<string>;
  };
  gcal: {
    getStatus: () => Promise<GoogleSyncStatus>;
    saveCredentials: (clientId: string, clientSecret: string) => Promise<GoogleSyncStatus>;
    importCredentialsJSON: (rawJson: string) => Promise<GoogleSyncStatus>;
    startAuth: () => Promise<string>;
    cancelAuth: () => Promise<void>;
    disconnect: () => Promise<GoogleSyncStatus>;
    listCalendars: () => Promise<GoogleCalendarInfo[]>;
    selectCalendar: (calendarId: string, calendarName: string) => Promise<GoogleSyncStatus>;
    setSyncEnabled: (enabled: boolean) => Promise<GoogleSyncStatus>;
    syncPending: () => Promise<GoogleSyncResult>;
  };
  events: WorkLogEvents;
}
