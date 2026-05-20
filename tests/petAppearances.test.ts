import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

import {
  PET_APPEARANCES,
  getPetAssetDefinition,
  getPetAssetDurationMs,
  petAppearanceOptions,
  resolvePetAppearanceId
} from "../src/shared/petAppearances.js";

function normalizeAssetPaths(path: string | string[]): string[] {
  return Array.isArray(path) ? path : [path];
}

test("registers Zhang Zhuangshi as a selectable pet appearance", () => {
  assert.equal(resolvePetAppearanceId("zhangZhuangshi"), "zhangZhuangshi");
  assert.equal(resolvePetAppearanceId("missing"), "moon");

  assert.deepEqual(
    petAppearanceOptions("zh-CN").map((option) => option.label),
    ["溶溶月", "张壮实"]
  );
  assert.deepEqual(
    petAppearanceOptions("en").map((option) => option.label),
    ["Moon", "Zhang Zhuangshi"]
  );
});

test("keeps Zhang Zhuangshi fallbacks within the same pet asset directory", () => {
  assert.equal(
    getPetAssetDefinition("zhangZhuangshi", "hydrationDone").path,
    "pet_assets/张壮实/happy/扭屁股2s6.gif"
  );
  assert.equal(
    getPetAssetDefinition("zhangZhuangshi", "focusDone").path,
    "pet_assets/张壮实/happy/扭屁股2s6.gif"
  );
  assert.equal(
    getPetAssetDefinition("zhangZhuangshi", "sleeping").path,
    "pet_assets/张壮实/sitting/小壮睡觉右3s3.gif"
  );
});

test("uses focus alert assets when anti-addiction alert assets are missing", () => {
  assert.deepEqual(
    getPetAssetDefinition("moon", "antiAddictionAlert"),
    getPetAssetDefinition("moon", "focusAlert")
  );
  assert.deepEqual(
    getPetAssetDefinition("zhangZhuangshi", "antiAddictionAlert"),
    getPetAssetDefinition("zhangZhuangshi", "focusAlert")
  );
});

test("exposes per-pet short feedback durations", () => {
  assert.equal(getPetAssetDurationMs("zhangZhuangshi", "drinking"), 5_800);
  assert.equal(getPetAssetDurationMs("zhangZhuangshi", "hydrationDone"), 2_200);
  assert.equal(getPetAssetDurationMs("moon", "hydrationDone"), 5_000);
  assert.equal(getPetAssetDurationMs("moon", "breakPrompt"), undefined);
});

test("all manifest asset paths exist on disk", () => {
  for (const appearance of Object.values(PET_APPEARANCES)) {
    const assets = [appearance.fallback, ...Object.values(appearance.states)];
    for (const asset of assets) {
      for (const assetPath of normalizeAssetPaths(asset.path)) {
        assert.equal(
          existsSync(resolve(process.cwd(), assetPath)),
          true,
          `${appearance.id} references missing asset ${assetPath}`
        );
      }
    }
  }
});
