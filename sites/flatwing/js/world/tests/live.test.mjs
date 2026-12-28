// A house at any address on the stage: the same flight and picture as a sample, inside a budget, and its memory comes back.
import test from "node:test";
import assert from "node:assert/strict";
import { edges, houseIn, openPage, openWorld } from "./stage.mjs";
import { INSTANCE_BYTES, MOST_BYTES, MOST_CALLS, MOST_TRIANGLES, REACH_LESS, REACH_STEP, UNLIT, UNLIT_LESS, costOf, isOver, savings } from "../budget.js";
import { TIMES, eyeOf, screenOf, shot } from "../camera.js";
import { houseFrom, neighbours, onFloor } from "../houses.js";
import { windowsOf } from "../fronts.js";
import { sift } from "../near.js";
import { ANSWERS, within } from "./answers.mjs";
import { near, sameNumbers } from "./helpers.mjs";

const LIMIT = { timeout: 60_000 };
const SAMPLE = [{ id: "kreuzberg", name: "Kreuzberg" }];
const groundOf = (name) => { const found = {}; for (const step of sift(ANSWERS[name].features, ANSWERS[name].at, found)) step(); return found.ground; };
const GROUND = Object.fromEntries(Object.keys(ANSWERS).map((name) => [name, groundOf(name)]));
const live = (name, id = `added-${name}`, more) => ({ id, name: ANSWERS[name].address, house: houseFrom({ ...GROUND[name], id, later: true, ...more }) });
/** What the last picture cost the graphics card. */
function measured(page) {
  const { around, windows } = houseIn(page.scene), { calls, triangles } = page.last.renderer.info.render;
  const lists = (m) => (m.isInstancedMesh ? [m.instanceMatrix, m.instanceColor, ...["aD", "aB", "aH", "aY"].map((n) => m.geometry.attributes[n])] : [m.geometry.index, ...Object.values(m.geometry.attributes)]);
  const shapes = around.isInstancedMesh ? {} : { vertices: around.geometry.attributes.position.count, faces: around.geometry.index.count / 3 };
  return { boxes: around.isInstancedMesh ? around.count : around.userData.houses, windows: windows.count, ...shapes, calls, triangles, bytes: [around, windows].flatMap(lists).reduce((sum, a) => sum + a.array.byteLength, 0) };
}
async function visit(all, flat, ms = TIMES.arriveThere + 1500) { const landed = all.world.flyTo(flat); await all.page.play(ms); assert.equal(await within(landed), true, flat.id); return measured(all.page); }

// BH-002, BH-003
test("a real address: the first flight of a sample, to its street side, and inside the budget", LIMIT, async (t) => {
  for (const name of Object.keys(ANSWERS)) await t.test(name, async (t) => {
    const all = await openWorld(SAMPLE), { page, world, heard } = all, flat = live(name), before = page.now;
    let landed = null; world.flyTo(flat).then((yes) => { landed = yes; });
    await page.until(() => landed !== null, 400);
    assert.equal(landed, true); // changed by the order of 27 December 2026, D-040: the flight is shorter than the build of the house it goes to, which it waits for
    assert.ok(page.now - before < Math.max(TIMES.arriveThere, 1500) + 500, "the flight does not wait for the houses further out");
    await page.play(200);
    const s = shot("house", flat.house, screenOf({ width: 390, height: 844 }));
    sameNumbers(page.lens.position.toArray(), eyeOf(s, flat.house).position, "camera", 1e-3);
    assert.equal(heard.sky.at(-1).night, false, "the night ends in this flight"); assert.equal(heard.labels[0].title, flat.name);
    const got = measured(page); t.diagnostic(JSON.stringify(got));
    assert.ok(got.triangles <= MOST_TRIANGLES, `${got.triangles} triangles`); assert.ok(got.calls <= MOST_CALLS, `${got.calls} calls`); assert.ok(got.bytes <= MOST_BYTES, `${got.bytes} bytes`);
    assert.equal(got.boxes, neighbours(houseFrom({ ...GROUND[name], id: "x" })).length, "nothing had to be given up here");
    const parts = { vertices: got.vertices, triangles: got.faces, windows: got.windows, corners: flat.house.outline.length };
    assert.equal(costOf(parts).bytes, got.bytes); assert.ok(costOf(parts).triangles >= got.triangles, "the budget counts no less than the graphics card");
    world.look("city"); await page.play(TIMES.look + 100);
    sameNumbers(page.lens.position.toArray(), eyeOf(shot("city", flat.house, screenOf({ width: 390, height: 844 })), flat.house).position, "city", 1e-3);
    world.dispose();
  });
});

