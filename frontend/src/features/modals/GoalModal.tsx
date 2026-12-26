import { useEffect, useState } from "react";
import { Modal } from "../../components/Modal";
import type { Goal, Project } from "../../api/types";
import { useI18n } from "../../i18n/context";

interface GoalModalProps {
  open: boolean;
  goal: Goal | null;
  projects: Project[];
  onClose: () => void;
  onSave: (data: {
    id: number;
    projectId: number | null;
    targetType: "minutes" | "pomodoros";
    targetValue: number;
    active: boolean;
  }) => Promise<void>;
}

export function GoalModal({ open, goal, projects, onClose, onSave }: GoalModalProps) {
  const { t } = useI18n();
  const [projectId, setProjectId] = useState<string>("");
  const [targetType, setTargetType] = useState<"minutes" | "pomodoros">("minutes");
  const [targetValue, setTargetValue] = useState(120);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError("");
    if (goal) {
      setProjectId(goal.projectId ? String(goal.projectId) : "");
      setTargetType(goal.targetType === "pomodoros" ? "pomodoros" : "minutes");
      setTargetValue(goal.targetValue);
    } else {
      setProjectId("");
      setTargetType("minutes");
      setTargetValue(120);
    }
  }, [open, goal]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (targetValue <= 0) {
      setError(t.modals.errGoalValue);
      return;
    }
    setSaving(true);
    try {
      await onSave({
        id: goal?.id ?? 0,
        projectId: projectId ? Number(projectId) : null,
        targetType,
        targetValue,
        active: true,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.modals.errSaveGoal);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title={goal ? t.modals.goalEditTitle : t.modals.goalCreateTitle}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1 block text-[12.5px] font-medium text-[#555555]">
            {t.modals.scope}
          </label>
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="w-full rounded-md border border-[#DCDCDC] bg-white px-2.5 py-2 text-[13.5px] text-[#202020] outline-none focus:border-[#DC4C3E]"
          >
            <option value="">{t.modals.scopeGlobal}</option>
            {projects
              .filter((p) => !p.archived)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {t.modals.scopeProject(p.name)}
                </option>
              ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-[12.5px] font-medium text-[#555555]">
              {t.modals.metric}
            </label>
            <select
              value={targetType}
              onChange={(e) => {
                const next = e.target.value === "pomodoros" ? "pomodoros" : "minutes";
                setTargetType(next);
                if (!goal) setTargetValue(next === "pomodoros" ? 4 : 120);
              }}
              className="w-full rounded-md border border-[#DCDCDC] bg-white px-2.5 py-2 text-[13.5px] text-[#202020] outline-none focus:border-[#DC4C3E]"
            >
              <option value="minutes">{t.modals.metricMinutes}</option>
              <option value="pomodoros">{t.modals.metricPomodoros}</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[12.5px] font-medium text-[#555555]">
              {targetType === "minutes" ? t.modals.minutesField : t.modals.quantityField}
            </label>
            <input
              type="number"
              min={1}
              max={1440}
              value={targetValue}
              onChange={(e) => setTargetValue(Math.max(1, Number(e.target.value) || 1))}
              className="w-full rounded-md border border-[#DCDCDC] px-3 py-2 text-[13.5px] tabular-nums text-[#202020] outline-none focus:border-[#DC4C3E]"
            />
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
