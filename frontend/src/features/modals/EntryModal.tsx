import { useEffect, useState } from "react";
import { Modal } from "../../components/Modal";
import type {
  ManualEntryInput,
  Project,
  Tag,
  TimeEntry,
  UpdateEntryInput,
} from "../../api/types";
import { useI18n } from "../../i18n/context";
import {
  fromLocalDateTimeInputs,
  localDateKey,
  toLocalDateTimeInputs,
} from "../../lib/format";
import type { CalendarSlotSelection } from "../calendar/CalendarView";

interface EntryModalProps {
  open: boolean;
  entry: TimeEntry | null; // null = manual creation
  initialSlot?: CalendarSlotSelection | null;
  projects: Project[];
  tags: Tag[];
  defaultProjectId?: number | null;
  onClose: () => void;
  onCreate: (input: ManualEntryInput) => Promise<void>;
  onUpdate: (input: UpdateEntryInput) => Promise<void>;
  onDelete?: (id: number) => Promise<void>;
}

export function EntryModal({
  open,
  entry,
  initialSlot = null,
  projects,
  tags,
  defaultProjectId = null,
  onClose,
  onCreate,
  onUpdate,
  onDelete,
}: EntryModalProps) {
  const { t } = useI18n();
  const [description, setDescription] = useState("");
  const [projectId, setProjectId] = useState<string>("");
  const [mode, setMode] = useState<"stopwatch" | "pomodoro">("stopwatch");
  const [dateStr, setDateStr] = useState(localDateKey());
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("09:30");
  const [pomodoroCount, setPomodoroCount] = useState(0);
  const [selectedTags, setSelectedTags] = useState<number[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError("");
    if (entry) {
      const startParts = toLocalDateTimeInputs(entry.startedAt);
      const endParts = toLocalDateTimeInputs(entry.endedAt);
      setDescription(entry.description);
      setProjectId(entry.projectId ? String(entry.projectId) : "");
      setMode(entry.mode === "pomodoro" ? "pomodoro" : "stopwatch");
      setDateStr(startParts.date);
      setStartTime(startParts.time);
      setEndTime(endParts.time);
      setPomodoroCount(entry.pomodoroCount);
      setSelectedTags(entry.tags.map((tg) => tg.id));
    } else {
      const now = new Date();
      const earlier = new Date(now.getTime() - 30 * 60 * 1000);
      const pad = (n: number) => String(n).padStart(2, "0");
      setDescription("");
      setProjectId(defaultProjectId ? String(defaultProjectId) : "");
      setMode("stopwatch");
      setDateStr(initialSlot?.date ?? localDateKey(now));
      setStartTime(
        initialSlot?.startTime ?? `${pad(earlier.getHours())}:${pad(earlier.getMinutes())}`
      );
      setEndTime(initialSlot?.endTime ?? `${pad(now.getHours())}:${pad(now.getMinutes())}`);
      setPomodoroCount(0);
      setSelectedTags([]);
    }
  }, [open, entry, initialSlot, defaultProjectId]);

  const toggleTag = (id: number) => {
    setSelectedTags((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const startedAt = fromLocalDateTimeInputs(dateStr, startTime);
    const endedAt = fromLocalDateTimeInputs(dateStr, endTime);
    if (new Date(endedAt).getTime() <= new Date(startedAt).getTime()) {
      setError(t.modals.errEndBeforeStart);
      return;
    }

    const parsedProjectId = projectId ? Number(projectId) : null;
    setSaving(true);
    try {
      if (entry) {
        await onUpdate({
          id: entry.id,
          description,
          projectId: parsedProjectId,
          startedAt,
          endedAt,
          pomodoroCount,
          tagIds: selectedTags,
        });
      } else {
        await onCreate({
          description,
          projectId: parsedProjectId,
          mode,
          startedAt,
          endedAt,
          pomodoroCount: mode === "pomodoro" ? Math.max(1, pomodoroCount) : pomodoroCount,
          tagIds: selectedTags,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.modals.errSaveEntry);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title={entry ? t.modals.entryEditTitle : t.modals.entryCreateTitle}
      onClose={onClose}
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1 block text-[12.5px] font-medium text-[#555555]">
            {t.modals.description}
          </label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t.modals.descriptionPlaceholder}
            className="w-full rounded-md border border-[#DCDCDC] px-3 py-2 text-[14px] text-[#202020] outline-none focus:border-[#DC4C3E]"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-[12.5px] font-medium text-[#555555]">
              {t.modals.project}
            </label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full rounded-md border border-[#DCDCDC] bg-white px-2.5 py-2 text-[13.5px] text-[#202020] outline-none focus:border-[#DC4C3E]"
            >
              <option value="">{t.common.noProject}</option>
              {projects
                .filter((p) => !p.archived || String(p.id) === projectId)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </div>

          {!entry ? (
            <div>
              <label className="mb-1 block text-[12.5px] font-medium text-[#555555]">
                {t.modals.type}
              </label>
              <select
                value={mode}
                onChange={(e) => {
                  const next = e.target.value === "pomodoro" ? "pomodoro" : "stopwatch";
                  setMode(next);
                  if (next === "pomodoro" && pomodoroCount === 0) setPomodoroCount(1);
                }}
                className="w-full rounded-md border border-[#DCDCDC] bg-white px-2.5 py-2 text-[13.5px] text-[#202020] outline-none focus:border-[#DC4C3E]"
              >
                <option value="stopwatch">{t.modals.typeStopwatch}</option>
                <option value="pomodoro">{t.modals.typePomodoro}</option>
              </select>
            </div>
          ) : (
            <div>
              <label className="mb-1 block text-[12.5px] font-medium text-[#555555]">
                {t.modals.completedPomodoros}
              </label>
              <input
                type="number"
                min={0}
                max={40}
                value={pomodoroCount}
                onChange={(e) => setPomodoroCount(Math.max(0, Number(e.target.value) || 0))}
                className="w-full rounded-md border border-[#DCDCDC] px-3 py-2 text-[13.5px] tabular-nums text-[#202020] outline-none focus:border-[#DC4C3E]"
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="mb-1 block text-[12.5px] font-medium text-[#555555]">
              {t.modals.date}
            </label>
            <input
              type="date"
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
              required
              className="w-full rounded-md border border-[#DCDCDC] px-2.5 py-2 text-[13.5px] tabular-nums text-[#202020] outline-none focus:border-[#DC4C3E]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12.5px] font-medium text-[#555555]">
              {t.modals.startTime}
            </label>
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              required
              className="w-full rounded-md border border-[#DCDCDC] px-2.5 py-2 text-[13.5px] tabular-nums text-[#202020] outline-none focus:border-[#DC4C3E]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12.5px] font-medium text-[#555555]">
              {t.modals.endTime}
            </label>
            <input
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              required
              className="w-full rounded-md border border-[#DCDCDC] px-2.5 py-2 text-[13.5px] tabular-nums text-[#202020] outline-none focus:border-[#DC4C3E]"
            />
          </div>
        </div>

        {!entry && mode === "pomodoro" && (
          <div className="max-w-[160px]">
            <label className="mb-1 block text-[12.5px] font-medium text-[#555555]">
              {t.modals.completedPomodoros}
            </label>
            <input
              type="number"
              min={1}
              max={40}
              value={pomodoroCount}
              onChange={(e) => setPomodoroCount(Math.max(1, Number(e.target.value) || 1))}
              className="w-full rounded-md border border-[#DCDCDC] px-3 py-1.5 text-[13.5px] tabular-nums text-[#202020] outline-none focus:border-[#DC4C3E]"
            />
          </div>
        )}

        {tags.length > 0 && (
          <div>
            <label className="mb-1.5 block text-[12.5px] font-medium text-[#555555]">
              {t.modals.tags}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {tags.map((tag) => {
                const active = selectedTags.includes(tag.id);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => toggleTag(tag.id)}
                    className={`rounded-md border px-2.5 py-1 text-[12px] transition-colors ${
                      active
                        ? "border-[#DC4C3E] bg-[#FDF1EF] font-medium text-[#DC4C3E]"
                        : "border-[#E2E2E2] bg-white text-[#555555] hover:bg-[#F5F5F5]"
                    }`}
                  >
                    #{tag.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {error && <p className="text-[12.5px] text-[#DC4C3E]">{error}</p>}

        <div className="flex items-center justify-between gap-2 border-t border-[#EFEFEF] pt-3">
          <div>
            {entry && onDelete && (
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  setSaving(true);
                  try {
                    await onDelete(entry.id);
                    onClose();
                  } finally {
                    setSaving(false);
                  }
                }}
                className="rounded-md px-3 py-1.5 text-[13px] font-medium text-[#DC4C3E] hover:bg-[#FEECEC] disabled:opacity-60"
              >
                {t.common.delete}
              </button>
            )}
          </div>
          <div className="flex gap-2">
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
        </div>
      </form>
    </Modal>
  );
}
