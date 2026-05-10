import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

import { PET_APPEARANCES } from "../src/shared/petAppearances.js";

function normalizeAssetPaths(path: string | string[]): string[] {
  return Array.isArray(path) ? path : [path];
}

function readGifDurationMs(assetPath: string): number {
  const bytes = readFileSync(resolve(process.cwd(), assetPath));
  let offset = 13;
  let totalMs = 0;
  const logicalScreenPacked = bytes[10];
  if (logicalScreenPacked & 0x80) {
    offset += 3 * 2 ** ((logicalScreenPacked & 7) + 1);
  }

  while (offset < bytes.length) {
    if (bytes[offset] === 0x21 && bytes[offset + 1] === 0xf9 && bytes[offset + 2] === 0x04) {
      totalMs += bytes.readUInt16LE(offset + 4) * 10;
      offset += 8;
      continue;
    }

    if (bytes[offset] === 0x2c) {
      offset += 10;
      const packed = bytes[offset - 1];
      if (packed & 0x80) offset += 3 * 2 ** ((packed & 7) + 1);
      offset += 1;
      while (offset < bytes.length) {
        const blockSize = bytes[offset++];
        if (blockSize === 0) break;
        offset += blockSize;
      }
      continue;
    }

    offset += 1;
  }

  return totalMs;
}

test("declared short feedback durations cover the actual GIF duration with a small buffer", () => {
  for (const appearance of Object.values(PET_APPEARANCES)) {
    for (const [state, asset] of Object.entries(appearance.states)) {
      if (!asset.durationMs) continue;
      for (const assetPath of normalizeAssetPaths(asset.path)) {
        const actualMs = readGifDurationMs(assetPath);

        assert.ok(
          asset.durationMs >= actualMs,
          `${appearance.id}.${state} duration ${asset.durationMs}ms is shorter than ${assetPath} (${actualMs}ms)`
        );
        assert.ok(
          asset.durationMs - actualMs <= 250,
          `${appearance.id}.${state} duration ${asset.durationMs}ms has too much buffer over ${assetPath} (${actualMs}ms)`
        );
      }
    }
  }
});
