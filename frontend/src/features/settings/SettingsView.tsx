import { useEffect, useRef, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  Pencil,
  RefreshCw,
  Trash2,
  Upload,
  Volume2,
} from "lucide-react";
import type {
  GoogleCalendarInfo,
  GoogleSyncResult,
  GoogleSyncStatus,
  Language,
  Project,
  Settings,
} from "../../api/types";
import { useI18n } from "../../i18n/context";

interface SettingsViewProps {
  settings: Settings;
  projects: Project[];
  googleStatus: GoogleSyncStatus;
  googleCalendars: GoogleCalendarInfo[];
  onSaveSettings: (cfg: Settings) => Promise<void>;
  onTestSound: (cue: "pomodoro" | "timer" | "alarm") => Promise<void>;
  onEditProject: (project: Project) => void;
  onDeleteProject: (id: number) => Promise<void>;
  onSaveGoogleCredentials: (clientId: string, clientSecret: string) => Promise<void>;
  onImportGoogleCredentials: (rawJson: string) => Promise<void>;
  onStartGoogleAuth: () => Promise<string>;
  onCancelGoogleAuth: () => Promise<void>;
  onDisconnectGoogle: () => Promise<void>;
  onRefreshGoogleCalendars: () => Promise<void>;
  onSelectGoogleCalendar: (calendarId: string, calendarName: string) => Promise<void>;
  onToggleGoogleAutoSync: (enabled: boolean) => Promise<void>;
  onSyncGooglePending: () => Promise<GoogleSyncResult>;
}

