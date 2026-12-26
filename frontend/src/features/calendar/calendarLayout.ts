import type { Language, TimeEntry } from "../../api/types";
import { getTranslations } from "../../i18n/translations";
import { localDateKey } from "../../lib/format";

export interface PositionedEntry {
  entry: TimeEntry;
  startMinutes: number;
  endMinutes: number;
  column: number;
  totalColumns: number;
}

/**
 * Returns the Monday (00:00 local time) of the week containing `ref`.
 */
export function startOfIsoWeek(ref: Date): Date {
  const d = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
  const day = d.getDay(); // 0 = Sun, 1 = Mon, ...
  const diff = (day + 6) % 7;
  d.setDate(d.getDate() - diff);
  return d;
}

/**
 * Returns the ISO-8601 week number (1..53) for a local date.
 */
export function isoWeekNumber(ref: Date): number {
  const d = new Date(Date.UTC(ref.getFullYear(), ref.getMonth(), ref.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

/**
 * Returns 7 local Date objects (Mon..Sun) for the week starting at `weekStart`.
 */
export function getWeekDays(weekStart: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + i);
    return d;
  });
}

/**
 * Clips and lays out entries belonging to a single local calendar day (`dateKey` = YYYY-MM-DD),
 * assigning side-by-side columns to overlapping intervals so nothing obscures another block.
 */
export function layoutDayEntries(entries: TimeEntry[], dateKey: string): PositionedEntry[] {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dayStartMs = new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0).getTime();
  const dayEndMs = dayStartMs + 24 * 60 * 60 * 1000;

  interface RawItem {
    entry: TimeEntry;
    startMinutes: number;
    endMinutes: number;
  }

  const items: RawItem[] = [];
  for (const entry of entries) {
    const s = new Date(entry.startedAt).getTime();
    const e = new Date(entry.endedAt).getTime();
    if (Number.isNaN(s) || Number.isNaN(e)) continue;
    if (e <= dayStartMs || s >= dayEndMs) continue;

    const clippedStart = Math.max(s, dayStartMs);
    const clippedEnd = Math.min(Math.max(e, clippedStart + 60_000), dayEndMs);
    const startMinutes = (clippedStart - dayStartMs) / 60_000;
    const endMinutes = Math.max(startMinutes + 1, (clippedEnd - dayStartMs) / 60_000);
    items.push({ entry, startMinutes, endMinutes });
  }

  items.sort((a, b) =>
    a.startMinutes !== b.startMinutes
      ? a.startMinutes - b.startMinutes
      : b.endMinutes - a.endMinutes
  );

  // Partition into overlap clusters, then greedily pack each cluster into columns.
  const result: PositionedEntry[] = [];
  let cluster: RawItem[] = [];
  let clusterMaxEnd = -1;

  const flushCluster = () => {
    if (cluster.length === 0) return;
    const colEnds: number[] = [];
    const assigned: Array<{ item: RawItem; col: number }> = [];

    for (const item of cluster) {
      let col = colEnds.findIndex((endMin) => endMin <= item.startMinutes);
      if (col === -1) {
        col = colEnds.length;
        colEnds.push(item.endMinutes);
      } else {
        colEnds[col] = item.endMinutes;
      }
      assigned.push({ item, col });
    }

    const totalCols = colEnds.length;
    for (const { item, col } of assigned) {
      result.push({
        entry: item.entry,
        startMinutes: item.startMinutes,
        endMinutes: item.endMinutes,
        column: col,
        totalColumns: totalCols,
      });
    }
    cluster = [];
    clusterMaxEnd = -1;
  };

  for (const item of items) {
    if (cluster.length > 0 && item.startMinutes >= clusterMaxEnd) {
      flushCluster();
    }
    cluster.push(item);
    if (item.endMinutes > clusterMaxEnd) {
      clusterMaxEnd = item.endMinutes;
    }
  }
  flushCluster();

  return result;
}

export function snapMinutes(rawMinutes: number, step = 15): number {
  const clamped = Math.max(0, Math.min(24 * 60, rawMinutes));
  return Math.round(clamped / step) * step;
}

export function minutesToHHMM(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.floor(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function formatWeekRangeLabel(
  weekStart: Date,
  mode: "week" | "day",
  focusDay: Date,
  lang: Language = "en"
): string {
  const t = getTranslations(lang);
  const locale = lang === "pt-BR" ? "pt-BR" : "en-US";
  const today = new Date();
  const fmtShort = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" });

  if (mode === "day") {
    const key = localDateKey(focusDay);
    if (key === localDateKey(today)) return `${t.common.today} · ${fmtShort.format(focusDay)}`;
    const wd = new Intl.DateTimeFormat(locale, { weekday: "short" }).format(focusDay);
    return `${wd.charAt(0).toUpperCase() + wd.slice(1)} · ${fmtShort.format(focusDay)}`;
  }

  const weekNum = isoWeekNumber(weekStart);
  const currentWeekStart = startOfIsoWeek(today);
  if (localDateKey(weekStart) === localDateKey(currentWeekStart)) {
    return t.calendar.thisWeek(weekNum);
  }
  const weekEnd = new Date(
    weekStart.getFullYear(),
    weekStart.getMonth(),
    weekStart.getDate() + 6
  );
  const prefix = lang === "pt-BR" ? "S" : "W";
  return `${fmtShort.format(weekStart)} – ${fmtShort.format(weekEnd)} · ${prefix}${weekNum}`;
}
