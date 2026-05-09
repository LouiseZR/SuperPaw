import assert from "node:assert/strict";
import test from "node:test";

import { HYDRATION_DRINKING_FEEDBACK_DURATION_MS } from "../src/shared/feedbackDurations.js";

test("keeps the drinking feedback short after confirming hydration", () => {
  assert.equal(HYDRATION_DRINKING_FEEDBACK_DURATION_MS, 4_600);
});
