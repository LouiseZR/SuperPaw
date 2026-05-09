import type { Settings } from "./types";

export type FatLossReminderKind = "lunch" | "dinner";

export type ReminderTime = {
  hour: number;
  minute: number;
};

export type FatLossReminderSettings = Pick<
  Settings,
  | "lunchFatLossReminderEnabled"
  | "lunchFatLossReminderHour"
  | "lunchFatLossReminderMinute"
  | "dinnerFatLossReminderEnabled"
  | "dinnerFatLossReminderHour"
  | "dinnerFatLossReminderMinute"
>;

export type FatLossReminderMessageSettings = Pick<Settings, "fatLossReminderMessage">;

export const FAT_LOSS_TIME_CONFLICT_MESSAGE = "午饭攻坚和晚饭攻坚时间不能相同哦";
export const FAT_LOSS_FEEDBACK_AUTO_DISMISS_MS = 3_000;
export const FAT_LOSS_ACCEPTED_FEEDBACK_DURATION_MS = 5_000;
export const FAT_LOSS_LATER_FEEDBACK_DURATION_MS = 4_300;
export const FAT_LOSS_REMINDER_MESSAGE_MAX_LENGTH = 20;

function boundedInteger(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

export function normalizeReminderTime(time: ReminderTime): ReminderTime {
  return {
    hour: boundedInteger(time.hour, 0, 23),
    minute: boundedInteger(time.minute, 0, 59)
  };
}

export function normalizeFatLossReminderMessage(value: unknown): string {
  if (typeof value !== "string") return "";
  return Array.from(value.trim()).slice(0, FAT_LOSS_REMINDER_MESSAGE_MAX_LENGTH).join("");
}

export function resolveFatLossReminderMessage(
  settings: FatLossReminderMessageSettings,
  fallback: string
): string {
  return normalizeFatLossReminderMessage(settings.fatLossReminderMessage) || fallback;
}

export function getFatLossReminderTime(
  settings: FatLossReminderSettings,
  kind: FatLossReminderKind
): ReminderTime {
  if (kind === "lunch") {
    return normalizeReminderTime({
      hour: settings.lunchFatLossReminderHour,
      minute: settings.lunchFatLossReminderMinute
    });
  }

  return normalizeReminderTime({
    hour: settings.dinnerFatLossReminderHour,
    minute: settings.dinnerFatLossReminderMinute
  });
}

export function isFatLossReminderEnabled(
  settings: FatLossReminderSettings,
  kind: FatLossReminderKind
): boolean {
  return kind === "lunch"
    ? settings.lunchFatLossReminderEnabled
    : settings.dinnerFatLossReminderEnabled;
}

export function hasFatLossTimeConflict(settings: FatLossReminderSettings): boolean {
  if (!settings.lunchFatLossReminderEnabled || !settings.dinnerFatLossReminderEnabled) {
    return false;
  }

  const lunch = getFatLossReminderTime(settings, "lunch");
  const dinner = getFatLossReminderTime(settings, "dinner");
  return lunch.hour === dinner.hour && lunch.minute === dinner.minute;
}

export function normalizeFatLossReminderSettings(settings: Settings): Settings {
  const lunch = getFatLossReminderTime(settings, "lunch");
  const dinner = getFatLossReminderTime(settings, "dinner");

  return {
    ...settings,
    lunchFatLossReminderHour: lunch.hour,
    lunchFatLossReminderMinute: lunch.minute,
    dinnerFatLossReminderHour: dinner.hour,
    dinnerFatLossReminderMinute: dinner.minute,
    fatLossReminderMessage: normalizeFatLossReminderMessage(settings.fatLossReminderMessage)
  };
}

export function nextDailyReminderDueAt(now: Date, time: ReminderTime): number {
  const normalized = normalizeReminderTime(time);
  const due = new Date(now);
  due.setHours(normalized.hour, normalized.minute, 0, 0);

  if (due.getTime() <= now.getTime()) {
    due.setDate(due.getDate() + 1);
  }

  return due.getTime();
}
