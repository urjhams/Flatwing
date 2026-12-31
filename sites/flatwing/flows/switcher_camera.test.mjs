// Item B1 of the order of 27 December 2026 (D-031), the camera's part: when the flat changes, the camera flies to the new
// house, also to an added flat whose house is not built yet or on a slow machine. No blank frame and no jump, no queue of
// flights, the last tap wins, and under "reduce motion" it switches at once.
//
// What a visitor sees is the canvas of the 3D over the flat map (#c over #sky). "A cut" is a canvas that goes while
// nothing fades it. A house is built while the machine is idle. To a house elsewhere it is a flight of about 2.2 s on
// the old path: the house changes inside the haze, hidden 0.4 s at most, with no still picture (D-078, D-120; see flight_cases_test.mjs). Where
// there is no house, or it takes too long, the canvas fades out over the new flat's map (canvas.animate, see
// fading_canvas.mjs) and only then goes. The first tests use the real world on the stage, later ones a stand-in world.
import test from "node:test";
import assert from "node:assert/strict";
import { PATIENCE, createBridge } from "../js/ui/world_bridge.js";
import { createState, found, learned, open, openFit, openPanel } from "../js/ui/store.js";
import { addText } from "./see_flat.mjs";
import { buildingsAt } from "../js/world/near.js";
import { ANSWERS, registerOf, within } from "../js/world/tests/answers.mjs";
import { mountWorld, openPage } from "../js/world/tests/stage.mjs";
import { endsAt, fading } from "./fading_canvas.mjs";

const LIMIT = { timeout: 90_000 };
const real = { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout }; // the stage has a clock of its own
const figureOf = (name) => within(buildingsAt(ANSWERS[name].at, registerOf(ANSWERS[name]).get));
const PLACES = [];
for (const [name, street] of [["kreuzberg", "Oranienstraße"], ["mitte", "Turmstraße"], ["spandau", "Carl-Schurz-Straße"]]) {
  PLACES.push({ street, at: ANSWERS[name].at, figure: await figureOf(name) });
}
const SEEN = { at: [0, 0], scale: 270 / 160, x: 195, y: 182 };

/** An added flat whose address the register has found. Its house comes with house(). */
function addFlat(state, n = 0) {
  const { street, at } = PLACES[n % PLACES.length], line = `${street} ${n + 2}, 10999 Berlin`, next = addText(state, line);
  return found(next, next.flats.at(-1).id, [{ id: `a${n}`, label: line, at }]);
}
const house = (state, id, figure = PLACES[(Number(id.split("-")[1]) - 1) % PLACES.length].figure) => learned(state, id, { house: figure }, false);
/** n added flats with their houses, as they come back from the browser's storage. */
const stored = (n, state = createState()) => Array.from({ length: n }, (_, i) => i).reduce((s, i) => { const added = addFlat(s, i); return house(added, added.flats.at(-1).id); }, state);

assert.equal(stored(8).flats.filter((f) => f.id.startsWith("added") && f.city?.house).length, 8, "premise: eight added flats with their houses");

/* The real world: the bridge and the 3D on the stage */
async function onStage(t, { first = createState(), reduced = false, prepare, onLabels } = {}) {
  t.after(() => Object.assign(globalThis, real));
  const page = openPage({ reduced });
  page.canvas.hidden = true;
  prepare?.(page);
  const fade = fading(page.canvas, () => page.now);
  let state = first, world;
  const bridge = createBridge({ canvas: page.canvas, meta: {}, mapView: () => SEEN, onLabels, load: async () => ({ mountWorld: (...all) => (world = mountWorld(...all)) }) });
  bridge.update(state);
  await within(bridge.start(state));
  t.after(() => world.dispose());
  const frame = async (ms = 50) => { await page.frame(ms); await fade.tick(); };
  const play = async (ms, step = 50) => { for (let passed = 0; passed < ms; passed += step) await frame(step); };
  await page.until(() => !page.canvas.hidden);
  await play(3500);
  return {
    page, fade, bridge, frame, play, get world() { return world; }, get state() { return state; },
    go(change) { state = change(state); bridge.update(state); },
    /** Plays frames and notes each one. */
    async watch(ms, id, step = 50) {
      const seen = [];
      for (let passed = 0; passed < ms; passed += step) {
        await frame(step);
        seen.push({ at: passed + step, hidden: page.canvas.hidden, clear: fade.clear(), house: world.shows(id), pose: page.last.lens.position.toArray().join() });
      }
      return seen;
    },
  };
}
/** How long the haze hid the picture, in frames of 16 ms (BH-094: 400 ms at most). */
const hazed = (seen) => seen.filter((s) => s.clear < 0.15 || (s.now.nothing ?? 0) > 0.5).length * 16;
const assertShort = (seen, what) => assert.ok(hazed(seen) <= 400, `${what}: the haze hides the picture for ${hazed(seen)} ms`);
/** From what is on the screen to this flat: a full picture except for 0.4 s of haze, no still, no fade of the canvas, a camera
 * that moves while the new building shows, and only that flat at the end. */
