import { AlertCircle, BellRing } from "lucide-react";
import type { IdlePrompt, RingingAlarm } from "../api/types";
import { useI18n } from "../i18n/context";
import { formatDurationHuman } from "../lib/format";

interface AlertBannersProps {
  ringingAlarms: RingingAlarm[];
  pendingIdle: IdlePrompt | null;
  onDismissAlarm: (alarmId: number) => Promise<void>;
  onSnoozeAlarm: (alarmId: number) => Promise<void>;
  onResolveIdle: (action: "keep" | "discard_and_continue" | "discard_and_stop") => Promise<void>;
}

export function AlertBanners({
  ringingAlarms,
  pendingIdle,
  onDismissAlarm,
  onSnoozeAlarm,
  onResolveIdle,
}: AlertBannersProps) {
  const { t } = useI18n();
  if (ringingAlarms.length === 0 && !pendingIdle) return null;

  return (
    <div className="shrink-0 space-y-2 border-b border-[#EBEBEB] bg-[#FCFAF8] px-3.5 py-2.5 sm:px-6">
      {ringingAlarms.map((alarm) => (
        <div
          key={alarm.alarmId}
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#F2C6C2] bg-[#FEF4F3] px-4 py-2.5"
        >
          <div className="flex items-center gap-2.5">
            <BellRing className="h-4 w-4 text-[#DC4C3E]" />
            <div>
              <p className="text-[13.5px] font-semibold text-[#202020]">
                {t.alerts.alarmPrefix}: {alarm.label || t.alerts.alarmNoLabel}
              </p>
              <p className="text-[12px] text-[#666666]">
                {alarm.isSnoozed ? t.alerts.alarmSnoozed : t.alerts.alarmScheduled}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSnoozeAlarm(alarm.alarmId)}
              className="rounded-md border border-[#E0C3C0] bg-white px-3 py-1.5 text-[12.5px] font-medium text-[#202020] hover:bg-[#FAF5F5]"
            >
              {t.alerts.snoozeBtn(alarm.snoozeMinutes)}
            </button>
            <button
              type="button"
              onClick={() => onDismissAlarm(alarm.alarmId)}
              className="rounded-md bg-[#DC4C3E] px-3 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#C53727]"
            >
              {t.alerts.dismissBtn}
            </button>
          </div>
        </div>
      ))}

      {pendingIdle && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#F3D8A8] bg-[#FFF9ED] px-4 py-2.5"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 text-[#C97100]" />
            <div>
              <p className="text-[13.5px] font-semibold text-[#202020]">
                {t.alerts.idleTitle(formatDurationHuman(pendingIdle.idleSeconds))}
              </p>
              <p className="text-[12px] text-[#666666]">{t.alerts.idleSubtitle}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onResolveIdle("keep")}
              className="rounded-md border border-[#E5D2AF] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#202020] hover:bg-[#FDF7EB]"
            >
              {t.alerts.keepTime}
            </button>
            <button
              type="button"
              onClick={() => onResolveIdle("discard_and_continue")}
              className="rounded-md border border-[#E5D2AF] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#202020] hover:bg-[#FDF7EB]"
            >
              {t.alerts.discardContinue}
            </button>
            <button
              type="button"
              onClick={() => onResolveIdle("discard_and_stop")}
              className="rounded-md bg-[#DC4C3E] px-2.5 py-1.5 text-[12px] font-medium text-white hover:bg-[#C53727]"
            >
              {t.alerts.discardStop}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
