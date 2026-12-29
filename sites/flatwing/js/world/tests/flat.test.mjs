// The flat in its house, and the floor that is not there.
import test from "node:test";
import assert from "node:assert/strict";
import { T, createRooms, edges, hex, partsIn } from "./stage.mjs";
import { HOMES, flatTurn } from "../houses.js";
import { KREUZBERG_FLAT } from "../sample_flat.js";
import plans from "../../../../../prototype/plans.json" with { type: "json" };
import { CITY, near, sameNumbers } from "./helpers.mjs";

const plan = plans.kreuz, { things } = KREUZBERG_FLAT;
const houseOf = (id = "kreuzberg") => ({ house: HOMES[id], g: new T.Group(), spot: new T.Group(), flat: null, layer: null, sign: null });
const open = (side = "bottom", what = things) => { const rooms = createRooms(), h = houseOf(); rooms.put(h, plan, side, what); return { rooms, h, ...h.flat }; };
/** Measured on the drawing, not in the city: the house is turned, the drawing is not. */
function onPlan(o, measure) { let spot = o; while (spot.parent) spot = spot.parent; const turn = spot.rotation.y; spot.rotation.y = 0; const got = measure(o); spot.rotation.y = turn; return got; }
/** Takes the box that lies here out of the list: the walls, floors and furniture share meshes, so no order is promised. */
function lies(list, [x0, z0, x1, z1], y0, y1, what) {
  const want = [x0, x1, z0, z1, y0, y1], i = list.findIndex((p) => [...p.x, ...p.z, ...p.y].every((n, k) => Math.abs(n - want[k]) < 1e-5));
  assert.ok(i >= 0, what + ": nothing lies at " + want.join(" "));
  return list.splice(i, 1)[0];
}
/** One InstancedMesh for each material of a group (order of 28 December 2026, part B). */
function merged(group, what) {
  assert.ok(group.children.every((o) => o.isInstancedMesh), what + ": every part is an instance of a shared mesh");
  assert.equal(new Set(group.children.map((o) => o.material)).size, group.children.length, what + ": one mesh per material");
}
const inside = { day: 1, glass: 1, flat: 1, lift: 1 };

// BH-006, BH-091
test("the walls of the plan stand 1.5 m high, a window is a low wall with a pane on it, a door is open", () => {
  // Walls throw a shadow only deep on the way into the flat (order of 28 December, BH-085): looked at outside and inside.
  const { rooms, h, walls } = open(), windows = plan.open.filter((o) => o.kind === "window"), solid = plan.walls.filter((r) => r[2] - r[0] > 0.03 && r[3] - r[1] > 0.03);
  merged(walls, "walls");
  rooms.update({ ...inside, flat: 0 }, h); assert.ok(partsIn(walls).every((o) => !o.castShadow), "outside the flat no wall throws a shadow");
  rooms.update(inside, h);
  onPlan(walls, () => {
    const parts = partsIn(walls);
    assert.equal(parts.length, solid.length + 2 * windows.length);
    for (const r of solid) { const o = lies(parts, r, 0, 1.5, "wall"); assert.deepEqual([o.color, o.castShadow, o.receiveShadow], ["#ffffff", true, true]); }
    for (const { r, axis } of windows) {
      const x = (r[0] + r[2]) / 2, z = (r[1] + r[3]) / 2;
      lies(parts, r, 0, 0.72, "under the window");
      const pane = lies(parts, axis ? [x - 0.05, r[1], x + 0.05, r[3]] : [r[0], z - 0.05, r[2], z + 0.05], 0.72, 1.44, "a thin pane as wide as the window");
      assert.deepEqual([pane.color, pane.opacity, pane.castShadow], ["#a9d3f2", 0.55, false]);
    }
  });
});

const colours = ({ g }) => onPlan(g, () => { const parts = partsIn(g); return plan.rooms.map((room) => { const mine = room.floor.map((r) => lies(parts, r, -0.16, 0, room.name).color); assert.equal(new Set(mine).size, 1); return mine[0]; }); });
const wanted = (street, yard) => plan.rooms.map(({ sides }) => (sides.includes(street) ? "#ffc79c" : sides.includes(yard) ? "#b5dfcb" : "#eae7e0"));
// BH-008
test("rooms to the street are orange, rooms to the yard green, and another street turns the flat and colours them again", () => {
  const { rooms, h } = open("bottom");
  assert.deepEqual(colours(h.flat), wanted("bottom", "top")); near(h.spot.rotation.y, flatTurn(HOMES.kreuzberg, "bottom"), "turn");
  for (const [street, yard] of [["left", "right"], ["top", "bottom"], ["right", "left"]]) {
    const floor = h.flat.floors[0].mesh.instanceColor, sent = floor.version;
    rooms.turn(h, street); assert.ok(floor.version > sent, street + ": the new colours go to the graphics card");
    assert.deepEqual(colours(h.flat), wanted(street, yard), street); near(h.spot.rotation.y, flatTurn(HOMES.kreuzberg, street), street);
  }
  const empty = houseOf(); rooms.turn(empty, "top"); near(empty.spot.rotation.y, flatTurn(HOMES.kreuzberg, "top"), "without a flat only the house's middle turns");
});

