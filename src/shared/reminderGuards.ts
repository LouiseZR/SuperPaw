import type { BlockingMode } from "./types";

export type BreakReminderGuardInput = {
  blockingMode: BlockingMode;
  breakMutedToday: boolean;
  focusActive: boolean;
  fromDemo: boolean;
};

export type HydrationReminderGuardInput = {
  blockingMode: BlockingMode;
  focusActive: boolean;
  fromDemo: boolean;
};

export type FocusWarningGuardInput = {
  blockingMode: BlockingMode;
  antiAddictionOverlayOpen: boolean;
  antiAddictionTriggered: boolean;
};

export function canTriggerBreakReminder({
  blockingMode,
  breakMutedToday,
  focusActive,
  fromDemo
}: BreakReminderGuardInput): boolean {
  if (blockingMode) return false;
  if (!fromDemo && (focusActive || breakMutedToday)) return false;
  return true;
}

export function canTriggerHydrationReminder({
  blockingMode,
  focusActive,
  fromDemo
}: HydrationReminderGuardInput): boolean {
  if (blockingMode) return false;
  if (!fromDemo && focusActive) return false;
  return true;
}

export function canAntiAddictionOverrideBlockingMode(blockingMode: BlockingMode): boolean {
  return blockingMode !== "breakRun";
}

export function canTriggerFocusWarning({
  blockingMode,
  antiAddictionOverlayOpen,
  antiAddictionTriggered
}: FocusWarningGuardInput): boolean {
  if (blockingMode === "breakRun") return false;
  if (antiAddictionOverlayOpen || antiAddictionTriggered) return false;
  return true;
}
