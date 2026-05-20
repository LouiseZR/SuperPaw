import assert from "node:assert/strict";
import test from "node:test";

import { calculateAntiAddictionOverlayBounds } from "../src/shared/antiAddictionOverlay.js";

test("calculates anti-addiction overlay bounds inside a normal work area with margin", () => {
  assert.deepEqual(
    calculateAntiAddictionOverlayBounds({
      workArea: { x: 0, y: 25, width: 1440, height: 875 },
      margin: 8,
      minimumWidth: 320,
      minimumHeight: 240
    }),
    { x: 8, y: 33, width: 1424, height: 859 }
  );
});

test("keeps anti-addiction overlay bounds valid for small work areas", () => {
  assert.deepEqual(
    calculateAntiAddictionOverlayBounds({
      workArea: { x: 0, y: 0, width: 300, height: 220 },
      margin: 8,
      minimumWidth: 320,
      minimumHeight: 240
    }),
    { x: 8, y: 8, width: 284, height: 204 }
  );
});

test("supports displays with negative coordinates", () => {
  assert.deepEqual(
    calculateAntiAddictionOverlayBounds({
      workArea: { x: -1920, y: 40, width: 1920, height: 1040 },
      margin: 8,
      minimumWidth: 320,
      minimumHeight: 240
    }),
    { x: -1912, y: 48, width: 1904, height: 1024 }
  );
});
