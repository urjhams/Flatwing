// What each call of mountWorld() does to the picture, and what the page is told. Two invented houses keep it quick.
import test from "node:test";
import assert from "node:assert/strict";
import { T, edges, hex, houseIn, mountWorld, openPage, openWorld, partsIn } from "./stage.mjs";
import { RUSH, TIMES, eyeOf, heardFrom, screenOf, shot, turnTo } from "../camera.js";
import { HOMES, flatTurn, houseFrom } from "../houses.js";
import { fogAt } from "../sky.js";
import { SUN_RUN, solar } from "../shows.js";
import { KREUZBERG_FLAT } from "../sample_flat.js";
import { PLACES } from "../../../../../prototype/places.js";
import plans from "../../../../../prototype/plans.json" with { type: "json" };
import { APPROVED, near, sameNumbers } from "./helpers.mjs";

const NIGHT = { night: true, themeColor: APPROVED.sky[0].top }, DAY = { night: false, themeColor: APPROVED.sky[1].top }, kreuz = plans.kreuz;
const square = (x, y, r) => [[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]];
/** An invented house, 5 floors high, with two others beside it. */
const invent = (id, east, around = [{ outline: square(east + 40, 0, 6), floors: 4 }, { outline: square(east, 60, 6), floors: 6 }]) =>
  houseFrom({ id, centre: [east, 0], outline: [[east - 10, -6], [east + 10, -6], [east + 10, 6], [east - 10, 6]], floors: 5, floor: 2, street: [0, -1], around });
const NOISE = [[0, -6, 60], [0, 6, 40]], HERE = {
  noise: NOISE, shops: [["Shop", 100, 0]], parks: [["Park", 0, 200]], kitas: [["Kita", 50, 50, 30]], school: ["School", 100, 100], area: [[-300, -300], [300, -300], [300, 300]],
  trip: { legs: [["U1", "#0a4c9e", [["Near", 5, 100, 0], ["Far", 15, 2000, 0]]]] }, cost: [{ title: "Rent", value: 900, share: 0.9, colour: "#34405c" }, { title: "Heating", value: 100, share: 0.1, colour: "#ffb52e" }],
};
const A = invent("a", 0), B = invent("b", 3000), flats = () => [{ id: "a", name: "Flat A", house: A, places: HERE }, { id: "b", name: "Flat B", house: B }];
/** The camera of the picture stands where this view ends. */
function standsAt({ lens }, view, house, more, { sheet = 0, width = 390, height = 844, gap = 1e-3 } = {}) {
  const s = shot(view, house, screenOf({ width, height, sheet }), more), want = eyeOf(s, house);
  sameNumbers(lens.position.toArray(), want.position, view, gap); near(lens.far, want.far, `${view}: far`, gap);
  sameNumbers(lens.view, { offsetX: s.offx, offsetY: s.offy, fullWidth: width, fullHeight: height }, view, gap);
}
/** The world with the visitor at the first flat, by day. */
async function atHouse(more) { const all = await openWorld(flats(), more); const landed = all.world.flyTo("a"); await all.page.play(TIMES.arriveHere + 100); assert.equal(await landed, true); await all.page.play(1500); return all; } // by then the other flat is built too
const layerIn = (scene) => houseIn(scene).more.find((o) => o.visible && o.children.length)?.children ?? [];
const signIn = (scene) => layerIn(scene).find((o) => o.isLineSegments);

// BH-024
test("without WebGL there is no world, no error, and one line that says why", (t) => {
  const said = t.mock.method(console, "info", () => {}); t.mock.method(console, "error", () => {});
  const page = openPage({ webgl: false });
  assert.equal(mountWorld(page.canvas, { flats: flats() }), null);
  assert.equal(said.mock.callCount(), 1); assert.match(said.mock.calls[0].arguments[0], /No 3D city in this browser: .*WebGL/);
  assert.deepEqual([page.frames.size, page.listeners.window.length, page.listeners.canvas.some((l) => l.name === "pointerdown")], [0, 0, false]);
});

// BH-001
test("no frame builds longer than its budget: 8 ms before the first picture, 4 ms beside a moving one", async () => {
  const page = openPage({ cost: 1 }), ring = Array.from({ length: 40 }, (_, i) => ({ outline: square(30 + i * 15, 40, 5), floors: 3 })), spent = [], after = [];
  let ready = null;
  mountWorld(page.canvas, { flats: [{ id: "a", house: invent("a", 0, ring) }, { id: "b", house: invent("b", 3000, ring) }], onReady: (total) => { ready = { ...total }; } });
  assert.equal(page.pictures.length, 0, "nothing is built in the call itself");
  for (let i = 0; i < 400; i++) { const before = page.now; await page.frame(20); (ready ? after : spent).push(page.now - before - 20); }
  assert.equal(Math.max(...spent), 9, "8 steps of 1 ms, and the first look at the clock"); assert.equal(Math.max(...after), 5, "4 steps of 1 ms");
  assert.ok(ready.steps > 2 * 40 && ready.frames >= ready.steps / 8, JSON.stringify(ready));
  assert.deepEqual([ready.longest, ready.slowest], [1, "building houses"]);
});