async function assertFlies(stage, id, within = 2800) {
  const before = stage.weights();
  stage.go((s) => open(s, id));
  const seen = await watchFade(stage, within, before);
  assert.ok(only(seen.at(-1).now, id), `${id} is whole after ${within} ms: ${JSON.stringify(seen.at(-1).now)}`);
  assertShort(seen, id);
  moved(seen, id);
  assert.ok(seen.every((s) => !s.stills), `${id}: a still picture over the flight`);
  assert.deepEqual([stage.page.canvas.hidden, stage.stills.length, stage.fade.made.length], [false, 0, 0]);
}
/** The new building comes down into its place: the camera takes many positions while it is seen. */
const moved = (seen, id) => assert.ok(new Set(seen.filter((s) => s.now[id] > 0).map((s) => s.pose)).size > 20, `${id}: a flight, the new camera moves`);
/** The bridge leaves the picture to the world: the canvas stays, nothing fades it, and the flight is asked for without the map. */
function assertWaits(page, id, what) {
  const flight = page.flights.at(-1);
  assert.deepEqual([flight.to, flight.map, page.canvas.hidden, page.fade.made.length], [id, undefined, false, 0], what);
}

// BH-002, BH-003
test("an added flat that came back from the storage is flown to, also the first time it is opened", LIMIT, async (t) => {
  const stage = await withStills(t, { first: open(stored(2), "kreuzberg") });
  await stage.play(10_000); // the machine is idle
  await assertFlies(stage, "added-2");
});

// BH-002, BH-003
test("an added flat whose house the register gave while another flat was open is flown to", LIMIT, async (t) => {
  const stage = await withStills(t, { first: open(addFlat(createState()), "kreuzberg") });
  stage.go((s) => house(s, "added-1"));
  await stage.play(10_000);
  await assertFlies(stage, "added-1");
});

// BH-002
test("from one added flat to another added flat the camera flies, and back again", LIMIT, async (t) => {
  const stage = await withStills(t, { first: open(stored(2), "marzahn") });
  await stage.play(10_000);
  for (const id of ["added-1", "added-2", "added-1"]) {
    await assertFlies(stage, id);
    await stage.play(5000);
  }
});

// BH-023
test("under reduce motion an added flat that was opened for the first time is there at once", LIMIT, async (t) => {
  const stage = await onStage(t, { first: open(stored(2), "kreuzberg"), reduced: true });
  await stage.play(10_000);
  stage.go((s) => open(s, "added-2"));
  const seen = await stage.watch(1000, "added-2", 16);
  assert.deepEqual([seen[2].hidden, seen[2].house], [false, true], "within three frames");
  assert.equal(new Set(seen.slice(3).map((s) => s.pose)).size, 1, "nothing moves afterwards");
  assert.equal(stage.fade.made.length, 0, "no fade under reduce motion");
});

// BH-002
test("a tap right after the register answered, before the house can be built: a flight, never a cut", LIMIT, async (t) => {
  const stage = await onStage(t, { first: open(addFlat(createState()), "kreuzberg") });
  stage.go((s) => open(house(s, "added-1"), "added-1"));
  assert.equal(stage.page.canvas.hidden, false, "the picture is not taken away at the tap");
  const seen = [];
  for (let i = 0; i < 300; i++) {
    const before = stage.page.canvas.hidden, fades = stage.fade.made.length;
    await stage.frame(50);
    if (stage.page.canvas.hidden && !before) assert.ok(fades > 0, "it goes only after a fade");
    seen.push(!stage.page.canvas.hidden && stage.world.shows("added-1"));
  }
  assert.equal(seen.at(-1), true, "and the new house comes");
});

// BH-002
test("with 8 added flats, one that is not built is still never cut to", LIMIT, async (t) => {
  const stage = await onStage(t, { first: open(stored(8), "kreuzberg") });
  await stage.play(20_000);
  for (const id of ["added-8", "added-1", "added-5"]) {
    const fades = stage.fade.made.length;
    stage.go((s) => open(s, id));
    assert.equal(stage.page.canvas.hidden, false, `${id}: the picture is not taken away at the tap`);
    let went = false;
    for (let i = 0; i < 200; i++) {
      await stage.frame(50);
      went ||= stage.page.canvas.hidden;
    }
    assert.ok(!went || stage.fade.made.length > fades, `${id}: it goes only after a fade`);
    assert.deepEqual([stage.page.canvas.hidden, stage.world.shows(id)], [false, true], `${id} arrives`);
    assert.equal(stage.fade.clear(), true, `${id}: at its full strength`);
  }
});

/* As today, in the real world */

// BH-002
test("between two samples the camera flies, with no fade of the canvas and no map", LIMIT, async (t) => {
  const stage = await withStills(t, { first: open(createState(), "kreuzberg") });
  await stage.play(5000);
  await assertFlies(stage, "marzahn");
});

// BH-002
test("as today and with added flats: three quick taps end at the last one, after the time of one flight", LIMIT, async (t) => {
  const stage = await onStage(t, { first: open(stored(2), "kreuzberg") });
  await stage.play(10_000);
  for (const last of ["marzahn", "added-2"]) {
    for (const id of ["karlshorst", "added-1", last]) { stage.go((s) => open(s, id)); await stage.play(150); }
    const seen = await stage.watch(5000, last);
    assert.equal(seen.at(-1).house, true, `${last} is in the picture: no queue of flights`);
    assert.equal(stage.page.canvas.hidden, false);
    await stage.play(8000);
    assert.equal(stage.world.shows(last), true, "and nothing comes after it");
    assert.equal(stage.fade.clear(), true);
  }
});

