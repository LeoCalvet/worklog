import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiProvider } from "./api/context";
import type {
  Alarm,
  CountdownTimer,
  Goal,
  GoalProgress,
  IdlePrompt,
  Project,
  RingingAlarm,
  Settings,
  StatsSummary,
  Tag,
  TimeEntry,
  TrackerState,
  WorkLogApi,
} from "./api/types";
import { App } from "./App";

function setViewportWidth(width: number) {
  Object.defineProperty(window, "innerWidth", {
    writable: true,
    configurable: true,
    value: width,
  });
  window.dispatchEvent(new Event("resize"));
}

function createMockApi() {
  const now = new Date();
  const halfHourAgo = new Date(now.getTime() - 30 * 60 * 1000);

  const projects: Project[] = [
    {
      id: 1,
      name: "Study",
      color: "#246FE0",
      archived: false,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    },
    {
      id: 2,
      name: "Work",
      color: "#DC4C3E",
      archived: false,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    },
  ];

  const tags: Tag[] = [
    { id: 1, name: "focus", color: "#DC4C3E", createdAt: now.toISOString() },
  ];

  let entries: TimeEntry[] = [
    {
      id: 10,
      description: "Read Wails documentation",
      projectId: 1,
      projectName: "Study",
      projectColor: "#246FE0",
      mode: "pomodoro",
      startedAt: halfHourAgo.toISOString(),
      endedAt: now.toISOString(),
      durationSeconds: 1500,
      pomodoroCount: 1,
      sessionGroupId: "sess-1",
      tags: [tags[0]],
      googleEventId: "",
      syncStatus: "local",
      deletedAt: "",
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    },
  ];

  const goals: Goal[] = [
    {
      id: 1,
      projectId: null,
      projectName: "",
      projectColor: "",
      targetType: "minutes",
      targetValue: 120,
      active: true,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    },
  ];

  let timers: CountdownTimer[] = [];
  let alarms: Alarm[] = [];
  let ringing: RingingAlarm[] = [];
  let settings: Settings = {
    language: "en",
    pomodoroFocusMinutes: 25,
    pomodoroShortBreakMinutes: 5,
    pomodoroLongBreakMinutes: 15,
    pomodoroCyclesBeforeLongBreak: 4,
    pomodoroAutoStartBreak: false,
    pomodoroAutoStartFocus: false,
    pomodoroCalendarMode: "per_cycle",
    minEntryDurationSeconds: 60,
    idleDetectionEnabled: true,
    idleThresholdMinutes: 5,
    soundEnabled: true,
    notificationsEnabled: true,
    closeToTray: true,
  };

  let tracker: TrackerState = {
    active: false,
    paused: false,
    mode: "stopwatch",
    phase: "focus",
    description: "",
    projectId: null,
    projectName: "",
    projectColor: "",
    tagIds: [],
    startedAt: "",
    elapsedSeconds: 0,
    remainingSeconds: 1500,
    targetSeconds: 1500,
    completedPomodoros: 0,
    cycleInSet: 1,
    cyclesBeforeLongBreak: 4,
    sessionGroupId: "",
    pendingIdle: null,
  };

  const listeners = {
    tick: [] as Array<(s: TrackerState) => void>,
    idle: [] as Array<(p: IdlePrompt) => void>,
    alarm: [] as Array<(a: RingingAlarm) => void>,
  };

  const api: WorkLogApi = {
    tracker: {
      getState: vi.fn(async () => tracker),
      start: vi.fn(async (input) => {
        tracker = {
          ...tracker,
          active: true,
          paused: false,
          mode: input.mode,
          phase: "focus",
          description: input.description,
          projectId: input.projectId,
          tagIds: input.tagIds,
          elapsedSeconds: 0,
          remainingSeconds: settings.pomodoroFocusMinutes * 60,
          targetSeconds: settings.pomodoroFocusMinutes * 60,
          sessionGroupId: "sess-new",
        };
        return tracker;
      }),
      continueEntry: vi.fn(async (entryId) => {
        const found = entries.find((e) => e.id === entryId);
        tracker = {
          ...tracker,
          active: true,
          paused: false,
          mode: found?.mode ?? "stopwatch",
          description: found?.description ?? "",
          projectId: found?.projectId ?? null,
          tagIds: found?.tags.map((t) => t.id) ?? [],
          sessionGroupId: "sess-cont",
        };
        return tracker;
      }),
      updateActive: vi.fn(async (desc, pid, tids) => {
        tracker = { ...tracker, description: desc, projectId: pid, tagIds: tids };
        return tracker;
      }),
      pause: vi.fn(async () => {
        tracker = { ...tracker, paused: true };
        return tracker;
      }),
      resume: vi.fn(async () => {
        tracker = { ...tracker, paused: false };
        return tracker;
      }),
      skipPhase: vi.fn(async () => {
        tracker = { ...tracker, phase: "short_break", remainingSeconds: 300, targetSeconds: 300 };
        return tracker;
      }),
      stop: vi.fn(async () => {
        tracker = { ...tracker, active: false, paused: false };
        return null;
      }),
      discard: vi.fn(async () => {
        tracker = { ...tracker, active: false, paused: false };
        return tracker;
      }),
      resolveIdle: vi.fn(async (action) => {
        tracker = {
          ...tracker,
          pendingIdle: null,
          active: action !== "discard_and_stop",
        };
        return tracker;
      }),
    },
    entries: {
      list: vi.fn(async () => entries),
      createManual: vi.fn(async (input) => {
        const proj = projects.find((p) => p.id === input.projectId);
        const created: TimeEntry = {
          id: entries.length + 20,
          description: input.description,
          projectId: input.projectId,
          projectName: proj?.name ?? "",
          projectColor: proj?.color ?? "",
          mode: input.mode,
          startedAt: input.startedAt,
          endedAt: input.endedAt,
          durationSeconds: Math.round(
            (new Date(input.endedAt).getTime() - new Date(input.startedAt).getTime()) / 1000
          ),
          pomodoroCount: input.pomodoroCount,
          sessionGroupId: "",
          tags: tags.filter((t) => input.tagIds.includes(t.id)),
          googleEventId: "",
          syncStatus: "local",
          deletedAt: "",
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
        };
        entries = [created, ...entries];
        return created;
      }),
      update: vi.fn(async (input) => {
        entries = entries.map((e) =>
          e.id === input.id ? { ...e, description: input.description } : e
        );
        return entries.find((e) => e.id === input.id)!;
      }),
      delete: vi.fn(async (id) => {
        entries = entries.filter((e) => e.id !== id);
      }),
    },
    projects: {
      listProjects: vi.fn(async () => projects),
      createProject: vi.fn(async (name, color) => {
        const created: Project = {
          id: projects.length + 1,
          name,
          color,
          archived: false,
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
        };
        projects.push(created);
        return created;
      }),
      updateProject: vi.fn(async (id, name, color, archived) => {
        const idx = projects.findIndex((p) => p.id === id);
        projects[idx] = { ...projects[idx], name, color, archived };
        return projects[idx];
      }),
      deleteProject: vi.fn(async () => {}),
      listTags: vi.fn(async () => tags),
      createTag: vi.fn(async (name, color) => {
        const created: Tag = { id: tags.length + 1, name, color, createdAt: now.toISOString() };
        tags.push(created);
        return created;
      }),
      deleteTag: vi.fn(async () => {}),
    },
    goals: {
      listGoals: vi.fn(async () => goals),
      saveGoal: vi.fn(async (_id, projectId, targetType, targetValue, active) => {
        const g: Goal = {
          id: goals.length + 1,
          projectId,
          projectName: projects.find((p) => p.id === projectId)?.name ?? "",
          projectColor: projects.find((p) => p.id === projectId)?.color ?? "",
          targetType,
          targetValue,
          active,
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
        };
        goals.push(g);
        return g;
      }),
      deleteGoal: vi.fn(async () => {}),
      getTodayProgress: vi.fn(async (): Promise<GoalProgress[]> => {
        const mins = Math.floor(entries.reduce((s, e) => s + e.durationSeconds, 0) / 60);
        return goals.map((g) => ({
          goal: g,
          currentValue: mins,
          percent: Math.round((mins / g.targetValue) * 100),
          completed: mins >= g.targetValue,
        }));
      }),
    },
    clock: {
      listTimers: vi.fn(async () => timers),
      createTimer: vi.fn(async (label, durationSeconds, autoStart) => {
        const tm: CountdownTimer = {
          id: timers.length + 1,
          label,
          durationSeconds,
          remainingSeconds: durationSeconds,
          status: autoStart ? "running" : "idle",
          sound: "timer",
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
        };
        timers = [tm, ...timers];
        return tm;
      }),
      startTimer: vi.fn(async (id) => {
        timers = timers.map((t) => (t.id === id ? { ...t, status: "running" } : t));
        return timers.find((t) => t.id === id)!;
      }),
      pauseTimer: vi.fn(async (id) => {
        timers = timers.map((t) => (t.id === id ? { ...t, status: "paused" } : t));
        return timers.find((t) => t.id === id)!;
      }),
      resetTimer: vi.fn(async (id) => {
        timers = timers.map((t) =>
          t.id === id ? { ...t, remainingSeconds: t.durationSeconds, status: "idle" } : t
        );
        return timers.find((t) => t.id === id)!;
      }),
      deleteTimer: vi.fn(async (id) => {
        timers = timers.filter((t) => t.id !== id);
      }),
      listAlarms: vi.fn(async () => alarms),
      saveAlarm: vi.fn(async (alarm) => {
        const saved = { ...alarm, id: alarm.id || alarms.length + 1 };
        alarms = [...alarms.filter((a) => a.id !== saved.id), saved];
        return saved;
      }),
      setAlarmEnabled: vi.fn(async (id, enabled) => {
        alarms = alarms.map((a) => (a.id === id ? { ...a, enabled } : a));
        return alarms.find((a) => a.id === id)!;
      }),
      deleteAlarm: vi.fn(async (id) => {
        alarms = alarms.filter((a) => a.id !== id);
      }),
      listRingingAlarms: vi.fn(async () => ringing),
      dismissAlarm: vi.fn(async (id) => {
        ringing = ringing.filter((r) => r.alarmId !== id);
      }),
      snoozeAlarm: vi.fn(async (id) => {
        ringing = ringing.filter((r) => r.alarmId !== id);
      }),
      testSound: vi.fn(async () => {}),
    },
    stats: {
      getSummary: vi.fn(async (period): Promise<StatsSummary> => ({
        period,
        from: "2026-12-21",
        to: "2026-12-27",
        totalSeconds: 1500,
        totalEntries: 1,
        totalPomodoros: 1,
        byProject: [
          {
            projectId: 1,
            projectName: "Study",
            projectColor: "#246FE0",
            totalSeconds: 1500,
            entryCount: 1,
            pomodoroCount: 1,
            percent: 100,
          },
        ],
        byTag: [
          {
            tagId: 1,
            tagName: "focus",
            tagColor: "#DC4C3E",
            totalSeconds: 1500,
            entryCount: 1,
            percent: 100,
          },
        ],
        byDay: [
          { date: "2026-12-26", totalSeconds: 1500, pomodoroCount: 1, entryCount: 1 },
        ],
      })),
    },
    settings: {
      get: vi.fn(async () => settings),
      save: vi.fn(async (cfg) => {
        settings = cfg;
        return settings;
      }),
    },
    events: {
      onTrackerTick: (cb) => {
        listeners.tick.push(cb);
        return () => {};
      },
      onTrackerEntrySaved: () => () => {},
      onTrackerPhaseCompleted: () => () => {},
      onIdleDetected: (cb) => {
        listeners.idle.push(cb);
        return () => {};
      },
      onTimersUpdated: () => () => {},
      onTimerFinished: () => () => {},
      onAlarmTriggered: (cb) => {
        listeners.alarm.push(cb);
        return () => {};
      },
      onAlarmResolved: () => () => {},
    },
  };

  return { api, listeners };
}

