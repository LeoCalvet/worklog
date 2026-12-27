import type { Language } from "../api/types";

export interface Translations {
  appName: string;
  common: {
    save: string;
    saving: string;
    cancel: string;
    close: string;
    delete: string;
    edit: string;
    ok: string;
    today: string;
    yesterday: string;
    noProject: string;
    noDescription: string;
    allProjects: string;
    allTags: string;
    pomodoroUnitShort: string;
    pomodoroSingular: string;
    pomodoroPlural: string;
    minutesUnit: string;
    pomodorosUnit: string;
  };
  nav: {
    mainLabel: string;
    bottomLabel: string;
    workspace: string;
    workspaceMobile: string;
    clock: string;
    stats: string;
    settings: string;
    settingsMobile: string;
    collapseSidebar: string;
    expandSidebar: string;
    myProjects: string;
    newProject: string;
    noActiveProjects: string;
    tags: string;
    newTag: string;
    tagPlaceholder: string;
    removeTag: (name: string) => string;
    openDrawer: string;
    projectsAndTags: string;
    closeMenu: string;
    addTagPlaceholder: string;
  };
  tracker: {
    sectionLabel: string;
    pomodoro: string;
    stopwatch: string;
    stopwatchShort: string;
    focus: string;
    shortBreak: string;
    longBreak: string;
    placeholder: string;
    descriptionLabel: string;
    projectLabel: string;
    tags: string;
    createTagsHint: string;
    start: string;
    pause: string;
    resume: string;
    skip: string;
    skipPhaseTitle: string;
    stop: string;
    discardTitle: string;
    discardLabel: string;
    live: string;
    inProgress: string;
    noticePomodoroDone: string;
    noticeBreakDone: string;
    noticeTimerDone: (label: string) => string;
    noticeShortSession: (minSec: number) => string;
  };
  focusMode: {
    title: string;
    enter: string;
    exit: string;
    countdownHint: string;
    countupHint: string;
    paused: string;
  };
  alerts: {
    alarmPrefix: string;
    alarmNoLabel: string;
    alarmSnoozed: string;
    alarmScheduled: string;
    snoozeBtn: (mins: number) => string;
    dismissBtn: string;
    idleTitle: (dur: string) => string;
    idleSubtitle: string;
    keepTime: string;
    discardContinue: string;
    discardStop: string;
  };
  workspace: {
    calendar: string;
    list: string;
    manual: string;
    manualShort: string;
    clearProjectFilter: string;
    todayLabel: string;
    hidePanel: string;
    showPanel: string;
    panelLabel: string;
    dailyGoals: string;
    newGoal: string;
    addGoalShort: string;
    globalGoal: string;
    noActiveGoals: string;
    editGoal: (label: string) => string;
    removeGoal: (label: string) => string;
    searchPlaceholder: string;
    filterByTag: string;
    rangeToday: string;
    range7d: string;
    range30d: string;
    rangeAll: string;
    noEntries: string;
    noEntriesHint: string;
    currentWeek: string;
    noWeekEntries: string;
    quickTimer: string;
    openClock: string;
    alarms: string;
    noSavedAlarms: string;
    timerFallback: string;
    pauseTimer: string;
    startTimer: string;
    resetTimer: string;
    deleteTimer: string;
    toggleAlarm: (hhmm: string) => string;
  };
  calendar: {
    prevWeek: string;
    nextWeek: string;
    prevDay: string;
    nextDay: string;
    thisWeek: (weekNum: number) => string;
    weekMode: string;
    dayMode: string;
    filterProjectLabel: string;
    zoomOut: string;
    zoomIn: string;
    continueActivity: (desc: string) => string;
    continueTitle: string;
    activityFallback: string;
  };
  entryRow: {
    continueTitle: string;
    editTitle: string;
    deleteTitle: string;
    continueAria: (desc: string) => string;
    editAria: (desc: string) => string;
    deleteAria: (desc: string) => string;
    activityFallback: string;
  };
  clock: {
    title: string;
    subtitle: string;
    timersSection: string;
    timersHeading: string;
    timerLabelPlaceholder: string;
    hours: string;
    min: string;
    sec: string;
    start: string;
    noTimers: string;
    timerDefaultLabel: string;
    alarmsSection: string;
    alarmsHeading: string;
    newAlarm: string;
    noAlarms: string;
    noAlarmsHint: string;
    alarmDefaultLabel: string;
    snoozeMeta: (mins: number) => string;
    toggleAlarmAria: (hhmm: string) => string;
    editAlarmAria: (hhmm: string) => string;
    deleteAlarmAria: (hhmm: string) => string;
    weekdaysOnce: string;
    weekdaysEveryDay: string;
    weekdaysMonFri: string;
    weekdaysWeekends: string;
    weekdayShort: readonly string[];
    weekdayNames: readonly string[];
  };
  stats: {
    title: string;
    today: string;
    thisWeek: string;
    thisMonth: string;
    loading: string;
    loggedTime: string;
    sessions: string;
    completedPomodoros: string;
    dailyBreakdown: string;
    byProject: string;
    byTag: string;
    noPeriodData: string;
    noPeriodTags: string;
    dateTo: string;
  };
  settings: {
    title: string;
    subtitle: string;
    generalHeading: string;
    languageLabel: string;
    languageHint: string;
    pomodoroHeading: string;
    presetClassic: string;
    presetLong: string;
    focusMin: string;
    shortBreakMin: string;
    longBreakMin: string;
    cyclesBeforeLong: string;
    autoStartBreak: string;
    autoStartFocus: string;
    calendarModeLabel: string;
    calendarModePerCycle: string;
    calendarModeConsolidated: string;
    trackingHeading: string;
    minDurationLabel: string;
    idleThresholdLabel: string;
    idleDetectionToggle: string;
    desktopHeading: string;
    closeToTrayToggle: string;
    notificationsToggle: string;
    soundToggle: string;
    testSound: string;
    soundPomodoro: string;
    soundTimer: string;
    soundAlarm: string;
    saveBtn: string;
    savedNotice: string;
    manageProjects: string;
    archived: string;
    editProjectAria: (name: string) => string;
    deleteProjectAria: (name: string) => string;
    googleHeading: string;
    googleSubtitle: string;
    googleClientId: string;
    googleClientSecret: string;
    googleClientSecretSaved: string;
    googleClientSecretPlaceholder: string;
    googleSaveCreds: string;
    googleImportJson: string;
    googleLocalHint: string;
    googleConnect: string;
    googleConnecting: string;
    googleCancelAuth: string;
    googleDisconnect: string;
    googleConnectedAs: (email: string) => string;
    googleCalendarLabel: string;
    googleCalendarNone: string;
    googleRefreshCalendars: string;
    googleAutoSyncToggle: string;
    googleSyncPending: (count: number) => string;
    googleSyncing: string;
    googleLastSync: (when: string) => string;
    googleSyncSummary: (created: number, updated: number, deleted: number) => string;
    googleAuthBrowserHint: string;
  };
  modals: {
    entryCreateTitle: string;
    entryEditTitle: string;
    description: string;
    descriptionPlaceholder: string;
    project: string;
    type: string;
    typeStopwatch: string;
    typePomodoro: string;
    completedPomodoros: string;
    date: string;
    startTime: string;
    endTime: string;
    tags: string;
    errEndBeforeStart: string;
    errSaveEntry: string;
    projectCreateTitle: string;
    projectEditTitle: string;
    name: string;
    projectPlaceholder: string;
    color: string;
    archiveProject: string;
    errProjectName: string;
    errSaveProject: string;
    goalCreateTitle: string;
    goalEditTitle: string;
    scope: string;
    scopeGlobal: string;
    scopeProject: (name: string) => string;
    metric: string;
    metricMinutes: string;
    metricPomodoros: string;
    minutesField: string;
    quantityField: string;
    errGoalValue: string;
    errSaveGoal: string;
    alarmCreateTitle: string;
    alarmEditTitle: string;
    time: string;
    snoozeMin: string;
    label: string;
    alarmPlaceholder: string;
    repeat: string;
    oneShot: string;
    recurring: string;
    errInvalidTime: string;
    errSaveAlarm: string;
  };
}

