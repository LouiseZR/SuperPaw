import assert from "node:assert/strict";
import test from "node:test";

import { getPetAssetDurationMs } from "../src/shared/petAppearances.js";

test("uses the current pet asset duration for hydration drinking feedback", () => {
  assert.equal(getPetAssetDurationMs("moon", "drinking"), 4_200);
  assert.equal(getPetAssetDurationMs("zhangZhuangshi", "drinking"), 5_800);
});

test("uses the current pet asset duration for hydration done feedback", () => {
  assert.equal(getPetAssetDurationMs("moon", "hydrationDone"), 5_000);
  assert.equal(getPetAssetDurationMs("zhangZhuangshi", "hydrationDone"), 2_200);
});
