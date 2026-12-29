// A tall slab added by its address: which outline stands for it, which neighbour sinks before it, and where it is in the
// picture. The slab is invented, with the sizes of a usual one: 70 m long, 11 floors, one stairwell part 2 floors higher.
import test from "node:test";
import assert from "node:assert/strict";
import { eyeOf, goalClear, screenAt, screenOf, shot } from "../camera.js";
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

// changed by the plan of 2026-12-25, parts N and S (D-021): the sun is for the floor that is asked, not for the middle one
test("the sun of such a slab is worked out for the slab: its floors, not those of the raised part", () => {
  assert.deepEqual([10, 11].map((floor) => sunHours(slabWith(13).ground, floor).floor), [10, null]);
});

test("a flat above the slab's own floors lets the whole house glow, one below has its storey", () => {
  const house = (floor) => houseFrom({ ...slabWith(13).ground, id: "s", floor });
  // changed by the plan of 2026-12-25, parts N and S (D-021): a house is 3.2 m plus 2.8 m for each floor
  assert.deepEqual([house(10).z, house(10).any], [28, undefined]);
  assert.equal(house(12).any, 34);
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

/* The frame */

/** Where the corners of a house are on the screen: [left, right, top, bottom] in pixels. */
function onScreen(house, screen) {
  const s = { lx: 0, lz: 0, ...shot("house", house, screen) }, { position, target, near, far } = eyeOf(s, house), x = [], y = [];
  const lens = new T.PerspectiveCamera(30, screen.width / screen.height, near, far);
  lens.position.set(...position); lens.lookAt(...target); lens.setViewOffset(screen.width, screen.height, s.offx, s.offy, screen.width, screen.height); lens.updateMatrixWorld();
  for (const [e, n] of house.outline) for (const up of [0, house.top]) { const v = new T.Vector3(e, up, -n).project(lens); x.push(((v.x + 1) / 2) * screen.width); y.push(((1 - v.y) / 2) * screen.height); }
  return [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)];
}
const L = [[0, 0], [60, 0], [60, 12], [12, 12], [12, 60], [0, 60]].map(([x, y]) => [AT[0] + x, AT[1] + y]);

// BH-003
test("the whole house stands below the switch and its name, and above the edge of the screen or the sheet", () => {
  const houses = { slab: slabWith(13).ground, l: { centre: AT, outline: L, floors: 6 }, tower: { centre: AT, outline: box(0, 0, 20, 20), floors: 25 }, small: { centre: AT, outline: box(0, 0, 12, 10), floors: 2 } };
  for (const [name, { features, at }] of Object.entries({ ...ANSWERS, ...HOUSES })) houses[name] = read(features, at).ground;
  // [width, height, sheet, left, top, bottom]: the panel ends at 430 of a wide screen, the switch at 66, on a phone at 58
  for (const [width, height, sheet, left, top, bottom] of [[1324, 758, 0, 450, 116, 738], [1180, 820, 0, 450, 116, 800], [390, 844, 456, 0, 108, 368], [390, 667, 360, 0, 108, 287]])
    for (const [name, ground] of Object.entries(houses)) for (const floor of [null, 0, ground.floors - 1]) {
      const got = onScreen(houseFrom({ ...ground, id: name, floor }), screenOf({ width, height, sheet })).map(Math.round);
      assert.ok(got[0] >= left && got[1] <= width && got[2] >= top && got[3] <= bottom, `${name}, floor ${floor}, ${width} x ${height}: ${got}`);
    }
});

// BH-003
test("on a very low screen the controls do not take the room of the house", () => {
  const house = houseFrom({ ...slabWith(13).ground, id: "s" }), [, , top, bottom] = onScreen(house, screenOf({ width: 360, height: 390, sheet: 210 }));
  assert.ok(top >= 0 && bottom <= 180 && bottom - top > 55, `${top} to ${bottom}`);
});

// Order of 27 December, part 7: "Wider than high: sheet left, picture right. Higher than wide: picture on top, sheet below."
// BH-003
test("on a screen wider than high the house stands at the right, on a taller one above the sheet, however broad", () => {
  const house = houseFrom({ ...slabWith(13).ground, id: "s" });
  for (const [width, height] of [[844, 390], [640, 400]]) {
    const [left, right, top, bottom] = onScreen(house, screenOf({ width, height })), what = `${width} x ${height}: ${[left, right, top, bottom].map(Math.round)}`;
    assert.ok((left + right) / 2 > width * 0.58 && right <= width, what);
    assert.ok(top >= 0 && bottom <= height && bottom - top > 55, what);
  }
  const [left, right, top, bottom] = onScreen(house, screenOf({ width: 1024, height: 1366, sheet: 700 })), what = `1024 x 1366: ${[left, right, top, bottom].map(Math.round)}`;
  assert.ok(Math.abs((left + right) / 2 - 512) < 150, what);
  assert.ok(top >= 0 && bottom <= 666, what);
});

/* A narrow panel at the left: on a screen 844 or 640 px wide it ends before the 430 and 470 px of the old, fixed one */

const NARROW = [[844, 390], [640, 400]];

test("on a narrow screen the missing floors and the room for their names start right after the panel", () => {
  const house = houseFrom({ ...slabWith(13).ground, id: "s" }), stack = house.top + 8.4;
  for (const [width, height] of NARROW) {
    const screen = screenOf({ width, height }), held = { lx: 0, lz: 0, ...shot("stack", house, screen, { stack }) };
    const left = Math.min(...house.outline.flatMap(([e, n]) => [0, stack].map((up) => screenAt(held, house, screen, [e, n, up])[0])));
    // 190: what the name left of the floors takes (NAME in ../camera.js)
    assert.ok(Math.abs(left - (screen.taken + 190)) < 1, `${width} x ${height}: the house starts at ${Math.round(left)}, the panel takes ${screen.taken}`);
  }
});

test("on a narrow screen a trip brings a stop behind the panel to just right of it, no further", () => {
  const house = houseFrom({ ...slabWith(13).ground, id: "s" });
  for (const [width, height] of NARROW) {
    const screen = screenOf({ width, height }), pose = { lx: 0, lz: 0, ...shot("work", house, screen) };
    const at = (framed, m) => screenAt(framed, house, screen, [m.x, m.y, m.z]);
    // a listed stop on the ground, 100 px left of the panel's end as the camera stands
    const places = [];
    for (let x = -400; x <= 400; x += 10) for (let y = -400; y <= 400; y += 10) places.push({ x, y, z: 0, small: "100 m" });
    const off = (m) => Math.hypot(at(pose, m)[0] - (screen.end - 100), at(pose, m)[1] - height / 2);
    const stop = places.reduce((best, m) => (off(m) < off(best) ? m : best));
    assert.ok(at(pose, stop)[0] < screen.end, "premise: the panel covers it");
    const goal = { x: house.at[0], y: house.at[1], z: house.top, edge: true, small: "" };
    const framed = goalClear(pose, house, screen, [goal, stop]);
    const left = at(framed, stop)[0] - 14; // the pin's head, and 20 px beside the panel (GOAL in ../camera.js)
    assert.ok(Math.abs(left - (screen.end + 20)) < 1, `${width} x ${height}: the pin starts at ${Math.round(left)}, the panel ends at ${screen.end}`);
  }
});