export const en: Translations = {
  appName: "Worklog",
  common: {
    save: "Save",
    saving: "Saving...",
    cancel: "Cancel",
    close: "Close",
    delete: "Delete",
    edit: "Edit",
    ok: "OK",
    today: "Today",
    yesterday: "Yesterday",
    noProject: "No project",
    noDescription: "Untitled",
    allProjects: "All projects",
    allTags: "All tags",
    pomodoroUnitShort: "pom",
    pomodoroSingular: "pomodoro",
    pomodoroPlural: "pomodoros",
    minutesUnit: "min",
    pomodorosUnit: "pom",
  },
  nav: {
    mainLabel: "Main navigation",
    bottomLabel: "Bottom navigation",
    workspace: "Focus & Calendar",
    workspaceMobile: "Focus",
    clock: "Clock",
    stats: "Summary",
    settings: "Settings",
    settingsMobile: "Settings",
    collapseSidebar: "Collapse sidebar",
    expandSidebar: "Expand sidebar",
    myProjects: "Projects",
    newProject: "New project",
    noActiveProjects: "No active projects",
    tags: "Tags",
    newTag: "New tag",
    tagPlaceholder: "tag-name",
    removeTag: (name) => `Remove tag ${name}`,
    openDrawer: "Open projects and tags menu",
    projectsAndTags: "Projects & Tags",
    closeMenu: "Close menu",
    addTagPlaceholder: "New tag...",
  },
  tracker: {
    sectionLabel: "Timer and Pomodoro",
    pomodoro: "Pomodoro",
    stopwatch: "Stopwatch",
    stopwatchShort: "Free",
    focus: "Focus",
    shortBreak: "Short break",
    longBreak: "Long break",
    placeholder: "What are you working on?",
    descriptionLabel: "Activity description",
    projectLabel: "Project",
    tags: "Tags",
    createTagsHint: "Create tags from the sidebar.",
    start: "Start",
    pause: "Pause",
    resume: "Resume",
    skip: "Skip",
    skipPhaseTitle: "Skip current phase",
    stop: "Stop",
    discardTitle: "Discard without saving",
    discardLabel: "Discard session",
    live: "Live",
    inProgress: "In progress",
    noticePomodoroDone: "Pomodoro cycle completed and saved.",
    noticeBreakDone: "Break finished — ready for the next focus block.",
    noticeTimerDone: (label) => `Timer finished: ${label || "Countdown complete"}.`,
    noticeShortSession: (minSec) =>
      `Session stopped without logging (shorter than ${minSec}s minimum).`,
  },
  focusMode: {
    title: "Focus mode",
    enter: "Open fullscreen focus mode",
    exit: "Exit focus mode",
    countdownHint: "Pomodoro countdown",
    countupHint: "Stopwatch count-up",
    paused: "Paused",
  },
  alerts: {
    alarmPrefix: "Alarm",
    alarmNoLabel: "Untitled",
    alarmSnoozed: "Triggered after snooze",
    alarmScheduled: "Scheduled time reached",
    snoozeBtn: (mins) => `Snooze (${mins} min)`,
    dismissBtn: "Dismiss",
    idleTitle: (dur) => `Inactivity detected (${dur})`,
    idleSubtitle: "The timer kept running while you were away. What would you like to do?",
    keepTime: "Keep time",
    discardContinue: "Discard & continue",
    discardStop: "Discard & stop",
  },
  workspace: {
    calendar: "Calendar",
    list: "List",
    manual: "Manual entry",
    manualShort: "Manual",
    clearProjectFilter: "Clear project filter",
    todayLabel: "Today",
    hidePanel: "Hide side panel",
    showPanel: "Show goals and quick clock",
    panelLabel: "Goals and quick clock panel",
    dailyGoals: "Daily goals",
    newGoal: "New goal",
    addGoalShort: "Goal",
    globalGoal: "Daily total",
    noActiveGoals: "No active daily goals. Set a target in minutes or pomodoros.",
    editGoal: (label) => `Edit goal ${label}`,
    removeGoal: (label) => `Remove goal ${label}`,
    searchPlaceholder: "Search entries...",
    filterByTag: "Filter by tag",
    rangeToday: "Today",
    range7d: "7d",
    range30d: "30d",
    rangeAll: "All",
    noEntries: "No entries found.",
    noEntriesHint: "Start a Pomodoro or stopwatch in the top bar, or add a manual entry.",
    currentWeek: "This week",
    noWeekEntries: "No entries logged this week yet.",
    quickTimer: "Quick timer",
    openClock: "Open Clock",
    alarms: "Alarms",
    noSavedAlarms: "No alarms saved.",
    timerFallback: "Timer",
    pauseTimer: "Pause timer",
    startTimer: "Start timer",
    resetTimer: "Reset timer",
    deleteTimer: "Delete timer",
    toggleAlarm: (hhmm) => `Toggle alarm ${hhmm}`,
  },
  calendar: {
    prevWeek: "Previous week",
    nextWeek: "Next week",
    prevDay: "Previous day",
    nextDay: "Next day",
    thisWeek: (weekNum) => `This week · W${weekNum}`,
    weekMode: "Week",
    dayMode: "Day",
    filterProjectLabel: "Filter calendar by project",
    zoomOut: "Zoom out grid",
    zoomIn: "Zoom in grid",
    continueActivity: (desc) => `Continue ${desc}`,
    continueTitle: "Continue this activity",
    activityFallback: "activity",
  },
  entryRow: {
    continueTitle: "Continue this activity",
    editTitle: "Edit entry",
    deleteTitle: "Delete entry",
    continueAria: (desc) => `Continue ${desc}`,
    editAria: (desc) => `Edit ${desc}`,
    deleteAria: (desc) => `Delete ${desc}`,
    activityFallback: "activity",
  },
  clock: {
    title: "Clock",
    subtitle: "Standalone countdown timers and system alarms — excluded from productivity history.",
    timersSection: "Standalone countdown timers",
    timersHeading: "Timers",
    timerLabelPlaceholder: "Optional label (e.g., Coffee, Break)",
    hours: "Hours",
    min: "Min",
    sec: "Sec",
    start: "Start",
    noTimers: "No timers created.",
    timerDefaultLabel: "Timer",
    alarmsSection: "Alarms",
    alarmsHeading: "Alarms",
    newAlarm: "New alarm",
    noAlarms: "No alarms configured.",
    noAlarmsHint: "Alarms stay active even when the window is minimized to the system tray.",
    alarmDefaultLabel: "Alarm",
    snoozeMeta: (mins) => `Snooze ${mins} min`,
    toggleAlarmAria: (hhmm) => `Toggle alarm ${hhmm}`,
    editAlarmAria: (hhmm) => `Edit alarm ${hhmm}`,
    deleteAlarmAria: (hhmm) => `Delete alarm ${hhmm}`,
    weekdaysOnce: "Once",
    weekdaysEveryDay: "Every day",
    weekdaysMonFri: "Mon–Fri",
    weekdaysWeekends: "Weekends",
    weekdayShort: ["S", "M", "T", "W", "T", "F", "S"],
    weekdayNames: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  },
  stats: {
    title: "Summary",
    today: "Today",
    thisWeek: "This week",
    thisMonth: "This month",
    loading: "Loading summary...",
    loggedTime: "Logged time",
    sessions: "Sessions",
    completedPomodoros: "Completed pomodoros",
    dailyBreakdown: "Daily breakdown",
    byProject: "By project",
    byTag: "By tag",
    noPeriodData: "No data for this period.",
    noPeriodTags: "No tags recorded in this period.",
    dateTo: "to",
  },
  settings: {
    title: "Settings",
    subtitle: "Language, Pomodoro timings, idle detection, alerts, and desktop behavior.",
    generalHeading: "Language",
    languageLabel: "Interface language",
    languageHint: "Applies to the UI, system notifications, and tray menu.",
    pomodoroHeading: "Pomodoro",
    presetClassic: "Classic 25/5/15",
    presetLong: "Long 50/10/20",
    focusMin: "Focus (min)",
    shortBreakMin: "Short break (min)",
    longBreakMin: "Long break (min)",
    cyclesBeforeLong: "Cycles before long",
    autoStartBreak: "Auto-start breaks after completing a focus block",
    autoStartFocus: "Auto-start next focus block after a break",
    calendarModeLabel: "Pomodoro entry grouping (history & future Google Calendar sync)",
    calendarModePerCycle: "One entry per completed focus cycle (default)",
    calendarModeConsolidated: "Consolidate session cycles into a single entry",
    trackingHeading: "Tracking & Idle Detection",
    minDurationLabel: "Minimum duration to log (seconds)",
    idleThresholdLabel: "Alert after inactivity of (minutes)",
    idleDetectionToggle: "Detect Wayland inactivity and screen lock while stopwatch is running",
    desktopHeading: "Desktop, Notifications & Sound",
    closeToTrayToggle: "Minimize to system tray when closing the window (keeps alarms & timers running)",
    notificationsToggle: "Show native desktop notifications",
    soundToggle: "Play embedded audio alerts",
    testSound: "Test sound:",
    soundPomodoro: "Pomodoro",
    soundTimer: "Timer",
    soundAlarm: "Alarm",
    saveBtn: "Save settings",
    savedNotice: "Settings saved.",
    manageProjects: "Manage projects",
    archived: "Archived",
    editProjectAria: (name) => `Edit project ${name}`,
    deleteProjectAria: (name) => `Delete project ${name}`,
    googleHeading: "Google Calendar",
    googleSubtitle:
      "One-way push sync (Worklog → Google Calendar) with mirrored edits, deletes, and offline queue.",
    googleClientId: "OAuth Client ID",
    googleClientSecret: "OAuth Client Secret",
    googleClientSecretSaved: "Saved locally (leave blank to keep)",
    googleClientSecretPlaceholder: "GOCSPX-...",
    googleSaveCreds: "Save credentials",
    googleImportJson: "Import credentials.json",
    googleLocalHint:
      "Stored locally only (mode 0600 in your app data folder) — never synced to Git.",
    googleConnect: "Connect Google account",
    googleConnecting: "Waiting for browser sign-in...",
    googleCancelAuth: "Cancel sign-in",
    googleDisconnect: "Disconnect",
    googleConnectedAs: (email) => (email ? `Connected · ${email}` : "Connected"),
    googleCalendarLabel: "Destination calendar",
    googleCalendarNone: "Select a calendar",
    googleRefreshCalendars: "Refresh list",
    googleAutoSyncToggle: "Automatically push new, edited, and deleted entries",
    googleSyncPending: (count) =>
      count > 0 ? `Sync pending (${count})` : "Sync pending",
    googleSyncing: "Syncing...",
    googleLastSync: (when) => `Last sync: ${when}`,
    googleSyncSummary: (created, updated, deleted) =>
      `Synced (${created} created, ${updated} updated, ${deleted} deleted).`,
    googleAuthBrowserHint:
      "Complete sign-in in your browser. Worklog will update automatically.",
  },
  modals: {
    entryCreateTitle: "Manual entry",
    entryEditTitle: "Edit entry",
    description: "Description",
    descriptionPlaceholder: "e.g., Study Go concurrency",
    project: "Project",
    type: "Mode",
    typeStopwatch: "Stopwatch",
    typePomodoro: "Pomodoro",
    completedPomodoros: "Completed pomodoros",
    date: "Date",
    startTime: "Start",
    endTime: "End",
    tags: "Tags",
    errEndBeforeStart: "End time must be after start time.",
    errSaveEntry: "Failed to save entry.",
    projectCreateTitle: "New project",
    projectEditTitle: "Edit project",
    name: "Name",
    projectPlaceholder: "e.g., Study, Reading, Work",
    color: "Color",
    archiveProject: "Archive project (hide from sidebar)",
    errProjectName: "Project name is required.",
    errSaveProject: "Failed to save project.",
    goalCreateTitle: "New daily goal",
    goalEditTitle: "Edit daily goal",
    scope: "Scope",
    scopeGlobal: "Global daily goal (all projects)",
    scopeProject: (name) => `Project: ${name}`,
    metric: "Metric",
    metricMinutes: "Minutes per day",
    metricPomodoros: "Pomodoros per day",
    minutesField: "Minutes",
    quantityField: "Count",
    errGoalValue: "Target must be greater than zero.",
    errSaveGoal: "Failed to save goal.",
    alarmCreateTitle: "New alarm",
    alarmEditTitle: "Edit alarm",
    time: "Time",
    snoozeMin: "Snooze (min)",
    label: "Label",
    alarmPlaceholder: "e.g., Daily standup, Stretch, Coffee",
    repeat: "Repeat",
    oneShot: "One-shot",
    recurring: "Recurring",
    errInvalidTime: "Invalid time.",
    errSaveAlarm: "Failed to save alarm.",
  },
};

