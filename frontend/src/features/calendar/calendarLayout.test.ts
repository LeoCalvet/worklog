import { describe, expect, it } from "vitest";
import type { TimeEntry } from "../../api/types";
import { fromLocalDateTimeInputs, localDateKey } from "../../lib/format";
import {
  formatWeekRangeLabel,
  getWeekDays,
  isoWeekNumber,
  layoutDayEntries,
  minutesToHHMM,
  snapMinutes,
  startOfIsoWeek,
} from "./calendarLayout";

function makeEntry(id: number, date: string, start: string, end: string): TimeEntry {
  const startedAt = fromLocalDateTimeInputs(date, start);
  const endedAt = fromLocalDateTimeInputs(date, end);
  return {
    id,
    description: `Task ${id}`,
    projectId: 1,
    projectName: "Study",
    projectColor: "#246FE0",
    mode: "stopwatch",
    startedAt,
    endedAt,
    durationSeconds: Math.round(
      (new Date(endedAt).getTime() - new Date(startedAt).getTime()) / 1000
    ),
    pomodoroCount: 0,
    sessionGroupId: "",
    tags: [],
    googleEventId: "",
    syncStatus: "local",
    deletedAt: "",
    createdAt: startedAt,
    updatedAt: endedAt,
  };
}

describe("calendarLayout helpers", () => {
  it("computes Monday-based ISO week start and week number", () => {
    // 2026-12-26 is Saturday -> Monday is 2026-12-21, ISO week 52
    const sat = new Date(2026, 11, 26);
    const mon = startOfIsoWeek(sat);
    expect(localDateKey(mon)).toBe("2026-12-21");
    expect(isoWeekNumber(sat)).toBe(52);

    // Sunday 2026-12-27 still belongs to Monday 2026-12-21
    const sun = new Date(2026, 11, 27);
    expect(localDateKey(startOfIsoWeek(sun))).toBe("2026-12-21");

    const days = getWeekDays(mon);
    expect(days).toHaveLength(7);
    expect(localDateKey(days[0])).toBe("2026-12-21");
    expect(localDateKey(days[6])).toBe("2026-12-27");
  });

  it("places overlapping entries side by side and isolates non-overlapping ones", () => {
    const day = "2026-12-26";
    const entries = [
      makeEntry(1, day, "08:00", "10:00"),
      makeEntry(2, day, "09:00", "10:30"), // overlaps with 1
      makeEntry(3, day, "14:00", "15:00"), // separate cluster
      makeEntry(4, "2026-12-25", "09:00", "10:00"), // different day
    ];

    const laid = layoutDayEntries(entries, day);
    expect(laid).toHaveLength(3);

    const e1 = laid.find((p) => p.entry.id === 1)!;
    const e2 = laid.find((p) => p.entry.id === 2)!;
    const e3 = laid.find((p) => p.entry.id === 3)!;

    expect(e1.totalColumns).toBe(2);
    expect(e2.totalColumns).toBe(2);
    expect(e1.column).not.toBe(e2.column);

    expect(e3.totalColumns).toBe(1);
    expect(e3.column).toBe(0);
    expect(e3.startMinutes).toBe(14 * 60);
    expect(e3.endMinutes).toBe(15 * 60);
  });

  it("snaps minutes to 15-min increments and formats HH:MM", () => {
    expect(snapMinutes(547, 15)).toBe(540);
    expect(snapMinutes(550, 15)).toBe(555);
    expect(minutesToHHMM(555)).toBe("09:15");
    expect(minutesToHHMM(0)).toBe("00:00");
  });

  it("formats week range labels in English and Portuguese", () => {
    const today = new Date();
    const currentWeekStart = startOfIsoWeek(today);
    const weekNum = isoWeekNumber(currentWeekStart);

    expect(formatWeekRangeLabel(currentWeekStart, "week", today, "en")).toBe(
      `This week · W${weekNum}`
    );
    expect(formatWeekRangeLabel(currentWeekStart, "week", today, "pt-BR")).toBe(
      `Esta semana · S${weekNum}`
    );
    expect(formatWeekRangeLabel(currentWeekStart, "day", today, "en")).toMatch(/^Today · /);
    expect(formatWeekRangeLabel(currentWeekStart, "day", today, "pt-BR")).toMatch(/^Hoje · /);
  });
});