test("the longest step before the first picture is known by its name", async () => {
  const page = openPage(); page.card.slow = 30;
  const { heard } = await openWorld(flats(), { page });
  assert.equal(heard.ready[0].longest, 60, "a shader is two texts for the graphics card"); assert.match(heard.ready[0].slowest, /^shader of /);
});

test("before the first picture each part is drawn once by itself, one in a frame, then all of them", async () => {
  const page = openPage(), seen = [];
  let ready = false; mountWorld(page.canvas, { flats: flats(), onReady: () => { ready = true; } });
  for (let i = 0; i < 200 && !ready; i++) { const before = page.glimpses.length; await page.frame(); assert.ok(page.glimpses.length - before <= 1, "two in one frame"); }
  assert.equal(ready, true);
  const { g } = houseIn(page.scene), mine = (o) => { while (o && o !== g) o = o.parent; return !!o; };
  for (const { visible } of page.glimpses) seen.push(visible.filter(mine).length);
  assert.deepEqual(seen, [1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 7], "neighbours, windows, solid, glass, lines, storey, glow; an empty shadow map; two kinds of shadow; the whole house");
  assert.deepEqual(page.glimpses.map((p) => p.shadows), [...Array(7).fill(false), true, true, true, true]);
});

test("a graphics card that never says it is ready gets 3 seconds, then the picture comes anyway", async () => {
  const page = openPage(); page.card.compiled = false; const from = page.now;
  const { world } = await openWorld(flats(), { page });
  assert.ok(page.now - from >= 3000 && page.now - from < 4500, `${page.now - from} ms`);
  const { scene } = page; world.dispose(); await page.play(200);
  assert.ok(scene.children.length > 0, "three.js still asks about its shaders, so nothing is taken away yet");
  page.card.compiled = true; await page.play(200); assert.equal(scene.children.length, 0);
});

// BH-002
// changed by the order of 31 December 2026 (D-078, D-120): the first flight takes about 3 s, the one between two buildings 2.2 s.
test("the first flight from the night city to the house by day, then a flight between two flats, each in its time", async () => {
  const { page, world, heard } = await openWorld(flats(), { cross: true }); await page.play(3000);
  assert.deepEqual([heard.labels, world.busy], [[], false], "the start page has no names, and stands still");
  const landed = []; world.flyTo("a").then((yes) => landed.push(yes)); await page.frame(); assert.equal(world.busy, true);
  await page.play(TIMES.arriveHere - 150); assert.deepEqual([landed, heard.labels], [[], []]); await page.play(200); assert.deepEqual(landed, [true]);
  standsAt(page, "house", A); assert.deepEqual(heard.sky.at(-1), DAY);
  assert.deepEqual(heard.labels.map((l) => [l.id, l.title]), [["house", "Flat A"]]);
  world.flyTo("b").then((yes) => landed.push(yes)); await page.play(2100); assert.equal(landed.length, 1); await page.play(200); assert.deepEqual(landed, [true, true]);
  standsAt(page, "house", B); assert.equal(heard.labels[0].title, "Flat B"); assert.equal(world.busy, false);
  assert.equal(page.scene.children.filter((o) => o.isGroup && o.visible).length, 1, "one house in the picture");
});

test("a name stands over its place on the screen", async () => {
  const { page, heard } = await atHouse(), [label] = heard.labels, v = new T.Vector3(label.at.x, label.at.z, -label.at.y).project(page.lens);
  sameNumbers(label, { left: (v.x + 1) * 195, top: (1 - v.y) * 422 }, "label"); assert.equal(label.front, true);
  assert.ok(label.left > 100 && label.left < 290 && label.top > 0 && label.top < 422, "over the house, in the middle of the phone");
});

