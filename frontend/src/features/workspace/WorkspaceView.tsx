import { useMemo, useState } from "react";
import {
  AlarmClock,
  CalendarDays,
  Check,
  List,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Target,
  Timer,
  Trash2,
  X,
} from "lucide-react";
import type {
  Alarm,
  CountdownTimer,
  Goal,
  GoalProgress,
  Project,
  StatsSummary,
  Tag,
  TimeEntry,
  TrackerState,
} from "../../api/types";
import { EntryRow } from "../../components/EntryRow";
import { useI18n } from "../../i18n/context";
import {
  formatClock,
  formatDayHeading,
  formatDurationHuman,
  formatWeekdaysMask,
  isoToLocalDateKey,
  localDateKey,
} from "../../lib/format";
import { CalendarView, type CalendarSlotSelection } from "../calendar/CalendarView";

interface WorkspaceViewProps {
  entries: TimeEntry[];
  projects: Project[];
  tags: Tag[];
  tracker: TrackerState;
  goalProgress: GoalProgress[];
  weekSummary: StatsSummary | null;
  timers: CountdownTimer[];
  alarms: Alarm[];
  selectedProjectId: number | null;
  isMobile: boolean;
  isWide: boolean;
  onSelectProject: (projectId: number | null) => void;
  onSelectCalendarSlot: (slot: CalendarSlotSelection) => void;
  onContinueEntry: (entryId: number) => Promise<void>;
  onOpenManualEntry: () => void;
  onEditEntry: (entry: TimeEntry) => void;
  onDeleteEntry: (entryId: number) => Promise<void>;
  onOpenGoalModal: (goal: Goal | null) => void;
  onDeleteGoal: (goalId: number) => Promise<void>;
  onCreateQuickTimer: (label: string, durationSeconds: number, autoStart: boolean) => Promise<void>;
  onStartTimer: (id: number) => Promise<void>;
  onPauseTimer: (id: number) => Promise<void>;
  onResetTimer: (id: number) => Promise<void>;
  onDeleteTimer: (id: number) => Promise<void>;
  onToggleAlarm: (id: number, enabled: boolean) => Promise<void>;
  onOpenClockTab: () => void;
}

const QUICK_TIMERS = [
  { label: "5m", sec: 300 },
  { label: "10m", sec: 600 },
  { label: "15m", sec: 900 },
  { label: "30m", sec: 1800 },
];

