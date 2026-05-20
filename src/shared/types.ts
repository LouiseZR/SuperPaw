export type Language = "zh-CN" | "en";

export type PetAppearanceId = "moon" | "zhangZhuangshi";

export type PetFacing = "left" | "right";

export type PetState =
  | "idle"
  | "sitting"
  | "happy"
  | "breakPrompt"
  | "breakRunning"
  | "breakDone"
  | "hydrationPrompt"
  | "drinking"
  | "hydrationDone"
  | "focusGuard"
  | "focusAlert"
  | "antiAddictionAlert"
  | "focusDone"
  | "sad"
  | "sleeping";

export type BubbleAction = {
  id: string;
  label: string;
  kind?: "primary" | "secondary" | "danger";
};

export type SpeechBubble = {
  id: string;
  message: string;
  actions?: BubbleAction[];
  autoDismissMs?: number;
};

export type ActiveWindowInfo = {
  appName: string;
  windowTitle: string;
};

export type BlockingMode = "break" | "breakRun" | "hydration" | "fatLoss" | "focusWarning" | null;

export type Settings = {
  language: Language;
  petAppearanceId: PetAppearanceId;
  onboardingDismissed: boolean;
  breakReminderEnabled: boolean;
  breakIntervalMinutes: number;
  hydrationReminderEnabled: boolean;
  hydrationIntervalMinutes: number;
  lunchFatLossReminderEnabled: boolean;
  lunchFatLossReminderHour: number;
  lunchFatLossReminderMinute: number;
  dinnerFatLossReminderEnabled: boolean;
  dinnerFatLossReminderHour: number;
  dinnerFatLossReminderMinute: number;
  fatLossReminderMessage: string;
  focusDurationMinutes: number;
  distractionDetectionEnabled: boolean;
  distractionGraceSeconds: number;
  distractionBlockedApps: string[];
  distractionBlockedKeywords: string[];
  antiAddictionEnabled: boolean;
  antiAddictionStartHour: number;
  antiAddictionStartMinute: number;
  antiAddictionEndHour: number;
  antiAddictionEndMinute: number;
  antiAddictionBlockedApps: string[];
  antiAddictionBlockedKeywords: string[];
  antiAddictionWarningMessage: string;
};

export type TodayStats = {
  date: string;
  breaksTaken: number;
  watersLogged: number;
  focusMinutes: number;
  focusWarnings: number;
};

export type StatsHistory = Record<string, TodayStats>;

export type TimerStatus = {
  breakDueAt: number | null;
  hydrationDueAt: number | null;
  lunchFatLossDueAt: number | null;
  dinnerFatLossDueAt: number | null;
  focusEndsAt: number | null;
};

export type DistractionStatus = {
  state: "idle" | "watching" | "permission-needed" | "unsupported" | "error";
  activeApp: string;
  activeWindowTitle: string;
  matchedRule: string | null;
  lastCheckedAt: number | null;
  lastWarningAt: number | null;
  error: string | null;
};

export type AppSnapshot = {
  settings: Settings;
  stats: TodayStats;
  statsHistory: StatsHistory;
  timers: TimerStatus;
  distraction: DistractionStatus;
  petState: PetState;
  petFacing: PetFacing;
  blockingMode: BlockingMode;
  focusActive: boolean;
  dogVisible: boolean;
};

export type DemoTrigger =
  | "break"
  | "hydration"
  | "fatLoss"
  | "focusWarning"
  | "antiAddiction"
  | "happy";

export type AntiAddictionAction = "ack" | "snooze" | "allow";

export type RendererEventMap = {
  "pet:set-state": PetState;
  "pet:show-bubble": SpeechBubble;
  "pet:hide-bubble": void;
  "settings:updated": Settings;
  "stats:updated": TodayStats;
  "app:snapshot": AppSnapshot;
};
