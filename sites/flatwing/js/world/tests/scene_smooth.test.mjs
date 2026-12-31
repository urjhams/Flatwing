// Quân's order of 28 December 2026, part B: a smooth switch. The two limits (draw calls a frame, no shadow drawing inside
// a flight) and what a slow machine gives up, on the fake stage (stage.mjs). On the real page, counted at the graphics
// card: ../../../flows/scene_smooth_cases_test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { T, createRooms, houseIn, openPage, openWorld, partsIn } from "./stage.mjs";
import { HOMES, houseFrom } from "../houses.js";
import { KREUZBERG_FLAT } from "../sample_flat.js";
import { MARZAHN_FLAT } from "../../marzahn_flat.js";
import plans from "../../../../../prototype/plans.json" with { type: "json" };

const MOST_A_FRAME = 40; // draw calls, the shadow pass included (the order's goal)
const square = (x, y, r) => [[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]];
const ADDED = houseFrom({ id: "added-1", centre: [0, 0], outline: square(0, 0, 10), floors: 5, floor: 3, street: [0, -1], around: [{ outline: square(40, 0, 6), floors: 4 }] });
const KREUZ = { ...plans.kreuz, things: KREUZBERG_FLAT.things };
const FLATS = [["Marzahn", "marzahn", undefined, MARZAHN_FLAT], ["Kreuzberg", "kreuzberg", undefined, KREUZ], ["an added address", "added-1", ADDED, KREUZ]];

/* ---------- the flat, merged ---------- */

function put(plan, things = plan.things) {
  const rooms = createRooms(), h = { house: HOMES.kreuzberg, g: new T.Group(), spot: new T.Group(), flat: null, layer: null, sign: null };
  rooms.put(h, plan, "bottom", things);
  return { rooms, h, ...h.flat };
}
const meshes = (o) => { const all = []; o.traverse((m) => { if (m.isMesh) all.push(m); }); return all; };
const looks = (list) => new Set(list.map((m) => [m.material.color.getHexString(), m.material.opacity].join())).size;
/** The same plan twice over, the second copy 30 m to the east. */
const twice = (plan) => {
  const far = ([x0, z0, x1, z1]) => [x0 + 30, z0, x1 + 30, z1];
  return { walls: [...plan.walls, ...plan.walls.map(far)], rooms: [...plan.rooms, ...plan.rooms.map((r) => ({ ...r, floor: r.floor.map(far) }))], open: [...plan.open, ...plan.open.map((o) => ({ ...o, r: far(o.r) }))] };
};
const moved = (things) => [...things, ...things.map(([kind, x, ...more]) => [kind, x + 30, ...more])];

for (const [name, , , plan] of FLATS.slice(0, 2)) {
  // BH-091
  test(name + ": walls and furniture are each one InstancedMesh per material, in two groups of their own", () => {
    const { walls, furniture } = put(plan);
    assert.notEqual(walls, furniture);
    for (const [what, group, most] of [["walls", walls, 2], ["furniture", furniture, 3]]) {
      assert.ok(group.children.every((o) => o.isInstancedMesh), what + ": every part is an instance of a shared mesh");
      assert.equal(new Set(group.children.map((o) => o.material)).size, group.children.length, what + ": one mesh per material");
      assert.ok(group.children.length >= 1 && group.children.length <= most, what + ": " + group.children.length + " meshes");
      assert.ok(partsIn(group).length > group.children.length, what + ": the parts share them");
    }
  });

  // BH-091
  test(name + ": floors and openings share meshes too, and twice as many parts cost no mesh more", () => {
    const one = put(plan), two = put(twice(plan), moved(plan.things));
    const rest = (f) => meshes(f.g).filter((m) => !meshes(f.walls).includes(m) && !meshes(f.furniture).includes(m));
    assert.ok(rest(one).length <= looks(rest(one)), "floors and openings: " + rest(one).length + " meshes for " + looks(rest(one)) + " looks");
    assert.equal(meshes(two.g).length, meshes(one.g).length);
    assert.equal(partsIn(two.g).length, 2 * partsIn(one.g).length, "and every part is still there");
  });

  test(name + ": as today, a finger on a piece or a wall still finds that one part", () => {
    const { g, walls, furniture } = put(plan);
    for (const group of [walls, furniture]) for (const part of partsIn(group)) {
      g.updateWorldMatrix(true, true);
      const from = new T.Vector3((part.x[0] + part.x[1]) / 2, 10, (part.z[0] + part.z[1]) / 2);
      const [hit] = new T.Raycaster(from, new T.Vector3(0, -1, 0)).intersectObject(group, true);
      assert.ok(hit, "something is hit");
      const found = partsIn(group).find((p) => p.mesh === hit.object && p.i === (hit.instanceId ?? 0));
      assert.ok(found && found.x[0] <= from.x && from.x <= found.x[1] && found.z[0] <= from.z && from.z <= found.z[1], "the part under the finger");
    }
  });
}

