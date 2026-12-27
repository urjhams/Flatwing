// The second landing of the 3D for any Berlin address: true shapes, loading by distance, and answers that are kept.
//
//   js/world/shapes.js      outline, courtyards, roof and walls as plain numbers
//   js/world/near.js        the house and 150 m at once, ringOf() for the rest out to 300 m
//   js/world/kept.js        keeps the answers for 30 days
//   js/world/index.js       widen(): the ring grows while the visitor looks
//
// The register is a stand-in that reads the filter of each request; its answers are real ones, saved on 24 December 2026.
import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { createBridge } from "../js/ui/world_bridge.js";
import { addText, createState, found, learned, open } from "../js/ui/store.js";
import { MOST_BYTES, MOST_CALLS, MOST_TRIANGLES } from "../js/world/budget.js";
import { eyeOf, screenOf, shot } from "../js/world/camera.js";
import { shadeOf, windowsOf, yardsOf } from "../js/world/fronts.js";
import { houseFrom, neighbours, widen } from "../js/world/houses.js";
import { DAYS, TILE, tileOf } from "../js/world/kept.js";
import { buildingsAt, requestFor, ringOf, streetOf } from "../js/world/near.js";
import { areaOf, clean, covers, emptyMesh, fillMesh, roofsOver, shapeOf, sizeOf, triangulate } from "../js/world/shapes.js";
import { ANSWERS, HOUSES, registerOf, within } from "../js/world/tests/answers.mjs";
import { T, houseIn, openPage, openWorld } from "../js/world/tests/stage.mjs";

const LIMIT = { timeout: 60_000 };
const SITE = fileURLToPath(new URL("..", import.meta.url));
const ALL = { ...ANSWERS, ...HOUSES };
const near = (got, want, gap, what) => assert.ok(Math.abs(got - want) <= gap, `${what}: ${got} is not ${want}`);
const block = (x, y, w, d) => [[x - w / 2, y - d / 2], [x + w / 2, y - d / 2], [x + w / 2, y + d / 2], [x - w / 2, y + d / 2]];
const shape = (outline, h = 12, holes = [], more = {}) => shapeOf({ x: 0, y: 0, w: 1, d: 1, a: 0, h, i: 1, dist: 0, clear: false, ...more }, clean(outline), holes);
const triangleArea = (a, b, c) => ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
const roofArea = ({ outline, holes, roof }) => { const p = [...outline, ...holes.flat()]; let sum = 0; for (let i = 0; i < roof.length; i += 3) sum += triangleArea(...roof.slice(i, i + 3).map((k) => p[k])); return sum; };

/** The storage of a browser. kept: what is in it. */
function storage() {
  const kept = new Map(), cache = { match: async (key) => kept.get(key)?.clone(), put: async (key, reply) => { kept.set(key, reply); }, keys: async () => [...kept.keys()], delete: async (key) => kept.delete(key) };
  return { kept, open: async () => cache };
}
function withStorage(t, store) { Object.assign(globalThis, realTimers); globalThis.caches = store; t.after(() => { delete globalThis.caches; }); return store; }
const realTimers = { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout }; // the stage has a clock of its own
const pause = (ms = 60) => new Promise((done) => realTimers.setTimeout(done, ms));
async function until(what) { for (let i = 0; !what(); i++) { assert.ok(i < 200, "it never happened"); await pause(10); } }

/** What the page knows about an address: its ground, and the houses of the ring. */
async function readOut(answer) {
  const register = registerOf(answer), figure = await within(buildingsAt(answer.at, register.get)), { ground } = figure.value;
  return { register, figure, ground, ring: await within(ringOf(ground)) };
}
const READ = {};
for (const [name, answer] of Object.entries(ALL)) READ[name] = await readOut(answer);
const houseOf = (name, more) => houseFrom({ ...READ[name].ground, id: `added-${name}`, later: true, ...more });

/* Shapes */