test("the budget as it was proposed", () => {
  assert.deepEqual([MOST_TRIANGLES, MOST_CALLS, MOST_BYTES, INSTANCE_BYTES, UNLIT, UNLIT_LESS, REACH_LESS], [65_000, 12, 3_000_000, 92, 210, 150, 200]);
  assert.equal(isOver({ boxes: 100, windows: 1000, corners: 8 }), false);
  assert.equal(isOver({ boxes: 100, windows: 32_000, corners: 8 }), true, "triangles");
  assert.equal(isOver({ boxes: 4000, windows: 8000, corners: 8 }), false);
  const steps = [...savings()];
  assert.deepEqual(steps.slice(0, 3), [{ unlit: 150, reach: Infinity }, { unlit: 150, reach: 200 }, { unlit: 150, reach: 200 - REACH_STEP }]);
  assert.ok(steps.at(-1).reach > 0 && steps.length < 12, "it ends");
});

/** Rings of invented towers, `every` metres apart, up to 300 m away. */
const towers = (every, floors) => {
  const around = [], at = [390000, 5820000];
  for (let x = -300; x <= 300; x += every) for (let y = -300; y <= 300; y += every) if (Math.hypot(x, y) > 25 && Math.hypot(x, y) < 300) around.push({ floors, outline: [[-8, -8], [8, -8], [8, 8], [-8, 8]].map(([e, n]) => [at[0] + x + e, at[1] + y + n]) });
  return { id: `towers-${every}-${floors}`, name: "Towers", house: houseFrom({ id: `towers-${every}-${floors}`, centre: at, floors: 5, outline: [[-10, -6], [10, -6], [10, 6], [-10, 6]].map(([e, n]) => [at[0] + e, at[1] + n]), around, later: true }) };
};

test("an address over the budget: first the unlit windows from 150 m, then the houses beyond 200 m, then nearer ones", LIMIT, async () => {
  const seen = [];
  for (const flat of [towers(30, 11), towers(30, 15), towers(24, 30)]) {
    const all = await openWorld(SAMPLE), got = await visit(all, flat);
    const boxes = neighbours(flat.house), count = (unlit, reach) => { const left = boxes.filter((b) => b.dist <= reach); return [left.length, left.reduce((sum, b) => sum + windowsOf(b, unlit).length, 0)]; };
    assert.ok(isOver({ boxes: boxes.length, windows: count(UNLIT, Infinity)[1], corners: 4 }), "premise: too much as it is");
    const steps = [...savings()], used = steps.findIndex(({ unlit, reach }) => String(count(unlit, reach)) === String([got.boxes, got.windows]));
    assert.ok(used >= 0, JSON.stringify(got)); seen.push(used);
    for (const { unlit, reach } of steps.slice(0, used)) { const [b, w] = count(unlit, reach); assert.ok(isOver({ boxes: b, windows: w, corners: 4 }), "no more is given up than needed"); }
    assert.ok(got.triangles <= MOST_TRIANGLES && got.bytes <= MOST_BYTES && got.calls <= MOST_CALLS, JSON.stringify(got));
    all.world.dispose();
  }
  assert.equal(seen[0], 0, "the windows are enough"); assert.equal(seen[1], 1, "200 m are enough"); assert.ok(seen[2] > 1, "even 200 m are too much");
});

