import test from "node:test";
import assert from "node:assert/strict";
import { readPng } from "./png.mjs";
import { toFlat } from "../to_flat.js";
import { isShaded, readPicture, stillOut, twoLevels, without } from "../ui/plan_math.js";
import { LAID, photo, plan, scan, turned } from "./corners_shared.mjs";

test("the same picture read with another size: a room tapped away stays away, whatever its number is now", () => {
  const stairs = readPng(new URL("../fixtures/plans/4-stairwell.png", import.meta.url)), read = (size) => readPicture(stairs, { kind: "scan", size }).flat;
  const before = read(45), after = read(60), at = (flat, id) => flat.rooms.findIndex((r) => r.id === id), id = before.rooms[3].id;
  assert.deepEqual([before.scale, after.scale], ["size", "bar"], "the metres change, the picture does not");
  const out = stillOut(before, new Set([id]), after);
  assert.deepEqual([...out].map((v) => at(after, v)), [3]);
  assert.equal(without(after, out).rooms.length, after.rooms.length - 1);
  // the reader gives its numbers anew each time
  const other = { ...after, rooms: after.rooms.map((r) => ({ ...r, id: 20 - r.id })) };
  assert.deepEqual([...stillOut(before, new Set([id]), other)], [other.rooms[3].id]);
  assert.deepEqual([...stillOut(before, new Set(), after)], [], "nothing was left out");
});

test("two drawings in one picture are two levels, beside or below each other, also when they stand in line", () => {
  assert.equal(twoLevels(scan, plan), false);
  const one = readPng(new URL("../fixtures/own_drawing.png", import.meta.url)), { width: w, height: h } = one;
  assert.equal(twoLevels(toFlat(one, 72), one), false);
  for (const [nx, ny] of [[2, 1], [1, 2]]) {
    const two = { width: w * nx, height: h * ny, data: new Uint8ClampedArray(w * h * 8) };
    for (let y = 0; y < h * ny; y++) for (let x = 0; x < w * nx; x++) for (let k = 0; k < 4; k++) two.data[(y * w * nx + x) * 4 + k] = one.data[((y % h) * w + (x % w)) * 4 + k];
    assert.equal(twoLevels(toFlat(two, 144), two), true);
    assert.deepEqual(readPicture(two, { kind: "scan", size: 144 }), { no: "levels" });
  }
});

test("two levels are seen on a scan that lies 4 degrees askew, and one level stays one", () => {
  const one = readPng(new URL("../fixtures/own_drawing.png", import.meta.url)), { width: w, height: h } = one, data = new Uint8ClampedArray(w * h * 8);
  for (let y = 0; y < h; y++) for (let x = 0; x < w * 2; x++) for (let k = 0; k < 4; k++) data[(y * w * 2 + x) * 4 + k] = one.data[(y * w + (x % w)) * 4 + k];
  for (const [image, size, want] of [[{ data, width: w * 2, height: h }, 144, true], [one, 72, false]]) {
    const askew = turned(image, 4), flat = toFlat(askew, size);
    assert.equal(flat.turn, 4);
    assert.equal(twoLevels(flat, askew), want);
  }
});

test("a photo is noticed by its light, a scan is not", () => {
  const one = readPng(new URL("../fixtures/own_drawing.png", import.meta.url));
  for (const image of [plan, one]) assert.equal(isShaded(image), false);
  // coloured rooms are no shade
  const tinted = { ...plan, data: plan.data.slice() };
  for (let y = 110; y < 375; y++) for (let x = 90; x < 445; x++) tinted.data[(y * plan.width + x) * 4 + 2] *= 0.7;
  assert.equal(isShaded(tinted), false);
  assert.equal(isShaded(photo(LAID, { desk: 225 })), true);
  // the limit: a sheet that gets a little darker to the left
  const dim = (by) => { const data = plan.data.slice(); for (let i = 0; i < data.length; i++) if (i % 4 < 3) data[i] *= 1 - by + (by * ((i >> 2) % plan.width)) / plan.width; return { ...plan, data }; };
  assert.equal(isShaded(dim(0.025)), false, "2.5 percent, just below");
  assert.equal(isShaded(dim(0.03)), true, "3 percent, just above");
});