// changed by the order of 31 December 2026 (D-120): the house changes inside the haze, hidden for 0.4 s at most.
// BH-094
test("the first picture comes out of the haze, and on a flight to another building the house changes inside the haze, hidden for 0.4 s at most", async () => {
  const { page, world } = await openWorld(flats(), { cross: true }), far = () => page.scene.fog.far, dist = shot("land", A, screenOf({ width: 390, height: 844 })).dist;
  near(far(), fogAt(0, dist, 1).far, "in the haze"); await page.play(2500); near(far(), fogAt(0, dist, 0).far, "out of it");
  world.flyTo("a"); await page.play(3000);
  world.flyTo("b"); await page.play(150, 16);
  assert.equal(world.shows("a"), true, "the old building first");
  let hidden = 0;
  for (let i = 0; i < 200; i++) { await page.frame(16); if (!world.shows("a") && !world.shows("b")) hidden += 16; }
  assert.equal(world.shows("b"), true, "and then the new one");
  assert.ok(hidden > 100 && hidden <= 400, `the haze hides the house for ${hidden} ms`);
});

test("another flight takes over: the first one answers false", async () => {
  const { page, world } = await atHouse(), first = world.flyTo("b"); await page.play(TIMES.between / 2, 10); // changed by the order of 27 December 2026, D-040
  const second = world.flyTo("a"); await page.play(TIMES.between + 200);
  assert.deepEqual([await first, await second], [false, true]); standsAt(page, "house", A);
});

test("a flat without a house gets no flight, and one that is new is built on the way", async () => {
  const { page, world } = await atHouse(), before = page.scene.children.length;
  assert.equal(await world.flyTo({ id: "nowhere" }), false); await page.play(200); standsAt(page, "house", A);
  const landed = world.flyTo({ id: "c", name: "New", house: invent("c", -2000) }); await page.play(3300);
  assert.equal(await landed, true); assert.equal(page.scene.children.length, before + 1); standsAt(page, "house", invent("c", -2000));
});

test("a flight asked for before the first picture starts with it", async () => {
  const page = openPage(), sky = []; let landed = null;
  const world = mountWorld(page.canvas, { flats: flats(), onSky: (s) => sky.push(s) }); assert.equal(world.busy, true);
  const old = world.flyTo("b"); world.flyTo("a").then((yes) => { landed = yes; });
  await page.play(7000); assert.equal(await old, false, "only the last one counts"); assert.equal(landed, true); standsAt(page, "house", A); assert.deepEqual(sky.at(-1), DAY);
});

test("a house that cannot be built: the flight comes back, and the page hears false", async (t) => {
  const said = t.mock.method(console, "error", () => {}), { page, world, heard } = await atHouse(), bad = { ...invent("bad", 900), around: [null] };
  const landed = world.flyTo({ id: "bad", house: bad }); await page.play(4500);
  assert.equal(await landed, false); assert.match(said.mock.calls[0].arguments[0], /could not build bad/); standsAt(page, "house", A); assert.equal(heard.labels[0].title, "Flat A");
});

test("if the first house cannot be built the page keeps its still picture, and no call fails", async (t) => {
  t.mock.method(console, "error", () => {}); const page = openPage(); let ready = 0;
  const world = mountWorld(page.canvas, { flats: [{ id: "bad", house: { ...A, around: [null] } }], onReady: () => ready++ }), waiting = world.flyTo("bad");
  await page.play(500); assert.equal(await waiting, false); assert.equal(await world.flyTo("bad"), false);
  world.showLayer("sun"); world.look("city"); world.hear("yard"); world.home(); world.setSheet(100); await page.play(500);
  assert.deepEqual([ready, page.pictures.length, world.busy], [0, 0, false]); world.dispose(); assert.equal(page.frames.size, 0);
});

test("the same flat again: the camera goes back to the house, without a flight", async () => {
  const { page, world } = await atHouse(); world.look("city"); await page.play(1400); standsAt(page, "city", A);
  assert.equal(await world.flyTo("a"), true); await page.play(TIMES.settle + 100); standsAt(page, "house", A);
});

// changed by the order of 27 December 2026, D-040: about 0.4 s each way.
test("night and day: about 0.4 s each way, every change is told once, and a later flight keeps the night", async () => {
  const { page, world, heard } = await atHouse(); heard.sky.length = 0;
  world.setNight(true); await page.play(TIMES.sky - 100); assert.notDeepEqual(heard.sky.at(-1), NIGHT); await page.play(200); assert.deepEqual(heard.sky.at(-1), NIGHT);
  assert.equal(heard.sky.filter((s, i) => i && s.night !== heard.sky[i - 1].night).length, 1); assert.equal(houseIn(page.scene).glow.visible, true);
  const told = heard.sky.length; await page.play(1000); assert.equal(heard.sky.length, told, "no change, no call");
  world.flyTo("b"); await page.play(TIMES.between + 200); assert.equal(heard.sky.length, told); assert.ok(houseIn(page.scene).lamp.intensity > 200, "the lamp of the next flat is on");
  world.setNight(false); await page.play(TIMES.sky + 100); assert.deepEqual(heard.sky.at(-1), DAY); assert.equal(houseIn(page.scene).glow.visible, false);
});

