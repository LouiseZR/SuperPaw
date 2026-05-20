import assert from "node:assert/strict";
import test from "node:test";

import {
  canAntiAddictionOverrideBlockingMode,
  canTriggerFocusWarning,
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

test("allows anti-addiction to override ordinary blocking reminders", () => {
  assert.equal(canAntiAddictionOverrideBlockingMode(null), true);
  assert.equal(canAntiAddictionOverrideBlockingMode("break"), true);
  assert.equal(canAntiAddictionOverrideBlockingMode("hydration"), true);
  assert.equal(canAntiAddictionOverrideBlockingMode("fatLoss"), true);
  assert.equal(canAntiAddictionOverrideBlockingMode("focusWarning"), true);
});

test("does not allow anti-addiction to interrupt break run", () => {
  assert.equal(canAntiAddictionOverrideBlockingMode("breakRun"), false);
});

test("does not trigger focus warning when anti-addiction has priority", () => {
  assert.equal(
    canTriggerFocusWarning({
      blockingMode: null,
      antiAddictionOverlayOpen: false,
      antiAddictionTriggered: true
    }),
    false
  );
  assert.equal(
    canTriggerFocusWarning({
      blockingMode: null,
      antiAddictionOverlayOpen: true,
      antiAddictionTriggered: false
    }),
    false
  );
});