// BH-001
test("a live neighbourhood is built inside the budget of a frame", LIMIT, async () => {
  const page = openPage(), all = await openWorld(SAMPLE, { page }); await page.play(3000);
  page.cost = 1; // every look at the clock takes 1 ms, so a frame that does too much is long
  const landed = all.world.flyTo(live("kreuzberg")), spent = [];
  for (let i = 0; i < 700; i++) { const before = page.now; await page.frame(20); spent.push(page.now - before - 20); }
  assert.equal(await within(landed), true); assert.equal(Math.max(...spent), 5, "4 steps of 1 ms and the first look at the clock");
});

test("four added addresses: the first gives its buffers back, and is built again for a visitor who returns", LIMIT, async () => {
  const all = await openWorld(SAMPLE), { page, world } = all; await page.play(3000);
  const buffers = () => page.card.alive.Buffer.size, houses = () => page.scene.children.filter((o) => o.isGroup).length, held = [];
  for (const id of ["one", "two", "three", "four", "five"]) { await visit(all, live("spandau", id)); held.push([houses(), buffers()]); }
  assert.deepEqual(held.map(([n]) => n), [2, 3, 4, 4, 4], "the sample and the last three");
  assert.ok(held[2][1] > held[1][1], "premise: a house has buffers");
  assert.ok(held[3][1] <= held[2][1] && held[4][1] <= held[2][1], `buffers ${held.map(([, n]) => n)}`);
  await visit(all, live("spandau", "one")); assert.equal(houses(), 4); assert.equal(measured(page).boxes, 342, "with all its neighbours");
  await visit(all, "kreuzberg"); assert.equal(houses(), 4, "the sample was never taken away");
  world.dispose(); await page.frame(); assert.ok(buffers() <= 2);
});

test("a house that is given back waits until three.js has made its shaders", LIMIT, async () => {
  const all = await openWorld(SAMPLE), { page, world } = all; await page.play(3000);
  for (const id of ["one", "two", "three"]) await visit(all, live("spandau", id));
  page.card.compiled = false; const houses = () => page.scene.children.filter((o) => o.isGroup).length;
  await visit(all, live("spandau", "four")); const during = houses();
  page.card.compiled = true; await page.play(500);
  assert.deepEqual([during >= 4, houses()], [true, 4]); world.dispose();
});

// changed by the plan of 2026-12-25, parts N and S (D-021): a house is 3.2 m plus 2.8 m for each floor
test("the visitor corrects the floor: the house stands, and the storey that glows moves", LIMIT, async () => {
  const all = await openWorld(SAMPLE), { page, world } = all, flat = live("mitte", "added-1", { floor: 3 });
  await visit(all, flat); const { around, band } = houseIn(page.scene); near(edges(band).y[0], 8.4, "the third floor", 1e-6);
  const landed = world.flyTo({ ...flat, house: onFloor(flat.house, 10) }); await page.play(TIMES.settle + 100); assert.equal(await within(landed), true);
  const now = houseIn(page.scene); assert.equal(now.around, around, "nothing else is built again"); near(edges(now.band).y[0], 28, "the tenth", 1e-6); near(now.spot.position.y, 28, "and the flat with it");
  world.flyTo({ ...flat, house: onFloor(flat.house, null) }); await page.play(100); near(edges(houseIn(page.scene).band).y[1], 73.3, "the whole house", 1e-5);
  world.flyTo({ id: "added-2", name: "Next", house: live("spandau", "added-2", { floor: 0 }).house }); world.flyTo({ id: "added-2", house: live("spandau", "added-2", { floor: null }).house });
  await page.play(TIMES.between + 1000); near(edges(houseIn(page.scene).band).y[0], 0.1, "a correction while it is built counts too", 1e-6); world.dispose();
});
