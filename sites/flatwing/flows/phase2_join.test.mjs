// Where the three parts of the second phase meet: the sun reads the houses out to 300 m and feeds the ranking, the moon has
// one source of truth, a typed floor glows in the 3D, and an added flat with a plan is walked into like a sample.
//
// The page, the register and the 3D are stand-ins: no browser and no network.
import test from "node:test";
import assert from "node:assert/strict";
import { bySide } from "../tests/noise_sun.mjs";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { page as link } from "../agents/page_link.js";
import { registerActions } from "../agents/site-actions.js";
import { sunHours, sunOf } from "../js/sun.js";
import { catchUp, takePlan, turnPlan } from "../js/ui/plan.js";
import { answerTwin, addText, createState, found, learned, openPanel, ranking, setFloor, setWeight, siteSaid, undo } from "../js/ui/store.js";
import { flatView } from "../js/ui/views/flat.js";
import { createBridge } from "../js/ui/world_bridge.js";
import { buildingsAt, ringFigure } from "../js/world/near.js";
import { KREUZBERG_FLAT } from "../js/world/sample_flat.js";
import { registerOf, within } from "../js/world/tests/answers.mjs";

const LIMIT = { timeout: 20_000 };
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const soon = async (turns = 20) => { for (let i = 0; i < turns; i++) await new Promise((done) => setImmediate(done)); };
async function until(what, says) { for (const end = Date.now() + 5000; !what(); ) { assert.ok(Date.now() < end, says); await new Promise((done) => setTimeout(done, 5)); } }

const AT = [392000, 5820000];
const box = (x, y, w, d) => [[x - w / 2, y - d / 2], [x + w / 2, y - d / 2], [x + w / 2, y + d / 2], [x - w / 2, y + d / 2], [x - w / 2, y - d / 2]].map(([e, n]) => [AT[0] + e, AT[1] + n]);
const record = (outline, aog) => ({ geometry: { type: "Polygon", coordinates: [outline] }, properties: { aog, bezgfk: "Wohnhaus" } });
const OWN = box(0, 4, 10, 10); // the address is at its south wall, so that is the street side
const TOWER = box(0, -200, 40, 20); // 190 to 210 m to the south
const TOWN = { features: [record(OWN, 5), record(box(30, 4, 10, 10), 5), record(TOWER, 70)] };
const MATCH = { id: "a1", label: "Turmstraße 21, 10559 Mitte", at: AT, lonLat: [13.3, 52.5], area: "011001" };

const tile = (html, id) => words(new RegExp(`<button class="tile[^"]*" data-action="panel" data-id="${id}"[^>]*>([\\s\\S]*?)</button>`).exec(html)[1].replace(/<svg[^]*?<\/svg>/, ""));
const panel = (html) => words(html.slice(html.indexOf('<div class="pan">'), html.indexOf("<h3>What the city knows")));

/* The sun sees the houses out to 300 m */

// BH-003
test("the ring is a city figure: its houses, none for a ground from somewhere else, and a reason when it did not come", LIMIT, async () => {
  const house = await within(buildingsAt(AT, registerOf(TOWN).get)), ring = await within(ringFigure(house));
  assert.deepEqual([house.value.ground.around.length, ring.value.map((b) => b.floors), ring.date], [1, [70], house.date], "the tower is only in the ring");
  assert.deepEqual((await within(ringFigure({ value: null, source: "x" }))).value, []);
  const half = registerOf(TOWN), cut = await within(buildingsAt(AT, (url) => (url.includes("NOT") ? Promise.reject(new Error("503")) : half.get(url))));
  const failed = await within(ringFigure(cut));
  assert.equal(failed.value, null);
  assert.match(failed.reason, /houses 150 to 300 m away could not be read/);
});

