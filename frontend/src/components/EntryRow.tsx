import { Pencil, Play, Trash2 } from "lucide-react";
import type { TimeEntry } from "../api/types";
import { useI18n } from "../i18n/context";
import { formatDurationHuman, formatTimeRange } from "../lib/format";

interface EntryRowProps {
  entry: TimeEntry;
  onContinue: (entryId: number) => Promise<void>;
  onEdit: (entry: TimeEntry) => void;
  onDelete: (entryId: number) => Promise<void>;
}

export function EntryRow({ entry, onContinue, onEdit, onDelete }: EntryRowProps) {
  const { t } = useI18n();
  const label = entry.description || t.entryRow.activityFallback;

  return (
    <div className="group -mx-2 flex items-center justify-between gap-4 rounded-md border-b border-[#F0F0F0] px-2 py-2.5 transition-colors hover:bg-[#FCFAF8]">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: entry.projectColor || "#C4C4C4" }}
          />
          <p className="truncate text-[14px] text-[#202020]">
            {entry.description || <span className="text-[#8F8F8F]">{t.common.noDescription}</span>}
          </p>
          {entry.mode === "pomodoro" && (
            <span className="shrink-0 rounded bg-[#FDF1EF] px-1.5 py-0.5 text-[11px] font-medium text-[#DC4C3E]">
              {entry.pomodoroCount > 0
                ? `${entry.pomodoroCount} ${t.common.pomodoroUnitShort}`
                : t.tracker.pomodoro}
            </span>
          )}
        </div>

        <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 pl-4 text-[12px] text-[#666666]">
          <span>{entry.projectName || t.common.noProject}</span>
          {entry.tags.map((tag) => (
            <span key={tag.id} className="text-[#808080]">
              #{tag.name}
            </span>
          ))}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-4">
        <div className="text-right">
          <div className="tabular-nums text-[13.5px] font-medium text-[#202020]">
            {formatDurationHuman(entry.durationSeconds)}
          </div>
          <div className="tabular-nums text-[11.5px] text-[#8F8F8F]">
            {formatTimeRange(entry.startedAt, entry.endedAt)}
          </div>
        </div>

        <div className="flex items-center gap-0.5 opacity-80 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
          <button
            type="button"
            onClick={() => onContinue(entry.id)}
            title={t.entryRow.continueTitle}
            aria-label={t.entryRow.continueAria(label)}
            className="rounded p-1.5 text-[#666666] hover:bg-[#EFECE8] hover:text-[#DC4C3E]"
          >
            <Play className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onEdit(entry)}
            title={t.entryRow.editTitle}
            aria-label={t.entryRow.editAria(label)}
            className="rounded p-1.5 text-[#666666] hover:bg-[#EFECE8] hover:text-[#202020]"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(entry.id)}
            title={t.entryRow.deleteTitle}
            aria-label={t.entryRow.deleteAria(label)}
            className="rounded p-1.5 text-[#666666] hover:bg-[#FEECEC] hover:text-[#DC4C3E]"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
