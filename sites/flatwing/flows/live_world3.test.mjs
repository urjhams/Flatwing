// An added address never leaves the visitor with an empty 3D area. The flat map stands until its house is built (plan part D1,
// plan_d1.test.mjs). A flight to a house that is built goes through the haze, and its clock goes on by at most 250 ms per
// frame. When the house is not in the picture some seconds after such a flight was asked for, the flat map stands there too.
//
//   js/world/index.js       shows(flat): the house of this flat can be seen
//   js/ui/world_bridge.js   PATIENCE, and why(flat), which says "soon" again until the landing
//   js/ui/dom.js            the sentence under the flat map
import test from "node:test";
import { TIMES } from "../js/world/camera.js";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { PATIENCE, createBridge } from "../js/ui/world_bridge.js";
import { addText, createState, found, learned, open, openPanel } from "../js/ui/store.js";
import { NO_3D } from "../js/ui/views/flat.js";
import { page as link } from "../agents/page_link.js";
import { houseFrom } from "../js/world/houses.js";
import { buildingsAt } from "../js/world/near.js";
import { ANSWERS, registerOf, within } from "../js/world/tests/answers.mjs";
import { mountWorld, openPage, openWorld } from "../js/world/tests/stage.mjs";
import { fading } from "./fading_canvas.mjs";

const LIMIT = { timeout: 60_000 };
const real = { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout }; // the stage has a clock of its own
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const FIGURE = await within(buildingsAt(ANSWERS.kreuzberg.at, registerOf(ANSWERS.kreuzberg).get));
const ADDRESS = { id: "a1", label: "Oranienstraße 25, 10999 Kreuzberg", at: ANSWERS.kreuzberg.at };
const placed = (state) => { const next = addText(state, "Oranienstraße 25, 10999 Berlin"); return found(next, next.flats.at(-1).id, [ADDRESS]); };
const told = (state) => learned(state, state.flats.at(-1).id, { house: FIGURE }, false);

/** The bridge with the real world on the stage. frame: how long this machine needs for one picture, in ms. */
async function onStage(t, { reduced = false } = {}) {
  const page = openPage({ reduced }), changes = [];
  t.after(() => Object.assign(globalThis, real));
  page.canvas.hidden = true;
  let state = createState(), world;
  const mount = (...all) => (world = mountWorld(...all));
  const bridge = createBridge({ canvas: page.canvas, meta: {}, onLabels: () => {}, onChange: () => changes.push(1), load: async () => ({ mountWorld: mount }) });
  await within(bridge.start(state));
  await page.until(() => !page.canvas.hidden);
  await page.play(3000);
  t.after(() => world.dispose());
  return { page, bridge, changes, world, why: () => bridge.why(state.flats.at(-1)), go(change) { state = change(state); bridge.update(state); } };
}

/* The real world */

// BH-002, BH-024
test("a machine that needs a second for each picture: the flat map stands there until the house does, then the 3D comes back", LIMIT, async (t) => {
  const { page, world, changes, go, why } = await onStage(t), fade = fading(page.canvas, () => page.now);
  go((s) => told(placed(s)));
  const id = "added-1", from = page.now, seen = [];
  // changed by plan part D1: no flight through the haze to a house that is not built, the flat map stands from the start
  // changed by item B1 of 27 December (D-031): the 3D fades into the map instead of going at once
  assert.deepEqual([page.canvas.hidden, fade.running().length, why()], [false, 1, "soon"], "the old picture fades out, it does not cut");
  for (let i = 0; i < 400 && (!seen.length || world.busy || page.canvas.hidden); i++) {
    await page.frame(1000);
    await fade.tick();
    seen.push({ ms: page.now - from, map: page.canvas.hidden, house: world.shows(id), why: why() });
  }
  const dark = seen.filter((s) => !s.house);
  // changed by plan part D1: behind the map nothing is drawn, so the house is there sooner than the 13 pictures of before
  assert.ok(dark.length > 5, `premise: the house takes long here, ${dark.length} pictures`);
  assert.deepEqual(dark.filter((s) => !s.map), [], "no empty picture");
  assert.ok(seen.every((s) => ["soon", "slow"].includes(s.why) === s.map), "the page can say so");
  assert.deepEqual([seen.at(-1).map, seen.at(-1).house, why()], [false, true, null], "it arrives");
  // changed by the judge's defect 8: a 3D that is only late is no news at a limit
  assert.equal(changes.length, 2, "ready, the 3D");
});