/* ---------- the world ---------- */

async function stand(id, house, plan, { night = false, calm = false, page = openPage({ reduced: calm }), more = [] } = {}) {
  const { world } = await openWorld([{ id, name: "K", ...(house && { house }) }, ...more], { page, calm });
  world.setFlat(id, plan);
  const landed = world.flyTo(id); await page.play(9000); assert.equal(await landed, true);
  if (night) world.setNight(true);
  await page.play(2500);
  return { page, world };
}
const sunOf = (scene) => scene.children.find((o) => o.isDirectionalLight);
function look(page) {
  const { scene, renderer, shadows } = page.last, pad = scene.children.find((o) => o.isMesh && o.geometry.parameters?.radius === 900), flat = houseIn(scene).flat;
  return {
    into: pad.visible ? Math.sqrt(pad.material.opacity) : 0, drawn: shadows, reach: sunOf(scene).shadow.camera.right,
    casting: flat ? partsIn(flat).filter((p) => p.castShadow).length : 0, ratio: renderer.getPixelRatio(),
    seen: page.last.visible.length,
  };
}
/** Frames for this long; every picture that was drawn, with the draw calls of its frame (the shadow pass included). */
async function watch(page, ms, step = 50) {
  const { info } = page.last.renderer, pictures = [];
  info.autoReset = false;
  for (let t = 0; t < ms; t += step) {
    const before = page.pictures.length;
    info.reset();
    await page.frame(step);
    if (page.pictures.length > before) pictures.push({ ...look(page), calls: info.render.calls });
  }
  info.autoReset = true;
  return pictures;
}
/** One move of the camera from the standing picture: what was on screen before, and every picture of the flight. */
async function flight(page, move, step = 50) {
  const before = look(page);
  move();
  const pictures = await watch(page, 1600, step);
  assert.ok(pictures.length >= 4 || step > 50, "a flight was seen: " + pictures.length);
  return { before, pictures, end: pictures.at(-1) };
}
/** The order's second limit: drawn at the start and at the end, and between only where what throws a shadow changes. */
function fewShadows({ before, pictures, end }, what) {
  const drawn = pictures.filter((p) => p.drawn);
  assert.ok(drawn.length <= 3, what + ": the shadow map was drawn in " + drawn.length + " of " + pictures.length + " pictures of the flight");
  let last = before;
  for (const [i, p] of pictures.entries()) {
    const atStart = i < 2, atEnd = Math.abs(p.into - end.into) < 0.005, changed = p.casting !== last.casting || p.reach !== last.reach;
    if (p.drawn) assert.ok(atStart || atEnd || changed, what + ": drawn inside the flight, at " + p.into.toFixed(2));
    last = p;
  }
}
/** The shadow map that is on screen was drawn with the things that throw a shadow now, and at the end for the end. */
function noOldShadow({ before, pictures, end }, what) {
  let map = before;
  for (const p of pictures) {
    if (p.drawn) map = p;
    assert.deepEqual([map.casting, map.reach], [p.casting, p.reach], what + ": an old shadow stays, at " + p.into.toFixed(2));
  }
  assert.ok(Math.abs(map.into - end.into) < 0.03, what + ": drawn for where the flight ended");
}

