import assert from "node:assert/strict";
import test from "node:test";

import { renderHeartTrayIcon } from "../src/main/trayIconPixels.js";

function alphaAt(buffer: Buffer, size: number, x: number, y: number): number {
  return buffer[(y * size + x) * 4 + 3];
}

test("renders a solid heart silhouette for the tray icon", () => {
  const size = 22;
  const icon = renderHeartTrayIcon(size, [0, 0, 0]);

  assert.equal(icon.length, size * size * 4);
  assert.equal(alphaAt(icon, size, 6, 4), 255);
  assert.equal(alphaAt(icon, size, 16, 4), 255);
  assert.equal(alphaAt(icon, size, 11, 4), 0);
  assert.equal(alphaAt(icon, size, 3, 6), 255);
  assert.equal(alphaAt(icon, size, 19, 6), 255);
  assert.equal(alphaAt(icon, size, 11, 10), 255);
  assert.equal(alphaAt(icon, size, 10, 17), 255);
  assert.equal(alphaAt(icon, size, 11, 17), 255);
  assert.equal(alphaAt(icon, size, 12, 17), 255);
  assert.equal(alphaAt(icon, size, 11, 18), 0);
  assert.equal(alphaAt(icon, size, 0, 0), 0);
});