describe("Worklog UI integration", () => {
  beforeEach(() => {
    setViewportWidth(1440);
  });

  it("renders unified wide workspace in English by default and controls Pomodoro", async () => {
    const user = userEvent.setup();
    const { api } = createMockApi();

    render(
      <ApiProvider api={api}>
        <App />
      </ApiProvider>
    );

    // Wide layout shows Calendar, Goals, Week summary, and Quick Timers together on one screen
    expect(await screen.findByText("Read Wails documentation")).toBeInTheDocument();
    expect(screen.getByTestId("tracker-display")).toHaveTextContent("25:00");
    expect(screen.getByLabelText("Goals and quick clock panel")).toBeInTheDocument();
    expect(screen.getByText("Daily total")).toBeInTheDocument();
    expect(screen.getByText("Quick timer")).toBeInTheDocument();

    // Start Pomodoro from top bar
    const input = screen.getByLabelText("Activity description");
    await user.type(input, "Practice algorithms");
    await user.click(screen.getByRole("button", { name: /^Start$/i }));

    expect(api.tracker.start).toHaveBeenCalledWith(
      expect.objectContaining({ mode: "pomodoro", description: "Practice algorithms" })
    );
    expect(await screen.findByRole("button", { name: /Pause/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Pause/i }));
    expect(await screen.findByRole("button", { name: /Resume/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^Stop$/i }));
    expect(api.tracker.stop).toHaveBeenCalled();

    // Switch to List sub-view and continue past entry with 1 click
    await user.click(screen.getByRole("button", { name: /^List$/i }));
    await user.click(screen.getByRole("button", { name: /Continue Read Wails documentation/i }));
    expect(api.tracker.continueEntry).toHaveBeenCalledWith(10);
  });

  it("supports calendar navigation, editing entries from blocks, manual entry, and project creation", async () => {
    const user = userEvent.setup();
    const { api } = createMockApi();

    render(
      <ApiProvider api={api}>
        <App />
      </ApiProvider>
    );

    const block = await screen.findByRole("button", { name: /^Read Wails documentation/i });
    await user.click(block);
    const editDialog = screen.getByRole("dialog", { name: /Edit entry/i });
    expect(within(editDialog).getByRole("button", { name: /Delete/i })).toBeInTheDocument();
    await user.click(within(editDialog).getByRole("button", { name: /Cancel/i }));

    // Week navigation and return to Today
    expect(screen.queryByRole("button", { name: /^Today$/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Previous week/i }));
    await user.click(screen.getByRole("button", { name: /^Today$/i }));
    expect(screen.getByText(/This week · W\d+/i)).toBeInTheDocument();

    // Create project from sidebar + manual entry from top button
    await user.click(screen.getByRole("button", { name: /New project/i }));
    const projDialog = screen.getByRole("dialog", { name: /New project/i });
    await user.type(within(projDialog).getByPlaceholderText(/Study, Reading/i), "Languages");
    await user.click(within(projDialog).getByRole("button", { name: /Save/i }));
    await waitFor(() =>
      expect(api.projects.createProject).toHaveBeenCalledWith(
        "Languages",
        expect.stringMatching(/^#/)
      )
    );

    await user.click(screen.getByRole("button", { name: /Manual entry/i }));
    const entryDialog = screen.getByRole("dialog", { name: /Manual entry/i });
    await user.type(
      within(entryDialog).getByPlaceholderText(/Study Go concurrency/i),
      "Technical reading"
    );
    await user.click(within(entryDialog).getByRole("button", { name: /Save/i }));
    await waitFor(() => expect(api.entries.createManual).toHaveBeenCalled());
  });

  it("handles standalone clock timers, alarms, live alert banners, stats, settings, and EN/PT-BR language switching", async () => {
    const user = userEvent.setup();
    const { api, listeners } = createMockApi();

    render(
      <ApiProvider api={api}>
        <App />
      </ApiProvider>
    );

    // Navigate to Clock
    await user.click(await screen.findByRole("button", { name: /^Clock$/i }));
    expect(screen.getByText(/excluded from productivity history/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /\+ 5 min/i }));
    expect(api.clock.createTimer).toHaveBeenCalledWith("5 min", 300, true);
    expect(await screen.findByText("05:00")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /New alarm/i }));
    const dialog = screen.getByRole("dialog", { name: /New alarm/i });
    await user.type(within(dialog).getByPlaceholderText(/Daily standup/i), "Coffee break");
    await user.click(within(dialog).getByRole("button", { name: /Save/i }));
    await waitFor(() => expect(api.clock.saveAlarm).toHaveBeenCalled());

    act(() => {
      for (const cb of listeners.alarm) {
        cb({
          alarmId: 1,
          label: "Coffee break",
          firedAt: new Date().toISOString(),
          snoozeMinutes: 5,
          isSnoozed: false,
        });
      }
    });
    expect(await screen.findByText(/Alarm: Coffee break/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Dismiss/i }));
    expect(api.clock.dismissAlarm).toHaveBeenCalledWith(1);

    act(() => {
      for (const cb of listeners.idle) {
        cb({
          idleStartedAt: new Date(Date.now() - 600_000).toISOString(),
          detectedAt: new Date().toISOString(),
          idleSeconds: 600,
          reason: "inactivity",
        });
      }
    });
    expect(await screen.findByText(/Inactivity detected/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Discard & stop/i }));
    expect(api.tracker.resolveIdle).toHaveBeenCalledWith("discard_and_stop");

    // Stats & Settings
    await user.click(screen.getByRole("button", { name: /Summary/i }));
    expect(await screen.findByText("Logged time")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /This month/i }));
    expect(api.stats.getSummary).toHaveBeenCalledWith("month");

    await user.click(screen.getByRole("button", { name: /Settings/i }));
    await user.click(screen.getByRole("button", { name: /Long 50\/10\/20/i }));
    await user.click(screen.getByRole("button", { name: /Save settings/i }));
    expect(api.settings.save).toHaveBeenCalledWith(
      expect.objectContaining({ pomodoroFocusMinutes: 50, language: "en" })
    );

    // Switch interface language to Portuguese (Brazil) and verify UI switches live
    const langSelect = screen.getByLabelText("Interface language");
    await user.selectOptions(langSelect, "pt-BR");
    expect(api.settings.save).toHaveBeenCalledWith(
      expect.objectContaining({ language: "pt-BR" })
    );
    expect(await screen.findByRole("heading", { name: "Configurações" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Salvar configurações" })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("pt-BR");

    // Switch back to English
    await user.selectOptions(screen.getByLabelText("Idioma da interface"), "en");
    expect(await screen.findByRole("heading", { name: "Settings" })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("en");
  });

  it("switches automatically into phone mode on narrow COSMIC tiles (< 720px)", async () => {
    setViewportWidth(420);
    const user = userEvent.setup();
    const { api } = createMockApi();

    const { container } = render(
      <ApiProvider api={api}>
        <App />
      </ApiProvider>
    );

    await screen.findByText("Read Wails documentation");

    // Root enters mobile mode: bottom navigation present, desktop sidebar & right panel hidden
    expect(container.firstElementChild).toHaveAttribute("data-layout-mode", "mobile");
    expect(screen.getByLabelText("Bottom navigation")).toBeInTheDocument();
    expect(screen.queryByLabelText("Main navigation")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Goals and quick clock panel")).not.toBeInTheDocument();

    // Calendar automatically switches to single-day mode (no "Week" toggle crowding mobile)
    expect(screen.queryByRole("button", { name: /^Week$/i })).not.toBeInTheDocument();

    // Slide-over drawer opens Projects & Tags cleanly
    await user.click(screen.getByRole("button", { name: /Open projects and tags menu/i }));
    const drawer = screen.getByRole("dialog", { name: /Projects & Tags/i });
    expect(within(drawer).getByText("Study")).toBeInTheDocument();
    await user.click(within(drawer).getByRole("button", { name: /Study/i }));

    // Bottom nav switches tabs smoothly
    await user.click(screen.getByRole("button", { name: /^Clock$/i }));
    expect(await screen.findByText(/excluded from productivity history/i)).toBeInTheDocument();
  });
});
