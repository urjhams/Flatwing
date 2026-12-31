// The 3D for any Berlin address: an added flat gets the views of a sample as soon as the register has given its house and
// its neighbours. Until then, and where there is none, the flat map stays and one sentence says why.
//
//   js/world/near.js        asks the register, tested in ../js/world/tests/near.test.mjs
//   js/world/index.js       draws the house, tested in ../js/world/tests/live.test.mjs
//   js/ui/world_bridge.js   why(flat): why a flat is not in 3D, or null
//
// The document, the world and the city's server are stand-ins: no browser and no network. The answer of the register is a
// real one (Oranienstraße 25, saved on 24 December 2026).
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { createBridge } from "../js/ui/world_bridge.js";
import { correct, createState, found, learned, open, openFit, openPanel } from "../js/ui/store.js";
import { flatView, NO_3D } from "../js/ui/views/flat.js";
import { KREUZBERG_FLAT } from "../js/world/sample_flat.js";
import { page as link } from "../agents/page_link.js";
import { ANSWERS, within } from "../js/world/tests/answers.mjs";
import { addText } from "./see_flat.mjs";

const LIMIT = { timeout: 20_000 };
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const soon = async (turns = 20) => { for (let i = 0; i < turns; i++) await new Promise((done) => setImmediate(done)); };

/* The bridge, against a stand-in world */
const AT = [392000, 5820000];
const square = (x, r = 8) => [[x - r, -r], [x + r, -r], [x + r, r], [x - r, r]].map(([e, n]) => [AT[0] + e, AT[1] + n]);
const GROUND = { centre: AT, outline: square(0), floors: 4, street: [0, -1], around: [{ outline: square(40), floors: 3 }] };
const ADDRESS = { id: "a1", label: "Turmstraße 21, 10559 Mitte", at: AT };
const HOUSE_FIGURE = { value: { floors: 4, outline: [GROUND.outline], around: GROUND.around, ground: GROUND }, source: "register", date: "2026-12-24" };
const LISTING = "Turmstraße 21\n10559 Berlin\n2. OG\nKaltmiete: 700 €\nWohnfläche: 50 m²\nFernwärme";

const added = (state = createState(), text = "Turmstraße 21, 10559 Berlin") => addText(state, text);
const placed = (state) => found(state, state.flats.at(-1).id, [ADDRESS]);
const told = (state, house = HOUSE_FIGURE, id = "added-1") => learned(state, id, { house }, false);

async function setUp({ state = createState(), flight = () => Promise.resolve(true), world = true } = {}) {
  const calls = [], canvas = { hidden: true }, changes = [];
  const mountWorld = (_, { onReady }) => {
    if (!world) return null;
    queueMicrotask(() => onReady({}));
    return new Proxy({}, { get: (_, name) => (...args) => { calls.push([name, ...args]); return name === "flyTo" ? flight(args[0]) : true; } });
  };
  const bridge = createBridge({ canvas, meta: { content: "" }, load: async () => ({ mountWorld }), onChange: () => changes.push(1) });
  await within(bridge.start(state));
  await soon(3);
  let now = state;
  return {
    canvas, bridge, changes,
    of: (name) => calls.filter(([n]) => n === name).map(([, ...args]) => args),
    why: () => bridge.why(now.flats.at(-1)),
    async go(change) { now = change(now); bridge.update(now); await soon(3); return now; },
  };
}

// BH-002, BH-003
test("an added address flies to its own house as soon as the register has given it, once", LIMIT, async () => {
  const page = await setUp();
  await page.go((s) => added(s));
  assert.equal(page.why(), "soon");
  await page.go(placed);
  assert.deepEqual([page.canvas.hidden, page.of("flyTo").length, page.why()], [true, 0, "soon"], "the flat map stays until then");
  await page.go((s) => told(s));
  const [[flat], ...more] = page.of("flyTo");
  assert.equal(more.length, 0);
  // changed by the plan of 2026-12-25, parts N and S (D-021): a house is 3.2 m plus 2.8 m for each floor
  assert.deepEqual([flat.id, flat.name, flat.house.id, flat.house.top, flat.house.street], ["added-1", "Turmstraße 21", "added-1", 14.4, [0, -1]]);
  assert.equal(flat.house.around.length + flat.house.rest.length, 1, "with its neighbour");
  assert.deepEqual([page.canvas.hidden, page.why()], [false, null]);
  await page.go((s) => ({ ...s }));
  assert.equal(page.of("flyTo").length, 1, "a redraw does not fly again");
  await page.go((s) => openPanel(s, "sun"));
  assert.equal(page.of("showLayer").at(-1)[0], "sun");
  await page.go((s) => open(s, "list"));
  assert.deepEqual(page.of("look").at(-1), ["city"]);
});

