import type { ActiveWindowInfo, AntiAddictionAction, BlockingMode, Settings } from "./types";

export type DailyTime = {
  hour: number;
  minute: number;
};

export type AntiAddictionMatch = {
  kind: "app" | "keyword";
  rule: string;
};

export type AntiAddictionDetectionState =
  | "disabled"
  | "outside-range"
  | "overlay-open"
  | "break-run"
  | "cooldown"
  | "allowed"
  | "ready";

export type AntiAddictionDetectionDecision = {
  state: AntiAddictionDetectionState;
  nextCheckAt: number | null;
  shouldReadActiveWindow: boolean;
};

export type AntiAddictionSettings = Pick<
  Settings,
  | "antiAddictionEnabled"
  | "antiAddictionStartHour"
  | "antiAddictionStartMinute"
  | "antiAddictionEndHour"
  | "antiAddictionEndMinute"
  | "antiAddictionBlockedApps"
  | "antiAddictionBlockedKeywords"
  | "antiAddictionWarningMessage"
>;

export const ANTI_ADDICTION_DEFAULT_WARNING_MESSAGE = "No,no,no";
export const ANTI_ADDICTION_WARNING_MAX_LENGTH = 30;
export const ANTI_ADDICTION_ACK_RECHECK_MS = 10_000;
export const ANTI_ADDICTION_SNOOZE_MS = 10 * 60 * 1000;

const IGNORED_ANTI_ADDICTION_APPS = ["SuperPaw", "Electron"];