// BH-002
test("a machine that keeps up shows the flat map for less than a second, and then the house without a break", LIMIT, async (t) => {
  const { page, world, changes, go } = await onStage(t), fade = fading(page.canvas, () => page.now);
  go((s) => told(placed(s)));
  // changed by item B1 of 27 December (D-031): the old picture fades out, it does not cut
  assert.deepEqual([page.canvas.hidden, fade.running().length], [false, 1]);
  // changed by plan part D1: the map stands while the house is built, where the dark flight was
  let waited = 0;
  for (let i = 0; i < 600; i++) {
    await page.frame(1000 / 60 * 2);
    await fade.tick();
    waited += !world.shows("added-1");
    // the 3D is only ever clear with the new house in it: else it fades, or the map stands there
    if (!fade.running().length) assert.equal(page.canvas.hidden, !world.shows("added-1"));
  }
  assert.ok(waited > 0 && waited < 30, `${waited} frames`);
  assert.deepEqual([page.canvas.hidden, changes.length], [false, 2]);
});

test("the world says whose house can be seen: not in the haze, and not the one before", LIMIT, async (t) => {
  t.after(() => Object.assign(globalThis, real));
  const { page, world } = await openWorld([{ id: "kreuzberg", name: "K" }]);
  assert.equal(world.shows("kreuzberg"), false, "the first picture comes out of the haze");
  await page.play(3000);
  assert.deepEqual([world.shows("kreuzberg"), world.shows("added-1")], [true, false]);
  const flat = { id: "added-1", name: "A", house: houseFrom({ ...FIGURE.value.ground, id: "added-1", later: true }) };
  const landed = world.flyTo(flat);
  // changed by the order of 27 December 2026, D-040: a flight takes at most 0.8 s, so the moment is a share of it
  // changed by the order of 28 December 2026, D-058: no haze. The house changes at 0.32 of the flight (SWAP).
  await page.play(TIMES.arriveThere * 0.2, 10); // the camera leaves: the old house is still seen, the new one not yet
  assert.deepEqual([world.shows("kreuzberg"), world.shows(flat)], [true, false]);
  // changed by the order of 31 December 2026, D-078: on the old path the house changes later and under haze
  await page.play(TIMES.arriveThere * 0.4, 10); // after the change: the reverse
  assert.deepEqual([world.shows("kreuzberg"), world.shows(flat)], [false, true]);
  await page.play(7000);
  assert.equal(await within(landed), true);
  assert.deepEqual([world.shows("kreuzberg"), world.shows(flat), world.shows("added-1")], [false, true, true]);
  world.dispose();
});

