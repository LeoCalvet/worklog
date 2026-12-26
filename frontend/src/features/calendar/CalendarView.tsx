import { useEffect, useMemo, useRef, useState } from "react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Minus,
  Play,
  Plus,
} from "lucide-react";
import type { Project, TimeEntry, TrackerState } from "../../api/types";
import { useI18n } from "../../i18n/context";
import {
  formatClock,
  formatDurationHuman,
  formatTimeRange,
  localDateKey,
} from "../../lib/format";
import {
  formatWeekRangeLabel,
  getWeekDays,
  layoutDayEntries,
  minutesToHHMM,
  snapMinutes,
  startOfIsoWeek,
} from "./calendarLayout";

export interface CalendarSlotSelection {
  date: string;
  startTime: string;
  endTime: string;
}

interface CalendarViewProps {
  entries: TimeEntry[];
  projects: Project[];
  tracker: TrackerState;
  externalProjectFilter?: number | null;
  isMobile?: boolean;
  onChangeProjectFilter?: (projectId: number | null) => void;
  onSelectSlot: (slot: CalendarSlotSelection) => void;
  onEditEntry: (entry: TimeEntry) => void;
  onContinueEntry: (entryId: number) => Promise<void>;
}

const ZOOM_LEVELS = [44, 60, 84] as const; // px per hour
const HOURS = Array.from({ length: 24 }, (_, i) => i);