// BH-002
test("as today: houses that come in do not move the picture, and do not hold up a tap", LIMIT, async (t) => {
  const stage = await onStage(t, { first: open(addFlat(addFlat(addFlat(createState(), 0), 1), 2), "kreuzberg") });
  await stage.play(5000);
  stage.go((s) => house(house(house(s, "added-1"), "added-2"), "added-3"));
  for (let i = 0; i < 4; i++) { await stage.frame(50); assert.deepEqual([stage.page.canvas.hidden, stage.world.shows("kreuzberg")], [false, true], "the open flat stays"); }
  const before = stage.page.last.lens.position.toArray().join();
  stage.go((s) => open(s, "marzahn"));
  await stage.play(300);
  assert.notEqual(stage.page.last.lens.position.toArray().join(), before, "the flight starts at once");
  await stage.play(3700);
  assert.equal(stage.world.shows("marzahn"), true);
});

// BH-002
test("as today: with 8 added flats the machine comes to rest and the graphics card does not fill up", LIMIT, async (t) => {
  const stage = await onStage(t, { first: open(stored(8), "kreuzberg") });
  await stage.play(30_000);
  const held = () => Object.values(stage.page.card.alive).reduce((sum, set) => sum + set.size, 0), before = held(), drawn = stage.page.glimpses.length;
  await stage.play(20_000);
  assert.deepEqual([held(), stage.page.glimpses.length], [before, drawn], "nothing is built again and again");
  assert.deepEqual([stage.world.shows("kreuzberg"), stage.page.canvas.hidden, stage.fade.made.length], [true, false, 0]);
});

/** How much of what the camera looks at still shows through the haze: 1 all, 0 one plain colour. */
function showing({ scene, lens }) {
  const looksAt = lens.near / 0.02; // eyeOf() in camera.js: the near plane is at this share of the distance
  const k = Math.min(1, Math.max(0, (looksAt - scene.fog.near) / (scene.fog.far - scene.fog.near)));
  return 1 - k * k * (3 - 2 * k); // the linear fog of three.js
}

// BH-002
test("a flight to a house that stands is one plain colour for 0.4 s at most, by day and by night", LIMIT, async (t) => {
  const stage = await onStage(t, { first: open(stored(2), "kreuzberg") });
  await stage.play(10_000);
  for (const [id, night] of [["added-1"], ["added-2"], ["added-1"], ["marzahn"], ["karlshorst"], ["kreuzberg"], ["added-2", true], ["marzahn"], ["added-1"]]) {
    if (night) { stage.bridge.toggleNight(); await stage.play(3000); }
    stage.go((s) => open(s, id));
    let plain = 0;
    for (let passed = 16; passed <= 4000; passed += 16) {
      await stage.frame(16);
      if (showing(stage.page.last) < 0.15) plain += 16;
    }
    assert.equal(stage.world.shows(id), true, `premise: ${id} is there`);
    assert.ok(plain <= 400, `to ${id}: one plain colour for ${plain} ms`);
  }
  assert.equal(stage.fade.made.length, 0, "premise: flights, no cross-fades");
});

// BH-002
test("a tap back to the flat just left, in the middle of the flight, goes on from what is on the screen", LIMIT, async (t) => {
  const stage = await withStills(t, { first: open(stored(2), "kreuzberg") });
  await stage.play(10_000);
  for (const [from, to, night] of [["kreuzberg", "marzahn"], ["added-1", "added-2"], ["kreuzberg", "added-1", true]]) {
    if (night) stage.bridge.toggleNight();
    for (const after of [60, 180, 370, 550, 720]) {
      stage.go((s) => open(s, from));
      await stage.play(6000, 16);
      stage.go((s) => open(s, to));
      await watchFade(stage, after);
      await assertFlies(stage, from);
    }
  }
});

// BH-002, BH-024
test("a tap in the middle of a flight on a house that is not built keeps the picture until that house stands", LIMIT, async (t) => {
  for (const after of [90, 370, 620]) {
    const stage = await withStills(t, { first: open(stored(6), "kreuzberg") });
    await stage.play(20_000);
    assert.equal(stage.world.flies({ id: "added-6" }), false, "premise: the second house is not built");
    stage.go((s) => open(s, "marzahn"));
    await watchFade(stage, after);
    await assertFlies(stage, "added-6", 6000);
  }
});

/* The bridge against a stand-in world: what is seen when the house cannot be ready */