// BH-003
test("a visitor who leaves before the register answers gets no late flight, and the house when coming back", LIMIT, async () => {
  for (const [where, left] of [["the start page", null], ["a sample", "kreuzberg"], ["All flats", "list"]]) {
    const page = await setUp();
    await page.go((s) => placed(added(s)));
    await page.go((s) => open(s, left));
    const before = page.of("flyTo").length;
    await page.go((s) => told(s));
    // changed by the judge's defect 9: on All flats the picture goes to the first flat of the list, as soon as its house is known
    assert.equal(page.of("flyTo").length, before + (left === "list" ? 1 : 0), where);
    await page.go((s) => open(s, "added-1"));
    assert.equal(page.of("flyTo").at(-1)[0].id, "added-1", where);
  }
});

// BH-024
test("each reason why there is no 3D is known by its name, and the canvas stays away", LIMIT, async () => {
  const none = (why) => ({ value: null, source: "register", why });
  for (const [figure, why] of [[none("late"), "late"], [none("failed"), "failed"], [none(), "failed"], [none("none"), "none"], [{ ...HOUSE_FIGURE, value: { outline: [square(0)], around: [], ground: null } }, "floors"]]) {
    const page = await setUp();
    await page.go((s) => told(placed(added(s)), figure));
    assert.deepEqual([page.why(), page.canvas.hidden, page.of("flyTo").length], [why, true, 0]);
  }
  const page = await setUp();
  await page.go((s) => added(s, "Schöne Wohnung in 10559 Berlin\nKaltmiete: 700 €\nWohnfläche: 50 m²"));
  assert.equal(page.why(), "address", "a listing without a house");
  await page.go((s) => found(added(s), "added-2", [ADDRESS, { ...ADDRESS, id: "a2" }]));
  assert.equal(page.why(), "address", "the visitor has to say which house first");
  assert.equal(page.bridge.why(createState().flats[0]), null, "a sample always has its house");
});

// BH-024
test("a browser without 3D: the reason is that, and the page is told once", LIMIT, async () => {
  const page = await setUp({ world: false });
  await page.go((s) => told(placed(added(s))));
  assert.deepEqual([page.why(), page.canvas.hidden, page.changes.length], ["webgl", true, 1]);
});

// BH-024
test("a house the world cannot build gives the flat map back; a flight another one took over does not", LIMIT, async () => {
  const page = await setUp({ flight: async (flat) => flat === "kreuzberg" });
  const before = page.changes.length;
  await page.go((s) => told(placed(added(s))));
  assert.deepEqual([page.why(), page.canvas.hidden, page.changes.length], ["broken", true, before + 1]);
  const ends = [], over = await setUp({ flight: () => new Promise((done) => ends.push(done)) });
  await over.go((s) => told(placed(added(s))));
  await over.go((s) => open(s, "kreuzberg"));
  ends[0](false);
  await soon(3);
  assert.equal(over.why(), null);
  await over.go((s) => open(s, "added-1"));
  await over.go((s) => open(s, null));
  ends[2](false); // home ends the flight too
  await soon(3);
  assert.equal(over.why(), null);
});

// BH-003, BH-041
test("the flat glows on the floor of the listing, and moves when the visitor corrects it", LIMIT, async () => {
  const page = await setUp();
  await page.go((s) => told(placed(added(s, LISTING))));
  const house = () => page.of("flyTo").at(-1)[0].house;
  // changed by the plan of 2026-12-25, parts N and S (D-021): a house is 3.2 m plus 2.8 m for each floor
  assert.deepEqual([house().z, house().any], [5.6, undefined]);
  await page.go(openFit);
  await page.go((s) => correct(s, "added-1", "floor", "1"));
  assert.equal(page.of("flyTo").length, 2);
  assert.equal(house().z, 2.8);
  await page.go((s) => correct(s, "added-1", "rent", "800"));
  assert.equal(page.of("flyTo").length, 2, "another field moves nothing");
});

