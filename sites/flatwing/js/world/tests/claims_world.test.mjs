// The 3D follows the camera of claim_stops.js (BH-192 and BH-193 hold that camera itself).
import assert from "node:assert/strict";
import test from "node:test";
import { openPage, openWorld } from "./stage.mjs";
import { HOMES } from "../houses.js";
import { createClaimStops } from "../claim_stops.js";
import { pinsOf } from "../pins.js";

const id = "kreuzberg", house = HOMES[id];
const size = { quote: "Wohnfläche: 60 m²", kind: "size", place: "flat" }, roof = { quote: "Dachterrasse", kind: "balcony", place: "roof" }, quiet = { quote: "ruhig", kind: "quiet", place: "yard side" };
const pinOf = (claim) => pinsOf(house, 2, [claim]).pins[0].at;

/** At the flat, with the claims handed in while the camera flies. */
async function reading(more = {}) {
  const all = await openWorld([{ id, name: "K" }], more), stops = createClaimStops(house, 2);
  await all.page.play(3000);
  const landed = all.world.flyTo(id);
  all.world.showClaims(id, stops); stops.add(size);
  return { ...all, stops, landed };
}
const eye = (page) => page.lens.position.toArray();
const claims = (heard) => heard.labels.filter((l) => l.kind === "claim");
/** The free middle of the picture, where the camera's target stands. */
const middle = ({ view }) => [view.fullWidth / 2 - view.offsetX, view.fullHeight / 2 - view.offsetY];

test("after the landing the camera goes on to the claim, without a jump, and its name stands there", async () => {
  const { page, world, heard, stops, landed } = await reading();
  await page.play(1000);
  assert.deepEqual(claims(heard), [], "no claim is shown in the flight");
  await page.until(() => claims(heard).length); assert.equal(await landed, true);
  let before = eye(page), most = 0;
  for (let t = 0; t < 2500; t += 50) { await page.frame(50); const now = eye(page); most = Math.max(most, Math.hypot(...now.map((v, i) => v - before[i]))); before = now; }
  assert.ok(most > 0.1 && most < 6, `the longest step of a frame: ${most} m`);
  const [label] = claims(heard), [x, y] = middle(page.lens);
  assert.deepEqual([label.title, label.small, label.at], [size.quote, "", Object.fromEntries(pinOf(size).map((v, i) => ["xyz"[i], v]))]);
  assert.ok(Math.abs(label.left - x) < 0.5 && Math.abs(label.top - y) < 0.5, `the claim is in the middle: ${label.left} ${label.top}, not ${x} ${y}`);
  assert.equal(world.busy, false, "the picture stands");
  stops.add({ ...size, result: "fits" }); await page.play(100);
  assert.equal(claims(heard)[0].small, "fits", "the result comes while the camera stands");
  world.dispose();
});

test("a tap on the picture or beside it stops the camera, and the names stay", async () => {
  for (const tap of [({ page }) => page.fire("pointerdown", { pointerId: 1, clientX: 9, clientY: 9 }), ({ world }) => world.faster()]) {
    const all = await reading(), { page, world, heard, stops } = all;
    await page.play(7000);
    stops.add(roof); stops.add(quiet); await page.play(600);
    assert.equal(world.busy, true, "premise: on its way");
    tap(all); await page.frame(50);
    const there = eye(page);
    await page.play(20000);
    assert.deepEqual(eye(page), there);
    assert.deepEqual(claims(heard).map((l) => l.title), [size.quote, roof.quote, quiet.quote]);
    world.dispose();
  }
});

test("null and a question end it: the camera is back where the view has it", async () => {
  const { page, world, heard } = await reading({ page: openPage({ width: 1280, height: 800 }) });
  world.showClaims(id, null); await page.play(7000); // it had not begun
  const home = eye(page);
  for (const end of [() => world.showClaims(id, null), () => { world.showLayer("night"); world.look("house"); }]) {
    const stops = createClaimStops(house, 2);
    world.showClaims(id, stops); stops.add(roof); await page.play(3000);
    assert.notDeepEqual(eye(page), home, "premise: at the claim");
    end(); await page.play(3000);
    eye(page).forEach((v, i) => assert.ok(Math.abs(v - home[i]) < 0.01, `${eye(page)} is not ${home}`));
    assert.deepEqual(claims(heard), []);
  }
  world.dispose();
});

test("with reduced motion the camera is at the claim at once", async () => {
  const { page, world, heard } = await reading({ page: openPage({ reduced: true }), calm: true });
  await page.until(() => claims(heard).length); await page.play(100);
  const [x, y] = middle(page.lens), [label] = claims(heard);
  assert.ok(Math.abs(label.left - x) < 0.5 && Math.abs(label.top - y) < 0.5);
  world.dispose();
});