/** built: whether a flight to this flat shows no long haze. reduced: "reduce motion" is on. */
async function setUp(t, { built = () => false, reduced = false, first = createState(), canFade = true } = {}) {
  const calls = [], flights = [], heard = {}, timers = new Map();
  let state = first, ids = 0;
  const before = globalThis.matchMedia;
  Object.assign(globalThis, {
    setTimeout: (f, ms) => { timers.set(++ids, { f, ms }); return ids; }, clearTimeout: (id) => timers.delete(id),
    matchMedia: (query) => ({ matches: reduced && query === "(prefers-reduced-motion: reduce)", addEventListener() {} }),
  });
  t.after(() => Object.assign(globalThis, real, { matchMedia: before }));
  const canvas = { hidden: true, style: {}, addEventListener: (name, f) => { heard[name] = f; } };
  const fade = canFade ? fading(canvas) : null;
  const world = new Proxy({}, { get: (_, name) => (...args) => {
    calls.push([name, ...args]);
    if (name === "flyTo") return new Promise((land) => flights.push({ to: args[0].id ?? args[0], ...args[1], land }));
    return name === "flies" ? built(args[0].id ?? args[0]) : name === "shows" ? false : true;
  } });
  const bridge = createBridge({ canvas, meta: {}, mapView: () => SEEN, load: async () => ({ mountWorld: (_, { onReady }) => { queueMicrotask(() => onReady({})); return world; } }) });
  bridge.update(state);
  await within(bridge.start(state));
  await new Promise(setImmediate);
  return {
    bridge, canvas, fade, flights, heard,
    of: (name) => calls.filter(([n]) => n === name).map(([, ...args]) => args),
    async go(change) { state = change(state); bridge.update(state); await new Promise(setImmediate); },
    async limit() { for (const [id, timer] of [...timers]) if (timer.ms === PATIENCE) { timers.delete(id); timer.f(); } await new Promise(setImmediate); },
  };
}
/** The open flat is a sample whose 3D the visitor sees. */
async function atKreuzberg(t, more = {}) {
  const built = more.built ?? (() => false);
  // the visit begins on the start page, whose night city is in the picture
  const page = await setUp(t, { ...more, first: open(more.first ?? createState(), null), built: (id) => id === "kreuzberg" || built(id) });
  await page.go((s) => open(s, "kreuzberg"));
  assert.equal(page.canvas.hidden, false, "premise: the 3D is in the picture");
  return page;
}
/** The canvas is still there, one short fade takes it away, and then it is gone. */
async function assertFadesOut(page, what) {
  assert.equal(page.canvas.hidden, false, `${what}: not taken away at once, that is a cut`);
  assert.equal(page.fade.running().length, 1, `${what}: one fade`);
  const [out] = page.fade.running();
  assert.equal(endsAt(out), 0, `${what}: to nothing`);
  assert.ok(out.options.duration >= 150 && out.options.duration <= 600, `${what}: soft and short, ${out.options.duration} ms`);
  await page.fade.end();
  assert.equal(page.canvas.hidden, true, `${what}: then the flat map is what stands there`);
}
/** The canvas is there at its full strength, also after every old fade has had its end. */
async function assertStays(page, what) {
  await page.fade.end();
  assert.equal(page.canvas.hidden, false, `${what}: the 3D stays`);
  assert.equal(page.fade.clear(), true, `${what}: and no old fade holds it pale`);
}

// BH-002, BH-024
test("where the house is not ready at the tap the old picture stays: no fade into the map, the world takes it over", LIMIT, async (t) => {
  for (const [what, id, change] of [
    ["an added house that is not built", "added-1", (s) => house(addFlat(s), "added-1")],
    ["a sample on a slow machine", "marzahn", (s) => open(s, "marzahn")],
  ]) {
    const page = await atKreuzberg(t), taken = page.of("uncross").length;
    await page.go(change);
    assertWaits(page, id, what);
    assert.equal(page.of("uncross").length, taken, `${what}: and no still layer is taken away`);
  }
});

// BH-004, BH-024
test("a flat that has no house to fly to, yet or at all, is faded to as well", LIMIT, async (t) => {
  const none = (why) => ({ value: null, source: "register", why });
  for (const [what, change] of [
    ["a pasted listing whose address is still looked up", (s) => addText(s, "Turmstraße 21\n10559 Berlin\nKaltmiete: 700 €\nWohnfläche: 50 m²")],
    ["the house is still asked for", (s) => addFlat(s)],
    ["the register has no house there", (s) => house(addFlat(s), "added-1", none("none"))],
    ["the register did not answer", (s) => house(addFlat(s), "added-1", none("failed"))],
  ]) {
    const page = await atKreuzberg(t);
    await page.go(change);
    await assertFadesOut(page, what);
  }
});

// BH-024
test("a flight that takes too long ends in a cross-fade to the map, not in a cut", LIMIT, async (t) => {
  for (const id of ["added-1", "added-2"]) {
    const page = await atKreuzberg(t, { built: () => true, first: stored(2) });
    await page.go((s) => open(s, id));
    assert.equal(page.fade.made.length, 0, "premise: a flight");
    await page.limit();
    await assertFadesOut(page, id);
    page.flights.at(-1).land(true);
    await new Promise(setImmediate);
    await assertStays(page, `${id} landed`);
  }
});

// BH-002
test("a redraw while a house is waited for starts no second flight and cuts nothing short", LIMIT, async (t) => {
  const stage = await withStills(t, { first: open(stored(8), "kreuzberg") });
  await stage.play(20_000);
  assert.equal(stage.world.flies({ id: "added-8" }), false, "premise: the house is not built");
  const before = stage.weights();
  stage.go((s) => open(s, "added-8"));
  stage.go((s) => ({ ...s }));
  stage.go((s) => openPanel(s, "night"));
  assert.equal(stage.stills.length, 0, "no frozen picture: the camera leaves the old building meanwhile");
  const pose = stage.page.last.lens.position.toArray().join();
  const first = await watchFade(stage, 160, before);
  assert.notEqual(first.at(-1).pose, pose, "it moves");
  stage.go((s) => ({ ...s }));
  const seen = await watchFade(stage, 6000, first.at(-1).now);
  assert.ok(only(seen.at(-1).now, "added-8"), JSON.stringify(seen.at(-1).now));
  assert.deepEqual([stage.page.canvas.hidden, stage.stills.length, stage.fade.made.length], [false, 0, 0]);
});