function boundedInteger(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

function minutesSinceMidnight(time: DailyTime): number {
  const normalized = normalizeDailyTime(time);
  return normalized.hour * 60 + normalized.minute;
}

function normalizeRuleKey(value: string): string {
  return value.trim().toLowerCase();
}

function dateAtDailyTime(date: Date, time: DailyTime): Date {
  const next = new Date(date);
  const normalized = normalizeDailyTime(time);
  next.setHours(normalized.hour, normalized.minute, 0, 0);
  return next;
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function antiAddictionStart(settings: AntiAddictionSettings): DailyTime {
  return normalizeDailyTime({
    hour: settings.antiAddictionStartHour,
    minute: settings.antiAddictionStartMinute
  });
}

function antiAddictionEnd(settings: AntiAddictionSettings): DailyTime {
  return normalizeDailyTime({
    hour: settings.antiAddictionEndHour,
    minute: settings.antiAddictionEndMinute
  });
}

function equalStringArrays(left: string[], right: string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

export function normalizeDailyTime(time: DailyTime): DailyTime {
  return {
    hour: boundedInteger(time.hour, 0, 23),
    minute: boundedInteger(time.minute, 0, 59)
  };
}

export function isSameDailyTime(left: DailyTime, right: DailyTime): boolean {
  const normalizedLeft = normalizeDailyTime(left);
  const normalizedRight = normalizeDailyTime(right);
  return (
    normalizedLeft.hour === normalizedRight.hour &&
    normalizedLeft.minute === normalizedRight.minute
  );
}

export function hasAntiAddictionTimeConflict(settings: AntiAddictionSettings): boolean {
  return isSameDailyTime(
    {
      hour: settings.antiAddictionStartHour,
      minute: settings.antiAddictionStartMinute
    },
    {
      hour: settings.antiAddictionEndHour,
      minute: settings.antiAddictionEndMinute
    }
  );
}

export function canSaveAntiAddictionSettings(settings: AntiAddictionSettings): boolean {
  return !hasAntiAddictionTimeConflict(settings);
}

export function getNextAntiAddictionStartAt(
  now: Date,
  settings: AntiAddictionSettings
): number | null {
  if (!settings.antiAddictionEnabled || hasAntiAddictionTimeConflict(settings)) {
    return null;
  }
  if (isDateWithinAntiAddictionRange(now, settings)) {
    return now.getTime();
  }

  const start = normalizeDailyTime({
    hour: settings.antiAddictionStartHour,
    minute: settings.antiAddictionStartMinute
  });
  const nextStart = new Date(now);
  nextStart.setHours(start.hour, start.minute, 0, 0);
  if (nextStart.getTime() <= now.getTime()) {
    nextStart.setDate(nextStart.getDate() + 1);
  }
  return nextStart.getTime();
}

export function getAntiAddictionCycleStartAt(
  now: Date,
  settings: AntiAddictionSettings
): number | null {
  if (!isDateWithinAntiAddictionRange(now, settings)) {
    return null;
  }

  const start = antiAddictionStart(settings);
  const end = antiAddictionEnd(settings);
  const startMinutes = minutesSinceMidnight(start);
  const endMinutes = minutesSinceMidnight(end);
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  let cycleStart = dateAtDailyTime(now, start);

  if (startMinutes > endMinutes && currentMinutes < endMinutes) {
    cycleStart = addDays(cycleStart, -1);
  }

  return cycleStart.getTime();
}

export function getNextAntiAddictionCycleStartAt(
  now: Date,
  settings: AntiAddictionSettings
): number | null {
  if (!settings.antiAddictionEnabled || hasAntiAddictionTimeConflict(settings)) {
    return null;
  }

  let nextStart = dateAtDailyTime(now, antiAddictionStart(settings));
  while (nextStart.getTime() <= now.getTime()) {
    nextStart = addDays(nextStart, 1);
  }
  return nextStart.getTime();
}

export function getAntiAddictionDetectionDecision(
  now: Date,
  runtime: {
    settings: AntiAddictionSettings;
    overlayOpen: boolean;
    cooldownUntil: number | null;
    allowedCycleStartAt?: number | null;
    blockingMode?: BlockingMode;
  }
): AntiAddictionDetectionDecision {
  const {
    settings,
    overlayOpen,
    cooldownUntil,
    allowedCycleStartAt = null,
    blockingMode = null
  } = runtime;
  const nowMs = now.getTime();

  if (!settings.antiAddictionEnabled || hasAntiAddictionTimeConflict(settings)) {
    return { state: "disabled", nextCheckAt: null, shouldReadActiveWindow: false };
  }
  if (overlayOpen) {
    return { state: "overlay-open", nextCheckAt: null, shouldReadActiveWindow: false };
  }
  if (blockingMode === "breakRun") {
    return { state: "break-run", nextCheckAt: null, shouldReadActiveWindow: false };
  }
  if (cooldownUntil && nowMs < cooldownUntil) {
    return { state: "cooldown", nextCheckAt: cooldownUntil, shouldReadActiveWindow: false };
  }
  if (!isDateWithinAntiAddictionRange(now, settings)) {
    return {
      state: "outside-range",
      nextCheckAt: getNextAntiAddictionStartAt(now, settings),
      shouldReadActiveWindow: false
    };
  }

  const currentCycleStartAt = getAntiAddictionCycleStartAt(now, settings);
  if (allowedCycleStartAt && currentCycleStartAt === allowedCycleStartAt) {
    return {
      state: "allowed",
      nextCheckAt: getNextAntiAddictionCycleStartAt(now, settings),
      shouldReadActiveWindow: false
    };
  }

  return { state: "ready", nextCheckAt: nowMs, shouldReadActiveWindow: true };
}

export function getAntiAddictionActionEffect(
  action: AntiAddictionAction,
  now: Date,
  settings: AntiAddictionSettings
): { cooldownUntil: number | null; allowedCycleStartAt: number | null } {
  if (action === "ack") {
    return {
      cooldownUntil: now.getTime() + ANTI_ADDICTION_ACK_RECHECK_MS,
      allowedCycleStartAt: null
    };
  }
  if (action === "snooze") {
    return {
      cooldownUntil: now.getTime() + ANTI_ADDICTION_SNOOZE_MS,
      allowedCycleStartAt: null
    };
  }
  return {
    cooldownUntil: null,
    allowedCycleStartAt: getAntiAddictionCycleStartAt(now, settings)
  };
}

export function isTimeWithinAntiAddictionRange(
  current: DailyTime,
  start: DailyTime,
  end: DailyTime
): boolean {
  if (isSameDailyTime(start, end)) return false;

  const currentMinutes = minutesSinceMidnight(current);
  const startMinutes = minutesSinceMidnight(start);
  const endMinutes = minutesSinceMidnight(end);

  if (startMinutes < endMinutes) {
    return currentMinutes >= startMinutes && currentMinutes < endMinutes;
  }

  return currentMinutes >= startMinutes || currentMinutes < endMinutes;
}

export function isDateWithinAntiAddictionRange(
  now: Date,
  settings: AntiAddictionSettings
): boolean {
  if (!settings.antiAddictionEnabled || hasAntiAddictionTimeConflict(settings)) {
    return false;
  }

  return isTimeWithinAntiAddictionRange(
    {
      hour: now.getHours(),
      minute: now.getMinutes()
    },
    {
      hour: settings.antiAddictionStartHour,
      minute: settings.antiAddictionStartMinute
    },
    {
      hour: settings.antiAddictionEndHour,
      minute: settings.antiAddictionEndMinute
    }
  );
}

export function normalizeAntiAddictionWarningMessage(value: unknown): string {
  if (typeof value !== "string") return "";
  return Array.from(value.trim()).slice(0, ANTI_ADDICTION_WARNING_MAX_LENGTH).join("");
}

export function resolveAntiAddictionWarningMessage(
  settings: Pick<AntiAddictionSettings, "antiAddictionWarningMessage">
): string {
  return (
    normalizeAntiAddictionWarningMessage(settings.antiAddictionWarningMessage) ||
    ANTI_ADDICTION_DEFAULT_WARNING_MESSAGE
  );
}

export function normalizeAntiAddictionRules(rules: readonly string[]): string[] {
  const seen = new Set<string>();
  const normalizedRules: string[] = [];

  for (const rawRule of rules) {
    const rule = rawRule.trim();
    if (!rule) continue;

    const key = rule.toLowerCase();
    if (seen.has(key)) continue;

    seen.add(key);
    normalizedRules.push(rule);
  }

  return normalizedRules;
}

export function classifyAntiAddiction(
  activeWindow: ActiveWindowInfo,
  settings: Pick<
    AntiAddictionSettings,
    "antiAddictionBlockedApps" | "antiAddictionBlockedKeywords"
  >
): AntiAddictionMatch | null {
  const appName = activeWindow.appName.trim();
  const title = activeWindow.windowTitle.trim();
  const appNameLower = appName.toLowerCase();
  const titleLower = title.toLowerCase();

  if (IGNORED_ANTI_ADDICTION_APPS.some((ignored) => ignored.toLowerCase() === appNameLower)) {
    return null;
  }

  const blockedApp = normalizeAntiAddictionRules(settings.antiAddictionBlockedApps)
    .find((rule) => appNameLower.includes(normalizeRuleKey(rule)));
  if (blockedApp) return { kind: "app", rule: blockedApp };

  const blockedKeyword = normalizeAntiAddictionRules(settings.antiAddictionBlockedKeywords)
    .find((rule) => {
      const normalizedRule = normalizeRuleKey(rule);
      return titleLower.includes(normalizedRule) || appNameLower.includes(normalizedRule);
    });
  if (blockedKeyword) return { kind: "keyword", rule: blockedKeyword };

  return null;
}

export function shouldTriggerAntiAddictionOverlay(
  activeWindow: ActiveWindowInfo,
  settings: Pick<
    AntiAddictionSettings,
    "antiAddictionBlockedApps" | "antiAddictionBlockedKeywords"
  >
): AntiAddictionMatch | null {
  return classifyAntiAddiction(activeWindow, settings);
}

export function hasAntiAddictionControlChange(
  previous: AntiAddictionSettings,
  next: AntiAddictionSettings
): boolean {
  const previousStart = antiAddictionStart(previous);
  const nextStart = antiAddictionStart(next);
  const previousEnd = antiAddictionEnd(previous);
  const nextEnd = antiAddictionEnd(next);

  return (
    Boolean(previous.antiAddictionEnabled) !== Boolean(next.antiAddictionEnabled) ||
    !isSameDailyTime(previousStart, nextStart) ||
    !isSameDailyTime(previousEnd, nextEnd) ||
    !equalStringArrays(
      normalizeAntiAddictionRules(previous.antiAddictionBlockedApps),
      normalizeAntiAddictionRules(next.antiAddictionBlockedApps)
    ) ||
    !equalStringArrays(
      normalizeAntiAddictionRules(previous.antiAddictionBlockedKeywords),
      normalizeAntiAddictionRules(next.antiAddictionBlockedKeywords)
    )
  );
}

export function normalizeAntiAddictionSettings(settings: Settings): Settings {
  const start = normalizeDailyTime({
    hour: settings.antiAddictionStartHour,
    minute: settings.antiAddictionStartMinute
  });
  const end = normalizeDailyTime({
    hour: settings.antiAddictionEndHour,
    minute: settings.antiAddictionEndMinute
  });

  return {
    ...settings,
    antiAddictionEnabled: Boolean(settings.antiAddictionEnabled),
    antiAddictionStartHour: start.hour,
    antiAddictionStartMinute: start.minute,
    antiAddictionEndHour: end.hour,
    antiAddictionEndMinute: end.minute,
    antiAddictionBlockedApps: normalizeAntiAddictionRules(settings.antiAddictionBlockedApps),
    antiAddictionBlockedKeywords: normalizeAntiAddictionRules(settings.antiAddictionBlockedKeywords),
    antiAddictionWarningMessage: normalizeAntiAddictionWarningMessage(
      settings.antiAddictionWarningMessage
    )
  };
}