// BH-003
test("the roofs drawn around every saved address are as large as the footprints of the register, within 2 percent", LIMIT, () => {
  for (const [name, { ground, ring }] of Object.entries(READ)) {
    let drawn = 0, real = 0, seen = 0;
    for (const { outline, holes = [], floors } of [...ground.around, ...ring]) {
      const footprint = Math.abs(areaOf(outline)) - holes.reduce((sum, hole) => sum + Math.abs(areaOf(hole)), 0);
      const roof = roofArea(shapeOf({ h: floors * 3 }, clean(outline), holes));
      drawn += roof; real += footprint; seen++;
      if (footprint > 20) near(roof / footprint, 1, 0.05, `${name}, one building of ${Math.round(footprint)} m²`);
    }
    assert.ok(seen >= 8, name);
    near(drawn / real, 1, 0.02, name);
  }
});

test("the mesh of a shape: its roof lies on top and looks up, its walls look out, and the lists are full to the last place", () => {
  const yard = shape(block(0, 0, 30, 20), 9, [block(2, 1, 8, 6)], { dist: 77, clear: true }), size = sizeOf(yard), mesh = emptyMesh(size);
  assert.deepEqual(size, { vertices: 40, triangles: 24 }, "8 corners of the roof and 8 walls");
  fillMesh(mesh, yard, shadeOf(1));
  assert.deepEqual([mesh.vertices, mesh.corners], [40, 72]);
  assert.ok(mesh.aD.every((d) => d === 77) && mesh.aB.every((b) => b === 1), "the numbers it grows and sinks by");
  assert.ok(mesh.color.every((c, i) => i % 4 === 3 ? c === 255 : c > 230), "a shade of white");
  const point = (v) => new T.Vector3(...mesh.position.slice(v * 3, v * 3 + 3));
  let top = 0;
  for (let i = 0; i < 72; i += 3) {
    const [a, b, c] = [...mesh.index.slice(i, i + 3)].map(point), turn = b.clone().sub(a).cross(c.clone().sub(a)), area = turn.length() / 2;
    const normal = new T.Vector3(...mesh.normal.slice(mesh.index[i] * 4, mesh.index[i] * 4 + 3)).normalize(), middle = a.add(b).add(c).divideScalar(3);
    assert.ok(turn.normalize().dot(normal) > 0.99, "its front is the side the light falls on");
    if (normal.y > 0.9) { top += area; near(middle.y, 9, 1e-6, "roof"); continue; }
    const outside = [middle.x + normal.x, -(middle.z + normal.z)];
    assert.equal(covers(yard, ...outside), false, "a wall looks out of the house, also into the yard");
  }
  near(top, 30 * 20 - 8 * 6, 1e-3, "the roof");
});

// BH-003
test("a courtyard stays open", LIMIT, () => {
  const yards = Object.values(READ).flatMap(({ ground, ring }) => [...ground.around, ...ring]).filter((b) => b.holes);
  assert.ok(yards.length > 10, "premise: the register gives them");
  for (const { outline, holes } of yards) {
    const one = shapeOf({ h: 9 }, clean(outline), holes), points = [...one.outline, ...one.holes.flat()];
    for (const hole of one.holes) {
      const [a, b, c] = triangulate([...hole].reverse()).slice(0, 3).map((i) => hole.toReversed()[i]), x = (a[0] + b[0] + c[0]) / 3, y = (a[1] + b[1] + c[1]) / 3;
      assert.equal(covers(one, x, y), false);
      for (let i = 0; i < one.roof.length; i += 3) {
        const t = one.roof.slice(i, i + 3).map((k) => points[k]), sides = t.map((p, k) => triangleArea(p, t[(k + 1) % 3], [x, y]));
        assert.ok(!sides.every((s) => s > 1e-6), "no piece of the roof lies over the yard");
      }
    }
  }
  const two = shape(block(0, 0, 60, 30), 9, [block(-15, 0, 10, 10), block(15, 2, 12, 8)]);
  near(roofArea(two), 1800 - 100 - 96, 1e-6, "two yards");
});