// BH-023
test("reduced motion: the flight, the night and a view are there at once", async () => {
  const page = openPage({ reduced: true }), { world, heard } = await openWorld(flats(), { page });
  near(page.scene.fog.far, fogAt(0, shot("land", A, screenOf({ width: 390, height: 844 })).dist, 0).far, "no haze to come out of");
  world.setNight(false); assert.deepEqual(heard.sky.at(-1), DAY, "in the call itself"); world.setNight(true);
  await page.play(1000); const landed = world.flyTo("b"); await page.frame(); await page.frame(); assert.equal(await landed, true); standsAt(page, "house", B); assert.deepEqual(heard.sky.at(-1), DAY);
  world.setFloorSign("b", { listed: 5, register: 5 }); world.showLayer("ghost"); await page.frame(); standsAt(page, "stack", B, { stack: 19.6 }); // the top of the sign (F3)
  world.showLayer("sun"); await page.play(3000); assert.deepEqual(heard.hours, [], "the sun does not run"); assert.equal(world.busy, false);
  world.flyTo({ id: "c", house: invent("c", -2000) }); world.showLayer("sun"); await page.play(500); standsAt(page, "sun", invent("c", -2000));
});

// BH-005
test("each button: its view, its things in the city, and true only when there is something to show", async () => {
  const { page, world } = await atHouse(), reach = { food: 150, green: 225, kids: 161 };
  const VIEW = { night: ["house"], sun: ["sun"], food: ["near", { reach: reach.food }], green: ["near", { reach: reach.green }], kids: ["near", { reach: reach.kids }], work: ["work", { stop: [100, 0], end: [2000, 0] }], safety: ["area", { area: HERE.area }], money: ["stack"] };
  const THINGS = { night: 1, sun: 2, food: 3, green: 3, kids: 5, work: 6, safety: 2, money: 2 };
  for (const [name, [view, more]] of Object.entries(VIEW)) {
    assert.equal(world.showLayer(name), true, name); await page.play(TIMES.layer + 100);
    standsAt(page, view, A, more); assert.equal(layerIn(page.scene).length, THINGS[name], name);
    assert.equal(houseIn(page.scene).glass.visible, ["night"].includes(name), `${name}: glass only from close by`);
  }
  assert.equal(houseIn(page.scene).solid.visible, false, "the cost stands in the place of the house");
  world.showLayer(null); await page.play(TIMES.close + 100); standsAt(page, "house", A); assert.equal(layerIn(page.scene).length, 0);
  for (const name of ["rooms", "ghost", "nonsense"]) { assert.equal(world.showLayer(name), false, name); await page.play(1600); standsAt(page, "house", A); assert.equal(layerIn(page.scene).length, 0); }
});

test("a button for a flat without data shows the house, and data that comes later counts", async () => {
  const { page, world, heard } = await atHouse(); world.flyTo("b"); await page.play(3200);
  assert.equal(world.showLayer("food"), false); await page.play(1600); standsAt(page, "house", B);
  assert.equal(world.showLayer("food", { shops: [["Late", 100, 0]] }), true); await page.play(1600); standsAt(page, "near", B, { reach: 150 });
  assert.deepEqual(heard.labels.map((l) => l.title), ["Late", "Flat B"]);
  assert.equal(world.showLayer("food"), true, "it is remembered"); assert.equal(world.showLayer("green"), false);
});

test("a button pressed during a flight belongs to the flat it goes to, and shows after the landing", async () => {
  const { page, world } = await atHouse(); world.flyTo("b"); assert.equal(world.showLayer("sun"), true); await page.play(TIMES.between * 0.3, 10); assert.equal(layerIn(page.scene).length, 0, "not on the house that is left"); // changed by the order of 27 December 2026, D-040
  await page.play(TIMES.between + TIMES.layer + 200); standsAt(page, "sun", B); assert.equal(layerIn(page.scene).length, 2);
});

test("a first press on a button finds its shaders ready", async () => {
  const { page, world } = await atHouse(); await page.play(1000);
  const ready = page.card.shaders.length; for (const name of ["night", "food", "work", "sun"]) { world.showLayer(name); await page.play(300); }
  assert.equal(page.card.shaders.length, ready); assert.equal(houseIn(page.scene).more.filter((o) => !o.visible).length, 0, "the samples are gone again");
});