for (const [name, id, house, plan] of FLATS) for (const night of [false, true]) {
  const when = name + " by " + (night ? "night" : "day");

  // BH-091
  test(when + ": no picture of the flight into the flat, inside it, or back takes more than " + MOST_A_FRAME + " draw calls, shadows included", async () => {
    const { page, world } = await stand(id, house, plan, { night });
    for (const view of ["flat", "house"]) {
      const { pictures } = await flight(page, () => world.look(view));
      const most = Math.max(...pictures.map((p) => p.calls));
      assert.ok(most <= MOST_A_FRAME, "to the " + view + ": " + most + " calls in one picture");
      // the dearest picture there is: everything, with its shadows
      const { renderer, scene, lens } = page.last;
      renderer.info.autoReset = false; renderer.info.reset(); renderer.shadowMap.needsUpdate = true; renderer.render(scene, lens);
      const all = renderer.info.render.calls;
      renderer.info.autoReset = true;
      assert.ok(all <= MOST_A_FRAME, "standing at the " + view + ", with the shadow map: " + all + " calls");
    }
    world.dispose();
  });

  // BH-092
  test(when + ": the shadow map is not drawn inside the flight into the flat or back", async () => {
    const { page, world } = await stand(id, house, plan, { night });
    for (const view of ["flat", "house", "flat", "house"]) fewShadows(await flight(page, () => world.look(view)), "to the " + view);
    world.dispose();
  });

  // BH-092
  test(when + ": the shadow map is not drawn inside the flight from the building to the city or back", async () => {
    const { page, world } = await stand(id, house, plan, { night });
    for (const view of ["city", "house"]) fewShadows(await flight(page, () => world.look(view)), "to the " + view);
    world.dispose();
  });

  test(when + ": as today, no old shadow stays on the screen, no new shader is made in a flight, and the standing picture draws none", async () => {
    const { page, world } = await stand(id, house, plan, { night });
    const shaders = page.card.shaders.length;
    for (const view of ["flat", "house", "city", "house"]) noOldShadow(await flight(page, () => world.look(view)), "to the " + view);
    assert.equal(page.card.shaders.length, shaders, "a shader compiled in a flight holds up its frame");
    assert.deepEqual((await watch(page, 1000)).filter((p) => p.drawn), []);
    world.dispose();
  });
}

// BH-092
test("a night visitor who opens the flat brings the day, and the map is still drawn at most 3 times on the way", async () => {
  for (const [name, id, house, plan] of FLATS) {
    const { page, world } = await stand(id, house, plan, { night: true });
    fewShadows(await flight(page, () => { world.setNight(false); world.look("flat"); }), name);
    assert.ok(!(await watch(page, 500)).some((p) => p.drawn), name + ": the standing picture draws none");
    world.dispose();
  }
});

// BH-092
test("from a building that stands further than 170 m the shadow's reach changes once inside the flight into the flat", async () => {
  const { page, world } = await stand("marzahn", undefined, MARZAHN_FLAT);
  const { before, pictures } = await flight(page, () => world.look("flat"));
  assert.equal(before.reach, 260, "the building stands further than 170 m");
  const reaches = pictures.map((p) => p.reach);
  assert.deepEqual(reaches.filter((r, i) => r !== reaches[i - 1]), [95, 12], "already 95 in the first picture: " + reaches.join(" "));
  world.dispose();
});

test("as today, the sun slider stays live: every hour that is set draws the shadows again", async () => {
  const { page, world } = await stand("kreuzberg", undefined, KREUZ);
  world.showLayer("sun"); await page.play(9000);
  for (const hour of [8, 11.5, 16, 9]) {
    world.setHour(hour);
    assert.ok((await watch(page, 100))[0]?.drawn, "at " + hour);
  }
  world.dispose();
});

test("as today, the sun that moves by itself takes its shadows with it", async () => {
  const { page, world } = await stand("kreuzberg", undefined, KREUZ);
  world.showLayer("sun"); await page.play(700);
  let at = null, moves = 0;
  for (let i = 0; i < 40; i++) {
    const [p] = await watch(page, 50), now = sunOf(page.scene).position.toArray().join();
    if (p && at !== null && now !== at) { moves++; assert.ok(p.drawn, "the sun moved and its shadow did not"); }
    at = now;
  }
  assert.ok(moves > 5, "the sun moved: " + moves);
  world.dispose();
});

test("as today, the walls of a plan that was just read rise, and the last shadows are those of the standing walls", async () => {
  const { world, page } = await (async () => { const page = openPage(), { world } = await openWorld([{ id: "kreuzberg", name: "K" }], { page }); const landed = world.flyTo("kreuzberg"); await page.play(9000); await landed; return { world, page }; })();
  world.showLayer("rooms"); await page.play(1600);
  world.setFlat("kreuzberg", KREUZ);
  let tall = null;
  for (let i = 0; i < 80; i++) { const [p] = await watch(page, 50); if (p?.drawn) tall = houseIn(page.scene).flat?.children.find((o) => o.isGroup)?.scale.y; }
  assert.equal(tall, 1);
  world.dispose();
});

