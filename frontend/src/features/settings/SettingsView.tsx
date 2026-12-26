import { useEffect, useState } from "react";
import { Pencil, Trash2, Volume2 } from "lucide-react";
import type { Language, Project, Settings } from "../../api/types";
import { useI18n } from "../../i18n/context";

interface SettingsViewProps {
  settings: Settings;
  projects: Project[];
  onSaveSettings: (cfg: Settings) => Promise<void>;
  onTestSound: (cue: "pomodoro" | "timer" | "alarm") => Promise<void>;
  onEditProject: (project: Project) => void;
  onDeleteProject: (id: number) => Promise<void>;
}

export function SettingsView({
  settings,
  projects,
  onSaveSettings,
  onTestSound,
  onEditProject,
  onDeleteProject,
}: SettingsViewProps) {
  const { t } = useI18n();
  const [form, setForm] = useState<Settings>(settings);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const applyPreset = (focus: number, shortBreak: number, longBreak: number) => {
    setForm((prev) => ({
      ...prev,
      pomodoroFocusMinutes: focus,
      pomodoroShortBreakMinutes: shortBreak,
      pomodoroLongBreakMinutes: longBreak,
    }));
  };

  const handleLanguageChange = async (nextLanguage: Language) => {
    const nextForm: Settings = { ...form, language: nextLanguage };
    setForm(nextForm);
    await onSaveSettings(nextForm);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSettings(form);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2200);
  };

  return (
    <div className="w-full px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
      <header className="mb-6 border-b border-[#EBEBEB] pb-4">
        <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[#202020] sm:text-[24px]">
          {t.settings.title}
        </h1>
        <p className="mt-0.5 text-[13px] text-[#666666]">{t.settings.subtitle}</p>
      </header>

      <div className="grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]">
        <form onSubmit={handleSubmit} className="space-y-8">
          {/* Language section */}
          <section>
            <h2 className="mb-3 text-[15px] font-semibold text-[#202020]">
              {t.settings.generalHeading}
            </h2>
            <div className="max-w-sm">
              <label
                htmlFor="settings-language"
                className="mb-1 block text-[12.5px] font-medium text-[#555555]"
              >
                {t.settings.languageLabel}
              </label>
              <select
                id="settings-language"
                aria-label={t.settings.languageLabel}
                value={form.language === "pt-BR" ? "pt-BR" : "en"}
                onChange={(e) =>
                  void handleLanguageChange(e.target.value === "pt-BR" ? "pt-BR" : "en")
                }
                className="w-full rounded-md border border-[#DCDCDC] bg-white px-3 py-2 text-[13.5px] text-[#202020] outline-none focus:border-[#DC4C3E]"
              >
                <option value="en">English</option>
                <option value="pt-BR">Português (Brasil)</option>
              </select>
              <p className="mt-1 text-[12px] text-[#808080]">{t.settings.languageHint}</p>
            </div>
          </section>

          {/* Pomodoro section */}
          <section className="border-t border-[#EFEFEF] pt-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold text-[#202020]">
                {t.settings.pomodoroHeading}
              </h2>
              <div className="flex gap-1.5 text-[12px]">
                <button
                  type="button"
                  onClick={() => applyPreset(25, 5, 15)}
                  className="rounded border border-[#E0E0E0] bg-[#FCFAF8] px-2.5 py-1 text-[#444444] hover:border-[#DC4C3E] hover:text-[#DC4C3E]"
                >
                  {t.settings.presetClassic}
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset(50, 10, 20)}
                  className="rounded border border-[#E0E0E0] bg-[#FCFAF8] px-2.5 py-1 text-[#444444] hover:border-[#DC4C3E] hover:text-[#DC4C3E]"
                >
                  {t.settings.presetLong}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-[12px] text-[#555555]">
                  {t.settings.focusMin}
                </label>
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={form.pomodoroFocusMinutes}
                  onChange={(e) =>
                    setForm({ ...form, pomodoroFocusMinutes: Number(e.target.value) || 25 })
                  }
                  className="w-full rounded-md border border-[#DCDCDC] px-3 py-1.5 text-[14px] tabular-nums outline-none focus:border-[#DC4C3E]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] text-[#555555]">
                  {t.settings.shortBreakMin}
                </label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={form.pomodoroShortBreakMinutes}
                  onChange={(e) =>
                    setForm({ ...form, pomodoroShortBreakMinutes: Number(e.target.value) || 5 })
                  }
                  className="w-full rounded-md border border-[#DCDCDC] px-3 py-1.5 text-[14px] tabular-nums outline-none focus:border-[#DC4C3E]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] text-[#555555]">
                  {t.settings.longBreakMin}
                </label>
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={form.pomodoroLongBreakMinutes}
                  onChange={(e) =>
                    setForm({ ...form, pomodoroLongBreakMinutes: Number(e.target.value) || 15 })
                  }
                  className="w-full rounded-md border border-[#DCDCDC] px-3 py-1.5 text-[14px] tabular-nums outline-none focus:border-[#DC4C3E]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] text-[#555555]">
                  {t.settings.cyclesBeforeLong}
                </label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={form.pomodoroCyclesBeforeLongBreak}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      pomodoroCyclesBeforeLongBreak: Number(e.target.value) || 4,
                    })
                  }
                  className="w-full rounded-md border border-[#DCDCDC] px-3 py-1.5 text-[14px] tabular-nums outline-none focus:border-[#DC4C3E]"
                />
              </div>
            </div>

            <div className="mt-4 space-y-2.5">
              <label className="flex items-center gap-2.5 text-[13.5px] text-[#202020]">
                <input
                  type="checkbox"
                  checked={form.pomodoroAutoStartBreak}
                  onChange={(e) => setForm({ ...form, pomodoroAutoStartBreak: e.target.checked })}
                  className="accent-[#DC4C3E]"
                />
                {t.settings.autoStartBreak}
              </label>
              <label className="flex items-center gap-2.5 text-[13.5px] text-[#202020]">
                <input
                  type="checkbox"
                  checked={form.pomodoroAutoStartFocus}
                  onChange={(e) => setForm({ ...form, pomodoroAutoStartFocus: e.target.checked })}
                  className="accent-[#DC4C3E]"
                />
                {t.settings.autoStartFocus}
              </label>
            </div>

            <div className="mt-4 max-w-md">
              <label className="mb-1 block text-[12.5px] font-medium text-[#555555]">
                {t.settings.calendarModeLabel}
              </label>
              <select
                value={form.pomodoroCalendarMode}
                onChange={(e) => setForm({ ...form, pomodoroCalendarMode: e.target.value })}
                className="w-full rounded-md border border-[#DCDCDC] bg-white px-3 py-2 text-[13.5px] text-[#202020] outline-none focus:border-[#DC4C3E]"
              >
                <option value="per_cycle">{t.settings.calendarModePerCycle}</option>
                <option value="consolidated">{t.settings.calendarModeConsolidated}</option>
              </select>
            </div>
          </section>

          {/* Tracking & Idle */}
          <section className="border-t border-[#EFEFEF] pt-6">
            <h2 className="mb-3 text-[15px] font-semibold text-[#202020]">
              {t.settings.trackingHeading}
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[12px] text-[#555555]">
                  {t.settings.minDurationLabel}
                </label>
                <input
                  type="number"
                  min={0}
                  max={3600}
                  value={form.minEntryDurationSeconds}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      minEntryDurationSeconds: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full rounded-md border border-[#DCDCDC] px-3 py-1.5 text-[14px] tabular-nums outline-none focus:border-[#DC4C3E]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] text-[#555555]">
                  {t.settings.idleThresholdLabel}
                </label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  disabled={!form.idleDetectionEnabled}
                  value={form.idleThresholdMinutes}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      idleThresholdMinutes: Math.max(1, Number(e.target.value) || 5),
                    })
                  }
                  className="w-full rounded-md border border-[#DCDCDC] px-3 py-1.5 text-[14px] tabular-nums outline-none focus:border-[#DC4C3E] disabled:bg-[#F5F5F5] disabled:text-[#999999]"
                />
              </div>
            </div>

            <label className="mt-3 flex items-center gap-2.5 text-[13.5px] text-[#202020]">
              <input
                type="checkbox"
                checked={form.idleDetectionEnabled}
                onChange={(e) => setForm({ ...form, idleDetectionEnabled: e.target.checked })}
                className="accent-[#DC4C3E]"
              />
              {t.settings.idleDetectionToggle}
            </label>
          </section>

          {/* Desktop & Sound */}
          <section className="border-t border-[#EFEFEF] pt-6">
            <h2 className="mb-3 text-[15px] font-semibold text-[#202020]">
              {t.settings.desktopHeading}
            </h2>

            <div className="space-y-2.5">
              <label className="flex items-center gap-2.5 text-[13.5px] text-[#202020]">
                <input
                  type="checkbox"
                  checked={form.closeToTray}
                  onChange={(e) => setForm({ ...form, closeToTray: e.target.checked })}
                  className="accent-[#DC4C3E]"
                />
                {t.settings.closeToTrayToggle}
              </label>
              <label className="flex items-center gap-2.5 text-[13.5px] text-[#202020]">
                <input
                  type="checkbox"
                  checked={form.notificationsEnabled}
                  onChange={(e) => setForm({ ...form, notificationsEnabled: e.target.checked })}
                  className="accent-[#DC4C3E]"
                />
                {t.settings.notificationsToggle}
              </label>
              <label className="flex items-center gap-2.5 text-[13.5px] text-[#202020]">
                <input
                  type="checkbox"
                  checked={form.soundEnabled}
                  onChange={(e) => setForm({ ...form, soundEnabled: e.target.checked })}
                  className="accent-[#DC4C3E]"
                />
                {t.settings.soundToggle}
              </label>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-[12px] text-[#666666]">{t.settings.testSound}</span>
              {(
                [
                  ["pomodoro", t.settings.soundPomodoro],
                  ["timer", t.settings.soundTimer],
                  ["alarm", t.settings.soundAlarm],
                ] as const
              ).map(([cue, label]) => (
                <button
                  key={cue}
                  type="button"
                  onClick={() => onTestSound(cue)}
                  className="inline-flex items-center gap-1 rounded border border-[#E0E0E0] bg-white px-2.5 py-1 text-[12px] text-[#444444] hover:bg-[#F5F5F5]"
                >
                  <Volume2 className="h-3.5 w-3.5 text-[#666666]" />
                  {label}
                </button>
              ))}
            </div>
          </section>

          <div className="flex items-center gap-3 border-t border-[#EFEFEF] pt-4">
            <button
              type="submit"
              className="rounded-md bg-[#DC4C3E] px-5 py-2 text-[13.5px] font-medium text-white hover:bg-[#C53727]"
            >
              {t.settings.saveBtn}
            </button>
            {savedNotice && (
              <span className="text-[13px] font-medium text-[#299F4A]">
                {t.settings.savedNotice}
              </span>
            )}
          </div>
        </form>

        {/* Projects management */}
        <section className="border-t border-[#EBEBEB] pt-6 xl:border-l xl:border-t-0 xl:pl-8 xl:pt-0">
          <h2 className="mb-3 text-[15px] font-semibold text-[#202020]">
            {t.settings.manageProjects}
          </h2>
          <div className="divide-y divide-[#F0F0F0] rounded-lg border border-[#E5E5E5] bg-white">
            {projects.map((p) => (
              <div key={p.id} className="flex items-center justify-between px-4 py-2.5">
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ backgroundColor: p.color }}
                  />
                  <span className="text-[13.5px] text-[#202020]">{p.name}</span>
                  {p.archived && (
                    <span className="rounded bg-[#F3F1EE] px-1.5 py-0.5 text-[11px] text-[#666666]">
                      {t.settings.archived}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onEditProject(p)}
                    aria-label={t.settings.editProjectAria(p.name)}
                    className="rounded p-1.5 text-[#666666] hover:bg-[#F3F1EE] hover:text-[#202020]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteProject(p.id)}
                    aria-label={t.settings.deleteProjectAria(p.name)}
                    className="rounded p-1.5 text-[#8F8F8F] hover:bg-[#FEECEC] hover:text-[#DC4C3E]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