test("the sun runs by itself from 7:00 to 15:30, and stops when somebody takes the slider", async () => {
  const { page, world, heard } = await atHouse(), ball = () => layerIn(page.scene).find((o) => !o.isInstancedMesh), sun = page.scene.children.find((o) => o.isDirectionalLight);
  const at = (hour) => { const [around, up] = solar(hour); return [A.at[0] + Math.sin(around) * Math.cos(up) * 62, Math.sin(up) * 62, -A.at[1] - Math.cos(around) * Math.cos(up) * 62]; };
  world.showLayer("sun"); await page.play(SUN_RUN.after); assert.ok(heard.hours.length <= 1); assert.equal(world.busy, true);
  await page.play(SUN_RUN.ms + 100); near(heard.hours[0], 7, "first", 0.01); assert.equal(heard.hours.at(-1), 15.5); assert.ok(heard.hours.every((h, i) => !i || h >= heard.hours[i - 1]));
  sameNumbers(ball().position.toArray(), at(15.5), "sun", 1e-6); assert.equal(world.busy, false);
  world.setHour(9); await page.frame(); sameNumbers(ball().position.toArray(), at(9), "sun", 1e-6); assert.equal(heard.hours.at(-1), 15.5, "the page knows the hour it asked for");
  const from = sun.position.clone().sub(sun.target.position); near(Math.asin(from.y / 420), solar(9)[1], "its light", 1e-6); near(Math.atan2(from.x, -from.z), solar(9)[0], "its light", 1e-6);
  world.showLayer("sun"); await page.play(2000); const told = heard.hours.length; world.setHour(12); await page.play(1000); assert.equal(heard.hours.length, told);
});

test("the noise bars: the side that is heard beats and comes to the front", async () => {
  const { page, world } = await atHouse(), wide = () => { const m = layerIn(page.scene)[0].instanceMatrix.array; return [m[0], m[16]].map((v) => Math.round(v * 100) / 100); };
  const stands = (side) => { const s = { ...shot("house", A, screenOf({ width: 390, height: 844 })), ...(side && heardFrom(side, A)) }; sameNumbers(page.lens.position.toArray(), eyeOf(s, A).position, String(side), 1e-3); };
  world.hear("yard"); await page.play(1600); stands(null); world.hear(null); // without the bars the camera stays
  world.showLayer("night"); await page.play(1700); assert.deepEqual(wide(), [1, 1]); assert.equal(world.busy, false);
  world.hear("yard"); await page.play(1600); stands("yard"); assert.deepEqual(wide(), [0.55, 1]);
  const drawn = page.pictures.length; await page.play(500); assert.equal(page.pictures.length, drawn + 10, "they beat in every frame"); assert.ok(page.last.shadows, "with their shadows");
  world.hear("street"); await page.play(1600); stands("street"); assert.deepEqual(wide(), [1, 0.55]);
  world.hear(null); await page.frame(); assert.deepEqual(wide(), [1, 1]); const still = page.pictures.length; await page.play(500); assert.equal(page.pictures.length, still);
});

test("the three buttons on top: city, house, and the flat once there is a plan", async () => {
  const { page, world, heard } = await atHouse(); world.showLayer("food"); await page.play(1600);
  world.look("city"); await page.play(1400); standsAt(page, "city", A); assert.equal(layerIn(page.scene).length, 0, "without a layer");
  world.look("flat"); await page.play(1400); standsAt(page, "house", A);
  world.setFlat("a", { ...kreuz, street: "bottom" }); world.look("flat"); await page.play(1400); standsAt(page, "flat", A, { plan: kreuz, side: "bottom" });
  assert.ok(heard.labels.some((l) => l.title === "Kitchen")); assert.equal(houseIn(page.scene).glass.visible, false);
  const kitchen = kreuz.rooms.find((r) => r.name === "Kitchen"), label = heard.labels.find((l) => l.title === "Kitchen"), v = houseIn(page.scene).spot.localToWorld(new T.Vector3(kitchen.at[0], 0.9, kitchen.at[1])).project(page.lens);
  sameNumbers(label, { left: (v.x + 1) * 195, top: (1 - v.y) * 422 }, "the name stands in its room");
});

// BH-006
// changed by the order of 27 December 2026, D-040: the walls stand within 0.8 s.
test("the plan comes while the visitor waits for the rooms: the camera goes in, and the walls rise", async () => {
  const { page, world } = await atHouse(), lift = () => houseIn(page.scene).flat.children.at(-2).scale.y;
  assert.equal(world.showLayer("rooms"), false); await page.play(1600); standsAt(page, "house", A);
  world.setFlat("a", KREUZBERG_FLAT); await page.play(100); assert.ok(lift() < 1, "they rise, they do not jump up"); await page.play(750); assert.equal(lift(), 1);
  await page.play(1600);
  standsAt(page, "flat", A, { plan: kreuz, side: "bottom" }); assert.equal(world.showLayer("rooms"), true);
  assert.equal(partsIn(houseIn(page.scene).flat.children.at(-1)).length, KREUZBERG_FLAT.things.length, "with its furniture");
  world.setFlat("a", null); await page.play(1400); standsAt(page, "house", A); assert.equal(houseIn(page.scene).flat, null, "null takes it out"); assert.equal(houseIn(page.scene).band.visible, true, "and its storey glows again");
});