export function WorkspaceView({
  entries,
  projects,
  tags,
  tracker,
  goalProgress,
  weekSummary,
  timers,
  alarms,
  selectedProjectId,
  isMobile,
  isWide,
  onSelectProject,
  onSelectCalendarSlot,
  onContinueEntry,
  onOpenManualEntry,
  onEditEntry,
  onDeleteEntry,
  onOpenGoalModal,
  onDeleteGoal,
  onCreateQuickTimer,
  onStartTimer,
  onPauseTimer,
  onResetTimer,
  onDeleteTimer,
  onToggleAlarm,
  onOpenClockTab,
}: WorkspaceViewProps) {
  const { lang, t } = useI18n();
  const [subView, setSubView] = useState<"calendar" | "list">("calendar");
  const [rightPanelOpen, setRightPanelOpen] = useState(true);

  // List filters
  const [range, setRange] = useState<"today" | "7d" | "30d" | "all">("7d");
  const [selectedTagId, setSelectedTagId] = useState<number | null>(null);
  const [search, setSearch] = useState("");

  const todayKey = localDateKey();
  const selectedProject = projects.find((p) => p.id === selectedProjectId) ?? null;

  const todayEntries = useMemo(
    () => entries.filter((e) => isoToLocalDateKey(e.startedAt) === todayKey),
    [entries, todayKey]
  );

  const todayTotalSeconds = useMemo(() => {
    const logged = todayEntries.reduce((s, e) => s + e.durationSeconds, 0);
    const live =
      tracker.active && (tracker.mode === "stopwatch" || tracker.phase === "focus")
        ? tracker.elapsedSeconds
        : 0;
    return logged + live;
  }, [todayEntries, tracker.active, tracker.mode, tracker.phase, tracker.elapsedSeconds]);

  const filteredListEntries = useMemo(() => {
    let minKey = "";
    if (range === "today") {
      minKey = todayKey;
    } else if (range === "7d" || range === "30d") {
      const d = new Date();
      d.setDate(d.getDate() - (range === "7d" ? 6 : 29));
      minKey = localDateKey(d);
    }
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (selectedProjectId !== null && e.projectId !== selectedProjectId) return false;
      if (selectedTagId !== null && !e.tags.some((tg) => tg.id === selectedTagId)) return false;
      if (minKey && isoToLocalDateKey(e.startedAt) < minKey) return false;
      if (
        q &&
        !e.description.toLowerCase().includes(q) &&
        !e.projectName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [entries, range, todayKey, selectedProjectId, selectedTagId, search]);

  const groupedByDay = useMemo(() => {
    const map = new Map<string, TimeEntry[]>();
    for (const e of filteredListEntries) {
      const k = isoToLocalDateKey(e.startedAt);
      const list = map.get(k) ?? [];
      list.push(e);
      map.set(k, list);
    }
    return Array.from(map.entries()).sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [filteredListEntries]);

  const showRightPanel = isWide && rightPanelOpen;

  return (
    <div className="flex h-full min-h-0 w-full overflow-hidden bg-white">
      {/* Main expanding workspace (Calendar OR Unified Today+History List) */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Compact workspace sub-header */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#EFEFEF] bg-[#FCFAF8] px-4 py-2 lg:px-5">
          <div className="flex items-center gap-2">
            {/* View Switcher: Calendar | List */}
            <div className="inline-flex rounded-md bg-[#EFECE8] p-0.5 text-[12px]">
              <button
                type="button"
                onClick={() => setSubView("calendar")}
                className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-medium transition-colors ${
                  subView === "calendar"
                    ? "bg-white text-[#202020] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                    : "text-[#666666] hover:text-[#202020]"
                }`}
              >
                <CalendarDays className="h-3.5 w-3.5" />
                {t.workspace.calendar}
              </button>
              <button
                type="button"
                onClick={() => setSubView("list")}
                className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-medium transition-colors ${
                  subView === "list"
                    ? "bg-white text-[#202020] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                    : "text-[#666666] hover:text-[#202020]"
                }`}
              >
                <List className="h-3.5 w-3.5" />
                {t.workspace.list}
              </button>
            </div>

            {selectedProject && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5E5] bg-white px-2.5 py-0.5 text-[12px] font-medium text-[#202020]">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: selectedProject.color }}
                />
                {selectedProject.name}
                <button
                  type="button"
                  onClick={() => onSelectProject(null)}
                  aria-label={t.workspace.clearProjectFilter}
                  className="text-[#8F8F8F] hover:text-[#DC4C3E]"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {!isMobile && (
              <span className="tabular-nums text-[12.5px] text-[#666666]">
                {t.workspace.todayLabel}:{" "}
                <strong className="font-semibold text-[#202020]">
                  {formatDurationHuman(todayTotalSeconds)}
                </strong>
              </span>
            )}

            <button
              type="button"
              onClick={onOpenManualEntry}
              className="inline-flex items-center gap-1 rounded-md border border-[#E2E2E2] bg-white px-2.5 py-1 text-[12px] font-medium text-[#202020] hover:border-[#DC4C3E] hover:text-[#DC4C3E]"
            >
              <Plus className="h-3.5 w-3.5" />
              {isMobile ? t.workspace.manualShort : t.workspace.manual}
            </button>

            {isWide && (
              <button
                type="button"
                onClick={() => setRightPanelOpen((o) => !o)}
                aria-label={rightPanelOpen ? t.workspace.hidePanel : t.workspace.showPanel}
                title={rightPanelOpen ? t.workspace.hidePanel : t.workspace.showPanel}
                className="rounded-md p-1.5 text-[#666666] hover:bg-[#EFECE8] hover:text-[#202020]"
              >
                {rightPanelOpen ? (
                  <PanelRightClose className="h-4 w-4" />
                ) : (
                  <PanelRightOpen className="h-4 w-4" />
                )}
              </button>
            )}
          </div>
        </div>

        {/* Main view body */}
        {subView === "calendar" ? (
          <div className="min-h-0 flex-1 overflow-hidden">
            <CalendarView
              entries={entries}
              projects={projects}
              tracker={tracker}
              externalProjectFilter={selectedProjectId}
              isMobile={isMobile}
              onChangeProjectFilter={onSelectProject}
              onSelectSlot={onSelectCalendarSlot}
              onEditEntry={onEditEntry}
              onContinueEntry={onContinueEntry}
            />
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto px-4 py-4 lg:px-6 lg:py-5">
            {/* Inline Goals strip when right panel is hidden or on mobile/medium screens */}
            {!showRightPanel && (
              <section aria-label={t.workspace.dailyGoals} className="mb-5">
                <div className="mb-2 flex items-center justify-between">
                  <h2 className="flex items-center gap-1.5 text-[13px] font-semibold text-[#202020]">
                    <Target className="h-3.5 w-3.5 text-[#666666]" />
                    {t.workspace.dailyGoals}
                  </h2>
                  <button
                    type="button"
                    onClick={() => onOpenGoalModal(null)}
                    className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[12px] text-[#666666] hover:bg-[#F3F1EE] hover:text-[#202020]"
                  >
                    <Plus className="h-3 w-3" />
                    {t.workspace.newGoal}
                  </button>
                </div>
                {goalProgress.length > 0 && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {goalProgress.map((gp) => {
                      const label = gp.goal.projectName || t.workspace.globalGoal;
                      const unit =
                        gp.goal.targetType === "pomodoros"
                          ? t.common.pomodorosUnit
                          : t.common.minutesUnit;
                      return (
                        <div
                          key={gp.goal.id}
                          className="rounded-md border border-[#EBEBEB] bg-[#FCFAF8] px-3 py-2"
                        >
                          <div className="flex items-center justify-between gap-2 text-[12.5px]">
                            <span className="flex min-w-0 items-center gap-1.5 font-medium text-[#202020]">
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: gp.goal.projectColor || "#DC4C3E" }}
                              />
                              <span className="truncate">{label}</span>
                              {gp.completed && <Check className="h-3 w-3 text-[#299F4A]" />}
                            </span>
                            <span className="shrink-0 tabular-nums text-[11.5px] text-[#666666]">
                              {gp.currentValue}/{gp.goal.targetValue} {unit}
                            </span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EAE7E2]">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.min(100, gp.percent)}%`,
                                backgroundColor: gp.completed
                                  ? "#299F4A"
                                  : gp.goal.projectColor || "#DC4C3E",
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* List filter bar */}
            <div className="mb-5 flex flex-wrap items-center gap-2 border-b border-[#EBEBEB] pb-3.5">
              <div className="relative min-w-[160px] flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#8F8F8F]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t.workspace.searchPlaceholder}
                  className="w-full rounded-md border border-[#E0E0E0] bg-white py-1.5 pl-8 pr-3 text-[13px] text-[#202020] outline-none focus:border-[#DC4C3E]"
                />
              </div>

              <select
                aria-label={t.workspace.filterByTag}
                value={selectedTagId ?? ""}
                onChange={(e) => setSelectedTagId(e.target.value ? Number(e.target.value) : null)}
                className="rounded-md border border-[#E0E0E0] bg-white px-2.5 py-1.5 text-[12.5px] text-[#444444] outline-none focus:border-[#DC4C3E]"
              >
                <option value="">{t.common.allTags}</option>
                {tags.map((tg) => (
                  <option key={tg.id} value={tg.id}>
                    #{tg.name}
                  </option>
                ))}
              </select>

              <div className="inline-flex rounded-md bg-[#F5F3F0] p-0.5 text-[12px]">
                {(
                  [
                    ["today", t.workspace.rangeToday],
                    ["7d", t.workspace.range7d],
                    ["30d", t.workspace.range30d],
                    ["all", t.workspace.rangeAll],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setRange(val)}
                    className={`rounded px-2 py-1 font-medium ${
                      range === val
                        ? "bg-white text-[#202020] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                        : "text-[#666666] hover:text-[#202020]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Grouped entries list */}
            {groupedByDay.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-[14px] text-[#666666]">{t.workspace.noEntries}</p>
                <p className="mt-1 text-[12.5px] text-[#8F8F8F]">{t.workspace.noEntriesHint}</p>
              </div>
            ) : (
              <div className="space-y-6">
                {groupedByDay.map(([dateKey, dayEntries]) => {
                  const dayTotal = dayEntries.reduce((s, e) => s + e.durationSeconds, 0);
                  const dayPomos = dayEntries.reduce((s, e) => s + e.pomodoroCount, 0);
                  return (
                    <section key={dateKey}>
                      <div className="mb-1.5 flex items-baseline justify-between border-b border-[#EBEBEB] pb-1.5">
                        <h2 className="text-[13.5px] font-semibold text-[#202020]">
                          {formatDayHeading(dateKey, lang)}
                        </h2>
                        <div className="flex items-center gap-3 text-[12px] tabular-nums text-[#666666]">
                          {dayPomos > 0 && (
                            <span>
                              {dayPomos} {t.common.pomodoroUnitShort}
                            </span>
                          )}
                          <span className="font-semibold text-[#202020]">
                            {formatDurationHuman(dayTotal)}
                          </span>
                        </div>
                      </div>
                      <div>
                        {dayEntries.map((entry) => (
                          <EntryRow
                            key={entry.id}
                            entry={entry}
                            onContinue={onContinueEntry}
                            onEdit={onEditEntry}
                            onDelete={onDeleteEntry}
                          />
                        ))}
                      </div>
                    </section>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right Context Panel on wide screens (1080p / 1440p / 4K): Goals + Quick Summary + Quick Clock */}
      {showRightPanel && (
        <aside
          aria-label={t.workspace.panelLabel}
          className="flex w-[310px] shrink-0 flex-col divide-y divide-[#EFECE8] overflow-y-auto border-l border-[#EFECE8] bg-[#FCFAF8] 2xl:w-[360px]"
        >
          {/* 1. Daily Goals */}
          <section className="p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-[13px] font-semibold text-[#202020]">
                <Target className="h-3.5 w-3.5 text-[#666666]" />
                {t.workspace.dailyGoals}
              </h2>
              <button
                type="button"
                onClick={() => onOpenGoalModal(null)}
                className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[12px] text-[#666666] hover:bg-[#EFECE8] hover:text-[#202020]"
              >
                <Plus className="h-3 w-3" />
                {t.workspace.addGoalShort}
              </button>
            </div>

            {goalProgress.length === 0 ? (
              <p className="text-[12px] text-[#8F8F8F]">{t.workspace.noActiveGoals}</p>
            ) : (
              <div className="space-y-2.5">
                {goalProgress.map((gp) => {
                  const label = gp.goal.projectName || t.workspace.globalGoal;
                  const unit =
                    gp.goal.targetType === "pomodoros"
                      ? t.common.pomodorosUnit
                      : t.common.minutesUnit;
                  return (
                    <div
                      key={gp.goal.id}
                      className="group rounded-md border border-[#EAE7E2] bg-white px-3 py-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-1.5 text-[12.5px] font-medium text-[#202020]">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: gp.goal.projectColor || "#DC4C3E" }}
                          />
                          <span className="truncate">{label}</span>
                          {gp.completed && <Check className="h-3.5 w-3.5 shrink-0 text-[#299F4A]" />}
                        </span>
                        <div className="flex shrink-0 items-center gap-1">
                          <span className="tabular-nums text-[11.5px] text-[#666666]">
                            {gp.currentValue}/{gp.goal.targetValue} {unit}
                          </span>
                          <button
                            type="button"
                            onClick={() => onOpenGoalModal(gp.goal)}
                            aria-label={t.workspace.editGoal(label)}
                            className="hidden rounded p-0.5 text-[#8F8F8F] hover:text-[#202020] group-hover:inline"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteGoal(gp.goal.id)}
                            aria-label={t.workspace.removeGoal(label)}
                            className="hidden rounded p-0.5 text-[#8F8F8F] hover:text-[#DC4C3E] group-hover:inline"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#F0EFEA]">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.min(100, gp.percent)}%`,
                            backgroundColor: gp.completed
                              ? "#299F4A"
                              : gp.goal.projectColor || "#DC4C3E",
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 2. Quick Week Breakdown */}
          <section className="p-4">
            <div className="mb-2.5 flex items-baseline justify-between">
              <h2 className="text-[13px] font-semibold text-[#202020]">{t.workspace.currentWeek}</h2>
              <span className="tabular-nums text-[12px] font-semibold text-[#202020]">
                {formatDurationHuman(weekSummary?.totalSeconds ?? 0)}
              </span>
            </div>

            {weekSummary && weekSummary.byProject.length > 0 ? (
              <div className="space-y-2">
                {weekSummary.byProject.slice(0, 5).map((p, idx) => (
                  <div key={p.projectId ?? `none-${idx}`}>
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="flex min-w-0 items-center gap-1.5 text-[#444444]">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: p.projectColor }}
                        />
                        <span className="truncate">{p.projectName || t.common.noProject}</span>
                      </span>
                      <span className="shrink-0 tabular-nums text-[#666666]">
                        {formatDurationHuman(p.totalSeconds)}
                      </span>
                    </div>
                    <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[#ECEAE6]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, p.percent)}%`,
                          backgroundColor: p.projectColor,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[12px] text-[#8F8F8F]">{t.workspace.noWeekEntries}</p>
            )}
          </section>

          {/* 3. Quick Timers & Upcoming Alarms */}
          <section className="p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-[13px] font-semibold text-[#202020]">
                <Timer className="h-3.5 w-3.5 text-[#666666]" />
                {t.workspace.quickTimer}
              </h2>
              <button
                type="button"
                onClick={onOpenClockTab}
                className="text-[11.5px] font-medium text-[#DC4C3E] hover:underline"
              >
                {t.workspace.openClock}
              </button>
            </div>

            <div className="mb-3 grid grid-cols-4 gap-1.5">
              {QUICK_TIMERS.map((qt) => (
                <button
                  key={qt.sec}
                  type="button"
                  onClick={() => onCreateQuickTimer(qt.label, qt.sec, true)}
                  className="rounded border border-[#E4E1DC] bg-white py-1 text-[12px] font-medium text-[#444444] hover:border-[#DC4C3E] hover:text-[#DC4C3E]"
                >
                  +{qt.label}
                </button>
              ))}
            </div>

            {timers.length > 0 && (
              <div className="mb-4 space-y-1.5">
                {timers.slice(0, 3).map((tm) => {
                  const running = tm.status === "running";
                  return (
                    <div
                      key={tm.id}
                      className="flex items-center justify-between rounded-md border border-[#EAE7E2] bg-white px-2.5 py-1.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[11.5px] text-[#666666]">
                          {tm.label || t.workspace.timerFallback}
                        </p>
                        <p className="tabular-nums text-[14px] font-semibold text-[#202020]">
                          {formatClock(tm.remainingSeconds, tm.durationSeconds >= 3600)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => (running ? onPauseTimer(tm.id) : onStartTimer(tm.id))}
                          aria-label={running ? t.workspace.pauseTimer : t.workspace.startTimer}
                          className="rounded p-1 text-[#444444] hover:bg-[#F3F1EE]"
                        >
                          {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => onResetTimer(tm.id)}
                          aria-label={t.workspace.resetTimer}
                          className="rounded p-1 text-[#666666] hover:bg-[#F3F1EE]"
                        >
                          <RotateCcw className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTimer(tm.id)}
                          aria-label={t.workspace.deleteTimer}
                          className="rounded p-1 text-[#8F8F8F] hover:text-[#DC4C3E]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Quick Alarms overview */}
            <div className="border-t border-[#EFECE8] pt-3">
              <div className="mb-2 flex items-center gap-1.5 text-[12.5px] font-semibold text-[#202020]">
                <AlarmClock className="h-3.5 w-3.5 text-[#666666]" />
                {t.workspace.alarms}
              </div>
              {alarms.length === 0 ? (
                <p className="text-[12px] text-[#8F8F8F]">{t.workspace.noSavedAlarms}</p>
              ) : (
                <div className="space-y-1.5">
                  {alarms.slice(0, 4).map((a) => {
                    const hhmm = `${String(a.hour).padStart(2, "0")}:${String(a.minute).padStart(
                      2,
                      "0"
                    )}`;
                    return (
                      <div
                        key={a.id}
                        className="flex items-center justify-between rounded-md border border-[#EAE7E2] bg-white px-2.5 py-1.5"
                      >
                        <div className="min-w-0">
                          <span className="tabular-nums text-[13.5px] font-semibold text-[#202020]">
                            {hhmm}
                          </span>
                          <span className="ml-1.5 truncate text-[11.5px] text-[#666666]">
                            {a.label || formatWeekdaysMask(a.weekdaysMask, lang)}
                          </span>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={a.enabled}
                          aria-label={t.workspace.toggleAlarm(hhmm)}
                          onClick={() => onToggleAlarm(a.id, !a.enabled)}
                          className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                            a.enabled ? "bg-[#DC4C3E]" : "bg-[#D4D4D4]"
                          }`}
                        >
                          <span
                            className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                              a.enabled ? "translate-x-3.5" : "translate-x-0.5"
                            }`}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </aside>
      )}
    </div>
  );
}