// BH-003, BH-004
test("the sun waits for the ring, and a tall house 200 m to the south takes hours from it", LIMIT, async () => {
  const house = await within(buildingsAt(AT, registerOf(TOWN).get)), ring = await within(ringFigure(house)), near = sunHours(house.value.ground).street;
  assert.equal(sunOf({ city: {}, asking: true }), undefined);
  assert.equal(sunOf({ city: { house }, asking: true }), undefined, "no figure from the nearest houses alone");
  const sun = sunOf({ city: { house, ring }, asking: true });
  assert.ok(near - sun.value.street >= 0.5, `${near} h without the tower, ${sun.value.street} h with it`);
  assert.equal(sunOf({ city: { house, ring }, asking: false }), sun, "worked out once");
  const none = sunOf({ city: { house, ring: { value: null, reason: "gone" } }, asking: false });
  assert.deepEqual([none.value, none.reason], [null, "gone"]);
});

// The 3D of the running page only writes down what it is asked. Its night is told as the real one tells it.
registerHooks({
  resolve: (specifier, context, next) => (specifier === "../world/index.js" && context.parentURL.includes("/world_bridge.js")
    ? { url: `data:text/javascript,${encodeURIComponent("export const mountWorld = (_, options) => globalThis.joinWorld(options);")}`, shortCircuit: true }
    : next(specifier, context)),
});
const POINT = { geometry: { type: "Point", coordinates: AT }, properties: { adressid: "a1", str_name: "Turmstraße", hnr: 21, plz: "10559", ort_name: "Mitte", plr_nr: "01100101" } };

