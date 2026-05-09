import type { BlockingMode } from "./types";

export function canTransientFeedbackResume(
  blockingMode: BlockingMode,
  focusActive: boolean
): boolean {
  void focusActive;
  return !blockingMode;
}
