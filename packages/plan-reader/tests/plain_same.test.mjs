// plain() gives what dev (328899f) gave where a shade lies exactly at the wall-black limit: Math.hypot(20, 20, 35) is
// 44.99999999999999, the square root of the same sum of squares is 45. Run: node --test tests/plain_same.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { plain } from "../sheet/find_flat.js";

test("a shade exactly at the wall-black limit is read as dev read it", () => {
  const w = 200, data = new Uint8ClampedArray(w * w * 4).fill(255);
  const box = (x0, y0, x1, y1, rgb) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) data.set(rgb, (y * w + x) * 4); };
  box(30, 30, 170, 170, [100, 140, 180]); // the wall
  box(40, 40, 160, 160, [200, 150, 90]); // the floor
  box(97, 97, 103, 103, [80, 120, 145]); // the patch
  const out = plain({ data, width: w, height: w }).data, count = (v) => out.filter((c, i) => i % 4 === 0 && c === v).length;
  assert.deepEqual([count(0), count(255), out[(100 * w + 100) * 4]], [5232, 34768, 0]);
});