test("as today, with less motion there is no flight: the flat is there at once, with its shadows", async () => {
  const { page, world } = await stand("kreuzberg", undefined, KREUZ, { calm: true });
  for (const [view, into] of [["flat", 1], ["house", 0]]) {
    world.look(view);
    const [first] = await watch(page, 50);
    assert.ok(Math.abs(first.into - into) < 0.005 && first.drawn, view + ": " + first.into);
  }
  world.dispose();
});

test("as today, reading the plan again and again leaves nothing behind on the graphics card", async () => {
  const { page, world } = await stand("kreuzberg", undefined, KREUZ);
  world.look("flat"); await page.play(1600);
  const again = async () => { world.setFlat("kreuzberg", { ...KREUZ, rooms: [...KREUZ.rooms] }); await page.play(1600); return page.card.alive.Buffer.size; };
  await again();
  const two = await again();
  await again(); await again(); await again();
  assert.equal(await again(), two);
  world.dispose();
});

/* ---------- the wider view ---------- */

/** A police area with this many corners around the flat, its last point the first again as in the city's data. */
const around = (corners) => Array.from({ length: corners + 1 }, (_, i) => [Math.round(400 * Math.cos((i % corners) / corners * 2 * Math.PI)), Math.round(300 * Math.sin((i % corners) / corners * 2 * Math.PI))]);

// The police area layer is drawn from shared meshes (ruling of 29 December 2026): its corners cost no call.
for (const [name, id, house, plan] of FLATS) for (const night of [false, true]) for (const corners of [3, 40, 200]) {
  test(name + " by " + (night ? "night" : "day") + ": from the building to a police area of " + corners + " corners and back no picture takes more than " + MOST_A_FRAME + " draw calls", async () => {
    const { page, world } = await stand(id, house, plan, { night });
    const shaders = page.card.shaders.length;
    for (const layer of ["safety", null]) {
      const { pictures } = await flight(page, () => world.showLayer(layer, { area: around(corners) }));
      const most = Math.max(...pictures.map((p) => p.calls));
      assert.ok(most <= MOST_A_FRAME, (layer ?? "back") + ": " + most + " calls in one picture");
    }
    assert.equal(page.card.shaders.length, shaders, "the shared mesh needs no new shader in the flight");
    world.dispose();
  });
}

/* ---------- a machine that gets slow ---------- */

const SLOW = 150; // ms a frame
const OTHER = { id: "marzahn", name: "M" };
/** The page's address carries this until the test is over. The world reads it when it is mounted. */
function address(t, search) { globalThis.location = { search }; t.after(() => { delete globalThis.location; }); }
/** The pixel ratio step is off by default (ruling of 29 December 2026): only this address switches it on. */
const stepOn = (t) => address(t, "?ratio=flight");
const roundTrip = async (page, world, step, far = "flat") => [await flight(page, () => world.look(far), step), await flight(page, () => world.look("house"), step)];
/** Slow long enough that nobody can doubt it: standing, and three times into the flat and back. */
async function getSlow(page, world) {
  await watch(page, 20 * SLOW, SLOW);
  for (let i = 0; i < 3; i++) await roundTrip(page, world, SLOW);
}
const inFlight = ({ pictures }) => pictures.filter((p) => p.into > 0.05 && p.into < 0.95).map((p) => p.ratio);

// BH-093
test("when frames get slow, a flight is drawn at pixel ratio 1.5, and the picture that stands is back at 2", async (t) => {
  stepOn(t);
  const { page, world } = await stand("kreuzberg", undefined, KREUZ);
  await getSlow(page, world);
  for (const trip of await roundTrip(page, world, 50)) {
    assert.ok(inFlight(trip).length && inFlight(trip).every((r) => r === 1.5), "in the flight: " + inFlight(trip).join(" "));
    assert.equal(trip.end.ratio, 2, "standing");
  }
  world.dispose();
});

// BH-093
test("what was given up stays given up for this flat, also when the frames are fast again, and nothing switches back and forth", async (t) => {
  stepOn(t);
  const { page, world } = await stand("kreuzberg", undefined, KREUZ);
  await getSlow(page, world);
  await watch(page, 3000);
  for (let i = 0; i < 4; i++) for (const trip of await roundTrip(page, world, 50)) {
    assert.ok(inFlight(trip).every((r) => r === 1.5), "a later flight went back up: " + inFlight(trip).join(" "));
    const changes = trip.pictures.map((p) => p.ratio).filter((r, i, all) => r !== (i ? all[i - 1] : trip.before.ratio));
    assert.ok(changes.length <= 2, "down once and up once in a flight: " + changes.join(" "));
  }
  world.dispose();
});

