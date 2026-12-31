// Quân's order of 28 December 2026, part A: two bugs seen when the picture goes between the flat and its building.
// The fake stage (stage.mjs). The same promises with pictures of the real page: ../../../flows/scene_bugs_cases_test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { T, createCity, createRooms, houseIn, openWorld, partsIn } from "./stage.mjs";
import { HOMES, houseFrom } from "../houses.js";
import { skyAt } from "../sky.js";
import { KREUZBERG_FLAT } from "../sample_flat.js";
import { MARZAHN_FLAT } from "../../marzahn_flat.js";
import plans from "../../../../../prototype/plans.json" with { type: "json" };

const square = (x, y, r) => [[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]];
const ADDED = houseFrom({ id: "added-1", centre: [0, 0], outline: square(0, 0, 10), floors: 5, floor: 3, street: [0, -1], around: [{ outline: square(40, 0, 6), floors: 4 }] });
const state = (flat, day = 1) => ({ day, flat, clear: 0, wave: 900, glass: 1, haze: 0, dist: 100, lift: 1 });
const MID = [0.03, 0.3, 0.5, 0.8];

function built(house) {
  const scene = new T.Scene(), city = createCity(scene), h = city.begin(house);
  for (const step of city.steps(h)) step();
  const [ground, pad] = city.common;
  return { city, h, ground, pad, set: (flat, day) => city.update(state(flat, day), h, skyAt(day)) };
}

for (const [name, house] of [["Marzahn", HOMES.marzahn], ["Kreuzberg", HOMES.kreuzberg], ["an added address", ADDED]]) {
  // BH-085
  test(name + ": the floor around the flat never hides the storeys below it, at any moment of the flight, by day and by night", () => {
    const { city, pad, set } = built(house);
    for (const day of [1, 0]) for (const flat of [...MID, 1, 0.5, 0.3]) {
      set(flat, day);
      assert.equal(pad.visible, true, "the floor is there");
      assert.equal(pad.material.depthWrite, false, "at " + flat + ", day " + day + ": it writes depth, so what is under it is not drawn");
    }
    city.dispose();
  });

  test(name + ": as today, the calm floor comes under the flat, and the ground and the houses keep their shadows", () => {
    const { city, h, ground, pad, set } = built(house);
    for (const day of [1, 0]) for (const flat of [0, ...MID, 1]) {
      set(flat, day);
      assert.equal(pad.visible, flat > 0.02);
      assert.ok(Math.abs(pad.material.opacity - flat * flat) < 1e-9);
      assert.deepEqual(pad.position.toArray(), [h.spot.position.x, h.spot.position.y - 0.17, h.spot.position.z]);
      assert.deepEqual([pad.material.transparent, pad.receiveShadow, ground.material.depthWrite, ground.receiveShadow], [true, true, true, true]);
      assert.deepEqual([h.around.castShadow, h.around.receiveShadow, h.solid.castShadow], [true, true, true], "the neighbours and the building");
    }
    city.dispose();
  });
}

/** The parts of a flat that stands in a house: what may cast (walls, sills, furniture), and what never does. */
function parts(flat) {
  const solid = [...flat.walls.children, ...flat.furniture.children].filter((o) => !o.material.transparent);
  const all = [];
  flat.g.traverse((o) => { if (o.isMesh) all.push(o); });
  return { solid, never: all.filter((o) => !solid.includes(o)) }; // panes, floors, openings
}
const FLATS = [["Marzahn", HOMES.marzahn, MARZAHN_FLAT, MARZAHN_FLAT.things], ["Kreuzberg", HOMES.kreuzberg, plans.kreuz, KREUZBERG_FLAT.things], ["an added address", ADDED, plans.kreuz, KREUZBERG_FLAT.things]];

