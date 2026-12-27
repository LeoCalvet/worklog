import { useEffect, useState } from "react";
import { Maximize2, Pause, Play, SkipForward, Square, Trash2, X } from "lucide-react";
import type {
  Project,
  Settings,
  StartTrackerInput,
  Tag,
  TrackerState,
} from "../api/types";
import { useI18n } from "../i18n/context";
import { formatClock, formatPhaseLabel } from "../lib/format";

interface TrackerBarProps {
  tracker: TrackerState;
  settings: Settings;
  projects: Project[];
  tags: Tag[];
  isMobile: boolean;
  onOpenFocusMode?: () => void;
  onStartTracker: (input: StartTrackerInput) => Promise<void>;
  onUpdateActive: (description: string, projectId: number | null, tagIds: number[]) => Promise<void>;
  onPause: () => Promise<void>;
  onResume: () => Promise<void>;
  onSkipPhase: () => Promise<void>;
  onStop: () => Promise<void>;
  onDiscard: () => Promise<void>;
}

export function TrackerBar({
  tracker,
  settings,
  projects,
  tags,
  isMobile,
  onOpenFocusMode,
  onStartTracker,
  onUpdateActive,
  onPause,
  onResume,
  onSkipPhase,
  onStop,
  onDiscard,
}: TrackerBarProps) {
  const { lang, t } = useI18n();
  const [draftMode, setDraftMode] = useState<"stopwatch" | "pomodoro">("pomodoro");
  const [description, setDescription] = useState("");
  const [projectId, setProjectId] = useState<number | null>(null);
  const [selectedTags, setSelectedTags] = useState<number[]>([]);
  const [tagsOpen, setTagsOpen] = useState(false);

  useEffect(() => {
    if (tracker.active) {
      setDescription(tracker.description);
      setProjectId(tracker.projectId);
      setSelectedTags(tracker.tagIds ?? []);
      setDraftMode(tracker.mode === "pomodoro" ? "pomodoro" : "stopwatch");
    }
  }, [tracker.active, tracker.sessionGroupId]);

  const activeProjects = projects.filter((p) => !p.archived);
  const isPomodoro = tracker.active ? tracker.mode === "pomodoro" : draftMode === "pomodoro";
  const isBreakPhase =
    tracker.active &&
    tracker.mode === "pomodoro" &&
    (tracker.phase === "short_break" || tracker.phase === "long_break");

  const mainDisplay = tracker.active
    ? tracker.mode === "pomodoro"
      ? formatClock(tracker.remainingSeconds, false)
      : formatClock(tracker.elapsedSeconds, true)
    : draftMode === "pomodoro"
      ? formatClock(settings.pomodoroFocusMinutes * 60, false)
      : "00:00:00";

  const progressRatio =
    tracker.active && tracker.mode === "pomodoro" && tracker.targetSeconds > 0
      ? Math.min(100, Math.max(0, (tracker.elapsedSeconds / tracker.targetSeconds) * 100))
      : 0;

  const selectedProjectObj = projects.find((p) => p.id === projectId);

  const handleStart = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (tracker.active) return;
    await onStartTracker({
      mode: draftMode,
      description,
      projectId,
      tagIds: selectedTags,
    });
  };

  const handleDescriptionBlur = () => {
    if (tracker.active && description !== tracker.description) {
      void onUpdateActive(description, projectId, selectedTags);
    }
  };

  const handleProjectChange = (nextVal: string) => {
    const nextId = nextVal ? Number(nextVal) : null;
    setProjectId(nextId);
    if (tracker.active) {
      void onUpdateActive(description, nextId, selectedTags);
    }
  };

  const handleToggleTag = (tagId: number) => {
    const next = selectedTags.includes(tagId)
      ? selectedTags.filter((id) => id !== tagId)
      : [...selectedTags, tagId];
    setSelectedTags(next);
    if (tracker.active) {
      void onUpdateActive(description, projectId, next);
    }
  };

  if (isMobile) {
    return (
      <section
        aria-label={t.tracker.sectionLabel}
        className="shrink-0 border-b border-[#EBEBEB] bg-white px-3.5 py-3"
      >
        <form onSubmit={handleStart} className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-md bg-[#F5F3F0] p-0.5 text-[11.5px]">
              <button
                type="button"
                disabled={tracker.active}
                onClick={() => setDraftMode("pomodoro")}
                className={`rounded px-2 py-0.5 font-medium ${
                  isPomodoro
                    ? "bg-white text-[#202020] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                    : "text-[#666666]"
                }`}
              >
                {t.tracker.pomodoro}
              </button>
              <button
                type="button"
                disabled={tracker.active}
                onClick={() => setDraftMode("stopwatch")}
                className={`rounded px-2 py-0.5 font-medium ${
                  !isPomodoro
                    ? "bg-white text-[#202020] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                    : "text-[#666666]"
                }`}
              >
                {t.tracker.stopwatchShort}
              </button>
            </div>

            {isPomodoro && (
              <span
                className={`rounded px-2 py-0.5 text-[11px] font-medium tabular-nums ${
                  isBreakPhase
                    ? "bg-[#EDF7F0] text-[#299F4A]"
                    : "bg-[#FDF1EF] text-[#DC4C3E]"
                }`}
              >
                {tracker.active ? formatPhaseLabel(tracker.phase, lang) : t.tracker.focus} ·{" "}
                {tracker.active ? tracker.cycleInSet : 1}/
                {tracker.active
                  ? tracker.cyclesBeforeLongBreak
                  : settings.pomodoroCyclesBeforeLongBreak}
              </span>
            )}
          </div>

          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onBlur={handleDescriptionBlur}
            placeholder={t.tracker.placeholder}
            aria-label={t.tracker.descriptionLabel}
            className="w-full rounded-md border border-[#E5E5E5] bg-[#FCFAF8] px-2.5 py-1.5 text-[13.5px] text-[#202020] placeholder-[#9A9A9A] outline-none focus:border-[#DC4C3E] focus:bg-white"
          />

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex min-w-0 flex-1 items-center gap-1.5 rounded-md border border-[#E5E5E5] bg-white px-2 py-1">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: selectedProjectObj?.color || "#C4C4C4" }}
              />
              <select
                aria-label={t.tracker.projectLabel}
                value={projectId ?? ""}
                onChange={(e) => handleProjectChange(e.target.value)}
                className="w-full min-w-0 bg-transparent text-[12px] text-[#444444] outline-none"
              >
                <option value="">{t.common.noProject}</option>
                {activeProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => setTagsOpen((o) => !o)}
                className="rounded-md border border-[#E5E5E5] bg-white px-2 py-1 text-[12px] text-[#555555]"
              >
                #{selectedTags.length > 0 ? selectedTags.length : t.tracker.tags}
              </button>
              {tagsOpen && (
                <div className="absolute right-0 top-full z-30 mt-1 w-52 rounded-md border border-[#E5E5E5] bg-white p-2 shadow-[0_6px_18px_rgba(0,0,0,0.1)]">
                  <div className="flex flex-wrap gap-1">
                    {tags.map((tag) => {
                      const checked = selectedTags.includes(tag.id);
                      return (
                        <button
                          key={tag.id}
                          type="button"
                          onClick={() => handleToggleTag(tag.id)}
                          className={`rounded border px-2 py-0.5 text-[11.5px] ${
                            checked
                              ? "border-[#DC4C3E] bg-[#FDF1EF] font-medium text-[#DC4C3E]"
                              : "border-[#E5E5E5] text-[#555555]"
                          }`}
                        >
                          #{tag.name}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-1.5 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setTagsOpen(false)}
                      className="text-[11px] font-medium text-[#666666]"
                    >
                      {t.common.close}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div
              data-testid="tracker-display"
              className={`tabular-nums text-[26px] font-semibold leading-none tracking-[-0.02em] ${
                isBreakPhase ? "text-[#299F4A]" : "text-[#202020]"
              }`}
            >
              {mainDisplay}
            </div>

            <div className="flex items-center gap-1.5">
              {onOpenFocusMode && (
                <button
                  type="button"
                  onClick={onOpenFocusMode}
                  aria-label={t.focusMode.title}
                  title={t.focusMode.enter}
                  className="rounded-md border border-[#E5E5E5] bg-[#FCFAF8] p-1.5 text-[#555555] hover:border-[#DC4C3E] hover:text-[#DC4C3E]"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>
              )}
              {!tracker.active ? (
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#DC4C3E] px-3.5 py-1.5 text-[13px] font-medium text-white hover:bg-[#C53727]"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  {t.tracker.start}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={tracker.paused ? onResume : onPause}
                    aria-label={tracker.paused ? t.tracker.resume : t.tracker.pause}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-[12.5px] font-medium ${
                      tracker.paused
                        ? "bg-[#DC4C3E] text-white"
                        : "border border-[#DCDCDC] bg-white text-[#202020]"
                    }`}
                  >
                    {tracker.paused ? (
                      <Play className="h-3.5 w-3.5 fill-current" />
                    ) : (
                      <Pause className="h-3.5 w-3.5" />
                    )}
                    {tracker.paused ? t.tracker.resume : t.tracker.pause}
                  </button>
                  {tracker.mode === "pomodoro" && (
                    <button
                      type="button"
                      onClick={onSkipPhase}
                      aria-label={t.tracker.skipPhaseTitle}
                      title={t.tracker.skipPhaseTitle}
                      className="rounded-md border border-[#DCDCDC] p-1.5 text-[#555555]"
                    >
                      <SkipForward className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onStop}
                    aria-label={t.tracker.stop}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E8C5C1] bg-[#FDF1EF] px-2.5 py-1.5 text-[12.5px] font-medium text-[#DC4C3E]"
                  >
                    <Square className="h-3 w-3 fill-current" />
                    {t.tracker.stop}
                  </button>
                  <button
                    type="button"
                    onClick={onDiscard}
                    aria-label={t.tracker.discardLabel}
                    className="rounded-md p-1.5 text-[#8F8F8F] hover:text-[#DC4C3E]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>

          {tracker.active && tracker.mode === "pomodoro" && (
            <div className="h-1 w-full overflow-hidden rounded-full bg-[#F0F0F0]">
              <div
                className={`h-full transition-all duration-500 ${
                  isBreakPhase ? "bg-[#299F4A]" : "bg-[#DC4C3E]"
                }`}
                style={{ width: `${progressRatio}%` }}
              />
            </div>
          )}
        </form>
      </section>
    );
  }

  return (
    <section
      aria-label={t.tracker.sectionLabel}
      className="relative shrink-0 border-b border-[#E8E8E8] bg-white px-5 py-2.5"
    >
      <form onSubmit={handleStart} className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-[220px] flex-1 items-center gap-3">
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onBlur={handleDescriptionBlur}
            placeholder={t.tracker.placeholder}
            aria-label={t.tracker.descriptionLabel}
            className="w-full min-w-0 border-0 bg-transparent text-[15px] font-medium text-[#202020] placeholder-[#A0A0A0] outline-none"
          />

          {selectedTags.length > 0 && (
            <div className="hidden items-center gap-1 xl:flex">
              {selectedTags.slice(0, 3).map((id) => {
                const tag = tags.find((tg) => tg.id === id);
                if (!tag) return null;
                return (
                  <span
                    key={id}
                    className="inline-flex shrink-0 items-center gap-1 rounded bg-[#F5F3F0] px-2 py-0.5 text-[11.5px] text-[#555555]"
                  >
                    #{tag.name}
                    <button
                      type="button"
                      onClick={() => handleToggleTag(id)}
                      aria-label={t.nav.removeTag(tag.name)}
                      className="text-[#8F8F8F] hover:text-[#DC4C3E]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E5E5] bg-[#FCFAF8] px-2.5 py-1.5">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: selectedProjectObj?.color || "#C4C4C4" }}
            />
            <select
              aria-label={t.tracker.projectLabel}
              value={projectId ?? ""}
              onChange={(e) => handleProjectChange(e.target.value)}
              className="max-w-[140px] bg-transparent text-[12.5px] text-[#444444] outline-none"
            >
              <option value="">{t.common.noProject}</option>
              {activeProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setTagsOpen((o) => !o)}
              className="inline-flex items-center gap-1 rounded-md border border-[#E5E5E5] bg-[#FCFAF8] px-2.5 py-1.5 text-[12.5px] text-[#555555] hover:bg-[#F3F1EE]"
            >
              #{selectedTags.length > 0 ? `${selectedTags.length}` : t.tracker.tags}
            </button>
            {tagsOpen && (
              <div className="absolute right-0 top-full z-30 mt-1.5 w-56 rounded-md border border-[#E5E5E5] bg-white p-2.5 shadow-[0_8px_22px_rgba(0,0,0,0.09)]">
                {tags.length === 0 ? (
                  <p className="px-1 py-1 text-[12px] text-[#8F8F8F]">
                    {t.tracker.createTagsHint}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {tags.map((tag) => {
                      const checked = selectedTags.includes(tag.id);
                      return (
                        <button
                          key={tag.id}
                          type="button"
                          onClick={() => handleToggleTag(tag.id)}
                          className={`rounded border px-2 py-0.5 text-[12px] ${
                            checked
                              ? "border-[#DC4C3E] bg-[#FDF1EF] font-medium text-[#DC4C3E]"
                              : "border-[#E5E5E5] text-[#555555] hover:bg-[#F5F5F5]"
                          }`}
                        >
                          #{tag.name}
                        </button>
                      );
                    })}
                  </div>
                )}
                <div className="mt-2 flex justify-end border-t border-[#F0F0F0] pt-1.5">
                  <button
                    type="button"
                    onClick={() => setTagsOpen(false)}
                    className="text-[11.5px] font-medium text-[#666666] hover:text-[#202020]"
                  >
                    {t.common.close}
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="inline-flex rounded-md bg-[#F5F3F0] p-0.5 text-[12px]">
            <button
              type="button"
              disabled={tracker.active}
              onClick={() => setDraftMode("pomodoro")}
              className={`rounded px-2.5 py-1 font-medium transition-colors ${
                isPomodoro
                  ? "bg-white text-[#202020] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                  : "text-[#666666] hover:text-[#202020] disabled:opacity-50"
              }`}
            >
              {t.tracker.pomodoro}
            </button>
            <button
              type="button"
              disabled={tracker.active}
              onClick={() => setDraftMode("stopwatch")}
              className={`rounded px-2.5 py-1 font-medium transition-colors ${
                !isPomodoro
                  ? "bg-white text-[#202020] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                  : "text-[#666666] hover:text-[#202020] disabled:opacity-50"
              }`}
            >
              {t.tracker.stopwatch}
            </button>
          </div>

          {isPomodoro && (
            <span
              className={`hidden rounded px-2 py-1 text-[11.5px] font-medium tabular-nums lg:inline-flex ${
                isBreakPhase
                  ? "bg-[#EDF7F0] text-[#299F4A]"
                  : "bg-[#FDF1EF] text-[#DC4C3E]"
              }`}
            >
              {tracker.active ? formatPhaseLabel(tracker.phase, lang) : t.tracker.focus} ·{" "}
              {tracker.active ? tracker.cycleInSet : 1}/
              {tracker.active
                ? tracker.cyclesBeforeLongBreak
                : settings.pomodoroCyclesBeforeLongBreak}
            </span>
          )}

          <span className="mx-0.5 hidden h-5 w-px bg-[#EAEAEA] sm:inline-block" />

          <div
            data-testid="tracker-display"
            className={`min-w-[78px] text-right tabular-nums text-[22px] font-semibold leading-none tracking-[-0.02em] ${
              isBreakPhase ? "text-[#299F4A]" : "text-[#202020]"
            }`}
          >
            {mainDisplay}
          </div>

          <div className="flex items-center gap-1.5">
            {!tracker.active ? (
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-md bg-[#DC4C3E] px-3.5 py-1.5 text-[13px] font-medium text-white transition-colors hover:bg-[#C53727]"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                {t.tracker.start}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={tracker.paused ? onResume : onPause}
                  className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                    tracker.paused
                      ? "bg-[#DC4C3E] text-white hover:bg-[#C53727]"
                      : "border border-[#DCDCDC] bg-white text-[#202020] hover:bg-[#F5F5F5]"
                  }`}
                >
                  {tracker.paused ? (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" />
                      {t.tracker.resume}
                    </>
                  ) : (
                    <>
                      <Pause className="h-3.5 w-3.5" />
                      {t.tracker.pause}
                    </>
                  )}
                </button>

                {tracker.mode === "pomodoro" && (
                  <button
                    type="button"
                    onClick={onSkipPhase}
                    title={t.tracker.skipPhaseTitle}
                    aria-label={t.tracker.skipPhaseTitle}
                    className="rounded-md border border-[#DCDCDC] bg-white p-1.5 text-[#555555] hover:bg-[#F5F5F5] hover:text-[#202020]"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={onStop}
                  className="inline-flex items-center gap-1 rounded-md border border-[#E8C5C1] bg-[#FDF1EF] px-3 py-1.5 text-[12.5px] font-medium text-[#DC4C3E] hover:bg-[#FCE3DF]"
                >
                  <Square className="h-3 w-3 fill-current" />
                  {t.tracker.stop}
                </button>

                <button
                  type="button"
                  onClick={onDiscard}
                  title={t.tracker.discardTitle}
                  aria-label={t.tracker.discardLabel}
                  className="rounded-md p-1.5 text-[#8F8F8F] hover:bg-[#F5F5F5] hover:text-[#DC4C3E]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
      </form>

      {tracker.active && tracker.mode === "pomodoro" && (
        <div className="absolute inset-x-0 bottom-0 h-[2.5px] bg-[#F2F0EC]">
          <div
            className={`h-full transition-all duration-500 ${
              isBreakPhase ? "bg-[#299F4A]" : "bg-[#DC4C3E]"
            }`}
            style={{ width: `${progressRatio}%` }}
          />
        </div>
      )}
    </section>
  );
}
