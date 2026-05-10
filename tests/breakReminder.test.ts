import assert from "node:assert/strict";
import test from "node:test";

import {
  canTriggerBreakReminder,
  canTriggerHydrationReminder
} from "../src/shared/reminderGuards.js";

test("does not restart a break prompt while a blocking reminder is active", () => {
  assert.equal(
    canTriggerBreakReminder({
      blockingMode: "break",
      breakMutedToday: false,
      focusActive: false,
      fromDemo: false
    }),
    false
  );
});

test("allows a scheduled break reminder when no blocking reminder is active", () => {
  assert.equal(
    canTriggerBreakReminder({
      blockingMode: null,
      breakMutedToday: false,
      focusActive: false,
      fromDemo: false
    }),
    true
  );
});

test("does not reschedule hydration reminders while another reminder blocks the pet", () => {
  assert.equal(
    canTriggerHydrationReminder({
      blockingMode: "break",
      focusActive: false,
      fromDemo: false
    }),
    false
  );
});
