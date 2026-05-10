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
