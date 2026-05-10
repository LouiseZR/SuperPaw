import assert from "node:assert/strict";
import test from "node:test";

import { getPetAssetDurationMs } from "../src/shared/petAppearances.js";

test("uses the current pet asset duration for sad feedback", () => {
  assert.equal(getPetAssetDurationMs("moon", "sad"), 4_200);
  assert.equal(getPetAssetDurationMs("zhangZhuangshi", "sad"), 3_900);
});
