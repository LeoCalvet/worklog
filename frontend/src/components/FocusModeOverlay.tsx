import { useEffect, useState } from "react";
import { Minimize2, Pause, Play, SkipForward, Square, Trash2 } from "lucide-react";
import type { Project, Settings, StartTrackerInput, TrackerState } from "../api/types";
import { useI18n } from "../i18n/context";
import { formatClock, formatPhaseLabel } from "../lib/format";

interface FocusModeOverlayProps {
  open: boolean;
  tracker: TrackerState;
  settings: Settings;
  projects: Project[];
  onClose: () => void;
  onStartTracker: (input: StartTrackerInput) => Promise<void>;
  onUpdateActive: (description: string, projectId: number | null, tagIds: number[]) => Promise<void>;
  onPause: () => Promise<void>;
  onResume: () => Promise<void>;
  onSkipPhase: () => Promise<void>;
  onStop: () => Promise<void>;
  onDiscard: () => Promise<void>;
}

export function FocusModeOverlay({
  open,
  tracker,
  settings,
  projects,
  onClose,
  onStartTracker,
  onUpdateActive,
  onPause,
  onResume,
  onSkipPhase,
  onStop,
  onDiscard,
}: FocusModeOverlayProps) {
  const { lang, t } = useI18n();
  const [draftMode, setDraftMode] = useState<"pomodoro" | "stopwatch">("pomodoro");
  const [description, setDescription] = useState("");
  const [projectId, setProjectId] = useState<number | null>(null);

  useEffect(() => {
    if (!open) return;
    if (tracker.active) {
      setDraftMode(tracker.mode === "pomodoro" ? "pomodoro" : "stopwatch");
      setDescription(tracker.description);
      setProjectId(tracker.projectId);
    }
  }, [open, tracker.active, tracker.mode, tracker.sessionGroupId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const activeProjects = projects.filter((p) => !p.archived);
  const isPomodoro = tracker.active ? tracker.mode === "pomodoro" : draftMode === "pomodoro";
  const isBreakPhase =
    tracker.active &&
    tracker.mode === "pomodoro" &&
    (tracker.phase === "short_break" || tracker.phase === "long_break");

  const displayClock = tracker.active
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

  const handleStart = async () => {
    if (tracker.active) return;
    await onStartTracker({
      mode: draftMode,
      description,
      projectId,
      tagIds: [],
    });
  };

  const handleDescriptionBlur = () => {
    if (tracker.active && description !== tracker.description) {
      void onUpdateActive(description, projectId, tracker.tagIds ?? []);
    }
  };

  const handleProjectChange = (raw: string) => {
    const nextId = raw ? Number(raw) : null;
    setProjectId(nextId);
    if (tracker.active) {
      void onUpdateActive(description, nextId, tracker.tagIds ?? []);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.focusMode.title}
      data-testid="focus-mode-overlay"
      className="fixed inset-0 z-50 flex h-[100dvh] w-screen flex-col justify-between bg-white px-6 py-6 text-[#202020]"
    >
      {/* Top bar: timer mode selector + Exit fullscreen */}
      <div className="flex items-center justify-between gap-3">
        <div className="inline-flex rounded-lg bg-[#F5F3F0] p-1 text-[12.5px]">
          <button
            type="button"
            disabled={tracker.active}
            onClick={() => setDraftMode("pomodoro")}
            className={`rounded-md px-3 py-1 font-medium transition-colors ${
              isPomodoro
                ? "bg-white text-[#202020] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                : "text-[#666666] disabled:opacity-50"
            }`}
          >
            {t.tracker.pomodoro}
          </button>
          <button
            type="button"
            disabled={tracker.active}
            onClick={() => setDraftMode("stopwatch")}
            className={`rounded-md px-3 py-1 font-medium transition-colors ${
              !isPomodoro
                ? "bg-white text-[#202020] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                : "text-[#666666] disabled:opacity-50"
            }`}
          >
            {t.tracker.stopwatch}
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label={t.focusMode.exit}
          title={t.focusMode.exit}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E5E5] bg-[#FCFAF8] px-3 py-1.5 text-[12.5px] font-medium text-[#444444] hover:bg-[#F3F1EE]"
        >
          <Minimize2 className="h-4 w-4" />
          <span>{t.common.close}</span>
        </button>
      </div>

      {/* Center hero: calm, large tabular timer + activity info */}
      <div className="mx-auto flex w-full max-w-sm flex-col items-center text-center">
        {isPomodoro ? (
          <span
            className={`mb-3 rounded-full px-3 py-1 text-[12px] font-medium tabular-nums ${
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
            {tracker.active && tracker.paused ? ` · ${t.focusMode.paused}` : ""}
          </span>
        ) : (
          <span className="mb-3 rounded-full bg-[#F5F3F0] px-3 py-1 text-[12px] font-medium text-[#666666]">
            {t.focusMode.countupHint}
            {tracker.active && tracker.paused ? ` · ${t.focusMode.paused}` : ""}
          </span>
        )}

        <div
          data-testid="focus-mode-clock"
          className={`tabular-nums text-[64px] font-semibold leading-none tracking-[-0.03em] sm:text-[78px] ${
            isBreakPhase ? "text-[#299F4A]" : "text-[#202020]"
          }`}
        >
          {displayClock}
        </div>

        {isPomodoro && (
          <div className="mt-5 h-1.5 w-full max-w-[260px] overflow-hidden rounded-full bg-[#EFECE8]">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                isBreakPhase ? "bg-[#299F4A]" : "bg-[#DC4C3E]"
              }`}
              style={{ width: `${tracker.active ? progressRatio : 0}%` }}
            />
          </div>
        )}

        <div className="mt-7 w-full space-y-2.5">
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onBlur={handleDescriptionBlur}
            placeholder={t.tracker.placeholder}
            aria-label={t.tracker.descriptionLabel}
            className="w-full rounded-lg border border-[#E5E5E5] bg-[#FCFAF8] px-3.5 py-2.5 text-center text-[15px] font-medium text-[#202020] placeholder-[#9A9A9A] outline-none focus:border-[#DC4C3E] focus:bg-white"
          />

          <div className="inline-flex items-center gap-2 rounded-full border border-[#E5E5E5] bg-[#FCFAF8] px-3 py-1">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: selectedProjectObj?.color || "#C4C4C4" }}
            />
            <select
              aria-label={t.tracker.projectLabel}
              value={projectId ?? ""}
              onChange={(e) => handleProjectChange(e.target.value)}
              className="bg-transparent text-[13px] text-[#444444] outline-none"
            >
              <option value="">{t.common.noProject}</option>
              {activeProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Bottom controls: touch-friendly primary controls */}
      <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-2.5 pb-2">
        {!tracker.active ? (
          <button
            type="button"
            onClick={() => void handleStart()}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#DC4C3E] text-[15px] font-semibold text-white hover:bg-[#C53727]"
          >
            <Play className="h-4 w-4 fill-current" />
            {t.tracker.start}
          </button>
        ) : (
          <div className="flex w-full items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => void (tracker.paused ? onResume() : onPause())}
              className={`inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-lg text-[14.5px] font-semibold ${
                tracker.paused
                  ? "bg-[#DC4C3E] text-white"
                  : "border border-[#DCDCDC] bg-white text-[#202020]"
              }`}
            >
              {tracker.paused ? (
                <>
                  <Play className="h-4 w-4 fill-current" />
                  {t.tracker.resume}
                </>
              ) : (
                <>
                  <Pause className="h-4 w-4" />
                  {t.tracker.pause}
                </>
              )}
            </button>

            {tracker.mode === "pomodoro" && (
              <button
                type="button"
                onClick={() => void onSkipPhase()}
                aria-label={t.tracker.skipPhaseTitle}
                title={t.tracker.skipPhaseTitle}
                className="inline-flex h-12 w-12 items-center justify-center rounded-lg border border-[#DCDCDC] bg-white text-[#444444]"
              >
                <SkipForward className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => void onStop()}
              className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-lg border border-[#E8C5C1] bg-[#FDF1EF] text-[14.5px] font-semibold text-[#DC4C3E]"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              {t.tracker.stop}
            </button>

            <button
              type="button"
              onClick={() => void onDiscard()}
              aria-label={t.tracker.discardLabel}
              title={t.tracker.discardTitle}
              className="inline-flex h-12 w-12 items-center justify-center rounded-lg text-[#8F8F8F] hover:text-[#DC4C3E]"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