// BH-091
test("the furniture stands where the prototype puts it: beds, wood, cushions on the bed", () => {
  const { furniture } = open(), COLOUR = { w: "#b99b72", l: "#fbfaf6", p: "#fbfaf6", s: "#d8c9ab" };
  merged(furniture, "furniture");
  onPlan(furniture, () => {
    const parts = partsIn(furniture);
    assert.equal(parts.length, things.length);
    for (const [kind, x, y, w, d, high, from = 0] of things) assert.equal(lies(parts, [x, y, x + w, y + d], from, from + high, kind).color, COLOUR[kind]);
  });
  const odd = open("bottom", [["?", 0, 0, 1, 1]]).furniture;
  onPlan(odd, () => assert.equal(lies(partsIn(odd), [0, 0, 1, 1], 0, 0.5, "a thing nobody knows").color, COLOUR.s));
  assert.equal(partsIn(open("bottom", undefined).furniture).length, things.length);
});

test("the walls rise first, then the furniture", () => {
  const { rooms, h } = open(), { walls, furniture } = h.flat, at = (lift) => { rooms.update({ ...inside, lift }, h); return [walls.scale.y, furniture.scale.y, furniture.visible]; };
  assert.deepEqual(at(0), [0.001, 0.001, false]); assert.deepEqual(at(0.375), [0.375, 0.001, false]); assert.deepEqual(at(1), [1, 1, true]);
  const [, half] = at(0.6875); near(half, 0.5, "half way");
});

test("the flat is seen when the house is glass or lit from inside, not when the cost takes its place", () => {
  const { rooms, h, g, floors } = open(), see = (s, stack = false) => { h.layer = stack ? { stack } : null; rooms.update({ ...inside, ...s }, h); return g.visible; };
  assert.deepEqual([see({}), see({ glass: 0 }), see({ glass: 0, day: 0 }), see({}, true)], [true, false, true, false]);
  see({ day: 0 }); near(floors[0].mesh.material.emissiveIntensity, 0.38, "the floors glow at night"); see({ day: 1 }); assert.equal(floors[0].mesh.material.emissiveIntensity, 0);
});

test("a new plan takes the place of the old one, and none leaves the house empty", () => {
  const { rooms, h, g } = open();
  rooms.put(h, { walls: [], rooms: [{ floor: [[0, 0, 2, 3]] }] }, "bottom");
  assert.deepEqual([h.spot.children.includes(g), h.spot.children.length, partsIn(h.flat.g).length], [false, 1, 1], "one floor, no walls, no things");
  rooms.remove(h); assert.deepEqual([h.spot.children.length, h.flat], [0, null]);
});

// BH-034, BH-042, reference 17_does_it_fit
test("the floor the city does not know floats above the real house: grey, red when it is more than a question, gone without a reason", () => {
  const rooms = createRooms(), h = houseOf("karlshorst"), roofs = CITY.houses.karlshorst.roofs, facts = { listed: 5, register: 3 };
  for (const colour of [undefined, "amber", "red"]) {
    rooms.sign(h, { ...facts, colour });
    // changed by the order of 27 December 2026, F3: a floor for each missing level (3, 4 and 5), not one block
    const parts = []; h.g.traverse((o) => { if (o.isMesh || o.isLineSegments) parts.push(o); });
    const faces = parts.filter((o) => o.isMesh), lines = parts.filter((o) => o.isLineSegments);
    assert.deepEqual([h.g.children.length, faces.length, lines.length], [1, 3 * roofs.length, 3 * roofs.length], "one sign, three floors, each on every part of the house");
    for (const [i, roof] of roofs.entries()) {
      const x = roof.map((p) => p[0]), y = roof.map((p) => p[1]), across = [Math.min(...x), Math.max(...x), -Math.max(...y), -Math.min(...y)];
      const here = faces.filter((o) => { const e = edges(o); return [...e.x, ...e.z].every((v, k) => Math.abs(v - across[k]) < 1e-5); }).map((o) => edges(o).y).sort((a, b) => a[0] - b[0]);
      assert.equal(here.length, 3, `three floors on part ${i}`);
      here.forEach(([low], k) => near(low, 17.6 + 2.8 * k, "floor", 0.05));
    }
    for (const o of faces) assert.deepEqual([o.material.depthWrite, o.material.fog], [false, false]);
    const reds = colour === "red" ? ["#e2562b", "#b8371a"] : ["#d9dde5", "#4a5266"];
    for (const o of parts) assert.ok(reds.includes(hex(o.material.color)), `${colour}: ${hex(o.material.color)}`);
    assert.equal(h.sign.listed, 5);
  }
  const see = (s, stack) => { h.layer = stack ? { stack } : null; rooms.update({ ...inside, flat: 0, ...s }, h); return h.sign.g.visible; };
  const shades = () => { const all = []; h.sign.g.traverse((o) => { if (o.isMesh || o.isLineSegments) all.push(o.material.opacity); }); return all; };
  assert.equal(see({}), true); const whole = shades();
  see({ flat: 0.5 }); sameNumbers(shades(), whole.map((o) => o / 2), "it fades on the way into the flat");
  assert.deepEqual([see({ flat: 1 }), see({}, true)], [false, false]);
  let freed = 0; h.sign.g.traverse((o) => { if (o.isMesh) o.material.addEventListener("dispose", () => freed++); });
  for (const none of [null, { listed: 2, register: 3 }, { listed: 5 }]) { rooms.sign(h, facts); rooms.sign(h, none); assert.deepEqual([h.sign, h.g.children.length], [null, 0]); }
  assert.ok(freed >= 1, "the surfaces of the sign are given back");
});

test("dispose gives every surface back", () => {
  const { rooms, g } = open(), all = new Set(); let freed = 0;
  g.traverse((o) => { if (o.isMesh) all.add(o.material).add(o.geometry); });
  for (const o of all) o.addEventListener("dispose", () => freed++);
  rooms.dispose(); assert.equal(freed, all.size);
});
