import { useEffect, useState } from "react";
import {
  AlarmClock,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
} from "lucide-react";
import type { Alarm, CountdownTimer } from "../../api/types";
import { useI18n } from "../../i18n/context";
import { formatClock, formatWeekdaysMask } from "../../lib/format";

interface ClockViewProps {
  timers: CountdownTimer[];
  alarms: Alarm[];
  onCreateTimer: (label: string, durationSeconds: number, autoStart: boolean) => Promise<void>;
  onStartTimer: (id: number) => Promise<void>;
  onPauseTimer: (id: number) => Promise<void>;
  onResetTimer: (id: number) => Promise<void>;
  onDeleteTimer: (id: number) => Promise<void>;
  onOpenAlarmModal: (alarm: Alarm | null) => void;
  onToggleAlarm: (id: number, enabled: boolean) => Promise<void>;
  onDeleteAlarm: (id: number) => Promise<void>;
}

const TIMER_PRESET_MINUTES = [5, 10, 15, 30];

export function ClockView({
  timers,
  alarms,
  onCreateTimer,
  onStartTimer,
  onPauseTimer,
  onResetTimer,
  onDeleteTimer,
  onOpenAlarmModal,
  onToggleAlarm,
  onDeleteAlarm,
}: ClockViewProps) {
  const { lang, locale, t } = useI18n();
  const [now, setNow] = useState(() => new Date());
  const [timerLabel, setTimerLabel] = useState("");
  const [hours, setHours] = useState(0);
  const [minutes, setMinutes] = useState(10);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const currentTimeStr = `${String(now.getHours()).padStart(2, "0")}:${String(
    now.getMinutes()
  ).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`;

  const currentDateStr = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(now);

  const handleCreateCustomTimer = async (e: React.FormEvent) => {
    e.preventDefault();
    const totalSec = hours * 3600 + minutes * 60 + seconds;
    if (totalSec <= 0) return;
    await onCreateTimer(timerLabel.trim(), totalSec, true);
    setTimerLabel("");
  };

  return (
    <div className="w-full px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[#EBEBEB] pb-4">
        <div>
          <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[#202020] sm:text-[24px]">
            {t.clock.title}
          </h1>
          <p className="mt-0.5 text-[12.5px] text-[#666666]">{t.clock.subtitle}</p>
        </div>
        <div className="text-left sm:text-right">
          <div className="tabular-nums text-[28px] font-semibold leading-none tracking-[-0.02em] text-[#202020]">
            {currentTimeStr}
          </div>
          <div className="mt-1 text-[12px] capitalize text-[#666666]">{currentDateStr}</div>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 xl:gap-8">
        {/* Countdown Timers */}
        <section aria-label={t.clock.timersSection}>
          <div className="mb-3 flex items-center gap-2">
            <Timer className="h-4 w-4 text-[#666666]" />
            <h2 className="text-[15px] font-semibold text-[#202020]">{t.clock.timersHeading}</h2>
          </div>

          {/* Quick presets */}
          <div className="mb-3 flex flex-wrap gap-1.5">
            {TIMER_PRESET_MINUTES.map((mins) => {
              const label = `${mins} ${t.common.minutesUnit}`;
              return (
                <button
                  key={mins}
                  type="button"
                  onClick={() => onCreateTimer(label, mins * 60, true)}
                  className="rounded-md border border-[#E2E2E2] bg-[#FCFAF8] px-3 py-1.5 text-[12.5px] font-medium text-[#202020] hover:border-[#DC4C3E] hover:bg-[#FDF1EF] hover:text-[#DC4C3E]"
                >
                  + {label}
                </button>
              );
            })}
          </div>

          {/* Custom timer form */}
          <form
            onSubmit={handleCreateCustomTimer}
            className="mb-4 rounded-lg border border-[#E5E5E5] bg-[#FCFAF8] p-3.5"
          >
            <input
              type="text"
              value={timerLabel}
              onChange={(e) => setTimerLabel(e.target.value)}
              placeholder={t.clock.timerLabelPlaceholder}
              className="mb-2.5 w-full rounded-md border border-[#E0E0E0] bg-white px-2.5 py-1.5 text-[13px] text-[#202020] outline-none focus:border-[#DC4C3E]"
            />
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <label className="mb-0.5 block text-[11px] text-[#666666]">{t.clock.hours}</label>
                <input
                  type="number"
                  min={0}
                  max={23}
                  value={hours}
                  onChange={(e) => setHours(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-md border border-[#E0E0E0] bg-white px-2 py-1 text-[13px] tabular-nums outline-none focus:border-[#DC4C3E]"
                />
              </div>
              <div className="flex-1">
                <label className="mb-0.5 block text-[11px] text-[#666666]">{t.clock.min}</label>
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={minutes}
                  onChange={(e) => setMinutes(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-md border border-[#E0E0E0] bg-white px-2 py-1 text-[13px] tabular-nums outline-none focus:border-[#DC4C3E]"
                />
              </div>
              <div className="flex-1">
                <label className="mb-0.5 block text-[11px] text-[#666666]">{t.clock.sec}</label>
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={seconds}
                  onChange={(e) => setSeconds(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-md border border-[#E0E0E0] bg-white px-2 py-1 text-[13px] tabular-nums outline-none focus:border-[#DC4C3E]"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-md bg-[#DC4C3E] px-3 py-1.5 text-[13px] font-medium text-white hover:bg-[#C53727]"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                {t.clock.start}
              </button>
            </div>
          </form>

          {/* Timer list */}
          <div className="grid grid-cols-1 gap-2.5 2xl:grid-cols-2">
            {timers.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-[#8F8F8F]">{t.clock.noTimers}</p>
            ) : (
              timers.map((tm) => {
                const pct =
                  tm.durationSeconds > 0
                    ? Math.min(100, Math.max(0, (tm.remainingSeconds / tm.durationSeconds) * 100))
                    : 0;
                const isRunning = tm.status === "running";
                const isFinished = tm.status === "finished";
                return (
                  <div
                    key={tm.id}
                    className={`rounded-lg border px-4 py-3 ${
                      isFinished
                        ? "border-[#F2C6C2] bg-[#FEF4F3]"
                        : "border-[#E8E8E8] bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-[#202020]">
                          {tm.label || t.clock.timerDefaultLabel}
                        </p>
                        <p className="tabular-nums text-[22px] font-semibold leading-tight text-[#202020]">
                          {formatClock(tm.remainingSeconds, tm.durationSeconds >= 3600)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1">
                        {isRunning ? (
                          <button
                            type="button"
                            onClick={() => onPauseTimer(tm.id)}
                            aria-label={t.workspace.pauseTimer}
                            className="rounded-md border border-[#DCDCDC] p-1.5 text-[#202020] hover:bg-[#F5F5F5]"
                          >
                            <Pause className="h-4 w-4" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onStartTimer(tm.id)}
                            aria-label={t.workspace.startTimer}
                            className="rounded-md bg-[#DC4C3E] p-1.5 text-white hover:bg-[#C53727]"
                          >
                            <Play className="h-4 w-4 fill-current" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onResetTimer(tm.id)}
                          aria-label={t.workspace.resetTimer}
                          className="rounded-md border border-[#E5E5E5] p-1.5 text-[#666666] hover:bg-[#F5F5F5] hover:text-[#202020]"
                        >
                          <RotateCcw className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTimer(tm.id)}
                          aria-label={t.workspace.deleteTimer}
                          className="rounded-md p-1.5 text-[#8F8F8F] hover:bg-[#FEECEC] hover:text-[#DC4C3E]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-[#EFEFEF]">
                      <div
                        className={`h-full transition-all duration-300 ${
                          isFinished ? "bg-[#DC4C3E]" : isRunning ? "bg-[#DC4C3E]" : "bg-[#B8B8B8]"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Alarms */}
        <section aria-label={t.clock.alarmsSection}>
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlarmClock className="h-4 w-4 text-[#666666]" />
              <h2 className="text-[15px] font-semibold text-[#202020]">{t.clock.alarmsHeading}</h2>
            </div>
            <button
              type="button"
              onClick={() => onOpenAlarmModal(null)}
              className="inline-flex items-center gap-1 rounded-md border border-[#E2E2E2] bg-white px-2.5 py-1 text-[12.5px] font-medium text-[#202020] hover:bg-[#F5F5F5]"
            >
              <Plus className="h-3.5 w-3.5" />
              {t.clock.newAlarm}
            </button>
          </div>

          {alarms.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#E2E2E2] px-4 py-8 text-center">
              <p className="text-[13.5px] text-[#666666]">{t.clock.noAlarms}</p>
              <p className="mt-1 text-[12px] text-[#8F8F8F]">{t.clock.noAlarmsHint}</p>
            </div>
          ) : (
            <div className="divide-y divide-[#EFEFEF] rounded-lg border border-[#E5E5E5] bg-white">
              {alarms.map((alarm) => {
                const hhmm = `${String(alarm.hour).padStart(2, "0")}:${String(
                  alarm.minute
                ).padStart(2, "0")}`;
                return (
                  <div
                    key={alarm.id}
                    className={`flex items-center justify-between gap-3 px-4 py-3.5 ${
                      alarm.enabled ? "" : "opacity-60"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="tabular-nums text-[24px] font-semibold leading-none text-[#202020]">
                        {hhmm}
                      </div>
                      <p className="mt-1 truncate text-[13px] text-[#202020]">
                        {alarm.label || t.clock.alarmDefaultLabel}
                      </p>
                      <p className="text-[11.5px] text-[#808080]">
                        {formatWeekdaysMask(alarm.weekdaysMask, lang)} ·{" "}
                        {t.clock.snoozeMeta(alarm.snoozeMinutes)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={alarm.enabled}
                        aria-label={t.clock.toggleAlarmAria(hhmm)}
                        onClick={() => onToggleAlarm(alarm.id, !alarm.enabled)}
                        className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                          alarm.enabled ? "bg-[#DC4C3E]" : "bg-[#D4D4D4]"
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                            alarm.enabled ? "translate-x-4.5" : "translate-x-1"
                          }`}
                        />
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenAlarmModal(alarm)}
                        aria-label={t.clock.editAlarmAria(hhmm)}
                        className="rounded p-1 text-[#666666] hover:bg-[#F3F1EE] hover:text-[#202020]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAlarm(alarm.id)}
                        aria-label={t.clock.deleteAlarmAria(hhmm)}
                        className="rounded p-1 text-[#8F8F8F] hover:bg-[#FEECEC] hover:text-[#DC4C3E]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