test("corners inside a straight wall go, a round wall stays round, and the way round is always the same", () => {
  const long = [[0, 0], [5, 0.01], [10, 0], [20, 0], [20, 10], [20, 10], [0, 10], [0, 0]];
  assert.deepEqual(clean(long), [[0, 0], [20, 0], [20, 10], [0, 10]]);
  assert.deepEqual(clean([...long].reverse()).length, 4);
  assert.ok(areaOf(clean([...long].reverse())) > 0 && areaOf(clean(long, true)) < 0);
  const round = Array.from({ length: 200 }, (_, i) => [20 * Math.cos(i * Math.PI / 100), 20 * Math.sin(i * Math.PI / 100)]);
  const less = clean(round);
  assert.ok(less.length < 60 && less.length > 20, String(less.length));
  near(areaOf(less) / areaOf(round), 1, 0.01, "its size");
});

// BH-003
test("windows stand on the outer walls only: none in a courtyard, none against the house next door, but above a lower one", LIMIT, () => {
  const yard = shape(block(0, 0, 40, 30), 15, [block(0, 0, 20, 10)]);
  const onWall = ([x, y]) => near(Math.max(Math.abs(x) - 20, Math.abs(y) - 15), 0.05, 1e-6, "just outside the outer wall");
  assert.ok(windowsOf(yard).length > 100); windowsOf(yard).forEach(onWall);

  const house = shape(block(0, 0, 20, 12), 18), city = roofsOver();
  const count = () => windowsOf(house, 210, city.over).filter(([x]) => x > 10).length;
  city.add(house); const free = count(); assert.ok(free > 0, "the east wall has windows");
  city.add(shape(block(20, 0, 20, 12), 9)); const above = windowsOf(house, 210, city.over).filter(([x]) => x > 10);
  assert.ok(above.length > 0 && above.length < free && above.every(([, , , up]) => up + 0.75 > 9), "only above the lower house");
  city.add(shape(block(20, 0, 20, 12), 18)); assert.equal(count(), 0);
  assert.equal(city.over(20, 0), 18); assert.equal(city.over(500, 0), 0);

  const list = neighbours(houseFrom({ ...READ.kreuzberg.ground, id: "k" })), real = roofsOver(); list.forEach(real.add);
  for (const b of list) for (const [x, y, angle] of windowsOf(b, 210, real.over)) {
    const step = (metres) => [x + Math.sin(angle) * metres, y - Math.cos(angle) * metres];
    assert.ok(covers(b, ...step(-0.15)), "the house is behind the window"); assert.equal(covers(b, ...step(0.05)), false, "and not before it");
  }
});

test("the flat's own house stands on its real outline: an L keeps the flat inside, and its courtyard is open", LIMIT, () => {
  const corner = [[0, 0], [60, 0], [60, 10], [10, 10], [10, 60], [0, 60]].map(([x, y]) => [390000 + x, 5820000 + y]);
  const l = houseFrom({ id: "l", centre: [390000, 5820000], outline: corner, floors: 5 });
  assert.ok(covers(l, ...l.at), `the flat is in the house: ${l.at}`);
  const ring = houseFrom({ id: "o", centre: [0, 0], outline: block(0, 0, 40, 40), holes: [block(0, 0, 24, 24)], floors: 5 });
  // changed by the plan of 2026-12-25, parts N and S (D-021): a house is 3.2 m plus 2.8 m for each floor
  assert.ok(covers(ring, ...ring.at)); assert.equal(yardsOf(ring).length, 1); assert.deepEqual(yardsOf(ring)[0][0].at(-1), 17.2);
  assert.deepEqual(yardsOf(houseFrom({ id: "p", centre: [0, 0], outline: block(0, 0, 9, 9), floors: 1 })), []);
});

