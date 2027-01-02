import test from "node:test";
import assert from "node:assert/strict";
import { readPng } from "./png.mjs";
import { fakeBrowser } from "./fake_dom.mjs";
import { flatten } from "../flatten.js";
import * as math from "../ui/plan_math.js";
import { mountPlanStep } from "../ui/plan_step.js";
import { at, isSlanted, photoOf, photos, plans } from "./slanted_shared.mjs";

// When walls that should be parallel still lean by more than 1 degree after the correction, the areas would be wrong, so none are
// shown. The check is isSlanted(flattenedPicture), exported by ui/plan_math.js. The reading function says { no: "slanted" }.
const SENTENCE = "The picture is still slanted. Move the corners.";
/** A scan seen at a slant: the two walls that far apart at the sides (or top and bottom) each lean by `degrees`, towards each other. */
function keystone(image, axis, degrees) {
  const { width: w, height: h, data } = image;
  let lo = Infinity, hi = -Infinity; // where the ink of the drawing begins and ends, across the walls that will lean
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4] < 100) { const v = axis ? y : x; lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const d = (Math.tan((degrees * Math.PI) / 180) * w * h) / (2 * (hi - lo));
  const corners = axis ? [[0, -d], [w, d], [w, h - d], [0, h + d]] : [[-d, 0], [w + d, 0], [w - d, h], [d, h]];
  return flatten(image, corners, Math.max(w, h), w / h);
}

// BH-044
for (const name of Object.keys(plans)) test(`walls that are parallel within a fraction of a degree are not slanted: ${name}`, () => {
  const image = readPng(at(`plans/${name}.png`));
  assert.equal(isSlanted(image), false, "the clean scan");
  for (const axis of [0, 1]) assert.equal(isSlanted(keystone(image, axis, 0.2)), false, `0.2 degrees, axis ${axis}`);
});

// BH-044
for (const name of Object.keys(plans)) test(`walls that lean towards each other by 2 degrees each are slanted: ${name}`, () => {
  const image = readPng(at(`plans/${name}.png`));
  for (const axis of [0, 1]) assert.equal(isSlanted(keystone(image, axis, 2)), true, axis ? "the walls from left to right" : "the walls from top to bottom");
});

// One corner far from the sheet. The correction cannot make up for it: the true edges of the sheet still differ by 3 degrees or
// more in the flattened picture (measured with the true corners from photos.json). Today each of these shows wrong areas.
const WRONG = [
  ["3-balcony-screen", 3, -300], // about 3 degrees
  ["1-five-rooms-screen", 3, -350], // about 4 degrees
  ["5-no-bar-fold", 3, -350], // about 3.5 degrees
  ["1-five-rooms-screen", 2, -350], // about 19 degrees
];
// BH-044
for (const [name, corner, down] of WRONG) test(`a result that stays slanted gives no areas: ${name}, corner ${corner} off by ${down} px`, () => {
  const p = photos[name], corners = p.corners.map(([x, y], i) => [x, i === corner ? y + down : y]);
  const got = math.readPicture(photoOf(name), { kind: "photo", corners, size: plans[p.plan].size });
  assert.equal(got.flat, undefined, `areas shown: ${got.flat?.rooms.map((r) => r.m2).join(" ")}`);
  assert.equal(got.no, "slanted");
});

/** The plan step in a fake browser with one of the photos, up to the point where the visitor presses "Read the plan". */
async function step(name) {
  const body = fakeBrowser(photoOf(name)), told = [];
  const plan = mountPlanStep(body, { size: plans[photos[name].plan].size, onFlat: (flat) => told.push(flat) });
  await plan.load({ size: 1000, slice: () => ({ arrayBuffer: async () => new ArrayBuffer(0) }) }, { kind: "photo" });
  const handles = () => body.all().filter((e) => e.classList.contains("pc-handle"));
  return {
    told, handles,
    shown: () => body.all().filter((e) => e.attrs.role === "alert" && !e.hidden).map((e) => e.textContent),
    text: () => body.textContent,
    /** Moves a corner up with Shift and the arrow key, ten picture pixels at a time. */
    async up(corner, times) { for (let i = 0; i < times; i++) await handles()[corner].fire("keydown", { key: "ArrowUp", shiftKey: true }); },
    async read() { await body.all().find((e) => e.tagName === "button" && e.textContent === "Read the plan").fire("click"); },
  };
}

// BH-044
test("in the plan step, good corners give areas and no sentence", async () => {
  const s = await step("3-balcony-screen");
  await s.read();
  assert.deepEqual(s.shown(), []);
  // Every drawn space is counted, bath and kitchen too, so the word is "spaces": "rooms" is the German count (BH-333).
  assert.match(s.text(), /4 spaces, \d+\.\d m²/);
});

// BH-044
test("in the plan step, a slanted result says so, shows no areas and keeps the picture with its four corners open", async () => {
  const s = await step("3-balcony-screen");
  await s.up(3, 30);
  await s.read();
  assert.deepEqual(s.shown(), [SENTENCE]);
  assert.doesNotMatch(s.text(), /\d m²/);
  assert.deepEqual(s.told.filter(Boolean), [], "no flat is handed to the page");
  assert.equal(s.handles().length, 4, "the picture stays open with its corners");
  await s.up(3, 1); // and they can be moved
  assert.deepEqual(s.shown(), [], "moving a corner takes the sentence away");
});