// BH-002
test("the house that is ready in time is shown, and its limit takes nothing away afterwards", LIMIT, async (t) => {
  for (const [what, change] of [["an added flat", (s) => house(addFlat(s), "added-1")], ["a sample", (s) => open(s, "marzahn")]]) {
    const page = await atKreuzberg(t);
    await page.go(change);
    page.flights.at(-1).land(true);
    await new Promise(setImmediate);
    await page.limit();
    assert.equal(page.fade.made.length, 0, `${what}: no fade`);
    await assertStays(page, what);
  }
});

// BH-002
test("the house that comes after the fade is shown at its full strength", LIMIT, async (t) => {
  const page = await atKreuzberg(t);
  await page.go((s) => house(addFlat(s), "added-1"));
  await page.limit();
  await assertFadesOut(page, "premise: it did not come in time");
  page.flights.at(-1).land(true);
  await new Promise(setImmediate);
  await assertStays(page, "added-1");
});

// BH-002
test("the last tap wins while a house is waited for: back to a flat that stands, the 3D stays", LIMIT, async (t) => {
  for (const back of ["kreuzberg", "karlshorst"]) {
    const page = await atKreuzberg(t, { built: (id) => id !== "added-1", first: stored(1) });
    await page.go((s) => open(s, "added-1"));
    const waited = page.flights.at(-1);
    await page.go((s) => open(s, back));
    assert.equal(page.flights.at(-1).to, back);
    page.flights.at(-1).land(true);
    waited.land(false); // the world gives up the older one
    await new Promise(setImmediate);
    await page.limit();
    assert.equal(page.fade.made.length, 0, `${back}: no fade`);
    await assertStays(page, back);
    await page.go((s) => open(s, "added-1"));
    assert.equal(page.flights.at(-1).to, "added-1", "a flat that was tapped past can still be opened");
  }
});

// BH-002
test("the last tap wins between flats that cannot be ready: no queue, and only the last one can give way to the map", LIMIT, async (t) => {
  const page = await atKreuzberg(t, { first: stored(3) });
  const flown = page.flights.length;
  for (const id of ["added-1", "added-2", "added-3"]) await page.go((s) => open(s, id));
  assert.deepEqual(page.flights.slice(flown).map((f) => f.to), ["added-1", "added-2", "added-3"], "each tap is told at once");
  for (const old of page.flights.slice(flown, -1)) old.land(false);
  await new Promise(setImmediate);
  assertWaits(page, "added-3", "added-3");
  await page.limit();
  await assertFadesOut(page, "one fade at the limit");
  assert.equal(page.fade.made.length, 1, "no queue of fades");
  page.flights.at(-1).land(true);
  await new Promise(setImmediate);
  await assertStays(page, "added-3");
});

/* As today, against the stand-in world */

// BH-002
test("as today: to a house that stands the camera flies, with no fade and no map", LIMIT, async (t) => {
  const page = await atKreuzberg(t, { built: () => true, first: stored(2) });
  for (const id of ["marzahn", "added-1", "added-2"]) {
    await page.go((s) => open(s, id));
    assert.deepEqual([page.flights.at(-1).to, page.flights.at(-1).map, page.canvas.hidden, page.fade.made.length], [id, undefined, false, 0]);
  }
});

// BH-002
test("as today: the same flat with another panel or a redraw neither flies nor fades", LIMIT, async (t) => {
  const page = await atKreuzberg(t);
  const flights = page.flights.length;
  for (const change of [(s) => openPanel(s, "night"), (s) => openPanel(s, "money"), (s) => ({ ...s })]) await page.go(change);
  assert.deepEqual([page.flights.length, page.canvas.hidden, page.fade.made.length], [flights, false, 0]);
});

// BH-023
test("as today and under reduce motion: the picture switches at once, with no fade", LIMIT, async (t) => {
  for (const change of [(s) => house(addFlat(s), "added-1"), (s) => open(s, "marzahn"), (s) => addFlat(s)]) {
    const page = await atKreuzberg(t, { reduced: true });
    await page.go(change);
    assert.deepEqual([page.canvas.hidden, page.fade.made.length], [true, 0]);
  }
  const slow = await atKreuzberg(t, { reduced: true, built: () => true });
  await slow.go((s) => house(addFlat(s), "added-1"));
  await slow.limit();
  assert.deepEqual([slow.canvas.hidden, slow.fade.made.length], [true, 0], "also at the limit of a flight");
});

// BH-024
test("as today: a canvas that was not there, or that lost its graphics card, has nothing to fade", LIMIT, async (t) => {
  const page = await atKreuzberg(t);
  page.heard.webglcontextlost();
  assert.deepEqual([page.canvas.hidden, page.fade.made.length], [true, 0], "an empty canvas goes at once");
  await page.go((s) => house(addFlat(s), "added-1"));
  assert.deepEqual([page.canvas.hidden, page.fade.made.length], [true, 0]);
});

// BH-024
test("as today: a browser that cannot animate shows the flat map at once", LIMIT, async (t) => {
  const page = await atKreuzberg(t, { canFade: false });
  await page.go((s) => house(addFlat(s), "added-1"));
  assert.equal(page.canvas.hidden, true);
});

/* Between two flats of one house the camera flies (0.4 to 0.8 s); between two buildings it flies about 2.2 s, and the
 * house changes inside the haze, hidden 0.4 s at most (D-078, D-120). */