for (const [name, house, plan, things] of FLATS) {
  const open = () => { const rooms = createRooms(), h = { house, g: new T.Group(), spot: new T.Group(), flat: null, layer: null, sign: null }; rooms.put(h, plan, "bottom", things); return { rooms, h, ...parts(h.flat) }; };

  // BH-085
  test(name + ": walls and furniture throw no shadow until the picture is more than 0.6 of the way into the flat", () => {
    const { rooms, h, solid } = open();
    assert.ok(solid.reduce((n, o) => n + partsIn(o).length, 0) > 4 && h.flat.furniture.children.length, "walls and furniture");
    for (const day of [1, 0]) for (const flat of [0, 0.3, 0.5, 0.6, 1, 0.5, 0.3, 0]) { // in, and out again
      rooms.update(state(flat, day), h);
      assert.equal(solid.filter((o) => o.castShadow).length, flat > 0.6 ? solid.length : 0, "at " + flat + ", day " + day);
    }
  });

  test(name + ": as today, inside the flat the shadows stay, and panes and floor slabs throw none", () => {
    const { rooms, h, solid, never } = open();
    for (const day of [1, 0]) for (const flat of [0.3, 0.61, 0.8, 1]) {
      rooms.update(state(flat, day), h);
      if (flat > 0.6) assert.ok(solid.every((o) => o.castShadow), "at " + flat + ", day " + day);
      assert.ok(never.length && never.every((o) => !o.castShadow), "panes and floors");
      assert.ok([...solid, ...never].every((o) => o.receiveShadow), "everything takes a shadow");
    }
    rooms.put(h, plan, "bottom", things); rooms.update(state(1), h); // a new reading while inside
    assert.ok(parts(h.flat).solid.every((o) => o.castShadow), "a plan that arrives inside the flat");
  });
}

// The shadow map is drawn only when something moved (index.js): the old shadow must not stay on the neighbour's wall.
// BH-085
for (const night of [false, true]) test("on the way into the flat and back, the shadow map is drawn again in the picture where the walls start or stop casting, " + (night ? "by night" : "by day"), async () => {
  const { page, world } = await openWorld([{ id: "kreuzberg", name: "K" }]);
  world.setFlat("kreuzberg", { ...plans.kreuz, things: KREUZBERG_FLAT.things });
  const landed = world.flyTo("kreuzberg"); await page.play(9000); assert.equal(await landed, true);
  world.setNight(night); await page.play(2500);
  const seen = () => {
    const pad = page.scene.children.find((o) => o.isMesh && o.geometry.parameters?.radius === 900);
    const { solid } = parts(flatOf(houseIn(page.scene).flat));
    return { flat: pad.visible ? Math.sqrt(pad.material.opacity) : 0, casting: solid.filter((o) => o.castShadow).length, of: solid.length, drawn: page.last.shadows };
  };
  for (const [view, from, to] of [["flat", 0, 1], ["house", 1, 0]]) {
    let last = seen(), switches = 0, between = 0;
    assert.ok(Math.abs(last.flat - from) < 0.03, "starts " + from);
    world.look(view);
    for (let i = 0; i < 80; i++) {
      await page.frame(50);
      const now = seen();
      if (now.flat > 0.05 && now.flat < 0.6) between++;
      assert.equal(now.casting, now.flat > 0.6 ? now.of : 0, "to the " + view + ", at " + now.flat.toFixed(2));
      if (now.casting !== last.casting) { switches++; assert.equal(now.drawn, true, "the old shadow would stay, at " + now.flat.toFixed(2)); }
      last = now;
    }
    assert.ok(between > 1 && Math.abs(last.flat - to) < 0.03, "a flight was seen, and it arrived");
    assert.equal(switches, 1, "once on the way to the " + view);
  }
  world.dispose();
});
/** The stage gives the group of the flat: its first two groups are the walls and the furniture, as rooms.put() adds them. */
function flatOf(g) { const [walls, furniture] = g.children.filter((o) => o.isGroup); return { g, walls, furniture }; }