export function SettingsView({
  settings,
  projects,
  googleStatus,
  googleCalendars,
  onSaveSettings,
  onTestSound,
  onEditProject,
  onDeleteProject,
  onSaveGoogleCredentials,
  onImportGoogleCredentials,
  onStartGoogleAuth,
  onCancelGoogleAuth,
  onDisconnectGoogle,
  onRefreshGoogleCalendars,
  onSelectGoogleCalendar,
  onToggleGoogleAutoSync,
  onSyncGooglePending,
}: SettingsViewProps) {
  const { t } = useI18n();
  const [form, setForm] = useState<Settings>(settings);
  const [savedNotice, setSavedNotice] = useState(false);

  // Google Calendar local UI state
  const [clientId, setClientId] = useState(googleStatus.clientId);
  const [clientSecret, setClientSecret] = useState("");
  const [gcalMessage, setGcalMessage] = useState("");
  const [gcalError, setGcalError] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [loadingCals, setLoadingCals] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  useEffect(() => {
    setClientId(googleStatus.clientId);
  }, [googleStatus.clientId]);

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

  const handleSaveCreds = async () => {
    setGcalError("");
    setGcalMessage("");
    try {
      await onSaveGoogleCredentials(clientId, clientSecret);
      setClientSecret("");
      setGcalMessage(t.settings.savedNotice);
    } catch (err) {
      setGcalError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setGcalError("");
    setGcalMessage("");
    try {
      const text = await file.text();
      await onImportGoogleCredentials(text);
      setClientSecret("");
      setGcalMessage(t.settings.savedNotice);
    } catch (err) {
      setGcalError(err instanceof Error ? err.message : String(err));
    } finally {
      e.target.value = "";
    }
  };

  const handleConnectGoogle = async () => {
    setGcalError("");
    setGcalMessage("");
    try {
      await onStartGoogleAuth();
      setGcalMessage(t.settings.googleAuthBrowserHint);
    } catch (err) {
      setGcalError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleRefreshCals = async () => {
    setGcalError("");
    setLoadingCals(true);
    try {
      await onRefreshGoogleCalendars();
    } catch (err) {
      setGcalError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingCals(false);
    }
  };

  const handleSyncNow = async () => {
    setGcalError("");
    setGcalMessage("");
    setSyncing(true);
    try {
      const res = await onSyncGooglePending();
      if (res.error) {
        setGcalError(res.error);
      } else {
        setGcalMessage(t.settings.googleSyncSummary(res.created, res.updated, res.deleted));
      }
    } catch (err) {
      setGcalError(err instanceof Error ? err.message : String(err));
    } finally {
      setSyncing(false);
    }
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
        <div className="space-y-8">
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

          {/* Google Calendar Sync Section */}
          <section
            aria-label={t.settings.googleHeading}
            className="border-t border-[#EBEBEB] pt-6"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 text-[15px] font-semibold text-[#202020]">
                  <Calendar className="h-4 w-4 text-[#DC4C3E]" />
                  {t.settings.googleHeading}
                </h2>
                <p className="mt-0.5 text-[12.5px] text-[#666666]">{t.settings.googleSubtitle}</p>
              </div>
              {googleStatus.connected && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EDF7F0] px-2.5 py-1 text-[12px] font-medium text-[#299F4A]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {t.settings.googleConnectedAs(googleStatus.accountEmail)}
                </span>
              )}
            </div>

            <div className="space-y-4 rounded-lg border border-[#E5E5E5] bg-[#FCFAF8] p-4">
              {/* Credentials inputs */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="gcal-client-id"
                    className="mb-1 block text-[12px] font-medium text-[#555555]"
                  >
                    {t.settings.googleClientId}
                  </label>
                  <input
                    id="gcal-client-id"
                    type="text"
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    placeholder="123456.apps.googleusercontent.com"
                    className="w-full rounded-md border border-[#DCDCDC] bg-white px-3 py-1.5 text-[13px] text-[#202020] outline-none focus:border-[#DC4C3E]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="gcal-client-secret"
                    className="mb-1 block text-[12px] font-medium text-[#555555]"
                  >
                    {t.settings.googleClientSecret}
                  </label>
                  <input
                    id="gcal-client-secret"
                    type="password"
                    value={clientSecret}
                    onChange={(e) => setClientSecret(e.target.value)}
                    placeholder={
                      googleStatus.hasClientSecret
                        ? t.settings.googleClientSecretSaved
                        : t.settings.googleClientSecretPlaceholder
                    }
                    className="w-full rounded-md border border-[#DCDCDC] bg-white px-3 py-1.5 text-[13px] text-[#202020] outline-none focus:border-[#DC4C3E]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleSaveCreds()}
                  className="rounded-md border border-[#DCDCDC] bg-white px-3 py-1.5 text-[12.5px] font-medium text-[#202020] hover:border-[#DC4C3E] hover:text-[#DC4C3E]"
                >
                  {t.settings.googleSaveCreds}
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => void handleImportJsonFile(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#DCDCDC] bg-white px-3 py-1.5 text-[12.5px] font-medium text-[#555555] hover:bg-[#F5F5F5]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {t.settings.googleImportJson}
                </button>

                {googleStatus.configured && !googleStatus.connected && !googleStatus.authInProgress && (
                  <button
                    type="button"
                    onClick={() => void handleConnectGoogle()}
                    className="rounded-md bg-[#DC4C3E] px-3.5 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#C53727]"
                  >
                    {t.settings.googleConnect}
                  </button>
                )}

                {googleStatus.authInProgress && (
                  <button
                    type="button"
                    onClick={() => void onCancelGoogleAuth()}
                    className="rounded-md border border-[#E8C5C1] bg-[#FDF1EF] px-3 py-1.5 text-[12.5px] font-medium text-[#DC4C3E]"
                  >
                    {t.settings.googleCancelAuth}
                  </button>
                )}

                {googleStatus.connected && (
                  <button
                    type="button"
                    onClick={() => void onDisconnectGoogle()}
                    className="rounded-md border border-[#E5E5E5] bg-white px-3 py-1.5 text-[12.5px] font-medium text-[#666666] hover:border-[#DC4C3E] hover:text-[#DC4C3E]"
                  >
                    {t.settings.googleDisconnect}
                  </button>
                )}
              </div>

              <p className="text-[11.5px] text-[#808080]">{t.settings.googleLocalHint}</p>

              {/* Connected controls: destination calendar + auto-sync + Sync pending */}
              {googleStatus.connected && (
                <div className="space-y-3 border-t border-[#E8E5E0] pt-3.5">
                  <div className="flex flex-wrap items-end gap-2">
                    <div className="min-w-[220px] flex-1">
                      <label
                        htmlFor="gcal-destination-calendar"
                        className="mb-1 block text-[12px] font-medium text-[#555555]"
                      >
                        {t.settings.googleCalendarLabel}
                      </label>
                      <select
                        id="gcal-destination-calendar"
                        aria-label={t.settings.googleCalendarLabel}
                        value={googleStatus.selectedCalendarId}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          const found = googleCalendars.find((c) => c.id === nextId);
                          void onSelectGoogleCalendar(nextId, found?.summary ?? nextId);
                        }}
                        className="w-full rounded-md border border-[#DCDCDC] bg-white px-3 py-1.5 text-[13px] text-[#202020] outline-none focus:border-[#DC4C3E]"
                      >
                        <option value="">{t.settings.googleCalendarNone}</option>
                        {googleStatus.selectedCalendarId &&
                          !googleCalendars.some(
                            (c) => c.id === googleStatus.selectedCalendarId
                          ) && (
                            <option value={googleStatus.selectedCalendarId}>
                              {googleStatus.selectedCalendarName || googleStatus.selectedCalendarId}
                            </option>
                          )}
                        {googleCalendars.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.summary}
                            {c.primary ? " (Primary)" : ""}
                          </option>
                        ))}
                      </select>
                    </div>

                    <button
                      type="button"
                      disabled={loadingCals}
                      onClick={() => void handleRefreshCals()}
                      className="inline-flex items-center gap-1 rounded-md border border-[#DCDCDC] bg-white px-3 py-1.5 text-[12.5px] text-[#555555] hover:bg-[#F5F5F5] disabled:opacity-60"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${loadingCals ? "animate-spin" : ""}`} />
                      {t.settings.googleRefreshCalendars}
                    </button>
                  </div>

                  <label className="flex items-center gap-2.5 text-[13px] text-[#202020]">
                    <input
                      type="checkbox"
                      checked={googleStatus.syncEnabled}
                      onChange={(e) => void onToggleGoogleAutoSync(e.target.checked)}
                      className="accent-[#DC4C3E]"
                    />
                    {t.settings.googleAutoSyncToggle}
                  </label>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={syncing || !googleStatus.selectedCalendarId}
                      onClick={() => void handleSyncNow()}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#DC4C3E] px-3.5 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#C53727] disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
                      {syncing
                        ? t.settings.googleSyncing
                        : t.settings.googleSyncPending(googleStatus.pendingCount)}
                    </button>

                    {googleStatus.lastSyncAt && (
                      <span className="text-[12px] text-[#666666]">
                        {t.settings.googleLastSync(
                          new Date(googleStatus.lastSyncAt).toLocaleString()
                        )}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {googleStatus.authInProgress && (
                <p className="text-[12.5px] text-[#555555]">{t.settings.googleConnecting}</p>
              )}
              {gcalMessage && (
                <p className="text-[12.5px] font-medium text-[#299F4A]">{gcalMessage}</p>
              )}
              {(gcalError || googleStatus.lastSyncError) && (
                <p className="text-[12.5px] text-[#DC4C3E]">
                  {gcalError || googleStatus.lastSyncError}
                </p>
              )}
            </div>
          </section>
        </div>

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
