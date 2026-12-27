import { useCallback, useEffect, useState } from "react";
import { useApi } from "./api/context";
import type {
  Alarm,
  CountdownTimer,
  Goal,
  GoalProgress,
  GoogleCalendarInfo,
  GoogleSyncResult,
  GoogleSyncStatus,
  ManualEntryInput,
  Project,
  RingingAlarm,
  Settings,
  StartTrackerInput,
  StatsSummary,
  Tag,
  TimeEntry,
  TrackerState,
  UpdateEntryInput,
} from "./api/types";
import { AlertBanners } from "./components/AlertBanners";
import { FocusModeOverlay } from "./components/FocusModeOverlay";
import { MobileBottomNav, MobileDrawer, MobileHeader } from "./components/MobileNav";
import { Sidebar, type NavTab } from "./components/Sidebar";
import { TrackerBar } from "./components/TrackerBar";
import type { CalendarSlotSelection } from "./features/calendar/CalendarView";
import { ClockView } from "./features/clock/ClockView";
import { AlarmModal } from "./features/modals/AlarmModal";
import { EntryModal } from "./features/modals/EntryModal";
import { GoalModal } from "./features/modals/GoalModal";
import { ProjectModal } from "./features/modals/ProjectModal";
import { SettingsView } from "./features/settings/SettingsView";
import { StatsView } from "./features/stats/StatsView";
import { WorkspaceView } from "./features/workspace/WorkspaceView";
import { useViewport } from "./hooks/useViewport";
import { I18nProvider } from "./i18n/context";
import { getTranslations, normalizeLanguage } from "./i18n/translations";
import { isoToLocalDateKey, localDateKey } from "./lib/format";

const DEFAULT_SETTINGS: Settings = {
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
  googleSyncEnabled: false,
  googleCalendarId: "",
  googleCalendarName: "",
};

const DEFAULT_GOOGLE_STATUS: GoogleSyncStatus = {
  configured: false,
  clientId: "",
  hasClientSecret: false,
  connected: false,
  authInProgress: false,
  accountEmail: "",
  selectedCalendarId: "",
  selectedCalendarName: "",
  syncEnabled: false,
  pendingCount: 0,
  lastSyncAt: "",
  lastSyncError: "",
};

