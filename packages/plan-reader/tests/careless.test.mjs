import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import jpeg from "jpeg-js";
import { toFlat } from "../to_flat.js";
import { flatten } from "../flatten.js";
import { clearEdge, squareCorners } from "../square.js";

// Nobody drags a corner exactly. A real iPhone photo with careless corners came out up to 20 percent wrong on 23 December 2026,
// while the photo tests, whose corners are exact, were green. Here every corner is up to 60 px off in a photo 1200 px wide.
const at = (p) => new URL(`../fixtures/${p}`, import.meta.url), json = (p) => JSON.parse(readFileSync(at(p), "utf8"));
const plans = json("plans/truth.json"), photos = json("photos/photos.json");
let seed = 11; const off = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 120;
const share = (want, flat) => { const left = flat ? flat.rooms.map((r) => r.m2) : []; let ok = 0; for (const v of want) { const i = left.findIndex((g) => Math.abs(g - v) <= Math.max(0.8, v * 0.12)); if (i >= 0) { ok += v; left.splice(i, 1); } } return ok / want.reduce((a, b) => a + b); };

for (const [name, p] of Object.entries(photos)) {
  const corners = p.corners.map(([x, y]) => [x + off(), y + off()]); // drawn for every photo, so that each one keeps its offsets
  if (p.kind === "curl") continue; // curled paper is the known limit
  test(`careless corners: ${name}`, () => {
    const photo = jpeg.decode(readFileSync(at(`photos/${name}.jpg`)), { useTArray: true }), plan = plans[p.plan];
    const flat = toFlat(clearEdge(flatten(photo, squareCorners(photo, corners).corners)), plan.size);
    assert.ok(share(plan.rooms, flat) >= 0.75, flat?.rooms.map((r) => r.m2).join(" "));
  });
}

test("a picture without walls keeps the corners it was given", () => {
  const blank = { data: new Uint8ClampedArray(400 * 300 * 4).fill(240), width: 400, height: 300 }, corners = [[20, 20], [380, 25], [375, 280], [25, 275]];
  assert.deepEqual(squareCorners(blank, corners), { corners, moved: 0 });
});