export const ptBR: Translations = {
  appName: "Worklog",
  common: {
    save: "Salvar",
    saving: "Salvando...",
    cancel: "Cancelar",
    close: "Fechar",
    delete: "Excluir",
    edit: "Editar",
    ok: "OK",
    today: "Hoje",
    yesterday: "Ontem",
    noProject: "Sem projeto",
    noDescription: "Sem descrição",
    allProjects: "Todos os projetos",
    allTags: "Todas as tags",
    pomodoroUnitShort: "pom",
    pomodoroSingular: "pomodoro",
    pomodoroPlural: "pomodoros",
    minutesUnit: "min",
    pomodorosUnit: "pom",
  },
  nav: {
    mainLabel: "Navegação principal",
    bottomLabel: "Navegação inferior",
    workspace: "Foco & Agenda",
    workspaceMobile: "Foco",
    clock: "Relógio",
    stats: "Resumo",
    settings: "Configurações",
    settingsMobile: "Ajustes",
    collapseSidebar: "Recolher menu lateral",
    expandSidebar: "Expandir menu lateral",
    myProjects: "Meus Projetos",
    newProject: "Novo projeto",
    noActiveProjects: "Nenhum projeto ativo",
    tags: "Tags",
    newTag: "Nova tag",
    tagPlaceholder: "nome-da-tag",
    removeTag: (name) => `Remover tag ${name}`,
    openDrawer: "Abrir menu de projetos e tags",
    projectsAndTags: "Projetos & Tags",
    closeMenu: "Fechar menu",
    addTagPlaceholder: "Nova tag...",
  },
  tracker: {
    sectionLabel: "Cronômetro e Pomodoro",
    pomodoro: "Pomodoro",
    stopwatch: "Cronômetro",
    stopwatchShort: "Livre",
    focus: "Foco",
    shortBreak: "Pausa curta",
    longBreak: "Pausa longa",
    placeholder: "O que você está fazendo agora?",
    descriptionLabel: "Descrição da atividade",
    projectLabel: "Projeto",
    tags: "Tags",
    createTagsHint: "Crie tags na barra lateral.",
    start: "Iniciar",
    pause: "Pausar",
    resume: "Retomar",
    skip: "Pular",
    skipPhaseTitle: "Pular fase atual",
    stop: "Parar",
    discardTitle: "Descartar sem salvar",
    discardLabel: "Descartar sessão",
    live: "Ao vivo",
    inProgress: "Em andamento",
    noticePomodoroDone: "Bloco Pomodoro concluído e salvo.",
    noticeBreakDone: "Pausa encerrada — pronto para o próximo foco.",
    noticeTimerDone: (label) => `Temporizador encerrado: ${label || "Tempo concluído"}.`,
    noticeShortSession: (minSec) =>
      `Sessão encerrada sem registro (duração menor que ${minSec}s).`,
  },
  focusMode: {
    title: "Modo foco",
    enter: "Abrir modo foco em tela cheia",
    exit: "Sair do modo foco",
    countdownHint: "Pomodoro regressivo",
    countupHint: "Cronômetro progressivo",
    paused: "Pausado",
  },
  alerts: {
    alarmPrefix: "Alarme",
    alarmNoLabel: "Sem rótulo",
    alarmSnoozed: "Disparo após soneca",
    alarmScheduled: "Horário programado atingido",
    snoozeBtn: (mins) => `Soneca (${mins} min)`,
    dismissBtn: "Dispensar",
    idleTitle: (dur) => `Ociosidade detectada (${dur})`,
    idleSubtitle: "O cronômetro continuou ligado enquanto você estava ausente. O que deseja fazer?",
    keepTime: "Manter tempo",
    discardContinue: "Descartar e continuar",
    discardStop: "Descartar e parar",
  },
  workspace: {
    calendar: "Calendário",
    list: "Lista",
    manual: "Lançar manual",
    manualShort: "Manual",
    clearProjectFilter: "Limpar filtro de projeto",
    todayLabel: "Hoje",
    hidePanel: "Ocultar painel lateral",
    showPanel: "Mostrar metas e relógio rápido",
    panelLabel: "Painel de metas e relógio rápido",
    dailyGoals: "Metas diárias",
    newGoal: "Nova meta",
    addGoalShort: "Meta",
    globalGoal: "Geral do dia",
    noActiveGoals: "Nenhuma meta ativa. Defina uma meta diária de minutos ou pomodoros.",
    editGoal: (label) => `Editar meta ${label}`,
    removeGoal: (label) => `Remover meta ${label}`,
    searchPlaceholder: "Buscar registro...",
    filterByTag: "Filtrar por tag",
    rangeToday: "Hoje",
    range7d: "7d",
    range30d: "30d",
    rangeAll: "Tudo",
    noEntries: "Nenhum registro encontrado.",
    noEntriesHint: "Inicie um Pomodoro ou cronômetro na barra superior, ou clique em Lançar manual.",
    currentWeek: "Semana atual",
    noWeekEntries: "Sem registros nesta semana ainda.",
    quickTimer: "Temporizador rápido",
    openClock: "Abrir Relógio",
    alarms: "Alarmes",
    noSavedAlarms: "Nenhum alarme salvo.",
    timerFallback: "Timer",
    pauseTimer: "Pausar timer",
    startTimer: "Iniciar timer",
    resetTimer: "Reiniciar timer",
    deleteTimer: "Excluir timer",
    toggleAlarm: (hhmm) => `Alternar alarme ${hhmm}`,
  },
  calendar: {
    prevWeek: "Semana anterior",
    nextWeek: "Próxima semana",
    prevDay: "Dia anterior",
    nextDay: "Próximo dia",
    thisWeek: (weekNum) => `Esta semana · S${weekNum}`,
    weekMode: "Semana",
    dayMode: "Dia",
    filterProjectLabel: "Filtrar calendário por projeto",
    zoomOut: "Diminuir zoom da grade",
    zoomIn: "Aumentar zoom da grade",
    continueActivity: (desc) => `Continuar ${desc}`,
    continueTitle: "Continuar esta atividade",
    activityFallback: "atividade",
  },
  entryRow: {
    continueTitle: "Continuar esta atividade",
    editTitle: "Editar registro",
    deleteTitle: "Excluir registro",
    continueAria: (desc) => `Continuar ${desc}`,
    editAria: (desc) => `Editar ${desc}`,
    deleteAria: (desc) => `Excluir ${desc}`,
    activityFallback: "atividade",
  },
  clock: {
    title: "Relógio",
    subtitle: "Temporizadores avulsos e alarmes do sistema — não entram no histórico de produtividade.",
    timersSection: "Temporizadores avulsos",
    timersHeading: "Temporizadores",
    timerLabelPlaceholder: "Rótulo opcional (ex.: Café, Descanso)",
    hours: "Horas",
    min: "Min",
    sec: "Seg",
    start: "Iniciar",
    noTimers: "Nenhum temporizador criado.",
    timerDefaultLabel: "Temporizador",
    alarmsSection: "Alarmes",
    alarmsHeading: "Alarmes",
    newAlarm: "Novo alarme",
    noAlarms: "Nenhum alarme configurado.",
    noAlarmsHint: "Alarmes continuam ativos mesmo com a janela minimizada para a bandeja.",
    alarmDefaultLabel: "Alarme",
    snoozeMeta: (mins) => `Soneca ${mins} min`,
    toggleAlarmAria: (hhmm) => `Ativar ou desativar alarme ${hhmm}`,
    editAlarmAria: (hhmm) => `Editar alarme ${hhmm}`,
    deleteAlarmAria: (hhmm) => `Excluir alarme ${hhmm}`,
    weekdaysOnce: "Uma vez",
    weekdaysEveryDay: "Todos os dias",
    weekdaysMonFri: "Seg a Sex",
    weekdaysWeekends: "Finais de semana",
    weekdayShort: ["D", "S", "T", "Q", "Q", "S", "S"],
    weekdayNames: ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"],
  },
  stats: {
    title: "Resumo",
    today: "Hoje",
    thisWeek: "Esta semana",
    thisMonth: "Este mês",
    loading: "Carregando resumo...",
    loggedTime: "Tempo registrado",
    sessions: "Sessões",
    completedPomodoros: "Pomodoros concluídos",
    dailyBreakdown: "Distribuição diária",
    byProject: "Por projeto",
    byTag: "Por tag",
    noPeriodData: "Sem dados neste período.",
    noPeriodTags: "Nenhuma tag registrada neste período.",
    dateTo: "até",
  },
  settings: {
    title: "Configurações",
    subtitle: "Idioma, tempos do Pomodoro, detecção de ociosidade, som e comportamento no desktop.",
    generalHeading: "Idioma",
    languageLabel: "Idioma da interface",
    languageHint: "Aplica na interface, nas notificações do sistema e no menu da bandeja.",
    pomodoroHeading: "Pomodoro",
    presetClassic: "Clássico 25/5/15",
    presetLong: "Longo 50/10/20",
    focusMin: "Foco (min)",
    shortBreakMin: "Pausa curta (min)",
    longBreakMin: "Pausa longa (min)",
    cyclesBeforeLong: "Ciclos até longa",
    autoStartBreak: "Iniciar pausas automaticamente ao concluir um bloco de foco",
    autoStartFocus: "Iniciar próximo bloco de foco automaticamente após a pausa",
    calendarModeLabel: "Agrupamento de ciclos Pomodoro (histórico e futuro Google Agenda)",
    calendarModePerCycle: "Um registro por ciclo concluído (padrão)",
    calendarModeConsolidated: "Consolidar ciclos da mesma sessão em um único registro",
    trackingHeading: "Rastreamento & Ociosidade",
    minDurationLabel: "Duração mínima para registrar (segundos)",
    idleThresholdLabel: "Alertar após inatividade de (minutos)",
    idleDetectionToggle: "Detectar ociosidade no Wayland / bloqueio de tela enquanto o cronômetro estiver rodando",
    desktopHeading: "Desktop, Notificações e Sons",
    closeToTrayToggle: "Ao fechar a janela, minimizar para a bandeja (mantém alarmes e timers rodando)",
    notificationsToggle: "Exibir notificações nativas do sistema",
    soundToggle: "Reproduzir alertas sonoros embutidos",
    testSound: "Testar som:",
    soundPomodoro: "Pomodoro",
    soundTimer: "Temporizador",
    soundAlarm: "Alarme",
    saveBtn: "Salvar configurações",
    savedNotice: "Alterações salvas.",
    manageProjects: "Gerenciar projetos",
    archived: "Arquivado",
    editProjectAria: (name) => `Editar projeto ${name}`,
    deleteProjectAria: (name) => `Excluir projeto ${name}`,
    googleHeading: "Google Agenda",
    googleSubtitle:
      "Envio unidirecional (Worklog → Google Agenda) com edições/exclusões espelhadas e fila offline.",
    googleClientId: "OAuth Client ID",
    googleClientSecret: "OAuth Client Secret",
    googleClientSecretSaved: "Salvo localmente (deixe vazio para manter)",
    googleClientSecretPlaceholder: "GOCSPX-...",
    googleSaveCreds: "Salvar credenciais",
    googleImportJson: "Importar credentials.json",
    googleLocalHint:
      "Salvo apenas localmente (permissão 0600 na pasta do app) — nunca enviado ao Git.",
    googleConnect: "Conectar conta Google",
    googleConnecting: "Aguardando login no navegador...",
    googleCancelAuth: "Cancelar login",
    googleDisconnect: "Desconectar",
    googleConnectedAs: (email) => (email ? `Conectado · ${email}` : "Conectado"),
    googleCalendarLabel: "Agenda destino",
    googleCalendarNone: "Selecione uma agenda",
    googleRefreshCalendars: "Atualizar lista",
    googleAutoSyncToggle: "Enviar automaticamente entradas novas, editadas e excluídas",
    googleSyncPending: (count) =>
      count > 0 ? `Sincronizar pendentes (${count})` : "Sincronizar pendentes",
    googleSyncing: "Sincronizando...",
    googleLastSync: (when) => `Última sincronização: ${when}`,
    googleSyncSummary: (created, updated, deleted) =>
      `Sincronizado (${created} criados, ${updated} atualizados, ${deleted} removidos).`,
    googleAuthBrowserHint:
      "Conclua o login no seu navegador. O Worklog será atualizado automaticamente.",
  },
  modals: {
    entryCreateTitle: "Lançamento manual",
    entryEditTitle: "Editar registro",
    description: "Descrição",
    descriptionPlaceholder: "Ex.: Estudar concorrência em Go",
    project: "Projeto",
    type: "Tipo",
    typeStopwatch: "Cronômetro livre",
    typePomodoro: "Pomodoro",
    completedPomodoros: "Pomodoros concluídos",
    date: "Data",
    startTime: "Início",
    endTime: "Fim",
    tags: "Tags",
    errEndBeforeStart: "O horário final precisa ser maior que o horário inicial.",
    errSaveEntry: "Erro ao salvar registro.",
    projectCreateTitle: "Novo projeto",
    projectEditTitle: "Editar projeto",
    name: "Nome",
    projectPlaceholder: "Ex.: Estudos, Leitura, Trabalho",
    color: "Cor",
    archiveProject: "Arquivar projeto (ocultar da barra lateral)",
    errProjectName: "Informe o nome do projeto.",
    errSaveProject: "Erro ao salvar projeto.",
    goalCreateTitle: "Nova meta diária",
    goalEditTitle: "Editar meta diária",
    scope: "Escopo",
    scopeGlobal: "Meta global do dia (todos os projetos)",
    scopeProject: (name) => `Projeto: ${name}`,
    metric: "Medida",
    metricMinutes: "Minutos por dia",
    metricPomodoros: "Pomodoros por dia",
    minutesField: "Minutos",
    quantityField: "Quantidade",
    errGoalValue: "Informe um valor maior que zero.",
    errSaveGoal: "Erro ao salvar meta.",
    alarmCreateTitle: "Novo alarme",
    alarmEditTitle: "Editar alarme",
    time: "Horário",
    snoozeMin: "Soneca (min)",
    label: "Rótulo",
    alarmPlaceholder: "Ex.: Reunião diária, Pausa, Café",
    repeat: "Repetição",
    oneShot: "Disparo único",
    recurring: "Recorrente",
    errInvalidTime: "Horário inválido.",
    errSaveAlarm: "Erro ao salvar alarme.",
  },
};

export function normalizeLanguage(lang?: string): Language {
  return lang === "pt-BR" ? "pt-BR" : "en";
}

export function getTranslations(lang: Language): Translations {
  return lang === "pt-BR" ? ptBR : en;
}