// BH-003
test("the own house in the picture has its courtyard open: glass, lines and the storey that glows", LIMIT, async () => {
  const { page, world } = await openWorld([{ id: "kreuzberg", name: "K" }]);
  const house = houseFrom({ id: "o", centre: [0, 0], outline: block(0, 0, 40, 40), holes: [block(0, 0, 24, 24)], floors: 5, floor: 2, around: [], later: true });
  world.flyTo({ id: "o", name: "O", house }); world.setFloorSign("o", { listed: 7, register: 5 }); await page.play(9000);
  const { solid, band, lines, more } = houseIn(page.scene), up = (geometry, axis) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry, p = g.attributes.position; let area = 0;
    for (let i = 0; i < p.count; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => new T.Vector3().fromBufferAttribute(p, i + k)), n = b.sub(a).cross(c.sub(a)); if (Math.abs(n[axis]) > 0.99 * n.length()) area += n.length() / 2; }
    return area;
  };
  near(up(solid.geometry, "y"), 1600 - 576, 1e-2, "roof");
  near(up(band.children[0].geometry, "z"), 2 * (1600 - 576), 1e-2, "floor and ceiling of the storey");
  // changed by the order of 27 December 2026, F3: levels 5, 6 and 7 are missing, each a block with the courtyard open
  const missing = []; more[0].traverse((o) => { if (o.isMesh) missing.push(o); });
  assert.equal(missing.length, 3, "a block for each floor that is not there");
  for (const block of missing) near(up(block.geometry, "z"), 2 * (1600 - 576), 1e-2, "a floor that is not there");
  assert.equal(lines.geometry.attributes.position.count, 8 * (4 + 2 * 4), "lines on the walls of the yard too");
  world.dispose();
});

/* Loading by distance */

// BH-002, BH-003
test("first the house and 150 m around it, then the ring out to 300 m: together every house once", LIMIT, () => {
  for (const name of Object.keys(ANSWERS)) {
    const { register, ground, ring } = READ[name], { at, features } = ANSWERS[name], filter = (i) => new URL(register.asked[i]).searchParams.get("cql_filter");
    const point = `POINT(${at[0]} ${at[1]})`;
    assert.deepEqual([register.asked.length, filter(0), filter(1)], [2, `DWITHIN(geom,${point},150,meters)`, `DWITHIN(geom,${point},300,meters) AND NOT DWITHIN(geom,${point},150,meters)`]);
    assert.ok(ground.around.length > 10 && ring.length > ground.around.length, name);
    const all = { kreuzberg: 385, mitte: 111, spandau: 342 }[name];
    assert.equal(ground.around.length + ring.length, all, `${name}, of ${features.length} records`);
  }
});

test("a house that is in both answers stands once, and nobody asks twice for the same ring", LIMIT, async () => {
  const asked = [], get = async (url) => { asked.push(url); return ANSWERS.spandau; }; // takes no notice of the distance
  const { ground } = (await within(buildingsAt(ANSWERS.spandau.at, get))).value;
  const [one, two] = [ringOf(ground), ringOf(ground)];
  assert.equal(one, two); assert.deepEqual(await within(one), []); assert.equal(asked.length, 2);
  assert.equal(ringOf({ ...ground }), null, "a ground that did not come from the register");
});

// BH-024
test("a ring that does not come leaves the first houses, and is asked for again", LIMIT, async () => {
  const register = registerOf(ANSWERS.spandau); let down = false;
  const { ground } = (await within(buildingsAt(ANSWERS.spandau.at, (url) => (down ? Promise.reject(new Error("503")) : register.get(url))))).value;
  down = true; assert.deepEqual(await within(ringOf(ground)), []);
  down = false; assert.equal((await within(ringOf(ground))).length, READ.spandau.ring.length);
});

const eye = (page) => [...page.lens.position.toArray(), ...page.lens.quaternion.toArray(), page.lens.view.offsetX, page.lens.view.offsetY];
const farOf = (page) => { const { more } = houseIn(page.scene); return more.find((o) => o.isGroup && o.children[0]?.userData.houses); };
/** How far the ring has grown, as the graphics card is told. */
function waveOf(mesh) { const shader = { uniforms: {}, vertexShader: "", fragmentShader: "" }; mesh.material.onBeforeCompile(shader); return shader.uniforms.uWave.value; }