/** The stage with a canvas that can take still layers. weights(): how much of the screen each picture has right now. */
async function withStills(t, more = {}) {
  let ids = [];
  const stills = []; // bottom to top: canvas.after() puts the newest right above the canvas
  const stage = await onStage(t, {
    ...more,
    prepare(page) {
      const who = () => ids.find((id) => stage?.world.shows(id)) ?? null;
      page.canvas.after = (still) => stills.unshift(still);
      page.canvas.ownerDocument = { createElement: () => {
        const still = { style: {}, className: "", setAttribute() {}, remove() { stills.splice(stills.indexOf(still), 1); } };
        still.getContext = () => ({ drawImage: () => { still.of = who(); } });
        return still;
      } };
    },
  });
  ids = stage.state.flats.map((f) => f.id);
  const opacity = ({ style }) => Number(style.opacity === undefined || style.opacity === "" ? 1 : style.opacity);
  return Object.assign(stage, {
    stills,
    weights() {
      const got = {};
      let rest = 1;
      const take = (of, share) => { got[of] = (got[of] ?? 0) + rest * share; rest *= 1 - share; };
      for (const still of [...stills].reverse()) take(still.of, opacity(still));
      take(ids.find((id) => stage.world.shows(id)) ?? "nothing", stage.page.canvas.hidden ? 0 : opacity(stage.page.canvas));
      if (rest > 0.001) got.map = rest;
      return got;
    },
  });
}
/** Frames of 16 ms: the screen is always full (haze aside, see hazed()), and while a house is to be seen no picture's share
 * steps by more than a dissolve of 0.15 s does. */
async function watchFade(stage, ms, last = stage.weights()) {
  const seen = [];
  for (let passed = 16; passed <= ms; passed += 16) {
    await stage.frame(16);
    const now = stage.weights();
    assert.ok(!now.map, `at ${passed} ms the screen is not a full picture: ${JSON.stringify(now)}`);
    if (!now.nothing && !last.nothing) for (const of of new Set([...Object.keys(last), ...Object.keys(now)])) {
      const step = Math.abs((now[of] ?? 0) - (last[of] ?? 0));
      assert.ok(step <= 0.08, `at ${passed} ms ${of} jumps by ${step.toFixed(2)}: ${JSON.stringify(last)} to ${JSON.stringify(now)}`);
    }
    seen.push({ at: passed, now, stills: stage.stills.length, pose: stage.page.last.lens.position.toArray().join(), clear: showing(stage.page.last) });
    last = now;
  }
  return seen;
}
const only = (weights, id) => Math.abs((weights[id] ?? 0) - 1) < 0.001;

// changed by the orders of 31 December 2026 (D-078, D-120): the old flight's path; the house changes inside the haze.
// BH-094
test("between two neighbourhoods the old house goes into the haze and the new one comes out of it while the camera comes down, with no still picture", LIMIT, async (t) => {
  const stage = await withStills(t, { first: open(stored(2), "kreuzberg") });
  await stage.play(10_000);
  for (const [from, to] of [["kreuzberg", "marzahn"], ["marzahn", "added-1"], ["added-1", "added-2"], ["added-2", "karlshorst"]]) {
    const before = stage.weights();
    assert.ok(only(before, from), `premise: ${from}`);
    stage.go((s) => open(s, to));
    const seen = await watchFade(stage, 2800, before);
    const done = seen.find((s) => only(s.now, to));
    assert.ok(done && done.at >= 700 && done.at <= 1600, `${to}: the new house is there after ${done?.at} ms`);
    assert.ok(seen.some((s) => s.now.nothing > 0.5), `${to}: through the haze`);
    assert.ok(seen.every((s) => !s.stills), `${to}: a still picture over the flight`);
    moved(seen, to);
    assertShort(seen, to);
  }
  assert.equal(stage.fade.made.length, 0, "the canvas itself does not fade");
});

// BH-097
test("to a house that is not built yet the old house moves on until the new one stands, then the haze closes and the flight goes on, with no still picture", LIMIT, async (t) => {
  const stage = await withStills(t, { first: open(stored(8), "kreuzberg") });
  await stage.play(20_000);
  for (const to of ["added-8", "added-1", "added-5"]) {
    const before = stage.weights();
    stage.go((s) => open(s, to));
    const seen = await watchFade(stage, 6000, before);
    assert.ok(only(seen.at(-1).now, to), `${to} arrives: ${JSON.stringify(seen.at(-1).now)}`);
    assertShort(seen, to);
    const comes = seen.findIndex((s) => (s.now[to] ?? 0) > 0);
    assert.ok(seen.slice(0, Math.max(0, comes - 45)).every((s) => s.clear > 0.9 && !s.now.nothing), `${to}: no haze while it waits`);
    assert.ok(seen.every((s) => !s.stills), `${to}: a still picture over the flight`);
    assert.ok(new Set(seen.slice(0, 18).map((s) => s.pose)).size > 10, `${to}: the old picture moves from the first moment`);
    moved(seen, to);
    assert.deepEqual([stage.page.canvas.hidden, stage.stills.length], [false, 0]);
    await stage.play(8000);
  }
});

// BH-002
test("a tap in the middle of a fade fades on from what is on the screen, also twice and back", LIMIT, async (t) => {
  const stage = await withStills(t, { first: open(stored(6), "kreuzberg") });
  await stage.play(20_000);
  for (const [taps, after] of [[["marzahn", "kreuzberg"], 200], [["marzahn", "karlshorst"], 64], [["marzahn", "karlshorst", "marzahn"], 320], [["added-6", "marzahn"], 100], [["marzahn", "added-5"], 200], [["added-4", "added-3"], 48]]) {
    stage.go((s) => open(s, "kreuzberg"));
    await stage.play(8000, 16);
    for (const id of taps.slice(0, -1)) { stage.go((s) => open(s, id)); await watchFade(stage, after); }
    const before = stage.weights();
    stage.go((s) => open(s, taps.at(-1)));
    const seen = await watchFade(stage, 6000, before);
    assert.ok(only(seen.at(-1).now, taps.at(-1)), `${taps}: the last tap wins ${JSON.stringify(seen.at(-1).now)}`);
    assert.equal(stage.stills.length, 0);
  }
});

