import { useEffect, useState } from "react";
import { Modal } from "../../components/Modal";
import type { Alarm } from "../../api/types";
import { useI18n } from "../../i18n/context";

interface AlarmModalProps {
  open: boolean;
  alarm: Alarm | null;
  onClose: () => void;
  onSave: (alarm: Alarm) => Promise<void>;
}

const WEEKDAY_BITS = [0, 1, 2, 3, 4, 5, 6] as const;

export function AlarmModal({ open, alarm, onClose, onSave }: AlarmModalProps) {
  const { t } = useI18n();
  const [label, setLabel] = useState("");
  const [timeVal, setTimeVal] = useState("08:00");
  const [weekdaysMask, setWeekdaysMask] = useState(0);
  const [snoozeMinutes, setSnoozeMinutes] = useState(5);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    if (alarm) {
      setLabel(alarm.label);
      setTimeVal(
        `${String(alarm.hour).padStart(2, "0")}:${String(alarm.minute).padStart(2, "0")}`
      );
      setWeekdaysMask(alarm.weekdaysMask);
      setSnoozeMinutes(alarm.snoozeMinutes || 5);
    } else {
      const next = new Date(Date.now() + 60 * 60 * 1000);
      setLabel("");
      setTimeVal(
        `${String(next.getHours()).padStart(2, "0")}:${String(next.getMinutes()).padStart(2, "0")}`
      );
      setWeekdaysMask(0);
      setSnoozeMinutes(5);
    }
  }, [open, alarm]);

  const toggleDay = (bit: number) => {
    setWeekdaysMask((m) => m ^ (1 << bit));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const [hStr, mStr] = timeVal.split(":");
    const hour = Number(hStr);
    const minute = Number(mStr);
    if (Number.isNaN(hour) || Number.isNaN(minute)) {
      setError(t.modals.errInvalidTime);
      return;
    }
    setSaving(true);
    try {
      await onSave({
        id: alarm?.id ?? 0,
        label: label.trim(),
        hour,
        minute,
        weekdaysMask,
        enabled: alarm ? alarm.enabled : true,
        snoozeMinutes,
        sound: "alarm",
        createdAt: alarm?.createdAt ?? "",
        updatedAt: alarm?.updatedAt ?? "",
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.modals.errSaveAlarm);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title={alarm ? t.modals.alarmEditTitle : t.modals.alarmCreateTitle}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-[12.5px] font-medium text-[#555555]">
              {t.modals.time}
            </label>
            <input
              type="time"
              value={timeVal}
              onChange={(e) => setTimeVal(e.target.value)}
              required
              className="w-full rounded-md border border-[#DCDCDC] px-3 py-2 text-[16px] font-medium tabular-nums text-[#202020] outline-none focus:border-[#DC4C3E]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12.5px] font-medium text-[#555555]">
              {t.modals.snoozeMin}
            </label>
            <input
              type="number"
              min={1}
              max={60}
              value={snoozeMinutes}
              onChange={(e) => setSnoozeMinutes(Math.max(1, Number(e.target.value) || 5))}
              className="w-full rounded-md border border-[#DCDCDC] px-3 py-2 text-[14px] tabular-nums text-[#202020] outline-none focus:border-[#DC4C3E]"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[12.5px] font-medium text-[#555555]">
            {t.modals.label}
          </label>
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder={t.modals.alarmPlaceholder}
            className="w-full rounded-md border border-[#DCDCDC] px-3 py-2 text-[14px] text-[#202020] outline-none focus:border-[#DC4C3E]"
          />
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-[12.5px] font-medium text-[#555555]">{t.modals.repeat}</label>
            <span className="text-[11.5px] text-[#8F8F8F]">
              {weekdaysMask === 0 ? t.modals.oneShot : t.modals.recurring}
            </span>
          </div>
          <div className="flex gap-1.5">
            {WEEKDAY_BITS.map((bit) => {
              const active = (weekdaysMask & (1 << bit)) !== 0;
              return (
                <button
                  key={bit}
                  type="button"
                  onClick={() => toggleDay(bit)}
                  title={t.clock.weekdayNames[bit]}
                  className={`flex h-8 w-8 items-center justify-center rounded-full border text-[12px] font-medium transition-colors ${
                    active
                      ? "border-[#DC4C3E] bg-[#DC4C3E] text-white"
                      : "border-[#DCDCDC] bg-white text-[#555555] hover:bg-[#F5F5F5]"
                  }`}
                >
                  {t.clock.weekdayShort[bit]}
                </button>
              );
            })}
          </div>
        </div>

        {error && <p className="text-[12.5px] text-[#DC4C3E]">{error}</p>}

        <div className="flex justify-end gap-2 border-t border-[#EFEFEF] pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[#DCDCDC] bg-white px-3.5 py-1.5 text-[13px] font-medium text-[#444444] hover:bg-[#F5F5F5]"
          >
            {t.common.cancel}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-[#DC4C3E] px-4 py-1.5 text-[13px] font-medium text-white hover:bg-[#C53727] disabled:opacity-60"
          >
            {saving ? t.common.saving : t.common.save}
          </button>
        </div>
      </form>
    </Modal>
  );
}