/* The bridge, against a stand-in world whose flights end when the test says so */
async function setUp(t) {
  const timers = new Map(), calls = [], flights = [], heard = {}, changes = [];
  let ids = 0;
  Object.assign(globalThis, { setTimeout: (f, ms) => { timers.set(++ids, { f, ms }); return ids; }, clearTimeout: (id) => timers.delete(id) });
  t.after(() => Object.assign(globalThis, real));
  const canvas = { hidden: true, addEventListener: (name, f) => { heard[name] = f; } };
  let shown = false, state = createState();
  const load = async () => ({ mountWorld: (_, { onReady }) => {
    queueMicrotask(() => onReady({}));
    return new Proxy({}, { get: (_, name) => (...args) => {
      calls.push([name, ...args]);
      return name === "shows" ? shown : name === "flyTo" ? new Promise((done) => flights.push(done)) : true;
    } });
  } });
  const bridge = createBridge({ canvas, meta: {}, load, onChange: () => changes.push(1) });
  await within(bridge.start(state), 5000);
  const soon = () => new Promise(setImmediate);
  await soon();
  return {
    canvas, changes, flights, heard, soon,
    of: (name) => calls.filter(([n]) => n === name).map(([, ...args]) => args),
    why: (at = -1) => bridge.why(state.flats.at(at)),
    show(value) { shown = value; },
    waits: () => [...timers.values()].map(({ ms }) => ms),
    async limit() { const due = [...timers.values()]; timers.clear(); for (const { f } of due) f(); await soon(); },
    async go(change) { state = change(state); bridge.update(state); await soon(); },
    async land(i, landed = true) { flights[i](landed); await soon(); },
  };
}

// BH-024
test("at the limit the canvas goes when the house cannot be seen, and stays when it can", LIMIT, async (t) => {
  const page = await setUp(t), fade = fading(page.canvas);
  await page.go((s) => told(placed(s)));
  assert.deepEqual([page.waits(), page.canvas.hidden], [[PATIENCE], false]);
  await page.limit();
  // changed by item B1 of 27 December (D-031): at the limit the 3D fades into the map instead of going at once
  assert.deepEqual([page.canvas.hidden, fade.running().length], [false, 1]);
  await fade.end();
  assert.deepEqual([page.canvas.hidden, page.why(), page.changes.length], [true, "soon", 2]);
  await page.go((s) => ({ ...s }));
  assert.deepEqual([page.canvas.hidden, page.of("flyTo").length], [true, 1], "a redraw does not fly again");
  await page.land(0);
  assert.deepEqual([page.canvas.hidden, page.why(), page.changes.length, page.of("flyTo").length], [false, null, 3, 1]);

  const seen = await setUp(t);
  seen.show(true);
  await seen.go((s) => told(placed(s)));
  await seen.limit();
  await seen.land(0);
  assert.deepEqual([seen.canvas.hidden, seen.why(), seen.changes.length], [false, null, 1]);
});

test("a flight that lands in time ends the wait, a sample has none, and nothing late comes from a flight that is over", LIMIT, async (t) => {
  const page = await setUp(t);
  await page.go((s) => told(placed(s)));
  await page.land(0);
  assert.deepEqual([page.waits(), page.why()], [[], null]);
  await page.go((s) => open(s, "kreuzberg"));
  assert.deepEqual(page.waits(), []);

  await page.go((s) => open(s, "added-1"));
  await page.limit();
  assert.equal(page.why(), "soon");
  await page.go((s) => open(s, "kreuzberg"));
  // changed by plan part D1: while a map is what the visitor sees, the 3D of the next flat takes over from that flat's map
  assert.equal(page.canvas.hidden, true, "a sample has its own map, until its house is in the picture");
  await page.land(3);
  assert.deepEqual([page.canvas.hidden, page.why()], [false, null], "a sample has the canvas, and the next flight a new wait");
  await page.go((s) => open(s, "added-1"));
  await page.go((s) => open(s, null));
  assert.deepEqual([page.waits(), page.canvas.hidden], [[], false], "the start page has its night city");
  await page.land(2, false);
  assert.equal(page.why(), null);
});

test("a house that cannot be built after the limit is said to be that, and an open layer comes back with the 3D", LIMIT, async (t) => {
  const page = await setUp(t);
  await page.go((s) => told(placed(s)));
  await page.limit();
  await page.land(0, false);
  assert.deepEqual([page.canvas.hidden, page.why()], [true, "broken"]);

  const layer = await setUp(t);
  await layer.go((s) => openPanel(told(placed(s)), "sun"));
  await layer.limit();
  await layer.land(0);
  assert.equal(layer.of("showLayer").at(-1)[0], "sun");
});

