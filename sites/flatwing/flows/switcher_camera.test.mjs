// Item B1 of the order of 27 December 2026 (D-031), the camera's part: when the flat changes, the camera flies to the new
// house, also to an added flat whose house is not built yet or on a slow machine. No blank frame and no jump, no queue of
// flights, the last tap wins, and under "reduce motion" it switches at once.
//
// What a visitor sees is the canvas of the 3D over the flat map (#c over #sky). "A cut" is a canvas that goes while
// nothing fades it. A house that can be ready is built while the machine is idle, and the camera flies to it. Where it
// cannot be ready in time, the canvas fades out over the new flat's map (canvas.animate, see fading_canvas.mjs) and only
// then goes. The first tests use the real world on the stage, the later ones a stand-in world.
import test from "node:test";
import assert from "node:assert/strict";
import { PATIENCE, createBridge } from "../js/ui/world_bridge.js";
import { addText, createState, found, learned, open, openPanel } from "../js/ui/store.js";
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
async function onStage(t, { first = createState(), reduced = false } = {}) {
  t.after(() => Object.assign(globalThis, real));
  const page = openPage({ reduced });
  page.canvas.hidden = true;
  const fade = fading(page.canvas, () => page.now);
  let state = first, world;
  const bridge = createBridge({ canvas: page.canvas, meta: {}, mapView: () => SEEN, load: async () => ({ mountWorld: (...all) => (world = mountWorld(...all)) }) });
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
/** The camera flew there: the canvas was there all the way, nothing faded, it took the time of one flight and it arrived. */
function assertFlew(stage, seen, id, fades) {
  assert.equal(stage.fade.made.length, fades, "a flight needs no cross-fade");
  assert.deepEqual(seen.filter((s) => s.hidden).length, 0, "the canvas never goes: no flat map replaces the picture");
  assert.ok(new Set(seen.map((s) => s.pose)).size > 20, "the camera moves");
  const arrived = seen.find((s) => s.house && s.at >= 1000);
  assert.ok(arrived && arrived.at <= 4500, `one flight, here ${arrived?.at} ms`);
  assert.ok(seen.at(-1).house, "the new house is in the picture");
  assert.equal(stage.world.shows(id), true);
}

// BH-002, BH-003
test("an added flat that came back from the storage is flown to, also the first time it is opened", LIMIT, async (t) => {
  const stage = await onStage(t, { first: open(stored(2), "kreuzberg") });
  await stage.play(10_000); // the machine is idle
  stage.go((s) => open(s, "added-2"));
  assertFlew(stage, await stage.watch(6000, "added-2"), "added-2", 0);
});

// BH-002, BH-003
test("an added flat whose house the register gave while another flat was open is flown to", LIMIT, async (t) => {
  const stage = await onStage(t, { first: open(addFlat(createState()), "kreuzberg") });
  stage.go((s) => house(s, "added-1"));
  await stage.play(10_000);
  stage.go((s) => open(s, "added-1"));
  assertFlew(stage, await stage.watch(6000, "added-1"), "added-1", 0);
});

// BH-002
test("from one added flat to another added flat the camera flies, and back again", LIMIT, async (t) => {
  const stage = await onStage(t, { first: open(stored(2), "marzahn") });
  await stage.play(10_000);
  for (const id of ["added-1", "added-2", "added-1"]) {
    const fades = stage.fade.made.length;
    stage.go((s) => open(s, id));
    assertFlew(stage, await stage.watch(6000, id), id, fades);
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
test("a tap right after the register answered, before the house can be built: a flight or a cross-fade, never a cut", LIMIT, async (t) => {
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
test("as today: between two samples the camera flies, with no fade and no map", LIMIT, async (t) => {
  const stage = await onStage(t, { first: open(createState(), "kreuzberg") });
  await stage.play(5000);
  stage.go((s) => open(s, "marzahn"));
  assertFlew(stage, await stage.watch(6000, "marzahn"), "marzahn", 0);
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
test("no frame of a flight to a house that stands is one plain colour, by day and by night", LIMIT, async (t) => {
  const stage = await onStage(t, { first: open(stored(2), "kreuzberg") });
  await stage.play(10_000);
  for (const [id, night] of [["added-1"], ["added-2"], ["added-1"], ["marzahn"], ["karlshorst"], ["kreuzberg"], ["added-2", true], ["marzahn"], ["added-1"]]) {
    if (night) { stage.bridge.toggleNight(); await stage.play(3000); }
    stage.go((s) => open(s, id));
    let least = 1, at = 0;
    for (let passed = 16; passed <= 4000; passed += 16) {
      await stage.frame(16);
      const now = showing(stage.page.last);
      if (now < least) [least, at] = [now, passed];
    }
    assert.equal(stage.world.shows(id), true, `premise: ${id} is there`);
    assert.ok(least >= 0.15, `to ${id}: ${Math.round(least * 100)} % shows through at ${at} ms`);
  }
  assert.equal(stage.fade.made.length, 0, "premise: flights, no cross-fades");
});

/** Notes at each drawing how much showed through, as it was drawn: building a house changes the fog again afterwards. */
function drawings(t, stage) {
  const seen = [], scene = stage.page.last.scene.constructor.prototype, note = scene.onBeforeRender;
  scene.onBeforeRender = function (renderer, drawn, lens) {
    note.call(this, renderer, drawn, lens);
    if (!renderer.getScissorTest() && !stage.page.canvas.hidden) seen.push(showing({ scene: drawn, lens }));
  };
  t.after(() => { scene.onBeforeRender = note; });
  return seen;
}
/** A tap, another tap `after` ms later, and no drawing of all this is one plain colour. */
async function assertNeverPlain(t, stage, one, two, after) {
  const seen = drawings(t, stage);
  stage.go((s) => open(s, one));
  await stage.play(after, 16);
  stage.go((s) => open(s, two));
  await stage.play(6000, 16);
  const least = Math.min(...seen);
  assert.ok(seen.length > 20, "premise: it was drawn");
  assert.ok(least >= 0.15, `to ${one}, after ${after} ms to ${two}: ${Math.round(least * 100)} % shows through in one frame`);
  assert.deepEqual([stage.page.canvas.hidden, stage.world.shows(two)], [false, true], `${two} arrives`);
}

// BH-002
test("a tap back to the flat just left, in the middle of the flight, shows no plain frame", LIMIT, async (t) => {
  const stage = await onStage(t, { first: open(stored(2), "kreuzberg") });
  await stage.play(10_000);
  for (const [from, to, night] of [["kreuzberg", "marzahn"], ["added-1", "added-2"], ["kreuzberg", "added-1", true]]) {
    if (night) stage.bridge.toggleNight();
    for (const after of [500, 1000, 1200, 1600]) {
      stage.go((s) => open(s, from));
      await stage.play(6000);
      await assertNeverPlain(t, stage, to, from, after);
    }
  }
});

// BH-002, BH-024
test("a tap in the middle of a flight to a house that is not built shows no plain frame before the fade", LIMIT, async (t) => {
  for (const after of [800, 1200, 1600]) {
    const stage = await onStage(t, { first: open(stored(6), "kreuzberg") });
    await stage.play(20_000);
    await assertNeverPlain(t, stage, "marzahn", "added-6", after);
    assert.ok(stage.fade.made.length > 0, "premise: the second house was not built, the 3D cross-faded");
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
test("where the house cannot be ready in time the 3D fades into the flat map: an added flat, a sample on a slow machine", LIMIT, async (t) => {
  for (const [what, change] of [
    ["an added house that is not built", (s) => house(addFlat(s), "added-1")],
    ["a sample on a slow machine", (s) => open(s, "marzahn")],
  ]) {
    const page = await atKreuzberg(t);
    await page.go(change);
    await assertFadesOut(page, what);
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
test("a redraw while the picture fades starts no second fade and cuts nothing short", LIMIT, async (t) => {
  const page = await atKreuzberg(t);
  await page.go((s) => house(addFlat(s), "added-1"));
  await page.go((s) => ({ ...s }));
  await page.go((s) => openPanel(s, "night"));
  assert.deepEqual([page.canvas.hidden, page.fade.made.length], [false, 1]);
  await page.fade.end();
  await page.go((s) => ({ ...s }));
  assert.deepEqual([page.canvas.hidden, page.fade.made.length], [true, 1]);
});

// BH-002
test("the house that is ready while the picture still fades is shown, and the old fade takes nothing away", LIMIT, async (t) => {
  for (const [what, change] of [["an added flat", (s) => house(addFlat(s), "added-1")], ["a sample", (s) => open(s, "marzahn")]]) {
    const page = await atKreuzberg(t);
    await page.go(change);
    assert.equal(page.fade.running().length, 1, `${what}: premise, it fades`);
    page.flights.at(-1).onHouse();
    await assertStays(page, what);
  }
});

// BH-002
test("the house that comes after the fade is shown at its full strength", LIMIT, async (t) => {
  const page = await atKreuzberg(t);
  await page.go((s) => house(addFlat(s), "added-1"));
  await assertFadesOut(page, "premise");
  page.flights.at(-1).onHouse();
  assert.equal(page.canvas.hidden, false);
  await assertStays(page, "added-1");
});

// BH-002
test("the last tap wins while the picture fades: back to a flat that stands, the 3D stays", LIMIT, async (t) => {
  for (const back of ["kreuzberg", "karlshorst"]) {
    const page = await atKreuzberg(t, { built: (id) => id !== "added-1", first: stored(1) });
    await page.go((s) => open(s, "added-1"));
    assert.equal(page.fade.running().length, 1, "premise: it fades");
    await page.go((s) => open(s, back));
    assert.equal(page.flights.at(-1).to, back);
    await assertStays(page, back);
  }
});

// BH-002
test("the last tap wins between flats that cannot be ready: one fade, and only the last house comes", LIMIT, async (t) => {
  const page = await atKreuzberg(t, { first: stored(3) });
  for (const id of ["added-1", "added-2", "added-3"]) await page.go((s) => open(s, id));
  assert.equal(page.flights.at(-1).to, "added-3");
  assert.equal(page.fade.running().length <= 1, true, "no queue of fades");
  assert.equal(page.canvas.hidden, false, "still fading, not cut");
  await page.fade.end();
  assert.equal(page.canvas.hidden, true);
  for (const old of page.flights.slice(1, -1)) old.onHouse?.();
  assert.equal(page.canvas.hidden, true, "a flat that was tapped past brings nothing");
  page.flights.at(-1).onHouse();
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