const DEFAULT_TRACKER: TrackerState = {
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

export function App() {
  const api = useApi();
  const { isMobile: viewportMobile, isWide } = useViewport();

  const [platform, setPlatform] = useState<string>("linux");
  const isPhoneAppMode = viewportMobile || platform === "android";

  const [activeTab, setActiveTab] = useState<NavTab>("workspace");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [focusModeOpen, setFocusModeOpen] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);

  const [tracker, setTracker] = useState<TrackerState>(DEFAULT_TRACKER);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [googleStatus, setGoogleStatus] = useState<GoogleSyncStatus>(DEFAULT_GOOGLE_STATUS);
  const [googleCalendars, setGoogleCalendars] = useState<GoogleCalendarInfo[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [goalProgress, setGoalProgress] = useState<GoalProgress[]>([]);
  const [timers, setTimers] = useState<CountdownTimer[]>([]);
  const [alarms, setAlarms] = useState<Alarm[]>([]);
  const [ringingAlarms, setRingingAlarms] = useState<RingingAlarm[]>([]);
  const [statsPeriod, setStatsPeriod] = useState<"today" | "week" | "month">("week");
  const [statsSummary, setStatsSummary] = useState<StatsSummary | null>(null);
  const [weekSummary, setWeekSummary] = useState<StatsSummary | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Modals
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<TimeEntry | null>(null);
  const [entryInitialSlot, setEntryInitialSlot] = useState<CalendarSlotSelection | null>(null);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [alarmModalOpen, setAlarmModalOpen] = useState(false);
  const [editingAlarm, setEditingAlarm] = useState<Alarm | null>(null);

  const lang = normalizeLanguage(settings.language);
  const t = getTranslations(lang);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // Sync native Android fullscreen / keep-awake with Focus Mode overlay (no-op on desktop).
  useEffect(() => {
    if (!isPhoneAppMode && focusModeOpen) {
      setFocusModeOpen(false);
      return;
    }
    void api.tracker.setFocusMode(focusModeOpen && isPhoneAppMode);
    return () => {
      if (focusModeOpen) {
        void api.tracker.setFocusMode(false);
      }
    };
  }, [api, focusModeOpen, isPhoneAppMode]);

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 3500);
    return () => window.clearTimeout(id);
  }, [notice]);

  const refreshEntriesAndGoals = useCallback(async () => {
    const [allEntries, progress, weekStats, gStatus] = await Promise.all([
      api.entries.list({
        fromDate: "",
        toDate: "",
        projectId: null,
        tagId: null,
        search: "",
        limit: 500,
      }),
      api.goals.getTodayProgress(),
      api.stats.getSummary("week"),
      api.gcal.getStatus(),
    ]);
    setEntries(allEntries);
    setGoalProgress(progress);
    setWeekSummary(weekStats);
    setGoogleStatus(gStatus);
  }, [api]);

  const refreshStats = useCallback(
    async (period: "today" | "week" | "month") => {
      const summary = await api.stats.getSummary(period);
      setStatsSummary(summary);
      if (period === "week") setWeekSummary(summary);
    },
    [api]
  );

  const refreshCatalog = useCallback(async () => {
    const [projList, tagList] = await Promise.all([
      api.projects.listProjects(true),
      api.projects.listTags(),
    ]);
    setProjects(projList);
    setTags(tagList);
  }, [api]);

  const refreshClock = useCallback(async () => {
    const [timerList, alarmList, ringingList] = await Promise.all([
      api.clock.listTimers(),
      api.clock.listAlarms(),
      api.clock.listRingingAlarms(),
    ]);
    setTimers(timerList);
    setAlarms(alarmList);
    setRingingAlarms(ringingList);
  }, [api]);

  const refreshGoogleCalendars = useCallback(async () => {
    const cals = await api.gcal.listCalendars();
    setGoogleCalendars(cals);
  }, [api]);

  // Initial load
  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const [st, cfg, plat, gStatus] = await Promise.all([
          api.tracker.getState(),
          api.settings.get(),
          api.settings.getPlatform(),
          api.gcal.getStatus(),
        ]);
        if (!mounted) return;
        setTracker(st);
        setPlatform(plat || "linux");
        setSettings({ ...DEFAULT_SETTINGS, ...cfg, language: normalizeLanguage(cfg.language) });
        setGoogleStatus(gStatus);
        await Promise.all([
          refreshCatalog(),
          refreshEntriesAndGoals(),
          refreshClock(),
          refreshStats(statsPeriod),
        ]);
        if (mounted && gStatus.connected) {
          void api.gcal.listCalendars().then((cals) => {
            if (mounted) setGoogleCalendars(cals);
          }).catch(() => {});
        }
      } catch (err) {
        console.error("Failed to initialize Worklog:", err);
      }
    };
    void load();
    return () => {
      mounted = false;
    };
  }, [api, refreshCatalog, refreshClock, refreshEntriesAndGoals, refreshStats]);

  // Reload stats when period or tab changes to stats
  useEffect(() => {
    if (activeTab === "stats") {
      void refreshStats(statsPeriod);
    }
  }, [activeTab, statsPeriod, refreshStats]);

  // Subscribe to real-time Wails backend events
  useEffect(() => {
    const unsubs = [
      api.events.onTrackerTick((state) => {
        setTracker(state);
      }),
      api.events.onTrackerEntrySaved(() => {
        void refreshEntriesAndGoals();
        void refreshStats(statsPeriod);
      }),
      api.events.onTrackerPhaseCompleted(({ phase }) => {
        if (phase === "focus") {
          showNotice(t.tracker.noticePomodoroDone);
        } else {
          showNotice(t.tracker.noticeBreakDone);
        }
      }),
      api.events.onIdleDetected((prompt) => {
        setTracker((prev) => ({ ...prev, pendingIdle: prompt }));
      }),
      api.events.onTimerFinished((tm) => {
        showNotice(t.tracker.noticeTimerDone(tm.label));
      }),
      api.events.onTimersUpdated((updated) => {
        setTimers(updated);
      }),
      api.events.onAlarmTriggered((alarm) => {
        setRingingAlarms((prev) => {
          const filtered = prev.filter((a) => a.alarmId !== alarm.alarmId);
          return [...filtered, alarm];
        });
        void api.clock.listAlarms().then(setAlarms);
      }),
      api.events.onAlarmResolved(({ alarmId }) => {
        setRingingAlarms((prev) => prev.filter((a) => a.alarmId !== alarmId));
      }),
      api.events.onGoogleStatusChanged((st) => {
        setGoogleStatus(st);
        if (st.connected) {
          void api.gcal.listCalendars().then(setGoogleCalendars).catch(() => {});
        } else {
          setGoogleCalendars([]);
        }
      }),
    ];
    return () => {
      for (const unsub of unsubs) {
        if (typeof unsub === "function") unsub();
      }
    };
  }, [api, refreshEntriesAndGoals, refreshStats, statsPeriod, showNotice, t]);

  // Refresh live goal progress every 30s while a focus timer is running
  useEffect(() => {
    if (!tracker.active) return;
    const id = window.setInterval(() => {
      void api.goals.getTodayProgress().then(setGoalProgress);
    }, 30_000);
    return () => window.clearInterval(id);
  }, [api, tracker.active]);

  // Keyboard shortcut: Ctrl+M toggles sidebar on desktop
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "m") {
        e.preventDefault();
        setSidebarCollapsed((c) => !c);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const todayKey = localDateKey();
  const todayEntries = entries.filter((e) => isoToLocalDateKey(e.startedAt) === todayKey);
  const todayTotalSeconds =
    todayEntries.reduce((s, e) => s + e.durationSeconds, 0) +
    (tracker.active && (tracker.mode === "stopwatch" || tracker.phase === "focus")
      ? tracker.elapsedSeconds
      : 0);
  const runningTimersCount = timers.filter((tm) => tm.status === "running").length;
  const selectedProject = projects.find((p) => p.id === selectedProjectId) ?? null;

  // --- Handlers ---
  const handleStartTracker = async (input: StartTrackerInput) => {
    setTracker(await api.tracker.start(input));
  };

  const handleUpdateActive = async (
    description: string,
    projectId: number | null,
    tagIds: number[]
  ) => {
    setTracker(await api.tracker.updateActive(description, projectId, tagIds));
  };

  const handlePause = async () => {
    setTracker(await api.tracker.pause());
  };

  const handleResume = async () => {
    setTracker(await api.tracker.resume());
  };

  const handleSkipPhase = async () => {
    setTracker(await api.tracker.skipPhase());
    await refreshEntriesAndGoals();
  };

  const handleStop = async () => {
    const saved = await api.tracker.stop();
    setTracker(await api.tracker.getState());
    await refreshEntriesAndGoals();
    if (activeTab === "stats") await refreshStats(statsPeriod);
    if (!saved && settings.minEntryDurationSeconds > 0) {
      showNotice(t.tracker.noticeShortSession(settings.minEntryDurationSeconds));
    }
  };

  const handleDiscard = async () => {
    setTracker(await api.tracker.discard());
  };

  const handleResolveIdle = async (
    action: "keep" | "discard_and_continue" | "discard_and_stop"
  ) => {
    const st = await api.tracker.resolveIdle(action);
    setTracker(st);
    if (action === "discard_and_stop") {
      await refreshEntriesAndGoals();
    }
  };

  const handleContinueEntry = async (entryId: number) => {
    const st = await api.tracker.continueEntry(entryId);
    setTracker(st);
    setActiveTab("workspace");
  };

  const handleCreateManualEntry = async (input: ManualEntryInput) => {
    await api.entries.createManual(input);
    await refreshEntriesAndGoals();
    if (activeTab === "stats") await refreshStats(statsPeriod);
  };

  const handleUpdateEntry = async (input: UpdateEntryInput) => {
    await api.entries.update(input);
    await refreshEntriesAndGoals();
    if (activeTab === "stats") await refreshStats(statsPeriod);
  };

  const handleDeleteEntry = async (id: number) => {
    await api.entries.delete(id);
    await refreshEntriesAndGoals();
    if (activeTab === "stats") await refreshStats(statsPeriod);
  };

  const handleSaveProject = async (data: {
    id?: number;
    name: string;
    color: string;
    archived: boolean;
  }) => {
    if (data.id) {
      await api.projects.updateProject(data.id, data.name, data.color, data.archived);
    } else {
      await api.projects.createProject(data.name, data.color);
    }
    await Promise.all([refreshCatalog(), refreshEntriesAndGoals()]);
  };

  const handleDeleteProject = async (id: number) => {
    await api.projects.deleteProject(id);
    if (selectedProjectId === id) setSelectedProjectId(null);
    await Promise.all([refreshCatalog(), refreshEntriesAndGoals()]);
  };

  const handleCreateTag = async (name: string) => {
    await api.projects.createTag(name, "#666666");
    await refreshCatalog();
  };

  const handleDeleteTag = async (id: number) => {
    await api.projects.deleteTag(id);
    await Promise.all([refreshCatalog(), refreshEntriesAndGoals()]);
  };

  const handleSaveGoal = async (data: {
    id: number;
    projectId: number | null;
    targetType: "minutes" | "pomodoros";
    targetValue: number;
    active: boolean;
  }) => {
    await api.goals.saveGoal(
      data.id,
      data.projectId,
      data.targetType,
      data.targetValue,
      data.active
    );
    await refreshEntriesAndGoals();
  };

  const handleDeleteGoal = async (id: number) => {
    await api.goals.deleteGoal(id);
    await refreshEntriesAndGoals();
  };

  const handleCreateTimer = async (label: string, durationSec: number, autoStart: boolean) => {
    await api.clock.createTimer(label, durationSec, autoStart);
    setTimers(await api.clock.listTimers());
  };

  const handleStartTimer = async (id: number) => {
    await api.clock.startTimer(id);
    setTimers(await api.clock.listTimers());
  };

  const handlePauseTimer = async (id: number) => {
    await api.clock.pauseTimer(id);
    setTimers(await api.clock.listTimers());
  };

  const handleResetTimer = async (id: number) => {
    await api.clock.resetTimer(id);
    setTimers(await api.clock.listTimers());
  };

  const handleDeleteTimer = async (id: number) => {
    await api.clock.deleteTimer(id);
    setTimers(await api.clock.listTimers());
  };

  const handleSaveAlarm = async (alarm: Alarm) => {
    await api.clock.saveAlarm(alarm);
    setAlarms(await api.clock.listAlarms());
  };

  const handleToggleAlarm = async (id: number, enabled: boolean) => {
    await api.clock.setAlarmEnabled(id, enabled);
    setAlarms(await api.clock.listAlarms());
  };

  const handleDeleteAlarm = async (id: number) => {
    await api.clock.deleteAlarm(id);
    setAlarms(await api.clock.listAlarms());
    setRingingAlarms((prev) => prev.filter((a) => a.alarmId !== id));
  };

  const handleDismissAlarm = async (alarmId: number) => {
    await api.clock.dismissAlarm(alarmId);
    setRingingAlarms((prev) => prev.filter((a) => a.alarmId !== alarmId));
  };

  const handleSnoozeAlarm = async (alarmId: number) => {
    await api.clock.snoozeAlarm(alarmId);
    setRingingAlarms((prev) => prev.filter((a) => a.alarmId !== alarmId));
  };

  const handleSaveSettings = async (cfg: Settings) => {
    const saved = await api.settings.save(cfg);
    setSettings({ ...DEFAULT_SETTINGS, ...saved, language: normalizeLanguage(saved.language) });
    if (!tracker.active) {
      setTracker(await api.tracker.getState());
    }
  };

  // --- Google Calendar Handlers ---
  const handleSaveGoogleCredentials = async (clientId: string, clientSecret: string) => {
    setGoogleStatus(await api.gcal.saveCredentials(clientId, clientSecret));
  };

  const handleImportGoogleCredentials = async (rawJson: string) => {
    setGoogleStatus(await api.gcal.importCredentialsJSON(rawJson));
  };

  const handleStartGoogleAuth = async (): Promise<string> => {
    const url = await api.gcal.startAuth();
    setGoogleStatus(await api.gcal.getStatus());
    return url;
  };

  const handleCancelGoogleAuth = async () => {
    await api.gcal.cancelAuth();
    setGoogleStatus(await api.gcal.getStatus());
  };

  const handleDisconnectGoogle = async () => {
    setGoogleStatus(await api.gcal.disconnect());
    setGoogleCalendars([]);
  };

  const handleSelectGoogleCalendar = async (calendarId: string, calendarName: string) => {
    setGoogleStatus(await api.gcal.selectCalendar(calendarId, calendarName));
  };

  const handleToggleGoogleAutoSync = async (enabled: boolean) => {
    setGoogleStatus(await api.gcal.setSyncEnabled(enabled));
  };

  const handleSyncGooglePending = async (): Promise<GoogleSyncResult> => {
    const res = await api.gcal.syncPending();
    await refreshEntriesAndGoals();
    return res;
  };

  const openManualEntry = (slot: CalendarSlotSelection | null = null) => {
    setEditingEntry(null);
    setEntryInitialSlot(slot);
    setEntryModalOpen(true);
  };

  const openEditEntry = (entry: TimeEntry) => {
    setEditingEntry(entry);
    setEntryInitialSlot(null);
    setEntryModalOpen(true);
  };

  return (
    <I18nProvider language={lang}>
      <div
        data-layout-mode={isPhoneAppMode ? "mobile" : isWide ? "wide" : "compact"}
        className="flex h-screen w-screen overflow-hidden bg-white text-[#202020]"
      >
        {/* Desktop Left Sidebar (hidden in phone / Android mode) */}
        {!isPhoneAppMode && (
          <Sidebar
            activeTab={activeTab}
            selectedProjectId={selectedProjectId}
            collapsed={sidebarCollapsed}
            projects={projects}
            tags={tags}
            todayEntryCount={todayEntries.length}
            runningTimersCount={runningTimersCount}
            onSelectTab={setActiveTab}
            onSelectProject={setSelectedProjectId}
            onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
            onOpenNewProject={() => {
              setEditingProject(null);
              setProjectModalOpen(true);
            }}
            onCreateTag={handleCreateTag}
            onDeleteTag={handleDeleteTag}
          />
        )}

        {/* Main Column */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-white">
          {/* Phone mode compact header */}
          {isPhoneAppMode && (
            <MobileHeader
              todayTotalSeconds={todayTotalSeconds}
              selectedProject={selectedProject}
              onOpenDrawer={() => setMobileDrawerOpen(true)}
              onOpenManualEntry={() => openManualEntry(null)}
              onOpenFocusMode={() => setFocusModeOpen(true)}
            />
          )}

          {/* Persistent global alerts (ringing alarms / idle detection) */}
          <AlertBanners
            ringingAlarms={ringingAlarms}
            pendingIdle={tracker.pendingIdle}
            onDismissAlarm={handleDismissAlarm}
            onSnoozeAlarm={handleSnoozeAlarm}
            onResolveIdle={handleResolveIdle}
          />

          {/* Always-accessible top Tracker Bar */}
          {(!isPhoneAppMode || activeTab === "workspace" || tracker.active) && (
            <TrackerBar
              tracker={tracker}
              settings={settings}
              projects={projects}
              tags={tags}
              isMobile={isPhoneAppMode}
              onOpenFocusMode={isPhoneAppMode ? () => setFocusModeOpen(true) : undefined}
              onStartTracker={handleStartTracker}
              onUpdateActive={handleUpdateActive}
              onPause={handlePause}
              onResume={handleResume}
              onSkipPhase={handleSkipPhase}
              onStop={handleStop}
              onDiscard={handleDiscard}
            />
          )}

          {/* Active View */}
          <main
            className={`min-h-0 flex-1 ${
              activeTab === "workspace" ? "overflow-hidden" : "overflow-y-auto"
            }`}
          >
            {activeTab === "workspace" && (
              <WorkspaceView
                entries={entries}
                projects={projects}
                tags={tags}
                tracker={tracker}
                goalProgress={goalProgress}
                weekSummary={weekSummary}
                timers={timers}
                alarms={alarms}
                selectedProjectId={selectedProjectId}
                isMobile={isPhoneAppMode}
                isWide={isWide && !isPhoneAppMode}
                onSelectProject={setSelectedProjectId}
                onSelectCalendarSlot={(slot) => openManualEntry(slot)}
                onContinueEntry={handleContinueEntry}
                onOpenManualEntry={() => openManualEntry(null)}
                onEditEntry={openEditEntry}
                onDeleteEntry={handleDeleteEntry}
                onOpenGoalModal={(goal) => {
                  setEditingGoal(goal);
                  setGoalModalOpen(true);
                }}
                onDeleteGoal={handleDeleteGoal}
                onCreateQuickTimer={handleCreateTimer}
                onStartTimer={handleStartTimer}
                onPauseTimer={handlePauseTimer}
                onResetTimer={handleResetTimer}
                onDeleteTimer={handleDeleteTimer}
                onToggleAlarm={handleToggleAlarm}
                onOpenClockTab={() => setActiveTab("clock")}
              />
            )}

            {activeTab === "clock" && (
              <ClockView
                timers={timers}
                alarms={alarms}
                onCreateTimer={handleCreateTimer}
                onStartTimer={handleStartTimer}
                onPauseTimer={handlePauseTimer}
                onResetTimer={handleResetTimer}
                onDeleteTimer={handleDeleteTimer}
                onOpenAlarmModal={(alarm) => {
                  setEditingAlarm(alarm);
                  setAlarmModalOpen(true);
                }}
                onToggleAlarm={handleToggleAlarm}
                onDeleteAlarm={handleDeleteAlarm}
              />
            )}

            {activeTab === "stats" && (
              <StatsView
                period={statsPeriod}
                summary={statsSummary}
                onChangePeriod={setStatsPeriod}
              />
            )}

            {activeTab === "settings" && (
              <SettingsView
                settings={settings}
                projects={projects}
                googleStatus={googleStatus}
                googleCalendars={googleCalendars}
                onSaveSettings={handleSaveSettings}
                onTestSound={(cue) => api.clock.testSound(cue)}
                onEditProject={(project) => {
                  setEditingProject(project);
                  setProjectModalOpen(true);
                }}
                onDeleteProject={handleDeleteProject}
                onSaveGoogleCredentials={handleSaveGoogleCredentials}
                onImportGoogleCredentials={handleImportGoogleCredentials}
                onStartGoogleAuth={handleStartGoogleAuth}
                onCancelGoogleAuth={handleCancelGoogleAuth}
                onDisconnectGoogle={handleDisconnectGoogle}
                onRefreshGoogleCalendars={refreshGoogleCalendars}
                onSelectGoogleCalendar={handleSelectGoogleCalendar}
                onToggleGoogleAutoSync={handleToggleGoogleAutoSync}
                onSyncGooglePending={handleSyncGooglePending}
              />
            )}
          </main>

          {/* Phone mode bottom tab bar */}
          {isPhoneAppMode && (
            <MobileBottomNav
              activeTab={activeTab}
              runningTimersCount={runningTimersCount}
              onSelectTab={setActiveTab}
            />
          )}
        </div>

        {/* Fullscreen Focus Mode Overlay (Phone Mode / Android APK only) */}
        {isPhoneAppMode && (
          <FocusModeOverlay
            open={focusModeOpen}
            tracker={tracker}
            settings={settings}
            projects={projects}
            onClose={() => setFocusModeOpen(false)}
            onStartTracker={handleStartTracker}
            onUpdateActive={handleUpdateActive}
            onPause={handlePause}
            onResume={handleResume}
            onSkipPhase={handleSkipPhase}
            onStop={handleStop}
            onDiscard={handleDiscard}
          />
        )}

        {/* Phone mode Projects & Tags slide-over drawer */}
        <MobileDrawer
          open={mobileDrawerOpen}
          projects={projects}
          tags={tags}
          selectedProjectId={selectedProjectId}
          onClose={() => setMobileDrawerOpen(false)}
          onSelectProject={(pid) => {
            setSelectedProjectId(pid);
            setActiveTab("workspace");
          }}
          onOpenNewProject={() => {
            setEditingProject(null);
            setProjectModalOpen(true);
          }}
          onCreateTag={handleCreateTag}
          onDeleteTag={handleDeleteTag}
        />

        {/* Modals */}
        <EntryModal
          open={entryModalOpen}
          entry={editingEntry}
          initialSlot={entryInitialSlot}
          projects={projects}
          tags={tags}
          defaultProjectId={selectedProjectId}
          onClose={() => {
            setEntryModalOpen(false);
            setEntryInitialSlot(null);
          }}
          onCreate={handleCreateManualEntry}
          onUpdate={handleUpdateEntry}
          onDelete={handleDeleteEntry}
        />

        <ProjectModal
          open={projectModalOpen}
          project={editingProject}
          onClose={() => setProjectModalOpen(false)}
          onSave={handleSaveProject}
        />

        <GoalModal
          open={goalModalOpen}
          goal={editingGoal}
          projects={projects}
          onClose={() => setGoalModalOpen(false)}
          onSave={handleSaveGoal}
        />

        <AlarmModal
          open={alarmModalOpen}
          alarm={editingAlarm}
          onClose={() => setAlarmModalOpen(false)}
          onSave={handleSaveAlarm}
        />

        {notice && (
          <div
            role="status"
            className={`fixed right-4 z-40 rounded-md border border-[#DCDCDC] bg-white px-3.5 py-2 text-[12.5px] text-[#202020] shadow-[0_6px_20px_rgba(0,0,0,0.08)] ${
              isPhoneAppMode ? "bottom-16 left-4" : "bottom-5"
            }`}
          >
            {notice}
          </div>
        )}
      </div>
    </I18nProvider>
  );
}

export default App;