test("a plan that comes during a flight: inside after the landing, and the walls stand already", async () => {
  const { page, world } = await atHouse(); world.flyTo("b"); world.showLayer("rooms"); await page.play(TIMES.between * 0.3, 10); world.setFlat("b", KREUZBERG_FLAT); await page.play(TIMES.between); // changed by the order of 27 December 2026, D-040
  assert.equal(houseIn(page.scene).flat.children.at(-2).scale.y, 1); await page.play(TIMES.plan); standsAt(page, "flat", B, { plan: kreuz, side: "bottom" });
});

test("a plan for a flat that is not in the picture stands in its house when the visitor comes", async () => {
  const { page, world } = await atHouse(); world.setFlat({ id: "b" }, { ...kreuz }); await page.play(300); standsAt(page, "house", A); assert.equal(houseIn(page.scene).flat, null);
  world.flyTo("b"); await page.play(3200); assert.equal(partsIn(houseIn(page.scene).flat).length > 10, true); near(houseIn(page.scene).spot.rotation.y, flatTurn(B, "top"), "the largest room looks at the street");
});

// BH-008
test("another street turns the flat in place, and the camera turns with it", async () => {
  const { page, world } = await atHouse(), room = () => houseIn(page.scene).spot.localToWorld(new T.Vector3(3, 0, 2)).project(page.lens);
  world.setFlat("a", { ...kreuz, street: "bottom" }); world.look("flat"); await page.play(1400); const before = room(), flat = houseIn(page.scene).flat;
  world.setFlat("a", { ...kreuz, street: "left" }); await page.frame(20);
  near(houseIn(page.scene).spot.rotation.y, flatTurn(A, "left"), "turn"); assert.equal(houseIn(page.scene).flat, flat, "it is the same flat");
  near(room().x, before.x, "the drawing stays where it is", 0.02); await page.play(700); near(room().x, before.x, "and still", 1e-3); near(room().y, before.y, "and still", 1e-3);
  const s = shot("flat", A, screenOf({ width: 390, height: 844 }), { plan: kreuz, side: "left" }); near(turnTo(0, Math.atan2(page.lens.position.x - A.at[0], page.lens.position.z + A.at[1])), turnTo(0, s.yaw), "camera", 1e-6);
  const drawn = page.pictures.length; world.setFlat("a", { ...kreuz }); await page.play(200); assert.equal(page.pictures.length, drawn, "no street said: it stays as it is");
});

// BH-034, BH-042
test("the floor sign: grey, red, gone, and only where the city has no such floor", async () => {
  const { page, world, heard } = await atHouse();
  assert.equal(world.setFloorSign("a", { listed: 2, register: 5 }), false); await page.frame(); assert.equal(signIn(page.scene), undefined);
  assert.equal(world.setFloorSign("a", { listed: 5, register: 5 }), true); await page.frame();
  assert.equal(hex(signIn(page.scene).material.color), "#4a5266"); // a soft sign is grey
  assert.deepEqual(heard.labels.map((l) => l.title).sort(), ["City: 5 floors", "Flat A", "Listing: 5th floor"]); // F3, order of 27 December 2026
  // changed by the plan of 2026-12-25, parts N and S (D-021): a house is 3.2 m plus 2.8 m for each floor
  sameNumbers(edges(signIn(page.scene)).y, [16.8, 19.6], "on top of the house", 1e-5);
  const sign = signIn(page.scene); world.setFloorSign("a", { listed: 5, register: 5 }); await page.frame(); assert.equal(signIn(page.scene), sign, "the same sign is not made again");
  assert.equal(world.showLayer("ghost"), true); await page.play(1600); standsAt(page, "stack", A, { stack: 19.6 }); // the top of the sign (F3)
  world.setFloorSign("a", { listed: 5, register: 5, colour: "red" }); await page.frame(); assert.equal(hex(signIn(page.scene).material.color), "#b8371a");
  assert.equal(world.setFloorSign("a", null), false); await page.frame(); assert.equal(signIn(page.scene), undefined); assert.deepEqual(heard.labels.map((l) => l.title), ["Flat A"]);
  world.setFloorSign("b", { listed: 7, register: 5 }); world.flyTo("b"); await page.play(3200); assert.ok(heard.labels.some((l) => l.title === "Listing: 7th floor"), "a sign waits in its house");
});

