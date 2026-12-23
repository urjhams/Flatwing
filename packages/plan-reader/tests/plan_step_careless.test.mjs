import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import jpeg from "jpeg-js";
import { readPng } from "./png.mjs";
import { toFlat } from "../to_flat.js";
import { joined, readPicture } from "../ui/plan_math.js";

// The plan step with corners that nobody put exactly. Same seeded offsets as careless.test.mjs: up to 60 px in a photo 1200 px wide.
const at = (p) => new URL(`../fixtures/${p}`, import.meta.url), json = (p) => JSON.parse(readFileSync(at(p), "utf8"));
const plans = json("plans/truth.json"), photos = json("photos/photos.json");
const share = (want, flat) => { const left = flat ? flat.rooms.map((r) => r.m2) : []; let ok = 0; for (const v of want) { const i = left.findIndex((g) => Math.abs(g - v) <= Math.max(0.8, v * 0.12)); if (i >= 0) { ok += v; left.splice(i, 1); } } return ok / want.reduce((a, b) => a + b); };
/** The careless corners of every photo, drawn in file order so that each photo keeps its offsets. */
const careless = (seed) => {
  const off = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 120;
  return Object.fromEntries(Object.entries(photos).map(([name, p]) => [name, p.corners.map(([x, y]) => [x + off(), y + off()])]));
};
const draws = [11, 23].map((seed) => ({ seed, corners: careless(seed) }));

for (const [name, p] of Object.entries(photos)) {
  if (p.kind === "curl") continue; // curled paper is the known limit
  // BH-044
  test(`the plan step reads a flat sheet with careless corners: ${name}`, () => {
    const photo = jpeg.decode(readFileSync(at(`photos/${name}.jpg`)), { useTArray: true }), { rooms, size } = plans[p.plan];
    for (const { seed, corners } of draws) {
      const { no, flat } = readPicture(photo, { kind: "photo", corners: corners[name], size });
      assert.equal(no, undefined, `seed ${seed}`);
      assert.ok(share(rooms, flat) >= 0.75, `seed ${seed}: ${flat.rooms.map((r) => r.m2).join(" ")} against ${rooms.join(" ")}`);
    }
  });
}

// BH-006
test("a scan is read as it is: no corner correction, also when corners are left over", () => {
  for (const [name, { size }] of Object.entries(plans)) {
    const image = readPng(at(`plans/${name}.png`)), before = image.data.slice(), plain = joined(toFlat(image, size), image);
    const leftOver = [[40, 40], [image.width - 40, 60], [image.width - 60, image.height - 40], [60, image.height - 60]];
    for (const corners of [undefined, leftOver]) {
      const got = readPicture(image, { kind: "scan", corners, size });
      assert.deepEqual({ ...got, flat: { ...got.flat, ms: 0 } }, { flat: { ...plain, ms: 0 } }, name); // ms is the time it took
    }
    assert.ok(Buffer.from(image.data.buffer).equals(Buffer.from(before.buffer)), `${name}: the picture was painted on`);
  }
});

// BH-044
test("the README shows the path for photos and claims no phone photos", () => {
  const text = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8"), readme = text("README.md");
  assert.ok(readme.includes("toFlat(clearEdge(flatten(photo, squareCorners(photo, corners).corners)), size)"), "the line for photos is missing");
  assert.doesNotMatch(readme, /phone photo/i);
  assert.doesNotMatch(text("demo/index.html"), /phone photo/i);
  assert.match(readme, /curl/i, "it must say that a curled sheet does not work");
});