let visits = 0;
/** ring: what the request for the ring waits for. world: the 3D, or null as in a browser without WebGL. */
async function visit(t, { ring = () => {}, world = null } = {}) {
  const drawn = [], made = {}, listeners = {}, register = registerOf(TOWN);
  globalThis.joinWorld = () => null;
  if (world) globalThis.joinWorld = world;
  const element = () => ({ innerHTML: "", textContent: "", value: "", style: {}, classList: { add() {}, remove() {} }, focus() {}, setAttribute() {}, querySelector: () => null });
  const get = (id) => (made[id] ||= element());
  get("c").hidden = true;
  Object.defineProperty(get("pages"), "innerHTML", { get: () => drawn.at(-1) ?? "", set: (html) => drawn.push(html) });
  const document = { body: { className: "", appendChild() {} }, activeElement: null, getElementById: get, querySelector: () => ({ content: "" }), createElement: element, addEventListener: (type, listener) => (listeners[type] = listener) };
  const fetch = async (url) => {
    const u = String(url);
    if (u.includes("propertyName=geom,aog,bezgfk")) {
      if (u.includes("NOT")) await ring();
      const answer = await register.get(u);
      return { ok: true, status: 200, json: async () => answer };
    }
    return { ok: true, status: 200, json: async () => ({ features: u.includes("adressen_berlin") ? [POINT] : [], journeys: [], areas: {}, berlin: {}, groups: [], shops: [] }) };
  };
  for (const [name, value] of Object.entries({ document, fetch })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import(`../js/ui/dom.js?join=${++visits}`);
  await soon();
  const flat = () => link.get().flats.find((f) => f.id === "added-1");
  return {
    drawn, flat, html: () => drawn.at(-1),
    press: async (action, id) => { listeners.click({ target: { closest: (selector) => (selector === "[data-action]" ? { dataset: { action, id } } : null) } }); await soon(3); },
    async add() {
      get("q").value = "Turmstraße 21, 10559 Berlin";
      listeners.submit({ target: {}, preventDefault() {} });
      await until(() => flat()?.city?.house, "the register answered");
      await soon();
    },
  };
}

// BH-003, BH-004
test("in the running page the sun is being worked out until the ring is there, then one figure comes and stays", LIMIT, async (t) => {
  let free;
  const gate = new Promise((done) => (free = done));
  const page = await visit(t, { ring: () => gate });
  await page.add();
  assert.equal(tile(page.html(), "sun"), "looking it up street side");
  await page.press("panel", "sun");
  assert.match(panel(page.html()), /Asking the city of Berlin for the houses that can take the sun/);
  free();
  await until(() => !page.flat().asking, "the ring arrived");
  await soon();
  const right = sunHours({ ...page.flat().city.house.value.ground, around: [...page.flat().city.house.value.ground.around, { outline: TOWER, floors: 70 }] }).street;
  // changed by the check of 2026-12-25 (D-021): a single figure while the floor is not known says that it is the same on every floor
  assert.equal(tile(page.html(), "sun"), `${right} h on every floor street side`);
  const shown = new Set(page.drawn.filter((html) => html.includes('data-id="sun"')).map((html) => tile(html, "sun")).filter((text) => /\d h/.test(text)));
  assert.deepEqual([...shown], [`${right} h on every floor street side`], "no other figure was ever on the page");
});

// BH-003, BH-024
test("a ring that does not come leaves the sun without a figure, and the panel says why", LIMIT, async (t) => {
  const page = await visit(t, { ring: () => Promise.reject(new Error("503")) });
  await page.add();
  await until(() => !page.flat().asking, "the city has answered");
  await page.press("panel", "sun");
  assert.match(panel(page.html()), /No figure: the houses 150 to 300 m away could not be read, and a tall one can take the sun\./);
  assert.equal(tile(page.html(), "sun"), "no figure street side");
});

/* The ranking reads the sun of an added address */

const source = { source: "Sample register", date: "2026-12-24" };
const houseWith = (around) => ({ value: { floors: 5, outline: [OWN], around, ground: { centre: AT, outline: OWN, floors: 5, street: [0, -1], around } }, ...source });
const SUNNY = { house: houseWith([]), ring: { value: [], ...source } };
const DARK = { house: houseWith([{ outline: box(0, -20, 200, 10), floors: 20 }]), ring: { value: [], ...source } };
const NOISE = { value: bySide(40, 55), ...source };
const add = (state, city, asking = false) => { const next = addText(state, "Turmstraße 21, 10559 Berlin"), { id } = next.flats.at(-1); const held = found(next, id, [MATCH]); return learned(held.twin ? answerTwin(held, true) : held, id, city, asking); }; // 26 December: a second flat in the house is a yes
const floored = (state, id = "added-1") => setFloor(state, id, 2);
const ONLY_SUN = { quiet: 0, sun: 1, commute: 0, cost: 0, bike: 0, late: 0 };
const flatOf = (state, id = "added-1") => state.flats.find((f) => f.id === id);
const sideOf = (flat) => flat.open.filter((q) => q.id === "side").map((q) => q.options.map((o) => o.sets));

test("with Sun in the room on, an added address with much sun stands above one with little", () => {
  // changed by the plan of 2026-12-25, parts N and S (D-021): the sun counts once the floor is known
  for (const noise of [{}, { noise: NOISE }]) {
    const state = { ...floored(floored(add(add(createState(), { ...DARK, ...noise }), { ...SUNNY, ...noise })), "added-2"), wants: ONLY_SUN };
    const order = ranking(state).map((r) => r.id);
    assert.ok(order.indexOf("added-2") < order.indexOf("added-1"), order.join());
    const [dark, sunny] = ["added-1", "added-2"].map((id) => ranking(state).find((r) => r.id === id));
    assert.ok(sunny.mid - dark.mid > 20, `${sunny.mid} against ${dark.mid}`);
  }
});

test("the bedroom's side settles the noise and the sun together, as on a sample, whichever of them comes first", () => {
  // changed by the plan of 2026-12-25, parts N and S (D-021): the sun counts once the floor is known
  const { street, yard } = sunOf({ city: SUNNY }, 2).value;
  const both = [[{ night_db: 40, sun_h: yard }, { night_db: 55, sun_h: street }]];
  assert.deepEqual(sideOf(flatOf(floored(add(createState(), { ...SUNNY, noise: NOISE })))), both);
  const quiet = floored(add(createState(), { noise: NOISE }, true));
  assert.deepEqual(sideOf(flatOf(quiet)), [[{ night_db: 40 }, { night_db: 55 }]]);
  assert.deepEqual(sideOf(flatOf(learned(quiet, "added-1", SUNNY, false))), both, "one question, with both");
  assert.deepEqual(sideOf(flatOf(learned(floored(add(createState(), SUNNY, true)), "added-1", { noise: NOISE }, false))), both);

  const told = siteSaid(quiet, "added-1", "side", { answer: { value: "street", source: "site", by: "Sample Homes", date: "2026-12-24" } });
  assert.equal(flatOf(told).facts.night_db.value, 55, "premise");
  const later = flatOf(learned(told, "added-1", SUNNY, false));
  assert.deepEqual([later.facts.night_db.value, later.facts.sun_h.value, sideOf(later)], [55, street, []], "an answer from before counts for the sun, and is not asked again");
});

test("a plan that answered the bedroom before the sun was there counts for the sun too, and turns with the street", () => {
  const plan = structuredClone(KREUZBERG_FLAT), room = plan.rooms.find((r) => r.sides?.includes("top"));
  for (const r of plan.rooms) r.name = null;
  // changed by the plan of 2026-12-25, parts N and S (D-021): the sun counts once the floor is known
  const { street, yard } = sunOf({ city: SUNNY }, 2).value;
  let state = takePlan(floored(add(createState(), { noise: NOISE }, true)), "added-1", { ...plan, street: "top", sleep: room.id });
  state = turnPlan({ ...state, plans: { "added-1": { ...state.plans["added-1"], sleep: room.id } } }, "added-1", "top");
  assert.equal(flatOf(state).got.side.value, "street", "premise");
  state = learned(state, "added-1", SUNNY, false);
  assert.deepEqual([flatOf(state).facts.night_db.value, flatOf(state).facts.sun_h.value], [55, street]);
  assert.match(flatOf(state).facts.sun_h.source, /Our own calculation/);
  state = turnPlan(state, "added-1", "bottom");
  assert.deepEqual([flatOf(state).facts.night_db.value, flatOf(state).facts.sun_h.value], [40, yard]);
  assert.match(flatOf(state).facts.sun_h.source, /Our own calculation/);
  assert.equal(flatOf(undo(setWeight(state, "bike", 1))).facts.sun_h.value, yard, "Undo keeps it");
});

test("a plan read before the city answered counts when only the sun has a figure", () => {
  const plan = structuredClone(KREUZBERG_FLAT), room = plan.rooms.find((r) => r.sides?.includes("top"));
  for (const r of plan.rooms) r.name = null;
  let state = turnPlan(takePlan(floored(add(createState(), {}, true)), "added-1", { ...plan, sleep: room.id }), "added-1", "top");
  state = { ...state, plans: { "added-1": { ...state.plans["added-1"], sleep: room.id } } };
  state = catchUp(learned(state, "added-1", SUNNY, false));
  // changed by the plan of 2026-12-25, parts N and S (D-021): the sun counts once the floor is known
  assert.equal(flatOf(state).facts.sun_h.value, sunOf({ city: SUNNY }, 2).value.street);
  assert.equal(flatOf(state).facts.night_db, undefined);
});

test("an agent that compares flats gets the sun of an added address with its source", async (t) => {
  const actions = new Map(), before = link?.get, { connect } = await import("../agents/page_link.js");
  registerActions({ register: (action) => actions.set(action.name, action) });
  const state = add(createState(), SUNNY);
  connect({ get: () => state, update() {} });
  t.after(() => connect(before ? { get: before } : null));
  const { ranking: rows, sources } = await actions.get("get_comparison").execute();
  const { street, yard } = sunOf({ city: SUNNY }).value;
  // D-014: no sample is listed beside it, so the sun's source stands once, under its name.
  // changed by the check of 2026-12-25 (D-021): the range by side, and that the floor is not known, instead of the middle floor
  assert.equal(rows.find((r) => r.id === "added-1").figures.sun, `street side ${street} h, yard side ${yard} h on 21 March, from the lowest to the highest floor: the floor is not known`);
  assert.match(sources.sun, /^This page: our own calculation from the city of Berlin's building model/);
});

/* The moon */

/** A 3D that tells its night as the real one does: the first flight ends it, but only when land() is called. */
function nightly() {
  const calls = [];
  let land;
  const mountWorld = ({ onReady, onSky }) => {
    const sky = (night) => onSky({ night, themeColor: night ? "#050a1f" : "#b4d0ec" });
    sky(true);
    queueMicrotask(() => onReady({}));
    land = () => sky(false);
    const known = { setNight: (night) => { calls.push(night); sky(night); }, home: () => sky(true), flyTo: () => Promise.resolve(true) };
    return new Proxy({}, { get: (_, name) => known[name] ?? (() => true) });
  };
  return { calls, mountWorld, land: () => land() };
}

// changed by the order of 27 December 2026, D-040: the button switches light only, the night noise is its own question.
// BH-005, BH-088
test("the light button asks the world if it is night: a press while the first flight is still dark is answered, and opens nothing", LIMIT, async (t) => {
  const sky = nightly(), page = await visit(t, { world: sky.mountWorld });
  await page.press("open", "kreuzberg");
  await page.press("sky");
  await page.press("sky");
  assert.notEqual(sky.calls.at(-1), sky.calls.at(-2), "each press switches");
  assert.doesNotMatch(page.html(), /data-action="listen"/, "no night panel");
});

// changed by the order of 27 December 2026, D-040
// BH-005, BH-088
test("after the landing the light button's first press is night, and again after the start page", LIMIT, async (t) => {
  const sky = nightly(), page = await visit(t, { world: sky.mountWorld });
  for (const id of ["kreuzberg", "marzahn"]) {
    await page.press("open", id);
    sky.land();
    await page.press("sky");
    assert.equal(sky.calls.at(-1), true, id);
    assert.doesNotMatch(page.html(), /data-action="listen"/, id);
    await page.press("home");
  }
});

// BH-024
test("without 3D the bridge keeps the night itself: the start page is dark, the first flat is day", async () => {
  const bridge = createBridge({ canvas: null });
  const state = createState();
  await bridge.start(state);
  assert.equal(bridge.toggleNight(), false, "the start page was night");
  assert.equal(bridge.toggleNight(), true);
  bridge.update({ ...state, at: "list" });
  assert.equal(bridge.toggleNight(), false, "All flats before any flat is still the start page's night");
  bridge.update({ ...state, at: "kreuzberg" });
  assert.equal(bridge.toggleNight(), true);
  bridge.update({ ...state, at: "marzahn" });
  assert.equal(bridge.toggleNight(), false, "the next flat keeps the night");
  bridge.update({ ...state, at: null });
  assert.equal(bridge.toggleNight(), false, "back at the start page it is night");
});

/* A typed floor, and a plan that is stood up */

// BH-003
test("a floor typed with a bare address is the storey that glows", LIMIT, async () => {
  const flown = [];
  const mountWorld = (_, { onReady }) => { queueMicrotask(() => onReady({})); return new Proxy({}, { get: (_, name) => (arg) => { if (name === "flyTo") flown.push(arg); return name === "flyTo" ? Promise.resolve(true) : true; } }); };
  const bridge = createBridge({ canvas: { hidden: true }, meta: {}, load: async () => ({ mountWorld }) });
  await within(bridge.start(createState()));
  await soon(3);
  // changed by the plan of 2026-12-25, parts N and S (D-021): a house is 3.2 m plus 2.8 m for each floor
  for (const [text, height, any] of [["Turmstraße 21, 2. OG, 10559 Berlin", 5.6, undefined], ["Turmstraße 21, 10559 Berlin", 8.6, 17.2]]) {
    const typed = addText(createState(), text), { id } = typed.flats.at(-1);
    bridge.update({ ...typed, at: null });
    bridge.update(learned(found(typed, id, [MATCH]), id, SUNNY, false));
    await soon(3);
    assert.deepEqual([flown.at(-1).house.z, flown.at(-1).house.any], [height, any], text);
  }
});

// BH-003, BH-006
test("an added flat whose plan stands in 3D says walk in, one without 3D says that the rooms are in the plan", () => {
  const state = { ...takePlan(add(createState(), SUNNY), "added-1", structuredClone(KREUZBERG_FLAT)), at: "added-1" };
  assert.match(tile(flatView({ ...state, no3d: null }), "rooms"), /^4 rooms walk in$/);
  assert.match(tile(flatView({ ...state, no3d: "webgl" }), "rooms"), /^4 rooms in the plan$/);
});

/* What the look in a browser showed */

// BH-022
test("All flats stands clear of the first tab, and no cover is painted around it", () => {
  const css = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8");
  // D-031: All stands fixed beside the row of flats, which is measured in switcher.test.mjs. No arrow stands between them.
  assert.doesNotMatch(css, /\.tabs \.prev/);
  assert.doesNotMatch(css, /\.tabs \.all::before/); // no cover
});
