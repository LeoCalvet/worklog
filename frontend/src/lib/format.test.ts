import { describe, expect, it } from "vitest";
import {
  formatClock,
  formatDurationHuman,
  formatPhaseLabel,
  formatWeekdaysMask,
  fromLocalDateTimeInputs,
  toLocalDateTimeInputs,
} from "./format";

describe("format utilities", () => {
  it("formats clock counters with tabular precision", () => {
    expect(formatClock(0)).toBe("00:00");
    expect(formatClock(1500)).toBe("25:00");
    expect(formatClock(65, true)).toBe("00:01:05");
    expect(formatClock(3661)).toBe("01:01:01");
  });

  it("formats human durations", () => {
    expect(formatDurationHuman(45)).toBe("45s");
    expect(formatDurationHuman(600)).toBe("10m");
    expect(formatDurationHuman(3600)).toBe("1h");
    expect(formatDurationHuman(5400)).toBe("1h 30m");
  });

  it("formats alarm weekday bitmasks in English (default) and Portuguese", () => {
    expect(formatWeekdaysMask(0)).toBe("Once");
    expect(formatWeekdaysMask(0x7f)).toBe("Every day");
    expect(formatWeekdaysMask(0b0111110)).toBe("Mon–Fri");
    expect(formatWeekdaysMask(0b1000001)).toBe("Weekends");
    expect(formatWeekdaysMask((1 << 1) | (1 << 3))).toBe("Mon, Wed");

    expect(formatWeekdaysMask(0, "pt-BR")).toBe("Uma vez");
    expect(formatWeekdaysMask(0x7f, "pt-BR")).toBe("Todos os dias");
    expect(formatWeekdaysMask(0b0111110, "pt-BR")).toBe("Seg a Sex");
    expect(formatWeekdaysMask(0b1000001, "pt-BR")).toBe("Finais de semana");
    expect(formatWeekdaysMask((1 << 1) | (1 << 3), "pt-BR")).toBe("Seg, Qua");
  });

  it("round-trips local date and time inputs", () => {
    const iso = fromLocalDateTimeInputs("2026-12-26", "14:35");
    const parsed = toLocalDateTimeInputs(iso);
    expect(parsed.date).toBe("2026-12-26");
    expect(parsed.time).toBe("14:35");
  });

  it("formats Pomodoro phases in English and Portuguese", () => {
    expect(formatPhaseLabel("focus")).toBe("Focus");
    expect(formatPhaseLabel("short_break")).toBe("Short break");
    expect(formatPhaseLabel("long_break")).toBe("Long break");

    expect(formatPhaseLabel("focus", "pt-BR")).toBe("Foco");
    expect(formatPhaseLabel("short_break", "pt-BR")).toBe("Pausa curta");
    expect(formatPhaseLabel("long_break", "pt-BR")).toBe("Pausa longa");
  });
});
