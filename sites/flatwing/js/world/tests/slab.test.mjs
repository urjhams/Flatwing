// A tall slab added by its address: which outline stands for it, which neighbour sinks before it, and where it is in the
// picture. The slab is invented, with the sizes of a usual one: 70 m long, 11 floors, one stairwell part 2 floors higher.
import test from "node:test";
import assert from "node:assert/strict";
import { eyeOf, screenOf, shot } from "../camera.js";
import { houseFrom, neighbours, widen } from "../houses.js";
import { sift } from "../near.js";
import { sunHours } from "../../sun.js";
import { ANSWERS, HOUSES } from "./answers.mjs";
import { T, openPage, openWorld } from "./stage.mjs";

const LIMIT = { timeout: 20_000 };
const AT = [392000, 5820000];
const box = (x, y, w, d) => [[x - w / 2, y - d / 2], [x + w / 2, y - d / 2], [x + w / 2, y + d / 2], [x - w / 2, y + d / 2], [x - w / 2, y - d / 2]].map(([e, n]) => [AT[0] + e, AT[1] + n]);
const building = (outline, aog, bezgfk = "Wohnhaus") => ({ type: "Feature", geometry: { type: "Polygon", coordinates: [outline] }, properties: { aog, bezgfk } });
const read = (features, at = AT) => { const found = {}; for (const step of sift(features, at, found)) step(); return found; };

const SLAB = box(20, 5.7, 70, 11.5), RAISED = box(0, 5.7, 12, 11.5), BEFORE = box(20, -42.3, 70, 12);
const slabWith = (partFloors, floors = 11) => read([building(SLAB, floors), building(RAISED, partFloors, null), building(BEFORE, 11)]);

// BH-003
test("a slab with a slightly higher part stands as the slab", () => {
  const { floors, ground } = slabWith(13);
  assert.equal(floors, 13, "the listing check still counts the highest floor");
  assert.equal(ground.floors, 11);
  assert.equal(ground.outline, SLAB);
  assert.deepEqual(ground.around.map((b) => b.outline), [BEFORE], "the slab is not its own neighbour");
});

// BH-003
test("a part stands for its house from one and a half times the floors on, or when the house has no number", () => {
  assert.equal(slabWith(15, 10).ground.outline, RAISED);
  assert.equal(slabWith(14, 10).ground.outline, SLAB);
  const unknown = slabWith(13, null);
  assert.deepEqual([unknown.ground.outline, unknown.ground.floors], [RAISED, 13]);
});

test("the sun of such a slab is worked out for the slab: its middle floor, not that of the raised part", () => {
  assert.equal(sunHours(slabWith(13).ground).floor, 5);
});

test("a flat above the slab's own floors lets the whole house glow, one below has its storey", () => {
  const house = (floor) => houseFrom({ ...slabWith(13).ground, id: "s", floor });
  assert.deepEqual([house(10).z, house(10).any], [30, undefined]);
  assert.equal(house(12).any, 33);
});

/* The neighbour in front */

const WIDE = screenOf({ width: 1324, height: 758 }), PHONE = screenOf({ width: 390, height: 844, sheet: 456 });
const eyeAt = (house, screen) => eyeOf({ lx: 0, lz: 0, ...shot("house", house, screen) }, house).position;
const sinking = (house, screen) => neighbours(house, null, 0, eyeAt(house, screen)).map((b) => b.clear);
const inFront = (gap, floors, own = 13) => houseFrom({ id: "x", centre: AT, outline: box(0, 0, 70, 12), floors: own, around: [{ outline: box(0, -gap, 70, 12), floors }] });

// BH-008
test("a neighbour in front sinks only when it hides more than half of the lower half of the house", () => {
  for (const [name, screen] of Object.entries({ WIDE, PHONE })) {
    assert.deepEqual(sinking(inFront(48, 11), screen), [false], `${name}: 11 floors, 48 m in front of 13`);
    assert.deepEqual(sinking(inFront(20, 11), screen), [true], `${name}: 11 floors close before it`);
  }
  assert.deepEqual(sinking(houseFrom({ ...slabWith(13).ground, id: "s" }), WIDE), [false], "the slab and its twin");
});

// BH-008
test("around the saved addresses only the tower that hides a tower sinks", () => {
  const want = { kreuzberg: 0, mitte: 1, spandau: 0, strausberger: 0, karlmarx: 0, flatow: 0 };
  for (const [name, { features, at }] of Object.entries({ ...ANSWERS, ...HOUSES })) for (const screen of [WIDE, PHONE]) {
    const house = houseFrom({ ...read(features, at).ground, id: name });
    assert.equal(sinking(house, screen).filter(Boolean).length, want[name], name);
  }
});

const marksOf = (scene) => { const marks = []; scene.traverse((o) => { if (o.userData.houses) marks.push(Math.max(...o.geometry.attributes.aB.array)); }); return marks; };
// BH-008
test("the picture is built with the camera's own place: the block that hides nothing is not marked, near or further out", LIMIT, async () => {
  const built = async (gap) => {
    const house = inFront(gap, 11);
    widen(house, [{ outline: box(0, -90, 20, 12), floors: 4 }]);
    const { page, world } = await openWorld([{ id: "x", name: "X", house }], { page: openPage() });
    let marks = [];
    await page.until(() => (marks = marksOf(page.scene)).length === 2);
    world.dispose();
    return marks;
  };
  assert.deepEqual(await built(48), [0, 0]);
  assert.deepEqual(await built(20), [1, 0]);
});

test("a house that sinks shows no squashed rows of windows", LIMIT, async () => {
  const { page, world } = await openWorld([{ id: "x", name: "X", house: inFront(20, 11) }], { page: openPage() });
  const shader = { uniforms: {}, vertexShader: "#include <begin_vertex>", fragmentShader: "" };
  let panes; page.scene.traverse((o) => { if (o.isInstancedMesh && o.geometry.attributes.aY) panes ??= o; });
  panes.material.onBeforeCompile(shader); world.dispose();
  const left = 1 - Number(shader.vertexShader.match(/aB \* uClear \* (\.\d+)/)[1]), cut = Number(shader.vertexShader.match(/step\((\.\d+), gk\)/)[1]);
  assert.ok(cut > left + 0.005, `windows go below ${cut}, a sunk house stands at ${left}`);
});
