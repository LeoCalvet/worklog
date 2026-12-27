import { Events } from "@wailsio/runtime";
import {
  ClockAlarmResolved,
  ClockAlarmTriggered,
  ClockTimerFinished,
  ClockTimersUpdated,
  GcalStatusChanged,
  TrackerEntrySaved,
  TrackerIdleDetected,
  TrackerPhaseCompleted,
  TrackerTick,
} from "../../bindings/events/index.js";
import {
  ClockService,
  EntryService,
  GoalService,
  GoogleCalendarService,
  ProjectService,
  SettingsService,
  StatsService,
  TrackerService,
} from "../../bindings/github.com/LeoCalvet/worklog/internal/services/index.js";
import type {
  AlarmResolvedPayload,
  CountdownTimer,
  GoogleSyncStatus,
  IdlePrompt,
  PhaseCompletedPayload,
  RingingAlarm,
  StatsSummary,
  TimeEntry,
  TrackerState,
  WorkLogApi,
} from "./types";

function normalizeTracker(raw: unknown): TrackerState {
  const s = raw as TrackerState;
  return {
    ...s,
    tagIds: Array.isArray(s.tagIds) ? s.tagIds : [],
    pendingIdle: s.pendingIdle ?? null,
  };
}

function normalizeEntry(raw: unknown): TimeEntry {
  const e = raw as TimeEntry;
  return {
    ...e,
    tags: Array.isArray(e.tags) ? e.tags : [],
  };
}

function normalizeStats(raw: unknown): StatsSummary {
  const s = raw as StatsSummary;
  return {
    ...s,
    byProject: Array.isArray(s.byProject) ? s.byProject : [],
    byTag: Array.isArray(s.byTag) ? s.byTag : [],
    byDay: Array.isArray(s.byDay) ? s.byDay : [],
  };
}