// BH-002, BH-003
test("the ring grows while the visitor looks: the camera stands still, no frame is held up, and it is inside the budget", LIMIT, async (t) => {
  for (const name of Object.keys(ANSWERS)) await t.test(name, async (t) => {
    const page = openPage(), { world } = await openWorld([{ id: "kreuzberg", name: "K" }], { page }), id = `added-${name}`;
    const landed = world.flyTo({ id, name, house: houseOf(name) }); await page.play(9000); assert.equal(await within(landed), true);
    const before = eye(page), first = houseIn(page.scene).around;
    assert.equal(first.userData.houses, neighbours(houseFrom({ ...READ[name].ground, id: "x" })).length); assert.equal(farOf(page), undefined);
    page.cost = 1;
    assert.equal(world.widen(id, READ[name].ring), true); assert.equal(world.widen(id, READ[name].ring), false, "once");
    const waves = [], spent = [];
    for (let i = 0; i < 900 && !(waves.at(-1) === 900); i++) {
      const from = page.now; await page.frame(20); spent.push(page.now - from - 20);
      const far = farOf(page); if (far?.visible) waves.push(waveOf(far.children[0]));
      assert.deepEqual(eye(page), before, "the camera does not move");
      if (waves.length && waves.at(-1) < 900) assert.equal(world.busy, true);
    }
    assert.ok(Math.max(...spent) <= 5, `4 steps of 1 ms and a look at the clock, not ${Math.max(...spent)}`);
    assert.ok(waves.length > 50 && waves.every((w, i) => !i || w >= waves[i - 1]) && waves[0] < 130, "it runs outward, never in one jump");
    assert.equal(waves.at(-1), 900); assert.equal(world.busy, false); assert.equal(houseIn(page.scene).around, first, "what stood there stands");
    page.cost = 0; await page.play(200);
    const far = farOf(page), { calls, triangles } = page.last.renderer.info.render;
    const bytes = [first, houseIn(page.scene).windows, ...far.children].flatMap((m) => [...Object.values(m.geometry.attributes).filter((a) => m.isInstancedMesh ? a.isInstancedBufferAttribute : true), ...(m.isInstancedMesh ? [m.instanceMatrix, m.instanceColor] : [m.geometry.index])]).reduce((sum, a) => sum + a.array.byteLength, 0);
    t.diagnostic(JSON.stringify({ houses: first.userData.houses + far.children[0].userData.houses, windows: houseIn(page.scene).windows.count + far.children[1].count, calls, triangles, bytes }));
    assert.equal(far.children[0].userData.houses, READ[name].ring.length);
    assert.ok(triangles <= MOST_TRIANGLES && calls <= MOST_CALLS && bytes <= MOST_BYTES);
    world.dispose();
  });
});

test("with reduced motion the ring is simply there", LIMIT, async () => {
  const { page, world } = await openWorld([{ id: "kreuzberg", name: "K" }], { page: openPage({ reduced: true }) });
  world.flyTo({ id: "s", name: "S", house: houseOf("spandau", { id: "s" }) }); await page.play(9000);
  world.widen("s", READ.spandau.ring);
  await page.until(() => farOf(page)?.visible); assert.equal(waveOf(farOf(page).children[0]) === 0 || waveOf(farOf(page).children[0]) === 900, true);
  await page.frame(); assert.equal(waveOf(farOf(page).children[0]), 900); world.dispose();
});

test("a ring that comes before the house is built, one for a sample, and one for a house that was given back", LIMIT, async () => {
  const { page, world } = await openWorld([{ id: "kreuzberg", name: "K" }]), fly = async (id, name) => { const landed = world.flyTo({ id, name: id, house: houseOf(name, { id }) }); await page.play(9000); assert.equal(await within(landed), true); };
  assert.equal(world.widen("kreuzberg", READ.spandau.ring), false, "a sample stays as it is"); assert.equal(world.widen("nobody", READ.spandau.ring), false);
  const home = houseOf("spandau", { id: "a" }), landed = world.flyTo({ id: "a", name: "A", house: home });
  assert.equal(world.widen("a", READ.spandau.ring), true, "in the air already"); await page.play(9000); assert.equal(await within(landed), true);
  assert.equal(farOf(page).children[0].userData.houses, 204);
  const held = () => page.card.alive.Buffer.size; for (const id of ["b", "c", "d"]) { await fly(id, "karlmarx"); }
  const without = held(); await fly("e", "karlmarx"); assert.ok(held() <= without, "nothing is left of older ones");
  const back = world.flyTo({ id: "a", name: "A", house: home }); await page.play(12000); assert.equal(await within(back), true);
  assert.equal(farOf(page).children[0].userData.houses, 204, "the ring is built again with it"); world.dispose();
});