// BH-005, BH-006
test("an added flat has its rooms and its cost in the 3D like a sample, and no parts of a warm rent", LIMIT, async () => {
  const page = await setUp();
  await page.go((s) => told(placed(added(s, LISTING))));
  await page.go((s) => ({ ...s, plans: { "added-1": KREUZBERG_FLAT } }));
  assert.deepEqual(page.of("setFlat").at(-1), ["added-1", KREUZBERG_FLAT]);
  await page.go((s) => openPanel(s, "money"));
  const [name, places] = page.of("showLayer").at(-1);
  assert.deepEqual([name, places.cost.map((c) => c.title)], ["money", ["Rent", "Service charges", "Heating"]]);

  const warm = await setUp();
  await warm.go((s) => told(placed(added(s, "Turmstraße 21\n10559 Berlin\nKaltmiete: 700 €\nWarmmiete: 900 €\nWohnfläche: 50 m²"))));
  await warm.go((s) => openPanel(s, "money"));
  assert.deepEqual(warm.of("showLayer").at(-1)[1].cost, []);
});

// BH-024
test("the panel says in one plain sentence why there is no 3D, and else where its houses come from", () => {
  const state = told(placed(added()));
  const note = (no3d, from = state) => words(flatView({ ...from, no3d }));
  for (const why of ["webgl", "late", "failed", "none", "floors", "broken"]) {
    assert.ok(note(why).includes(NO_3D[why]), why);
    assert.equal(NO_3D[why].match(/\./g).length, 1, "one sentence");
    assert.doesNotMatch(NO_3D[why], /\p{Pd}(?<!-)/u, "no long dash");
  }
  // changed by plan part D1: "slow" is new, the 3D is not there after 10 seconds
  assert.equal(new Set(Object.values(NO_3D)).size, 9, "each reason has its own words");
  for (const why of ["soon", "address"]) assert.ok(!note(why).includes(NO_3D[why]), "the tiles say that the page is looking");
  // changed by the plan of 2026-12-25, parts N and S (D-021): a house is as high as 3.2 m plus 2.8 m for each floor
  assert.match(note(null), /The houses in the 3D: Berlin city register of buildings \(ALKIS\), read 24 Dec 2026\. A house is drawn 3\.2 m high plus 2\.8 m a floor\./);
  assert.doesNotMatch(note(null, open(createState(), "kreuzberg")), /The houses in the 3D/, "a sample has another source");
});

/* The running page */
const WORLD = `export function mountWorld(canvas, options) {
  if (!globalThis.liveWorld.on) return null;
  const { calls } = globalThis.liveWorld;
  globalThis.liveWorld.labels = options.onLabels;
  queueMicrotask(() => options.onReady({}));
  return new Proxy({}, { get: (_, name) => (...args) => { calls.push([name, ...args]); return name === "flyTo" ? Promise.resolve(true) : true; } });
}`;
registerHooks({
  resolve: (specifier, context, next) => (specifier === "../world/index.js" && context.parentURL.includes("/world_bridge.js")
    ? { url: `data:text/javascript,${encodeURIComponent(WORLD)}`, shortCircuit: true }
    : next(specifier, context)),
});
const POINT = { geometry: { type: "Point", coordinates: ANSWERS.kreuzberg.at }, properties: { adressid: "o25", str_name: "Oranienstraße", hnr: 25, plz: "10999", ort_name: "Kreuzberg", plr_nr: "02300314" } };