export const wailsApi: WorkLogApi = {
  tracker: {
    getState: async () => normalizeTracker(await TrackerService.GetState()),
    start: async (input) => normalizeTracker(await TrackerService.Start(input)),
    continueEntry: async (entryId) => normalizeTracker(await TrackerService.ContinueEntry(entryId)),
    updateActive: async (description, projectId, tagIds) =>
      normalizeTracker(await TrackerService.UpdateActive(description, projectId, tagIds)),
    pause: async () => normalizeTracker(await TrackerService.Pause()),
    resume: async () => normalizeTracker(await TrackerService.Resume()),
    skipPhase: async () => normalizeTracker(await TrackerService.SkipPhase()),
    stop: async () => {
      const res = await TrackerService.Stop();
      return res ? normalizeEntry(res) : null;
    },
    discard: async () => normalizeTracker(await TrackerService.Discard()),
    resolveIdle: async (action) => normalizeTracker(await TrackerService.ResolveIdle(action)),
    setFocusMode: async (active) => {
      await TrackerService.SetFocusMode(active);
    },
  },
  entries: {
    list: async (filter) => ((await EntryService.List(filter)) ?? []).map(normalizeEntry),
    createManual: async (input) => normalizeEntry(await EntryService.CreateManual(input)),
    update: async (input) => normalizeEntry(await EntryService.Update(input)),
    delete: async (id) => {
      await EntryService.Delete(id);
    },
  },
  projects: {
    listProjects: async (includeArchived) => (await ProjectService.ListProjects(includeArchived)) ?? [],
    createProject: async (name, color) => ProjectService.CreateProject(name, color),
    updateProject: async (id, name, color, archived) =>
      ProjectService.UpdateProject(id, name, color, archived),
    deleteProject: async (id) => {
      await ProjectService.DeleteProject(id);
    },
    listTags: async () => (await ProjectService.ListTags()) ?? [],
    createTag: async (name, color) => ProjectService.CreateTag(name, color),
    deleteTag: async (id) => {
      await ProjectService.DeleteTag(id);
    },
  },
  goals: {
    listGoals: async () => (await GoalService.ListGoals()) ?? [],
    saveGoal: async (id, projectId, targetType, targetValue, active) =>
      GoalService.SaveGoal(id, projectId, targetType, targetValue, active),
    deleteGoal: async (id) => {
      await GoalService.DeleteGoal(id);
    },
    getTodayProgress: async () => (await GoalService.GetTodayProgress()) ?? [],
  },
  clock: {
    listTimers: async () => (await ClockService.ListTimers()) ?? [],
    createTimer: async (label, durationSeconds, autoStart) =>
      ClockService.CreateTimer(label, durationSeconds, autoStart),
    startTimer: async (id) => ClockService.StartTimer(id),
    pauseTimer: async (id) => ClockService.PauseTimer(id),
    resetTimer: async (id) => ClockService.ResetTimer(id),
    deleteTimer: async (id) => {
      await ClockService.DeleteTimer(id);
    },
    listAlarms: async () => (await ClockService.ListAlarms()) ?? [],
    saveAlarm: async (alarm) => ClockService.SaveAlarm(alarm),
    setAlarmEnabled: async (id, enabled) => ClockService.SetAlarmEnabled(id, enabled),
    deleteAlarm: async (id) => {
      await ClockService.DeleteAlarm(id);
    },
    listRingingAlarms: async () => (await ClockService.ListRingingAlarms()) ?? [],
    dismissAlarm: async (alarmId) => {
      await ClockService.DismissAlarm(alarmId);
    },
    snoozeAlarm: async (alarmId) => {
      await ClockService.SnoozeAlarm(alarmId);
    },
    testSound: async (cue) => {
      await ClockService.TestSound(cue);
    },
  },
  stats: {
    getSummary: async (period) => normalizeStats(await StatsService.GetSummary(period)),
  },
  settings: {
    get: async () => SettingsService.Get(),
    save: async (cfg) => SettingsService.Save(cfg),
    getPlatform: async () => SettingsService.GetPlatform(),
  },
  gcal: {
    getStatus: async () => GoogleCalendarService.GetStatus(),
    saveCredentials: async (clientId, clientSecret) =>
      GoogleCalendarService.SaveCredentials(clientId, clientSecret),
    importCredentialsJSON: async (rawJson) =>
      GoogleCalendarService.ImportCredentialsJSON(rawJson),
    startAuth: async () => GoogleCalendarService.StartAuth(),
    cancelAuth: async () => {
      await GoogleCalendarService.CancelAuth();
    },
    disconnect: async () => GoogleCalendarService.Disconnect(),
    listCalendars: async () => (await GoogleCalendarService.ListCalendars()) ?? [],
    selectCalendar: async (calendarId, calendarName) =>
      GoogleCalendarService.SelectCalendar(calendarId, calendarName),
    setSyncEnabled: async (enabled) => GoogleCalendarService.SetSyncEnabled(enabled),
    syncPending: async () => GoogleCalendarService.SyncPending(),
  },
  events: {
    onTrackerTick: (cb) =>
      Events.On(TrackerTick, (ev) => {
        if (ev?.data) cb(normalizeTracker(ev.data));
      }),
    onTrackerEntrySaved: (cb) =>
      Events.On(TrackerEntrySaved, (ev) => {
        if (ev?.data) cb(normalizeEntry(ev.data));
      }),
    onTrackerPhaseCompleted: (cb) =>
      Events.On(TrackerPhaseCompleted, (ev) => {
        if (ev?.data) {
          const p = ev.data as PhaseCompletedPayload;
          cb({ ...p, state: normalizeTracker(p.state) });
        }
      }),
    onIdleDetected: (cb) =>
      Events.On(TrackerIdleDetected, (ev) => {
        if (ev?.data) cb(ev.data as IdlePrompt);
      }),
    onTimersUpdated: (cb) =>
      Events.On(ClockTimersUpdated, (ev) => {
        cb(Array.isArray(ev?.data) ? (ev.data as CountdownTimer[]) : []);
      }),
    onTimerFinished: (cb) =>
      Events.On(ClockTimerFinished, (ev) => {
        if (ev?.data) cb(ev.data as CountdownTimer);
      }),
    onAlarmTriggered: (cb) =>
      Events.On(ClockAlarmTriggered, (ev) => {
        if (ev?.data) cb(ev.data as RingingAlarm);
      }),
    onAlarmResolved: (cb) =>
      Events.On(ClockAlarmResolved, (ev) => {
        if (ev?.data) cb(ev.data as AlarmResolvedPayload);
      }),
    onGoogleStatusChanged: (cb) =>
      Events.On(GcalStatusChanged, (ev) => {
        if (ev?.data) cb(ev.data as GoogleSyncStatus);
      }),
  },
};
