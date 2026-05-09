import assert from "node:assert/strict";
import test from "node:test";

import { BREAK_MUTED_SAD_FEEDBACK_DURATION_MS } from "../src/shared/feedbackDurations.js";

test("keeps break mute sad feedback short", () => {
  assert.equal(BREAK_MUTED_SAD_FEEDBACK_DURATION_MS, 4_300);
});