let visits = 0;
/** register: what the city's register of buildings answers, or a function that throws. */
async function visit(t, { register = () => ANSWERS.kreuzberg, webgl = true } = {}) {
  const live = (globalThis.liveWorld = { on: webgl, calls: [], labels: null }), asked = [], made = {}, listeners = {};
  const element = () => ({ innerHTML: "", textContent: "", value: "", style: {}, classList: { add() {}, remove() {} }, focus() {}, setAttribute() {}, querySelector: () => null });
  const get = (id) => (made[id] ||= element());
  get("c").hidden = true;
  const document = { body: { className: "", appendChild() {} }, activeElement: null, getElementById: get, querySelector: () => ({ content: "" }), createElement: element, addEventListener: (type, listener) => (listeners[type] = listener) };
  const fetch = async (url) => {
    const u = String(url);
    if (u.includes("propertyName=geom,aog,bezgfk")) { asked.push(u); const answer = register(); return { ok: true, status: 200, json: async () => answer }; }
    return { ok: true, status: 200, json: async () => ({ features: u.includes("adressen_berlin") ? [POINT] : [], journeys: [], areas: {}, berlin: {}, groups: [] }) };
  };
  for (const [name, value] of Object.entries({ document, fetch })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import(`../js/ui/dom.js?live=${++visits}`);
  await soon();
  const press = async (action, id) => { listeners.click({ target: { closest: (selector) => (selector === "[data-action]" ? { dataset: { action, id } } : null) } }); await soon(3); };
  const read = () => { const flat = link.get().flats.at(-1); return flat.city?.house && !flat.asking; };
  return {
    asked, live, press, get,
    of: (name) => live.calls.filter(([n]) => n === name).map(([, ...args]) => args),
    said: () => get("isle").textContent, shown: () => words(get("pages").innerHTML), map: () => get("sky").innerHTML,
    async add() {
      get("q").value = "Oranienstraße 25, 10999 Berlin";
      listeners.submit({ target: {}, preventDefault() {} });
      for (const end = Date.now() + 5000; !read(); ) { assert.ok(Date.now() < end, "the register answered"); await new Promise((done) => setTimeout(done, 5)); }
      await soon(3);
    },
  };
}

// BH-003
// changed by the order of 27 December 2026, D-040: there is no view switch.
test("in the running page a typed address has its house in the 3D, its name in the picture and its source, from one request", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add();
  assert.deepEqual(page.asked.map((url) => url.match(/%2C(\d+)%2Cmeters/)[1]), ["150", "300"], "the floors and the neighbours come with one answer, the houses further out with a second");
  const [[flat]] = page.of("flyTo");
  // changed by the plan of 2026-12-25, parts N and S (D-021): a house is 3.2 m plus 2.8 m for each floor
  assert.deepEqual([flat.name, flat.house.top, flat.house.rest.length], ["Oranienstraße 25", 17.2, 385]);
  assert.equal(page.get("c").hidden, false);
  assert.match(page.shown(), /The houses in the 3D: Berlin city register of buildings \(ALKIS\), read \d{1,2} \w+ 20\d\d\./);
  await page.press("panel", "rooms");
  assert.match(words(page.get("capsule").innerHTML), /Add plan see it in 3D/, "a plan read here is stood up in 3D");
  assert.equal(page.said(), "", "nothing says that this is for the samples only");
  const label = { id: "house", title: "Oranienstraße 25", kind: "house", left: 200, top: 300, front: true };
  page.live.labels([label]);
  assert.deepEqual([page.get("name").textContent, page.get("name").style.opacity], ["Oranienstraße 25", "1"]);
  await page.press("list");
  assert.deepEqual(page.of("look").at(-1), ["city"], "All flats shows the city");
});

// BH-024
test("the flat map of an added address has the houses around it, with the source and its day", LIMIT, async (t) => {
  const page = await visit(t, { webgl: false });
  await page.add();
  const map = page.map();
  assert.equal(map.match(/class="own"/g).length, 1);
  assert.ok(map.match(/class="near"/g).length > 20, "the houses around");
  assert.ok(map.lastIndexOf('class="near"') < map.indexOf('class="own"'), "the house lies on top");
  assert.match(words(map), /Oranienstraße 25 With the houses around it, north is up\. Berlin city register of buildings \(ALKIS\), read \d{1,2} \w+ 20\d\d$/);
  assert.ok(page.shown().includes(NO_3D.webgl));
});

// BH-024
test("the register is down, or has no floors for the house: the page says which, and the picture stays", LIMIT, async (t) => {
  const down = await visit(t, { register: () => { throw new Error("no connection"); } });
  await down.add();
  assert.ok(down.shown().includes(NO_3D.failed), down.shown());
  // changed by plan part D1: a typed address keeps its map, with the address point, where the register gives no house
  assert.match(down.map(), /aria-label="Map of Oranienstraße 25, north is up, the address is marked"[^]*class="point"/);
  assert.deepEqual([down.get("c").hidden, down.of("flyTo").length], [true, 0]);

  const flatOnly = { features: ANSWERS.kreuzberg.features.map((f) => ({ ...f, properties: { ...f.properties, aog: f.properties.bezgfk === "Fabrik" ? null : f.properties.aog } })) };
  const page = await visit(t, { register: () => flatOnly });
  await page.add();
  assert.ok(page.shown().includes(NO_3D.floors), page.shown());
  assert.match(page.map(), /class="own"/);
  assert.match(page.map(), /class="near"/);
  assert.deepEqual([page.get("c").hidden, page.of("flyTo").length], [true, 0]);
});