// BH-024
test("the browser takes the graphics card away: the flat map stands there until it gives it back", LIMIT, async (t) => {
  const page = await setUp(t);
  await page.go((s) => told(placed(s)));
  await page.land(0);
  page.heard.webglcontextlost();
  assert.deepEqual([page.canvas.hidden, page.why()], [true, "soon"]);
  page.heard.webglcontextrestored();
  assert.deepEqual([page.canvas.hidden, page.why(), page.changes.length], [false, null, 3]);
});

/* The running page */
const WORLD = `export function mountWorld(canvas, options) {
  queueMicrotask(() => options.onReady({}));
  return new Proxy({}, { get: (_, name) => () => (name === "shows" ? false : name === "flyTo" ? new Promise((done) => { globalThis.slowWorld.land = done; }) : true) });
}`;
registerHooks({
  resolve: (specifier, context, next) => (specifier === "../world/index.js" && context.parentURL.includes("/world_bridge.js")
    ? { url: `data:text/javascript,${encodeURIComponent(WORLD)}`, shortCircuit: true }
    : next(specifier, context)),
});
const POINT = { geometry: { type: "Point", coordinates: ANSWERS.kreuzberg.at }, properties: { adressid: "o25", str_name: "Oranienstraße", hnr: 25, plz: "10999", ort_name: "Kreuzberg", plr_nr: "02300314" } };

// BH-024
test("in the running page the sheet says that the house is being drawn over the flat map, and stops saying it at the landing", LIMIT, async (t) => {
  const slow = (globalThis.slowWorld = {}), limits = [], made = {}, listeners = {};
  const element = () => ({ innerHTML: "", textContent: "", value: "", style: {}, classList: { add() {}, remove() {} }, focus() {}, setAttribute() {}, querySelector: () => null });
  const get = (id) => (made[id] ||= element());
  get("c").hidden = true;
  const document = { body: { className: "", appendChild() {} }, activeElement: null, getElementById: get, querySelector: () => ({ content: "" }), createElement: element, addEventListener: (type, listener) => (listeners[type] = listener) };
  const fetch = async (url) => {
    const u = String(url), answer = u.includes("propertyName=geom,aog,bezgfk") ? ANSWERS.kreuzberg : { features: u.includes("adressen_berlin") ? [POINT] : [], journeys: [], areas: {}, berlin: {}, groups: [] };
    return { ok: true, status: 200, json: async () => answer };
  };
  const setTimeout = (f, ms, ...more) => (ms === PATIENCE ? limits.push(f) : real.setTimeout(f, ms, ...more));
  for (const [name, value] of Object.entries({ document, fetch, setTimeout })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  const until = async (what) => { for (let i = 0; !what(); i++) { assert.ok(i < 1000, "it never happened"); await new Promise((done) => real.setTimeout(done, 5)); } };
  await import("../js/ui/dom.js?slow");
  await until(() => !get("c").hidden);
  get("q").value = "Oranienstraße 25, 10999 Berlin";
  listeners.submit({ target: {}, preventDefault() {} });
  await until(() => slow.land && !link.get().flats.at(-1).asking);
  // changed by plan part D1: the map stands without a limit, and the words are in the sheet: a line more under the map made it smaller
  assert.equal(limits.length, 0);
  const map = () => words(get("sky").innerHTML);
  assert.equal(get("c").hidden, true);
  assert.match(get("sky").innerHTML, /class="own"/, "the flat map");
  assert.match(words(get("pages").innerHTML), /Drawing the house\.\.\./);
  assert.match(map(), /Berlin city register of buildings \(ALKIS\), read/, "with its source");
  slow.land(true);
  await until(() => !get("c").hidden);
  assert.doesNotMatch(words(get("pages").innerHTML), /Drawing the house/);
});