// BH-034
test("the floor sign names both figures, whatever floor the listing names", async () => {
  const { page, world, heard } = await atHouse();
  for (const [listed, ordinal] of [[5, "5th"], [6, "6th"], [11, "11th"], [21, "21st"]]) {
    world.setFloorSign("a", { listed, register: 5 }); await page.frame();
    assert.deepEqual(heard.labels.map((l) => l.title).sort(), ["City: 5 floors", "Flat A", `Listing: ${ordinal} floor`], `level ${listed}`);
  }
});

test("the panel on a phone: the house moves into the free part, and the start page stays", async () => {
  const { page, world } = await openWorld(flats()); world.setSheet(400); await page.play(600); standsAt(page, "land", A, {}, { sheet: 0, gap: 30 });
  world.flyTo("a"); await page.play(5300); standsAt(page, "house", A, {}, { sheet: 400 });
  world.setSheet(100); await page.play(600); standsAt(page, "house", A, {}, { sheet: 100 });
});

test("another window: the picture has its size, twice the pixels at most, and the same view", async () => {
  const { page, world } = await atHouse(); assert.deepEqual([page.canvas.width, page.canvas.height], [780, 1688]); near(page.lens.aspect, 390 / 844, "phone");
  page.resize(1280, 800); await page.play(300); assert.deepEqual([page.canvas.width, page.canvas.height], [2560, 1600]); near(page.lens.aspect, 1.6, "desktop"); standsAt(page, "house", A, {}, { width: 1280, height: 800 });
  world.home(); await page.play(2000); page.resize(390, 844); await page.play(100); near(page.lens.view.offsetY, 844 * 0.16, "the start page too", 1e-6);
});

// BH-002
test("a tap makes a flight faster, on the canvas or beside it", async () => {
  for (const tap of [({ world }) => world.faster(), ({ page }) => page.fire("pointerdown", { pointerId: 1, clientX: 5, clientY: 5 })]) {
    const all = await atHouse(); let landed = null; all.world.flyTo("b").then((yes) => { landed = yes; });
    // changed by the order of 27 December 2026, D-040: the tap and the end are shares of the flight
    await all.page.play(TIMES.between / 4, 10); tap(all); await all.page.play((TIMES.between * 0.75) / RUSH - 40, 10); assert.equal(landed, null); await all.page.play(100, 10); assert.equal(landed, true, "3.2 times as fast");
  }
});

test("one finger turns the city, two fingers and the wheel zoom it, and the start page does not zoom", async () => {
  const { page, world } = await atHouse(), eye = () => { const [x, y, z] = [page.lens.position.x - A.at[0], page.lens.position.y - A.z, page.lens.position.z + A.at[1]]; return { yaw: Math.atan2(x, z), dist: page.lens.far - 13000, y }; }, start = eye();
  const down = (pointerId, clientX, clientY = 400) => page.fire("pointerdown", { pointerId, clientX, clientY }), move = (pointerId, clientX, clientY = 400) => page.fire("pointermove", { pointerId, clientX, clientY });
  move(1, 300); await page.frame(); near(eye().yaw, start.yaw, "a finger that is not down");
  down(1, 100); assert.deepEqual(page.canvas.captured, [1]); move(1, 110); await page.frame(); near(eye().yaw, start.yaw - 2 * 10 * 0.0055, "a drag, and it turns on", 1e-6);
  down(1, 110); await page.frame(); const held = eye().yaw; await page.frame(); near(eye().yaw, held, "a finger holds it");
  down(2, 210); move(2, 210); move(2, 310); await page.frame(); near(eye().dist, start.dist / 2, "twice as far apart is twice as close", 1e-6); near(eye().yaw, held, "two fingers do not turn it");
  page.fire("pointerup", { pointerId: 2 }); page.fire("pointercancel", { pointerId: 1 }); move(1, 0); move(2, 0); await page.frame(); near(eye().yaw, held, "fingers are up"); near(eye().dist, start.dist / 2, "fingers are up", 1e-6);
  const wheel = page.fire("wheel", { deltaY: 100 }); await page.frame(); near(eye().dist, (start.dist / 2) * Math.exp(0.12), "wheel", 1e-6); assert.equal(wheel.prevented, true, "the page does not scroll");
  assert.equal(page.canvas.style.touchAction, "none");
  world.home(); await page.play(2000); const { dist } = eye(); page.fire("wheel", { deltaY: 500 }); await page.frame(); near(eye().dist, dist, "start page", 1e-6);
});