// BH-093
test("the next flat starts with everything again", async (t) => {
  stepOn(t);
  const { page, world } = await stand("kreuzberg", undefined, KREUZ, { more: [OTHER] });
  await getSlow(page, world);
  const [slow] = await roundTrip(page, world, 50);
  assert.ok(inFlight(slow).every((r) => r === 1.5), "given up on the first flat");
  const landed = world.flyTo("marzahn"); await page.play(9000); assert.equal(await landed, true);
  world.setFlat("marzahn", MARZAHN_FLAT); await page.play(3000);
  for (const trip of await roundTrip(page, world, 50)) assert.ok(trip.pictures.every((p) => p.ratio === 2), "the next flat: " + trip.pictures.map((p) => p.ratio).join(" "));
  world.dispose();
});

// BH-093
test("one stall between fast frames gives nothing up, also when it happens again", async (t) => {
  stepOn(t);
  const { page, world } = await stand("kreuzberg", undefined, KREUZ);
  for (let i = 0; i < 3; i++) { await watch(page, 1000, 1000); await watch(page, 2000); }
  for (const trip of await roundTrip(page, world, 50)) assert.ok(trip.pictures.every((p) => p.ratio === 2), trip.pictures.map((p) => p.ratio).join(" "));
  world.dispose();
});

// BH-093
for (const search of [null, "", "?ratio", "?ratio=1.5", "?ratio=off", "?flight", "?xratio=flight"]) test("without ratio=flight in the address (" + (search ?? "no address at all") + ") the pixel ratio never changes in a flight, however slow the frames", async (t) => {
  if (search !== null) address(t, search);
  const { page, world } = await stand("kreuzberg", undefined, KREUZ);
  await getSlow(page, world);
  for (const step of [50, SLOW, 1000]) for (const trip of await roundTrip(page, world, step)) assert.ok(trip.pictures.every((p) => p.ratio === 2), trip.pictures.map((p) => p.ratio).join(" "));
  world.dispose();
});

// BH-093
test("ratio=flight counts among other parameters of the address too", async (t) => {
  address(t, "?demo=1&ratio=flight");
  const { page, world } = await stand("kreuzberg", undefined, KREUZ);
  await getSlow(page, world);
  const [trip] = await roundTrip(page, world, 50);
  assert.ok(inFlight(trip).length && inFlight(trip).every((r) => r === 1.5), inFlight(trip).join(" "));
  world.dispose();
});

test("as today, a machine that keeps up draws every picture at pixel ratio 2", async () => {
  const { page, world } = await stand("kreuzberg", undefined, KREUZ);
  for (let i = 0; i < 4; i++) for (const trip of await roundTrip(page, world, 50)) assert.ok(trip.pictures.every((p) => p.ratio === 2));
  world.dispose();
});

test("as today, a slow machine never loses the building, the flat or the walls", async () => {
  const { page, world } = await stand("kreuzberg", undefined, KREUZ);
  const at = async () => { const got = []; for (const view of ["flat", "house"]) { await flight(page, () => world.look(view)); got.push([look(page).seen, partsIn(houseIn(page.scene).flat).length]); } return got; };
  const fast = await at();
  await getSlow(page, world);
  assert.deepEqual(await at(), fast);
  world.dispose();
});

test("as today, with less motion a slow machine has no flight and keeps pixel ratio 2", async () => {
  const { page, world } = await stand("kreuzberg", undefined, KREUZ, { calm: true });
  await watch(page, 20 * SLOW, SLOW);
  for (const view of ["flat", "house", "flat", "house"]) {
    world.look(view);
    assert.ok((await watch(page, 8 * SLOW, SLOW)).every((p) => p.ratio === 2));
  }
  world.dispose();
});

test("as today, the 3D starts no worker and draws on the main thread", () => {
  const folder = new URL("..", import.meta.url);
  for (const name of readdirSync(folder).filter((f) => f.endsWith(".js"))) assert.doesNotMatch(readFileSync(new URL(name, folder), "utf8"), /new (Shared)?Worker\(|OffscreenCanvas/, name);
});
