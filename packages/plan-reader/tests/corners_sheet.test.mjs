import test from "node:test";
import assert from "node:assert/strict";
import { findSheet, snap } from "../ui/corner_math.js";
import { readPicture, total } from "../ui/plan_math.js";
import { H, LAID, SHEET, W, near, off, photo, picture, scan, sheets } from "./corners_shared.mjs";

test("a photo gives the five rooms, also when the corners are a few pixels off", () => {
  const image = photo(LAID);
  let s = 11;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
  for (const off of [0, 2, 2, 5, 5, 5]) {
    const { flat } = readPicture(image, { kind: "photo", corners: LAID.map((p) => p.map((v) => v + r() * off)) });
    assert.equal(flat.rooms.length, 5, flat.rooms.map((q) => q.m2).join());
    assert.ok(Math.abs(total(flat.rooms) / total(scan.rooms) - 1) < 0.05, String(total(flat.rooms)));
    const ids = new Set(flat.rooms.map((q) => q.id));
    assert.ok(flat.open.every((o) => o.rooms.every((id) => ids.has(id))));
  }
  assert.deepEqual(readPicture(image, { kind: "photo", corners: [LAID[0], LAID[2], LAID[1], LAID[3]] }), { no: "corners" });
});

test("corners that are 6 pixels off on a phone go to the edge of the paper", () => {
  for (const [name, { corners }] of Object.entries(sheets)) {
    const image = picture(name), right = snap(image, corners);
    right.forEach((p, i) => near(p, corners[i], 19));
    for (const css of [3, 6]) for (const c of off(corners, css)) snap(image, c).forEach((p, i) => near(p, right[i], 3));
  }
});

test("where no edge of paper is near, the corners stay where the person put them", () => {
  const image = { data: new Uint8ClampedArray(W * H * 4).fill(200), width: W, height: H };
  assert.deepEqual(snap(image, SHEET), SHEET);
  const crossed = [SHEET[0], SHEET[2], SHEET[1], SHEET[3]];
  assert.deepEqual(snap(photo(LAID), crossed), crossed);
});

test("a sheet is found where it lies or not at all, also with a fold and a shadow", () => {
  let found = 0;
  for (const [name, { corners }] of Object.entries(sheets)) {
    const big = picture(name), w = big.width >> 2, h = big.height >> 2, data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) {
      let s = 0;
      for (let k = 0; k < 16; k++) s += big.data[((y * 4 + (k >> 2)) * big.width + x * 4 + (k & 3)) * 4 + c];
      data[(y * w + x) * 4 + c] = s / 16;
    }
    const c = findSheet({ data, width: w, height: h });
    if (!c) continue;
    found++;
    c.forEach((p, i) => assert.ok(Math.hypot(p[0] * 4 - corners[i][0], p[1] * 4 - corners[i][1]) < 40, `${name} ${c}`));
  }
  assert.ok(found >= 10, String(found));
});