// BH-023
test("under reduce motion the picture switches at once, with no still layer", LIMIT, async (t) => {
  const stage = await withStills(t, { first: open(stored(2), "kreuzberg"), reduced: true });
  await stage.play(10_000);
  for (const to of ["marzahn", "added-2", "kreuzberg"]) {
    stage.go((s) => open(s, to));
    await stage.frame(16); await stage.frame(16); await stage.frame(16);
    assert.ok(only(stage.weights(), to), `${to}: ${JSON.stringify(stage.weights())}`);
    assert.equal(stage.stills.length, 0);
    await stage.play(2000);
  }
});

// BH-002
test("between two flats of one house the camera flies, 0.4 to 0.8 s, with no still layer and no jump of the floor", LIMIT, async (t) => {
  let first = createState();
  for (const floor of [1, 4]) { // two entrances of one house
    first = addText(first, `${PLACES[0].street} ${floor}, 10999 Berlin\n${floor}. OG`);
    const id = first.flats.at(-1).id;
    first = house(found(first, id, [{ id: "one", label: "x", at: PLACES[0].at }]), id, PLACES[0].figure);
  }
  const stage = await withStills(t, { first: open(first, "added-1") });
  await stage.play(10_000);
  for (const to of ["added-2", "added-1"]) {
    const height = () => stage.page.last.lens.position.y, from = height();
    stage.go((s) => open(s, to));
    const seen = [];
    for (let passed = 16; passed <= 1600; passed += 16) { await stage.frame(16); seen.push({ at: passed, y: height(), pose: stage.page.last.lens.position.toArray().join() }); assert.equal(stage.stills.length, 0); }
    const stands = seen.find((s) => s.pose === seen.at(-1).pose).at;
    assert.ok(stands <= 850, `${to}: stands after ${stands} ms`);
    const steps = seen.map((s, i) => Math.abs(s.y - (i ? seen[i - 1].y : from))), whole = Math.abs(seen.at(-1).y - from);
    assert.ok(Math.max(...steps) <= Math.max(0.5, whole * 0.2), `${to}: a step of ${Math.max(...steps).toFixed(1)} of ${whole.toFixed(1)} m`);
    assert.equal(stage.world.shows(to), true);
  }
});

// BH-002
test("between two flats of one house the camera flies also where the second house is not built yet: no still layer", LIMIT, async (t) => {
  let first = stored(3); // as many added houses as stay on the graphics card
  for (const floor of [1, 4]) {
    first = addText(first, `${PLACES[1].street} ${floor + 20}, 10999 Berlin\n${floor}. OG`);
    const id = first.flats.at(-1).id;
    first = house(found(first, id, [{ id: `e${floor}`, label: "x", at: PLACES[0].at }]), id, PLACES[0].figure);
  }
  for (const [from, to] of [["added-4", "added-5"], ["added-5", "added-4"]]) {
    const stage = await withStills(t, { first: open(first, "kreuzberg") });
    await stage.play(20_000);
    stage.go((s) => open(s, from));
    await stage.play(8000);
    assert.equal(stage.world.flies({ id: to }), false, `premise: ${to} is not built`);
    const height = () => stage.page.last.lens.position.y, start = height(), seen = [];
    stage.go((s) => open(s, to));
    for (let passed = 16; passed <= 6000; passed += 16) {
      await stage.frame(16);
      assert.equal(stage.stills.length, 0, `${to}: no still layer, at ${passed} ms`);
      assert.equal(stage.page.canvas.hidden, false);
      seen.push({ at: passed, y: height(), shows: stage.world.shows(to), pose: stage.page.last.lens.position.toArray().join() });
    }
    assert.equal(stage.world.shows(to), true, `${to} arrives`);
    const stands = seen.find((s) => s.pose === seen.at(-1).pose).at, comes = seen.find((s) => s.shows).at;
    assert.ok(stands - comes <= 850, `${to}: the move takes ${stands - comes} ms`);
    const whole = Math.abs(seen.at(-1).y - start), steps = seen.map((s, i) => Math.abs(s.y - (i ? seen[i - 1].y : start)));
    assert.ok(Math.max(...steps) <= Math.max(0.5, whole * 0.2), `${to}: a step of ${Math.max(...steps).toFixed(1)} of ${whole.toFixed(1)} m`);
  }
});

// BH-002
test("to a flat of the same house out of a half faded picture: the old picture stays at that strength, no pop", LIMIT, async (t) => {
  let first = createState();
  for (const floor of [1, 4]) {
    first = addText(first, `${PLACES[0].street} ${floor}, 10999 Berlin\n${floor}. OG`);
    const id = first.flats.at(-1).id;
    first = house(found(first, id, [{ id: "one", label: "x", at: PLACES[0].at }]), id, PLACES[0].figure);
  }
  const stage = await withStills(t, { first: open(first, "added-1") });
  await stage.play(10_000);
  stage.world.flyTo("added-2", { under: 0.4 });
  assert.deepEqual(stage.stills.map((s) => Number(s.style.opacity)), [0.4]);
  await stage.play(3000);
  assert.deepEqual([stage.stills.length, stage.world.shows("added-2")], [0, true]);
});