test("over the budget the ring gives up first: what stands stays, and the sum is inside", LIMIT, async () => {
  const at = [390000, 5820000], towers = (from, to) => { const list = []; for (let x = -300; x <= 300; x += 30) for (let y = -300; y <= 300; y += 30) { const d = Math.hypot(x, y); if (d > from && d <= to) list.push({ floors: 15, outline: block(at[0] + x, at[1] + y, 16, 16) }); } return list; };
  const { page, world } = await openWorld([{ id: "kreuzberg", name: "K" }]);
  world.flyTo({ id: "t", name: "T", house: houseFrom({ id: "t", centre: at, floors: 5, outline: block(...at, 20, 12), around: towers(25, 150), later: true }) }); await page.play(9000);
  const stood = houseIn(page.scene).windows.count; world.widen("t", towers(150, 300)); await page.play(6000);
  const far = farOf(page).children[0].userData.houses, all = towers(150, 300).length;
  assert.equal(houseIn(page.scene).windows.count, stood); assert.ok(far > 0 && far < all, `${far} of ${all}`);
  const { calls, triangles } = page.last.renderer.info.render; assert.ok(triangles <= MOST_TRIANGLES && calls <= MOST_CALLS, `${triangles}`); world.dispose();
});

/* Kept answers */

// BH-003
test("a second visit builds the same house and ring without the network, with the day the register was read", LIMIT, async (t) => {
  const { kept } = withStorage(t, storage());
  for (const name of Object.keys(ANSWERS)) {
    const answer = ANSWERS[name], register = registerOf(answer), size = kept.size;
    const first = await within(buildingsAt(answer.at, register.get)), ring = await within(ringOf(first.value.ground)); await until(() => kept.size === size + 2);
    for (const [key, reply] of kept) kept.set(key, new Response((await reply.clone().text()).replace(/"date":"[^"]*"/, '"date":"2026-12-20"'), { headers: reply.headers })); // read four days ago
    const none = async () => { throw new Error("no network"); }, second = await within(buildingsAt(answer.at, none));
    assert.deepEqual(second.value, first.value, name); assert.equal(second.date, "2026-12-20"); assert.equal(second.source, first.source);
    assert.deepEqual(await within(ringOf(second.value.ground)), ring); assert.equal(register.asked.length, 2);
  }
});

test("the address next door in the same tile needs no request, one in another tile does", LIMIT, async (t) => {
  const { kept } = withStorage(t, storage()), { at } = ANSWERS.kreuzberg, register = registerOf(ANSWERS.kreuzberg);
  await within(buildingsAt(at, register.get)); await until(() => kept.size === 1);
  const inHouse = ANSWERS.kreuzberg.features.flatMap((f) => (f.properties.bezgfk && f.properties.aog ? f.geometry.coordinates : [])).map(([ring]) => houseFrom({ id: "n", centre: at, outline: ring, floors: 1 }).at.map((v, i) => v + at[i]));
  const next = inHouse.find((p) => tileOf(p) === tileOf(at) && Math.hypot(p[0] - at[0], p[1] - at[1]) > 8), other = inHouse.find((p) => tileOf(p) !== tileOf(at));
  assert.ok(next && other, "premise"); assert.ok(Math.hypot(TILE, TILE) + 90 < 150, "the flat map of every address in a tile is inside the first answer");
  const there = await within(buildingsAt(next, register.get)); assert.ok(there.value.ground); assert.equal(register.asked.length, 1);
  await within(ringOf(there.value.ground)); assert.ok(register.asked[1].includes(encodeURIComponent(`POINT(${at[0]} ${at[1]})`)), "its ring begins where the first answer ends");
  await within(buildingsAt(other, register.get)); assert.equal(register.asked.length, 3);
});

test("after 30 days an answer is asked for again, and old ones of other places go away", LIMIT, async (t) => {
  const { kept } = withStorage(t, storage()), answer = ANSWERS.spandau, register = registerOf(answer), day = 86_400_000, start = Date.now();
  await within(buildingsAt(answer.at, register.get)); await until(() => kept.size === 1);
  const clock = t.mock.method(Date, "now", () => start + (DAYS - 1) * day); await within(buildingsAt(answer.at, register.get)); assert.equal(register.asked.length, 1, "29 days");
  clock.mock.mockImplementation(() => start + (DAYS + 1) * day);
  const elsewhere = registerOf(ANSWERS.mitte); await within(buildingsAt(ANSWERS.mitte.at, elsewhere.get)); await until(() => kept.size === 1 && [...kept.keys()][0].includes(tileOf(ANSWERS.mitte.at)));
  await within(buildingsAt(answer.at, register.get)); assert.equal(register.asked.length, 2); assert.equal(DAYS, 30);
  await until(() => kept.size === 2); clock.mock.mockImplementation(() => start + (3 * DAYS) * day); await within(buildingsAt(answer.at, register.get)); assert.equal(register.asked.length, 3, "an old one is not read, even if nobody took it away");
});

// BH-024
test("without storage, with a full, a broken or a silent one, it works uncached", LIMIT, async (t) => {
  const bad = { none: undefined, forbidden: { open: async () => { throw new Error("SecurityError"); } }, silent: { open: () => new Promise(() => {}) }, full: { open: async () => ({ match: async () => undefined, put: async () => { throw new Error("QuotaExceededError"); } }) }, spoilt: { open: async () => ({ match: async () => new Response('{"rows":[[1]]}', { headers: { "x-read": String(Date.now()) } }), put: async () => {}, keys: async () => [] }) } };
  for (const [name, store] of Object.entries(bad)) {
    withStorage(t, store); const register = registerOf(ANSWERS.spandau), { value } = await within(buildingsAt(ANSWERS.spandau.at, register.get));
    assert.equal(value.ground.around.length, READ.spandau.ground.around.length, name); assert.equal(register.asked.length, 1, name);
  }
  await pause(20);
});

/* The first view */

// BH-008
test("the whole house is in the free part of the screen and seen from its street, also long, L-shaped and tall ones", LIMIT, () => {
  const screens = [screenOf({ width: 1180, height: 820 }), screenOf({ width: 390, height: 844, sheet: 380 })];
  for (const name of Object.keys(ALL)) for (const floor of [0, 2, null]) for (const screen of screens) {
    const house = houseOf(name, { floor }), s = shot("house", house, screen), { position, target, near: from, far } = eyeOf(s, house);
    const lens = new T.PerspectiveCamera(30, screen.width / screen.height, from, far); lens.position.set(...position); lens.lookAt(...target); lens.setViewOffset(screen.width, screen.height, s.offx, s.offy, screen.width, screen.height); lens.updateMatrixWorld();
    const left = screen.wide ? 470 - 40 : 0, bottom = screen.height - (screen.wide ? 0 : 380), what = `${name}, floor ${floor}, ${screen.width} wide`;
    for (const [e, n] of house.outline) for (const high of [0, house.top]) {
      const v = new T.Vector3(e, high, -n).project(lens), x = ((v.x + 1) / 2) * screen.width, y = ((1 - v.y) / 2) * screen.height;
      assert.ok(x > left && x < screen.width && y > 0 && y < bottom, `${what}: a corner at ${Math.round(x)}, ${Math.round(y)}`);
    }
    assert.ok((position[0] - target[0]) * house.street[0] - (position[2] - target[2]) * house.street[1] > 0, `${what}: from the street`); assert.ok(s.pitch <= 0.6, "not from above");
  }
});

test("a long block across the street sinks although its middle is far to the side; the house next door does not", () => {
  const list = neighbours(houseFrom({ id: "x", centre: [0, 0], outline: block(0, 0, 20, 12), floors: 5, around: [{ outline: block(60, -30, 150, 12), floors: 6 }, { outline: block(20, 0, 20, 12), floors: 5 }, { outline: block(80, -30, 60, 12), floors: 6 }] }));
  assert.deepEqual(list.map((b) => b.clear), [true, false, false]);
});

/* The bridge */

const ADDRESS = { id: "a1", label: "Oranienstraße 25, 10999 Kreuzberg", at: ANSWERS.kreuzberg.at };
// BH-003
test("the page flies at once and gives the ring to the world when it has come", LIMIT, async () => {
  Object.assign(globalThis, realTimers);
  const calls = [], register = registerOf(ANSWERS.kreuzberg); let free; const gate = new Promise((yes) => { free = yes; });
  const figure = await within(buildingsAt(ANSWERS.kreuzberg.at, async (url) => { if (url.includes("NOT")) await gate; return register.get(url); }));
  const mountWorld = (_, { onReady }) => { queueMicrotask(() => onReady({})); return new Proxy({}, { get: (_, name) => (...args) => { calls.push([name, ...args]); return name === "flyTo" ? Promise.resolve(true) : true; } }); };
  const bridge = createBridge({ canvas: { hidden: true }, meta: {}, load: async () => ({ mountWorld }) }); let state = createState(); await within(bridge.start(state)); await pause(5);
  state = addText(state, "Oranienstraße 25, 10999 Berlin"); state = found(state, state.flats.at(-1).id, [ADDRESS]); const { id } = state.flats.at(-1);
  state = open(learned(state, id, { house: figure }, false), id); bridge.update(state); await pause(5);
  const of = (name) => calls.filter(([n]) => n === name); assert.equal(of("flyTo").length, 1); assert.equal(of("widen").length, 0, "the flight does not wait");
  free(); await until(() => of("widen").length); assert.deepEqual([of("widen")[0][1], of("widen")[0][2].length], [id, READ.kreuzberg.ring.length]);
});

/* Files */

test("what reads, sorts, cuts and glazes needs no three.js and no page, so a worker could run it as it is", () => {
  const seen = new Set(), read = (file) => {
    if (seen.has(file)) return; seen.add(file); const code = readFileSync(join(SITE, "js/world", file), "utf8");
    assert.doesNotMatch(code, /\b(document|window|canvas|requestAnimationFrame\()\b(?=[.(])/, file); assert.doesNotMatch(code, /from "three"/, file);
    for (const [, next] of code.matchAll(/from "\.\/([\w.]+)"/g)) read(next);
  };
  for (const file of ["near.js", "shapes.js", "fronts.js", "kept.js"]) read(file);
  assert.ok(seen.has("houses.js"));
});

test("three.js is copied minified under the names the page and the deploy check know, and loads from there", LIMIT, async (t) => {
  const root = mkdtempSync(join(tmpdir(), "flatwing-three-")), from = join(SITE, "node_modules/three"); t.after(() => rmSync(root, { recursive: true, force: true }));
  cpSync(join(SITE, "copy-three.mjs"), join(root, "copy-three.mjs")); mkdirSync(join(root, "node_modules/three/build"), { recursive: true });
  for (const file of ["build/three.module.min.js", "build/three.core.min.js", "LICENSE"]) cpSync(join(from, file), join(root, "node_modules/three", file));
  const run = spawnSync(process.execPath, [join(root, "copy-three.mjs")], { encoding: "utf8", timeout: 20_000 }); assert.equal(run.status, 0, run.stderr);
  const size = (file) => gzipSync(readFileSync(join(root, "js/vendor", file))).length; assert.ok(size("three.module.js") + size("three.core.js") < 190_000);
  assert.ok(existsSync(join(root, "js/vendor/LICENSE.three.txt"))); writeFileSync(join(root, "package.json"), '{"type":"module"}');
  const three = await import(pathToFileURL(join(root, "js/vendor/three.module.js")).href); assert.equal(three.REVISION, "180"); assert.equal(typeof three.WebGLRenderer, "function"); assert.equal(new three.Vector3(1, 2, 3).y, 2);
});
