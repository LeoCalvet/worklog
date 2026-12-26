import { useEffect, useState } from "react";
import { Modal } from "../../components/Modal";
import type { Project } from "../../api/types";
import { useI18n } from "../../i18n/context";
import { PROJECT_COLORS } from "../../lib/format";

interface ProjectModalProps {
  open: boolean;
  project: Project | null;
  onClose: () => void;
  onSave: (data: { id?: number; name: string; color: string; archived: boolean }) => Promise<void>;
}

export function ProjectModal({ open, project, onClose, onSave }: ProjectModalProps) {
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(PROJECT_COLORS[0].hex);
  const [archived, setArchived] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError("");
    if (project) {
      setName(project.name);
      setColor(project.color);
      setArchived(project.archived);
    } else {
      setName("");
      setColor(PROJECT_COLORS[0].hex);
      setArchived(false);
    }
  }, [open, project]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t.modals.errProjectName);
      return;
    }
    setSaving(true);
    try {
      await onSave({ id: project?.id, name: trimmed, color, archived });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.modals.errSaveProject);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title={project ? t.modals.projectEditTitle : t.modals.projectCreateTitle}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1 block text-[12.5px] font-medium text-[#555555]">
            {t.modals.name}
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t.modals.projectPlaceholder}
            autoFocus
            className="w-full rounded-md border border-[#DCDCDC] px-3 py-2 text-[14px] text-[#202020] outline-none focus:border-[#DC4C3E]"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-[12.5px] font-medium text-[#555555]">
            {t.modals.color}
          </label>
          <div className="flex flex-wrap gap-2">
            {PROJECT_COLORS.map((c) => {
              const selected = color.toUpperCase() === c.hex.toUpperCase();
              return (
                <button
                  key={c.hex}
                  type="button"
                  title={c.name}
                  aria-label={c.name}
                  onClick={() => setColor(c.hex)}
                  className={`flex h-7 w-7 items-center justify-center rounded-full border-2 transition-transform ${
                    selected ? "scale-110 border-[#202020]" : "border-transparent"
                  }`}
                >
                  <span
                    className="h-5 w-5 rounded-full"
                    style={{ backgroundColor: c.hex }}
                  />
                </button>
              );
            })}
          </div>
        </div>

        {project && (
          <label className="flex items-center gap-2 text-[13px] text-[#444444]">
            <input
              type="checkbox"
              checked={archived}
              onChange={(e) => setArchived(e.target.checked)}
              className="accent-[#DC4C3E]"
            />
            {t.modals.archiveProject}
          </label>
        )}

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