// BH-002
test("back to the start page from a flat of another neighbourhood: a cross-fade, never haze", LIMIT, async (t) => {
  const stage = await withStills(t, { first: open(createState(), "marzahn") });
  await stage.play(8000);
  stage.go((s) => open(s, null));
  assert.equal(stage.stills.length, 1, "the picture that was there stays on top");
  for (let i = 0; i < 40; i++) { await stage.frame(16); assert.ok(showing(stage.page.last) > 0.9, "no haze"); }
  assert.equal(stage.stills.length, 0);
});

// BH-002
test("a tap while the 3D fades into the flat map goes on from that mix, with no pop back to full strength", LIMIT, async (t) => {
  const before = globalThis.getComputedStyle;
  globalThis.getComputedStyle = () => ({ opacity: "0.4" });
  t.after(() => { globalThis.getComputedStyle = before; });
  const same = await atKreuzberg(t);
  await same.go((s) => house(addFlat(s), "added-1", { value: null, source: "register", why: "none" }));
  assert.equal(same.fade.running().length, 1, "premise: it fades");
  await same.go((s) => open(s, "kreuzberg"));
  assert.deepEqual(same.fade.running().map((a) => a.frames.map((f) => f.opacity)), [[0.4, 1]]);

  const other = await atKreuzberg(t, { built: () => true, first: stored(1) });
  await other.go((s) => house(addFlat(s, 1), "added-2", { value: null, source: "register", why: "none" }));
  await other.go((s) => open(s, "added-1"));
  assert.equal(other.flights.at(-1).under, 0.4, "the world's still layer starts at that strength");
});

// BH-002
test("where the 3D goes, its still layers go with it", LIMIT, async (t) => {
  const page = await atKreuzberg(t, { built: () => true, first: stored(1) });
  await page.go((s) => open(s, "added-1"));
  await page.go((s) => house(addFlat(s, 1), "added-2", { value: null, source: "register", why: "none" }));
  assert.deepEqual(page.of("uncross").at(-1), [false], "with the fade into the map they fade too");
  page.heard.webglcontextlost();
  assert.deepEqual(page.of("uncross").at(-1), [true], "with no graphics card they go at once");
});

// BH-002
test("while the 3D fades into the map of a flat with no house, a redraw starts no second fade and the last tap wins", LIMIT, async (t) => {
  const page = await atKreuzberg(t, { built: () => true, first: stored(1) });
  await page.go((s) => house(addFlat(s, 1), "added-2", { value: null, source: "register", why: "none" }));
  await page.go((s) => ({ ...s }));
  await page.go((s) => openPanel(s, "night"));
  assert.deepEqual([page.canvas.hidden, page.fade.made.length, page.fade.running().length], [false, 1, 1]);
  await page.go((s) => open(s, "added-1"));
  assert.equal(page.flights.at(-1).to, "added-1");
  await assertStays(page, "added-1");
});

// BH-002
test("a tap on a flat of the same house while another one is waited for, then on a third: never a cut", LIMIT, async (t) => {
  const stage = await withStills(t, { first: open(stored(6), "kreuzberg") });
  await stage.play(20_000);
  const before = stage.weights();
  stage.go((s) => open(s, "added-6"));
  stage.go((s) => open(s, "kreuzberg"));
  stage.go((s) => open(s, "added-5"));
  const seen = await watchFade(stage, 6000, before);
  assert.ok(only(seen.at(-1).now, "added-5"), JSON.stringify(seen.at(-1).now));
  assert.equal(stage.stills.length, 0);
});

// BH-002, BH-042: both sides of the merge in one picture: the real world that flies, and the floor sign after it.
test("after a flight from Marzahn to Karlshorst the floor sign stands with both its labels", LIMIT, async (t) => {
  let labels = [];
  const stage = await withStills(t, { first: open(createState(), "marzahn"), onLabels: (all) => { labels = all.map((l) => l.title); } });
  await stage.play(10_000);
  stage.go((s) => openFit(open(s, "karlshorst")));
  assert.equal(stage.stills.length, 0, "premise: it flies, the old building is still drawn live");
  stage.world.showLayer("ghost");
  await stage.play(4000);
  assert.equal(stage.stills.length, 0);
  assert.ok(labels.includes("City: 3 floors") && labels.includes("Listing: 5th floor"), labels.join(" | "));
});

// changed by the orders of 28 and 31 December 2026 (D-058, D-078): the name appears at the end of the flight of 2.2 s.
// BH-094
test("on a flight to another building the new flat's name appears at the end", LIMIT, async (t) => {
  let labels = [];
  const stage = await withStills(t, { first: open(createState(), "kreuzberg"), onLabels: (all) => { labels = all.map((l) => l.title); } });
  await stage.play(10_000);
  for (const [to, name] of [["karlshorst", "Karlshorst"], ["marzahn", "Marzahn"], ["kreuzberg", "Kreuzberg"]]) {
    stage.go((s) => open(s, to));
    let came = null;
    for (let passed = 16; passed <= 2800; passed += 16) {
      await stage.frame(16);
      if (labels.includes(name)) came ??= passed;
    }
    assert.ok(came >= 1600 && came <= 2500, `${name} comes after ${came} ms`);
    await stage.play(2000);
  }
});
