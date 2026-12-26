import type { Language } from "../api/types";
import { getTranslations } from "../i18n/translations";

export const PROJECT_COLORS = [
  { name: "Red", hex: "#DC4C3E" },
  { name: "Orange", hex: "#EB8909" },
  { name: "Yellow", hex: "#D9A404" },
  { name: "Green", hex: "#299F4A" },
  { name: "Teal", hex: "#158FAD" },
  { name: "Blue", hex: "#246FE0" },
  { name: "Purple", hex: "#884DFF" },
  { name: "Pink", hex: "#C84B8C" },
  { name: "Charcoal", hex: "#666666" },
] as const;

export function formatClock(totalSeconds: number, alwaysShowHours = false): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  if (h > 0 || alwaysShowHours) {
    return `${pad(h)}:${pad(m)}:${pad(s)}`;
  }
  return `${pad(m)}:${pad(s)}`;
}

export function formatDurationHuman(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
}

export function localDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function isoToLocalDateKey(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return localDateKey();
  return localDateKey(dt);
}

export function formatTimeRange(startedAt: string, endedAt: string): string {
  const start = new Date(startedAt);
  const end = new Date(endedAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return "";
  const fmt = (d: Date) =>
    `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  return `${fmt(start)} – ${fmt(end)}`;
}

export function formatDayHeading(dateKey: string, lang: Language = "en"): string {
  const t = getTranslations(lang);
  const locale = lang === "pt-BR" ? "pt-BR" : "en-US";
  const today = localDateKey(new Date());
  const yestDate = new Date();
  yestDate.setDate(yestDate.getDate() - 1);
  const yesterday = localDateKey(yestDate);

  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const formatted = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "short",
  }).format(dt);
  const capitalized = formatted.charAt(0).toUpperCase() + formatted.slice(1);

  if (dateKey === today) return `${t.common.today} · ${capitalized}`;
  if (dateKey === yesterday) return `${t.common.yesterday} · ${capitalized}`;
  return capitalized;
}

export function formatWeekdaysMask(mask: number, lang: Language = "en"): string {
  const t = getTranslations(lang);
  if (mask === 0) return t.clock.weekdaysOnce;
  if (mask === 0x7f) return t.clock.weekdaysEveryDay;
  if (mask === 0b0111110) return t.clock.weekdaysMonFri;
  if (mask === 0b1000001) return t.clock.weekdaysWeekends;
  const names: string[] = [];
  for (let bit = 0; bit < 7; bit++) {
    if ((mask & (1 << bit)) !== 0) {
      names.push(t.clock.weekdayNames[bit]);
    }
  }
  return names.join(", ");
}

export function toLocalDateTimeInputs(iso: string): { date: string; time: string } {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) {
    const now = new Date();
    return {
      date: localDateKey(now),
      time: `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`,
    };
  }
  return {
    date: localDateKey(dt),
    time: `${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}`,
  };
}

export function fromLocalDateTimeInputs(dateStr: string, timeStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const [hh, mm] = timeStr.split(":").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0);
  const tzOffsetMin = -dt.getTimezoneOffset();
  const sign = tzOffsetMin >= 0 ? "+" : "-";
  const absOffset = Math.abs(tzOffsetMin);
  const offH = String(Math.floor(absOffset / 60)).padStart(2, "0");
  const offM = String(absOffset % 60).padStart(2, "0");
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}:00${sign}${offH}:${offM}`;
}

export function formatPhaseLabel(phase: string, lang: Language = "en"): string {
  const t = getTranslations(lang);
  switch (phase) {
    case "short_break":
      return t.tracker.shortBreak;
    case "long_break":
      return t.tracker.longBreak;
    default:
      return t.tracker.focus;
  }
}