test("back to the start page: night over the first flat, and the next flight is a first one again", async () => {
  const { page, world, heard } = await atHouse(); world.flyTo("b"); await page.play(TIMES.between + 200); world.showLayer("sun"); // changed by the order of 27 December 2026, D-040 await page.play(500);
  world.home(); await page.play(TIMES.land + 100); assert.deepEqual(heard.sky.at(-1), NIGHT); assert.deepEqual(heard.labels, []); assert.equal(layerIn(page.scene).length, 0);
  standsAt(page, "land", A, {}, { gap: 8 }); let landed = null; world.flyTo("a").then((yes) => { landed = yes; }); await page.play(TIMES.arriveHere - 100); assert.equal(landed, null); await page.play(200); assert.equal(landed, true); assert.deepEqual(heard.sky.at(-1), DAY);
  const flight = world.flyTo("b"); await page.play(TIMES.between * 0.3, 10); world.home(); assert.equal(await flight, false);
});

test("the start page swings slowly, a still house is not drawn again, and its shadows are not made again", async () => {
  const { page, world } = await openWorld(flats()); await page.play(3000); const x = page.lens.position.x; await page.play(3000); assert.ok(Math.abs(page.lens.position.x - x) > 5, "it swings");
  assert.equal(page.last.shadows, false, "a camera that moves changes no shadow");
  world.flyTo("a"); await page.play(5400); const drawn = page.pictures.length; await page.play(2000); assert.equal(page.pictures.length, drawn);
  page.fire("webglcontextrestored"); await page.frame(); assert.equal(page.pictures.length, drawn + 1); assert.equal(page.last.shadows, true, "after the graphics card lost everything");
  world.setNight(true); await page.play(100); assert.equal(page.last.shadows, true, "another light, other shadows");
});

test("dispose ends everything: no frame, no ear, no thing in the scene, and the memory is back", async () => {
  const left = [];
  for (const more of [flats().slice(0, 1), flats()]) {
    const { page, world } = await openWorld(more); await page.play(3000); world.flyTo("a"); await page.play(5400);
    world.setFlat("a", KREUZBERG_FLAT); world.setFloorSign("a", { listed: 5, register: 5 }); world.showLayer("work"); await page.play(200);
    const { scene } = page, held = page.card.alive.Buffer.size, flight = world.flyTo({ id: "b", house: B }); world.dispose(); world.dispose(); await page.frame();
    assert.ok(held > 40, String(held)); assert.equal(await flight, false);
    assert.deepEqual([page.frames.size, page.listeners.canvas.length, page.listeners.window.length, scene.children.length, world.busy], [0, 0, 0, 0, false]);
    left.push(Object.fromEntries(Object.entries(page.card.alive).map(([name, all]) => [name, all.size]))); assert.ok(page.card.alive.Buffer.size <= 2, "what three.js keeps for itself");
    const drawn = page.pictures.length; world.showLayer("sun"); world.look("city"); world.home(); world.hear("yard"); assert.equal(await world.flyTo("a"), false); await page.play(200); assert.equal(page.pictures.length, drawn, "a call after the end does nothing");
  }
  assert.deepEqual(left[0], left[1], "nothing is left of a second house");
});

test("dispose before the first picture: nobody waits for ever", async () => {
  const page = openPage(); let ready = 0; const world = mountWorld(page.canvas, { flats: flats(), onReady: () => ready++ }), flight = world.flyTo("a"); await page.frame();
  world.dispose(); assert.equal(await flight, false); await page.play(500); assert.deepEqual([ready, page.pictures.length, page.frames.size], [0, 0, 0]);
});

// the approved views, on the phone, with the panel half open
test("the camera of the picture ends where the prototype's does", async () => {
  const page = openPage(), { world } = await openWorld(Object.keys(HOMES).map((id) => ({ id, name: id, places: PLACES[id] })), { page }); world.setSheet(APPROVED.screens.phone.sheet);
  const GO = { house: () => true, near: () => world.showLayer("food", { shops: [["One", 215, 0]] }), work: () => world.showLayer("work"), flat: () => { world.setFlat("kreuzberg", KREUZBERG_FLAT); return world.showLayer("rooms"); } };
  for (const want of APPROVED.eyes.filter((e) => e.view !== "land")) {
    const landed = world.flyTo(want.house); await page.play(7500); assert.equal(await landed, true); assert.equal(GO[want.view](), true); await page.play(2000);
    sameNumbers(page.lens.position.toArray(), want.position, `${want.house} ${want.view}`, 1e-3); sameNumbers(page.lens, { near: want.near, far: want.far }, `${want.house} ${want.view}`, 1e-3);
  }
});