export function CalendarView({
  entries,
  projects,
  tracker,
  externalProjectFilter = null,
  isMobile = false,
  onChangeProjectFilter,
  onSelectSlot,
  onEditEntry,
  onContinueEntry,
}: CalendarViewProps) {
  const { lang, t } = useI18n();
  const [userViewMode, setUserViewMode] = useState<"week" | "day">("week");
  const viewMode: "week" | "day" = isMobile ? "day" : userViewMode;
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [zoomIndex, setZoomIndex] = useState(1); // 60px/h default
  const [localProjectFilter, setLocalProjectFilter] = useState<number | null>(null);
  const projectFilter = onChangeProjectFilter ? externalProjectFilter : localProjectFilter;
  const setProjectFilter = onChangeProjectFilter ?? setLocalProjectFilter;
  const [now, setNow] = useState<Date>(() => new Date());

  // Drag-to-create selection state
  const [dragState, setDragState] = useState<{
    dateKey: string;
    anchorMin: number;
    currentMin: number;
  } | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const hourHeight = ZOOM_LEVELS[zoomIndex];
  const totalHeight = hourHeight * 24;

  // Scroll initially to 06:00
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 6 * hourHeight;
    }
  }, []);

  // Update "now" line every 30s
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const weekStart = useMemo(() => startOfIsoWeek(anchorDate), [anchorDate]);
  const visibleDays = useMemo(() => {
    if (viewMode === "day") {
      return [new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate())];
    }
    return getWeekDays(weekStart);
  }, [viewMode, anchorDate, weekStart]);

  const filteredEntries = useMemo(() => {
    if (projectFilter === null) return entries;
    return entries.filter((e) => e.projectId === projectFilter);
  }, [entries, projectFilter]);

  const todayKey = localDateKey(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const dayColumns = useMemo(() => {
    return visibleDays.map((day) => {
      const dateKey = localDateKey(day);
      const positioned = layoutDayEntries(filteredEntries, dateKey);
      const daySeconds = positioned.reduce((sum, p) => sum + p.entry.durationSeconds, 0);
      const dayPomos = positioned.reduce((sum, p) => sum + p.entry.pomodoroCount, 0);
      const isWeekend = day.getDay() === 0 || day.getDay() === 6;
      return {
        date: day,
        dateKey,
        dayNumber: day.getDate(),
        weekdayLabel: t.clock.weekdayNames[day.getDay()],
        isToday: dateKey === todayKey,
        isWeekend,
        positioned,
        daySeconds,
        dayPomos,
      };
    });
  }, [visibleDays, filteredEntries, todayKey, t.clock.weekdayNames]);

  const periodTotalSeconds = dayColumns.reduce((s, col) => s + col.daySeconds, 0);
  const periodTotalPomos = dayColumns.reduce((s, col) => s + col.dayPomos, 0);

  const navigate = (delta: number) => {
    const stepDays = viewMode === "week" ? delta * 7 : delta;
    setAnchorDate((prev) => new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + stepDays));
  };

  const goToday = () => setAnchorDate(new Date());

  const isViewingCurrentPeriod = useMemo(() => {
    if (viewMode === "day") return localDateKey(anchorDate) === todayKey;
    return localDateKey(weekStart) === localDateKey(startOfIsoWeek(now));
  }, [viewMode, anchorDate, weekStart, todayKey, now]);

  // Complete drag-to-create on global mouseup so dragging outside the column still works cleanly
  useEffect(() => {
    if (!dragState) return;
    const handleUp = () => {
      const rawStart = Math.min(dragState.anchorMin, dragState.currentMin);
      const rawEnd = Math.max(dragState.anchorMin, dragState.currentMin);
      const finalStart = Math.min(rawStart, 23 * 60 + 30);
      const finalEnd =
        rawEnd - rawStart < 15
          ? Math.min(finalStart + 60, 23 * 60 + 59)
          : Math.min(rawEnd, 23 * 60 + 59);

      onSelectSlot({
        date: dragState.dateKey,
        startTime: minutesToHHMM(finalStart),
        endTime: minutesToHHMM(Math.max(finalEnd, finalStart + 15)),
      });
      setDragState(null);
    };
    window.addEventListener("mouseup", handleUp);
    return () => window.removeEventListener("mouseup", handleUp);
  }, [dragState, onSelectSlot]);

  const minutesFromPointerEvent = (e: React.MouseEvent<HTMLDivElement>): number => {
    const rect = e.currentTarget.getBoundingClientRect();
    const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
    return snapMinutes((y / hourHeight) * 60, 15);
  };

  // Live running tracker block on today's column
  const liveBlock = useMemo(() => {
    if (!tracker.active || !tracker.startedAt) return null;
    const startDt = new Date(tracker.startedAt);
    if (Number.isNaN(startDt.getTime())) return null;
    if (localDateKey(startDt) !== todayKey) return null;
    const startMin = startDt.getHours() * 60 + startDt.getMinutes();
    const endMin = Math.max(startMin + 15, nowMinutes);
    return {
      startMin,
      endMin,
      color: tracker.projectColor || "#DC4C3E",
    };
  }, [tracker.active, tracker.startedAt, tracker.projectColor, todayKey, nowMinutes]);

  return (
    <div className="flex h-full flex-col bg-white">
      {/* Top Toolbar */}
      <div
        className={`shrink-0 border-b border-[#EBEBEB] bg-white ${
          isMobile ? "px-3 py-2.5" : "px-5 py-3"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Date navigation */}
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center rounded-md border border-[#E2E2E2] bg-white">
              <button
                type="button"
                onClick={() => navigate(-1)}
                aria-label={viewMode === "week" ? t.calendar.prevWeek : t.calendar.prevDay}
                className="px-2 py-1 text-[#555555] hover:bg-[#F5F3F0] hover:text-[#202020]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={goToday}
                className="inline-flex items-center gap-1.5 border-x border-[#EBEBEB] px-2.5 py-1 text-[12.5px] font-medium text-[#202020] hover:bg-[#FCFAF8]"
              >
                <CalendarIcon className="h-3.5 w-3.5 text-[#666666]" />
                {formatWeekRangeLabel(weekStart, viewMode, anchorDate, lang)}
              </button>
              <button
                type="button"
                onClick={() => navigate(1)}
                aria-label={viewMode === "week" ? t.calendar.nextWeek : t.calendar.nextDay}
                className="px-2 py-1 text-[#555555] hover:bg-[#F5F3F0] hover:text-[#202020]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {!isViewingCurrentPeriod && (
              <button
                type="button"
                onClick={goToday}
                className="rounded-md border border-[#E2E2E2] bg-[#FCFAF8] px-2.5 py-1 text-[12px] font-medium text-[#202020] hover:bg-[#F3F1EE]"
              >
                {t.common.today}
              </button>
            )}
          </div>

          {/* Right controls: project filter + week/day switch (desktop) */}
          <div className="flex items-center gap-2">
            <span className="tabular-nums text-[12px] text-[#666666]">
              <strong className="font-semibold text-[#202020]">
                {formatClock(periodTotalSeconds, true)}
              </strong>
              {periodTotalPomos > 0 ? ` · ${periodTotalPomos}p` : ""}
            </span>

            {!isMobile && (
              <>
                <select
                  aria-label={t.calendar.filterProjectLabel}
                  value={projectFilter ?? ""}
                  onChange={(e) => setProjectFilter(e.target.value ? Number(e.target.value) : null)}
                  className="rounded-md border border-[#E2E2E2] bg-white px-2 py-1 text-[12px] text-[#444444] outline-none focus:border-[#DC4C3E]"
                >
                  <option value="">{t.common.allProjects}</option>
                  {projects
                    .filter((p) => !p.archived)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>

                <div className="inline-flex rounded-md bg-[#F5F3F0] p-0.5 text-[12px]">
                  <button
                    type="button"
                    onClick={() => setUserViewMode("week")}
                    className={`rounded px-2.5 py-1 font-medium ${
                      viewMode === "week"
                        ? "bg-white text-[#202020] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                        : "text-[#666666] hover:text-[#202020]"
                    }`}
                  >
                    {t.calendar.weekMode}
                  </button>
                  <button
                    type="button"
                    onClick={() => setUserViewMode("day")}
                    className={`rounded px-2.5 py-1 font-medium ${
                      viewMode === "day"
                        ? "bg-white text-[#202020] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                        : "text-[#666666] hover:text-[#202020]"
                    }`}
                  >
                    {t.calendar.dayMode}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Column headers + zoom buttons */}
      <div className="flex shrink-0 border-b border-[#E8E8E8] bg-white">
        {/* Zoom controls in top-left corner */}
        <div className="flex w-[60px] shrink-0 items-center justify-center gap-1 border-r border-[#EFEFEF] py-2">
          <button
            type="button"
            disabled={zoomIndex === 0}
            onClick={() => setZoomIndex((z) => Math.max(0, z - 1))}
            aria-label={t.calendar.zoomOut}
            title={t.calendar.zoomOut}
            className="rounded p-1 text-[#666666] hover:bg-[#F3F1EE] hover:text-[#202020] disabled:opacity-35"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={zoomIndex === ZOOM_LEVELS.length - 1}
            onClick={() => setZoomIndex((z) => Math.min(ZOOM_LEVELS.length - 1, z + 1))}
            aria-label={t.calendar.zoomIn}
            title={t.calendar.zoomIn}
            className="rounded p-1 text-[#666666] hover:bg-[#F3F1EE] hover:text-[#202020] disabled:opacity-35"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Day headers */}
        <div
          className="grid flex-1 divide-x divide-[#EFEFEF]"
          style={{ gridTemplateColumns: `repeat(${dayColumns.length}, minmax(0, 1fr))` }}
        >
          {dayColumns.map((col) => (
            <div
              key={col.dateKey}
              className={`flex items-center justify-between px-3 py-2.5 ${
                col.isWeekend ? "bg-[#FAF9F7]" : "bg-white"
              }`}
            >
              <div className="flex items-center gap-2">
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-full tabular-nums text-[14px] font-semibold ${
                    col.isToday ? "bg-[#DC4C3E] text-white" : "text-[#202020]"
                  }`}
                >
                  {col.dayNumber}
                </span>
                <div className="leading-tight">
                  <div className="text-[12px] font-medium text-[#555555]">
                    {col.weekdayLabel}
                  </div>
                  <div
                    className={`tabular-nums text-[11.5px] ${
                      col.daySeconds > 0 ? "font-medium text-[#DC4C3E]" : "text-[#A0A0A0]"
                    }`}
                  >
                    {col.daySeconds > 0 ? formatClock(col.daySeconds, true) : "—"}
                  </div>
                </div>
              </div>
              {col.dayPomos > 0 && (
                <span className="hidden rounded bg-[#FDF1EF] px-1.5 py-0.5 text-[10.5px] font-medium tabular-nums text-[#DC4C3E] xl:inline">
                  {col.dayPomos}p
                </span>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Scrollable Time Grid */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto select-none">
        <div className="relative flex" style={{ height: `${totalHeight}px` }}>
          {/* Hour labels gutter */}
          <div className="relative w-[60px] shrink-0 border-r border-[#EFEFEF] bg-white">
            {HOURS.map((hour) => (
              <div
                key={hour}
                className="absolute right-2.5 -translate-y-2 tabular-nums text-[11px] text-[#8F8F8F]"
                style={{ top: `${hour * hourHeight}px` }}
              >
                {hour === 0 ? "" : `${String(hour).padStart(2, "0")}:00`}
              </div>
            ))}
          </div>

          {/* Day columns grid */}
          <div
            className="grid flex-1 divide-x divide-[#EFEFEF]"
            style={{ gridTemplateColumns: `repeat(${dayColumns.length}, minmax(0, 1fr))` }}
          >
            {dayColumns.map((col) => {
              const isDraggingHere = dragState?.dateKey === col.dateKey;
              const dragStart = isDraggingHere
                ? Math.min(dragState.anchorMin, dragState.currentMin)
                : 0;
              const dragEnd = isDraggingHere
                ? Math.max(dragState.anchorMin, dragState.currentMin)
                : 0;

              return (
                <div
                  key={col.dateKey}
                  data-testid={`calendar-day-${col.dateKey}`}
                  className={`relative ${col.isWeekend ? "bg-[#FAF9F7]" : "bg-white"}`}
                  style={{ height: `${totalHeight}px` }}
                  onMouseDown={(e) => {
                    if (e.button !== 0) return;
                    if ((e.target as HTMLElement).closest("[data-calendar-entry='true']")) return;
                    const min = minutesFromPointerEvent(e);
                    setDragState({ dateKey: col.dateKey, anchorMin: min, currentMin: min });
                  }}
                  onMouseMove={(e) => {
                    if (!dragState || dragState.dateKey !== col.dateKey) return;
                    const min = minutesFromPointerEvent(e);
                    if (min !== dragState.currentMin) {
                      setDragState({ ...dragState, currentMin: min });
                    }
                  }}
                >
                  {/* Hour & half-hour horizontal guide lines */}
                  {HOURS.map((hour) => (
                    <div
                      key={hour}
                      className="pointer-events-none absolute inset-x-0 border-t border-[#EFECE8]"
                      style={{ top: `${hour * hourHeight}px`, height: `${hourHeight}px` }}
                    >
                      <div
                        className="border-t border-dashed border-[#F5F4F1]"
                        style={{ marginTop: `${hourHeight / 2}px` }}
                      />
                    </div>
                  ))}

                  {/* Current time indicator line (today only) */}
                  {col.isToday && (
                    <div
                      className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
                      style={{ top: `${(nowMinutes / 60) * hourHeight}px` }}
                    >
                      <span className="-ml-1.5 h-2.5 w-2.5 rounded-full bg-[#DC4C3E]" />
                      <div className="h-[1.5px] flex-1 bg-[#DC4C3E]" />
                    </div>
                  )}

                  {/* Drag-to-create preview block */}
                  {isDraggingHere && (
                    <div
                      className="pointer-events-none absolute inset-x-1 z-30 rounded border border-dashed border-[#DC4C3E] bg-[#FDF1EF]/90 px-2 py-1 text-[11px] font-medium tabular-nums text-[#DC4C3E]"
                      style={{
                        top: `${(dragStart / 60) * hourHeight}px`,
                        height: `${Math.max(
                          22,
                          (Math.max(dragEnd - dragStart, 30) / 60) * hourHeight
                        )}px`,
                      }}
                    >
                      {minutesToHHMM(dragStart)} –{" "}
                      {minutesToHHMM(dragEnd - dragStart < 15 ? dragStart + 60 : dragEnd)}
                    </div>
                  )}

                  {/* Active running tracker live block */}
                  {col.isToday && liveBlock && (
                    <div
                      data-calendar-entry="true"
                      className="pointer-events-none absolute inset-x-1 z-10 overflow-hidden rounded border border-dashed px-2 py-1"
                      style={{
                        top: `${(liveBlock.startMin / 60) * hourHeight}px`,
                        height: `${Math.max(
                          24,
                          ((liveBlock.endMin - liveBlock.startMin) / 60) * hourHeight
                        )}px`,
                        borderColor: liveBlock.color,
                        backgroundColor: `${liveBlock.color}18`,
                      }}
                    >
                      <p className="truncate text-[11.5px] font-semibold text-[#202020]">
                        {tracker.description || t.tracker.inProgress}
                      </p>
                      <p className="tabular-nums text-[10.5px] text-[#DC4C3E]">
                        {t.tracker.live} ·{" "}
                        {tracker.mode === "pomodoro"
                          ? formatClock(tracker.remainingSeconds, false)
                          : formatClock(tracker.elapsedSeconds, true)}
                      </p>
                    </div>
                  )}

                  {/* Logged time entry blocks */}
                  {col.positioned.map((pos) => {
                    const topPx = (pos.startMinutes / 60) * hourHeight;
                    const heightPx = Math.max(
                      22,
                      ((pos.endMinutes - pos.startMinutes) / 60) * hourHeight - 2
                    );
                    const widthPct = 100 / pos.totalColumns;
                    const leftPct = pos.column * widthPct;
                    const accent = pos.entry.projectColor || "#8F8F8F";
                    const compact = heightPx < 40;
                    const desc = pos.entry.description || t.common.noDescription;
                    const proj = pos.entry.projectName || t.common.noProject;

                    return (
                      <div
                        key={pos.entry.id}
                        data-calendar-entry="true"
                        title={`${desc} · ${proj} (${formatTimeRange(
                          pos.entry.startedAt,
                          pos.entry.endedAt
                        )} · ${formatDurationHuman(pos.entry.durationSeconds)})`}
                        className="group absolute z-10 overflow-hidden rounded-[5px] border text-left transition-shadow hover:z-20 hover:shadow-[0_2px_8px_rgba(0,0,0,0.08)]"
                        style={{
                          top: `${topPx + 1}px`,
                          height: `${heightPx}px`,
                          left: `calc(${leftPct}% + 3px)`,
                          width: `calc(${widthPct}% - 6px)`,
                          backgroundColor: `${accent}16`,
                          borderColor: `${accent}38`,
                          borderLeftWidth: "3px",
                          borderLeftColor: accent,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => onEditEntry(pos.entry)}
                          className="flex h-full w-full flex-col justify-between px-2 py-1 pr-6 text-left"
                        >
                          <p className="w-full truncate text-[12px] font-medium leading-tight text-[#202020]">
                            {desc}
                          </p>
                          {!compact && (
                            <div className="mt-0.5 flex w-full items-center justify-between gap-1 text-[10.5px] text-[#555555]">
                              <span className="truncate">{proj}</span>
                              <span className="shrink-0 tabular-nums font-medium text-[#444444]">
                                {formatDurationHuman(pos.entry.durationSeconds)}
                              </span>
                            </div>
                          )}
                        </button>
                        <button
                          type="button"
                          aria-label={t.calendar.continueActivity(
                            pos.entry.description || t.calendar.activityFallback
                          )}
                          title={t.calendar.continueTitle}
                          onClick={(e) => {
                            e.stopPropagation();
                            void onContinueEntry(pos.entry.id);
                          }}
                          className="absolute right-1 top-1 hidden rounded bg-white/90 p-0.5 text-[#555555] hover:text-[#DC4C3E] group-hover:inline-flex"
                        >
                          <Play className="h-3 w-3 fill-current" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
