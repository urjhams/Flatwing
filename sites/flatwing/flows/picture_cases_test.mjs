// Part 1 of the builder's order of 27 December 2026 (D-040), lane "L-picture".
//   "The question decides the picture. 'Night noise' turns to night, 'Sun' is day, 'Rooms' opens the flat model, 'Way to
//   centre' shows the map." "The Flat / House / City switch goes. Only if a flat has no button that opens its model or
//   plan, show a small Flat / House switch." "Start page and city map are always night. In a flat, one floating button
//   switches light and dark. It is hidden on 'Sun'." "Changes of screen take about 0.4 s. If a long camera flight looks
//   like a jump at 0.4 s, use up to 0.8 s. Reduce motion: switch at once."
// Tests named "as today" hold before and after.
// Three stands: the running page (js/ui/dom.js) on a stand-in document with a 3D that writes down what it is asked; the
// real page in headless Chrome without WebGL (run outside a sandbox, else those tests are skipped and say why); and the
// real 3D world on the fake graphics card of js/world/tests/stage.mjs, for how long a change takes.
import { after, before } from "node:test";
import test from "./browser_part_test.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import { page as link } from "../agents/page_link.js";
import { chromePath, openPage as openTab, startChrome } from "../scripts/check_view.mjs";
import { openPage, openWorld } from "../js/world/tests/stage.mjs";
import { eyeOf, screenOf, shot } from "../js/world/camera.js";
import { houseFrom } from "../js/world/houses.js";
import { KREUZBERG_FLAT } from "../js/world/sample_flat.js";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const LIMIT = { timeout: 60_000 };
const IN_CHROME = { timeout: 180_000 };
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/* ---------- the running page, with a 3D that writes down what it is asked ---------- */

registerHooks({
  resolve: (specifier, context, next) => (specifier === "../world/index.js" && context.parentURL?.endsWith("/world_bridge.js")
    ? { url: "data:text/javascript,export const mountWorld = (canvas, options) => globalThis.standInWorld(canvas, options);", shortCircuit: true }
    : next(specifier, context)),
});

/** A 3D that keeps the night as the real one does: the start is dark, the first flight brings the day, home is dark again. */
function standInWorld() {
  const seen = { night: true, layer: null, view: "land", plans: new Map(), looks: [] };
  let asleep = true, picked = false, dark = true, tell = () => {};
  const sky = (night) => { seen.night = dark = night; tell({ night, themeColor: night ? "#050a1f" : "#b4d0ec" }); };
  const does = {
    // The dawn of the first flight is told in a later frame, as the real 3D tells it.
    flyTo: () => { if (asleep && !picked) { dark = false; queueMicrotask(() => sky(dark)); } asleep = false; seen.view = "house"; return Promise.resolve(true); },
    setNight: (night) => { picked = asleep; sky(Boolean(night)); },
    showLayer: (name) => { seen.layer = name; return true; },
    look: (name) => { seen.view = name; seen.layer = null; seen.looks.push(name); },
    home: () => { asleep = true; picked = false; seen.view = "land"; seen.layer = null; sky(true); },
    setFlat: (flat, plan) => seen.plans.set(flat?.id ?? flat, plan),
  };
  seen.mount = (canvas, { onReady, onSky }) => {
    tell = onSky;
    sky(true);
    queueMicrotask(() => onReady({}));
    return new Proxy({}, { get: (_, name) => (name === "then" ? undefined : does[name] ?? (() => true)) });
  };
  return seen;
}

const HOUSE = { geometry: { type: "Point", coordinates: [389000, 5820000] }, properties: { adressid: "a1", str_name: "Turmstraße", hnr: 21, plz: "10559", ort_name: "Mitte", plr_nr: "01100101" } };
const WALLS = [[40, 5], [62, -5]].map(([ges_n, y]) => ({ properties: { x: 389000, y: 5820000 + y, ges_n } }));
const soon = async () => { for (let i = 0; i < 30; i++) await new Promise((done) => setImmediate(done)); };

let visits = 0;
/** webgl: false is a browser without 3D: the flat map stands behind the sheet, and its sky says if it is night. */
async function visit(t, { webgl = true } = {}) {
  const stand = standInWorld();
  const element = () => {
    const on = new Set();
    return {
      innerHTML: "", textContent: "", value: "", on, dataset: {}, style: { setProperty() {}, removeProperty() {} },
      classList: { add: (...c) => c.forEach((one) => on.add(one)), remove: (...c) => c.forEach((one) => on.delete(one)), toggle: (c, yes = !on.has(c)) => (yes ? on.add(c) : on.delete(c)), contains: (c) => on.has(c) },
      focus() {}, append() {}, replaceChildren() {}, setAttribute() {}, removeAttribute() {}, querySelector: () => null,
    };
  };
  const elements = { c: { hidden: true, getAttribute: () => null } };
  const get = (id) => (elements[id] ||= element());
  get("sheet").offsetHeight = 452;
  const listeners = {}, meta = { content: "" };
  const document = {
    baseURI: new URL("../", import.meta.url).href, body: element(), head: element(), activeElement: null, getElementById: get, querySelector: (selector) => (selector.includes("theme-color") ? meta : get(selector)),
    querySelectorAll: () => [], createElement: element, addEventListener: (type, listener) => (listeners[type] = listener),
  };
  const fetch = async (url) => {
    const address = String(url);
    const features = address.includes("adressen_berlin") ? [HOUSE] : address.includes("ua_stratlaerm") ? WALLS : [];
    return { ok: true, status: 200, json: async () => (address.includes("journeys") ? { journeys: [] } : address.endsWith(".json") ? { areas: {}, berlin: {}, groups: [] } : { features }) };
  };
  globalThis.standInWorld = webgl ? stand.mount : () => null;
  t.mock.method(console, "info", () => {});
  for (const [name, value] of Object.entries({ document, fetch, innerWidth: 390, innerHeight: 844 })) {
    const was = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (was ? Object.defineProperty(globalThis, name, was) : delete globalThis[name]));
  }
  await import("../js/ui/dom.js?picture=" + ++visits);
  await soon();
  const page = {
    stand,
    html: () => get("pages").innerHTML,
    panel: () => link.get().panel,
    light: () => get("light").style.display,
    /** The same screen and question are drawn once more. */
    async redraw() { link.update({ ...link.get() }); await soon(); },
    /** What the visitor sees behind the sheet is dark: the 3D's sky, or the flat map's where the 3D is not shown. */
    dark: () => (elements.c.hidden ? get("sky").on.has("night") : stand.night),
    async press(action, id) { listeners.click({ target: { closest: () => ({ dataset: { action, id } }) } }); await soon(); },
    ask: (id) => page.press("panel", id),
    async add(text = "Turmstraße 21, 10559 Berlin") {
      get("q").value = text;
      await listeners.submit({ preventDefault() {}, target: { id: "ask-bar" } });
      for (let i = 0; i < 20 && !link.get().flats.some((f) => !f.sample && f.address); i++) await sleep(20);
      await soon();
      return link.get().flats.find((f) => !f.sample);
    },
  };
  return page;
}

/** The questions of a flat that bring no night of their own. */
const BY_DAY = ["sun", "rooms", "work", "food", "kids", "green", "safety", "money", "rent"];

/* "Night noise" turns to night */

// BH-083
test("the night noise question turns the picture to night, at every sample", LIMIT, async (t) => {
  for (const id of ["kreuzberg", "karlshorst", "marzahn"]) {
    const page = await visit(t);
    await page.press("open", id);
    assert.equal(page.dark(), false, id + ", as today: an opened flat is day");
    await page.ask("night");
    assert.equal(page.dark(), true, id + ": night noise is asked, so it is night");
    await page.press("shut");
    assert.equal(page.dark(), false, id + ": the question is closed, the day is back");
  }
});

// BH-083
test("the night noise question turns the picture to night without 3D too, on the flat map", LIMIT, async (t) => {
  const page = await visit(t, { webgl: false });
  await page.press("open", "kreuzberg");
  assert.equal(page.dark(), false, "as today: an opened flat is day");
  await page.ask("night");
  assert.equal(page.dark(), true);
  await page.ask("food");
  assert.equal(page.dark(), false, "another question, its own picture");
});

// BH-083
test("the night noise question turns the picture to night at an added address too", LIMIT, async (t) => {
  const page = await visit(t);
  const flat = await page.add();
  assert.ok(flat, "premise: the address was taken");
  await page.press("open", flat.id);
  assert.equal(page.dark(), false, "as today: an opened flat is day");
  await page.ask("night");
  assert.equal(page.dark(), true);
});

// BH-083
test("the night follows the question, not the flat: every other question is day again", LIMIT, async (t) => {
  const page = await visit(t);
  await page.press("open", "kreuzberg");
  for (const id of BY_DAY) {
    await page.ask("night");
    assert.equal(page.dark(), true, "night noise before " + id);
    await page.ask(id);
    assert.equal(page.dark(), false, id + " after night noise");
  }
  await page.ask("night");
  await page.press("open", "marzahn");
  assert.equal(page.dark(), page.panel() === "night", "another flat is dark only if its night noise is the open question");
});

/* "Sun" is day, "Rooms" opens the flat model, "Way to centre" shows the map */

/** The visitor has the light off in the flat, however the page lets him get there, and then asks. */
async function fromTheDark(page, id) {
  await page.press("sky");
  assert.equal(page.dark(), true, "premise: it is night before " + id);
  await page.ask(id);
}

// BH-083
test("the sun question is day, also when the flat was dark before it", LIMIT, async (t) => {
  for (const webgl of [true, false]) {
    const page = await visit(t, { webgl });
    await page.press("open", "kreuzberg");
    await fromTheDark(page, "sun");
    assert.equal(page.dark(), false, "sun is day, webgl " + webgl);
    await page.press("open", "karlshorst");
    await page.ask("night");
    await page.ask("sun");
    assert.equal(page.dark(), false, "sun after night noise is day, webgl " + webgl);
  }
});

// BH-083
test("the rooms question opens the flat model, by day, also after the dark", LIMIT, async (t) => {
  for (const id of ["kreuzberg", "marzahn"]) {
    const page = await visit(t);
    await page.press("open", id);
    await fromTheDark(page, "rooms");
    assert.ok(page.stand.layer === "rooms" || page.stand.view === "flat", id + ", as today: the camera goes into the model, " + page.stand.layer);
    assert.ok(page.stand.plans.get(id), id + ", as today: the 3D has the flat's rooms");
    assert.equal(page.dark(), false, id + ": the model is shown by day");
  }
});

// BH-083
test("the way to centre question shows the map, by day, also after the dark", LIMIT, async (t) => {
  for (const id of ["kreuzberg", "marzahn"]) {
    const page = await visit(t);
    await page.press("open", id);
    await fromTheDark(page, "work");
    assert.equal(page.stand.layer, "work", id + ", as today: the map of the way");
    assert.equal(page.dark(), false, id + ": the map is shown by day");
  }
});

// BH-089
// changed by the order of 27 December 2026, D-040, and the lead's ruling: a flat opens on Cost.
test("every question has its own picture, a flat opens with the Cost picture, and closed it shows its house", LIMIT, async (t) => {
  const page = await visit(t);
  await page.press("open", "kreuzberg");
  assert.deepEqual([page.panel(), page.stand.layer], ["money", "money"]);
  for (const id of ["night", "sun", "rooms", "work", "food", "kids", "green", "safety", "money"]) {
    await page.ask(id);
    assert.equal(page.stand.layer, id, "the picture of " + id);
  }
  await page.press("shut");
  assert.equal(page.stand.layer, null, "closed, the house again");
  assert.notEqual(page.stand.view, "flat");
});

/* The Flat / House / City switch goes */

test("index.html has no Flat, House, City switch", () => {
  const html = read("index.html");
  assert.doesNotMatch(html, /id="views"/);
  assert.doesNotMatch(html, /data-action="look"/);
});

// The order keeps a small Flat / House switch only for a flat with no button that opens its model or plan. There is none.
test("as today: every flat has a button that opens its model or plan, so no switch is needed", LIMIT, async (t) => {
  const rooms = /data-action="panel" data-id="rooms"/;
  for (const webgl of [true, false]) {
    const page = await visit(t, { webgl });
    for (const id of ["kreuzberg", "karlshorst", "marzahn"]) {
      await page.press("open", id);
      assert.match(page.html(), rooms, id);
    }
    const flat = await page.add();
    await page.press("open", flat.id);
    assert.match(page.html(), rooms, "an added address");
  }
});

/* Start page and city map are always night */

// BH-088
test("All flats is night, whatever the flat before it looked like", LIMIT, async (t) => {
  for (const webgl of [true, false]) {
    for (const before of [null, "sun", "food", "night"]) {
      const page = await visit(t, { webgl });
      await page.press("open", "kreuzberg");
      if (before) await page.ask(before);
      await page.press("list");
      assert.equal(page.dark(), true, "All flats from " + (before ?? "a flat by day") + ", webgl " + webgl);
      await page.press("open", "marzahn");
      assert.equal(page.dark(), page.panel() === "night", "a flat after it has the sky of its question, webgl " + webgl);
    }
  }
});

test("as today: the start page is night, also after a flat by day, and All flats straight from it is night", LIMIT, async (t) => {
  for (const webgl of [true, false]) {
    const page = await visit(t, { webgl });
    assert.equal(page.dark(), true, "the start page");
    await page.press("list");
    assert.equal(page.dark(), true, "All flats before any flat");
    await page.press("open", "kreuzberg");
    assert.equal(page.dark(), false, "the first flat brings the day");
    await page.ask("sun");
    await page.press("home");
    assert.equal(page.dark(), true, "back at the start");
  }
});

/* One button switches light and dark in a flat */

// BH-088, BH-089
test("the light button switches light and dark and nothing else: the open question stays", LIMIT, async (t) => {
  for (const id of ["kreuzberg", "marzahn"]) {
    const page = await visit(t);
    await page.press("open", id);
    await page.press("sky");
    assert.deepEqual([page.dark(), page.panel()], [true, "money"], id + ": dark, and the question is the one it opened with");
    await page.press("sky");
    assert.deepEqual([page.dark(), page.panel()], [false, "money"], id + ": light again");
  }
});

// BH-088
test("what the light button chose lasts until the question changes", LIMIT, async (t) => {
  const page = await visit(t);
  await page.press("open", "kreuzberg");
  await page.ask("food");
  await page.press("sky");
  assert.deepEqual([page.dark(), page.panel()], [true, "food"], "dark on the same question");
  await page.redraw();
  assert.equal(page.dark(), true, "a redraw keeps the dark");
  await page.ask("safety");
  assert.equal(page.dark(), false, "the next question brings its own sky");
  await page.ask("night");
  assert.equal(page.dark(), true);
  await page.press("sky");
  assert.deepEqual([page.dark(), page.panel()], [false, "night"], "light on the night noise, which stays open");
  await page.redraw();
  assert.equal(page.dark(), false, "a redraw keeps the light");
  await page.ask("food");
  await page.ask("night");
  assert.equal(page.dark(), true, "asked again, night noise is night again");
});

// BH-088
test("the light button is shown in a flat only, and not on Sun", LIMIT, async (t) => {
  const page = await visit(t);
  assert.equal(page.light(), "none", "the start page");
  await page.press("list");
  assert.equal(page.light(), "none", "All flats");
  await page.press("open", "kreuzberg");
  assert.equal(page.light(), "", "a flat");
  await page.ask("sun");
  assert.equal(page.light(), "none", "sun");
  await page.ask("food");
  assert.equal(page.light(), "", "another question");
});

/* ---------- the real page in Chrome, without WebGL ---------- */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
let chrome, cannot = "Chrome is not on this machine";
before(async () => {
  if (!chromePath()) return;
  chrome = await startChrome().catch((error) => { cannot = "Chrome cannot start here: " + error.message; });
}, { timeout: 60_000 });
after(async () => { await chrome?.stop(); });

/** What can be seen of the buttons this part is about. */
const SEEN = () => {
  const shown = (e) => {
    for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); if (s.display === "none" || s.visibility === "hidden" || +s.opacity === 0) return false; }
    const r = e.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight;
  };
  const sheet = document.querySelector("#sheet");
  const lights = [...document.querySelectorAll('[data-action="sky"]')].filter(shown).map((b) => {
    const r = b.getBoundingClientRect(), s = sheet.getBoundingClientRect();
    return {
      width: r.width, height: r.height, name: (b.getAttribute("aria-label") ?? b.textContent).trim(),
      floats: !sheet.contains(b) && !(shown(sheet) && r.left < s.right && r.right > s.left && r.top < s.bottom && r.bottom > s.top),
      inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
      pressable: b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)),
    };
  });
  const words = [...document.querySelectorAll("button, [role=button], [role=tab], [role=radio]")].filter(shown)
    .map((b) => b.textContent.trim()).filter((said) => /^(Flat|House|City|Area)$/.test(said));
  return { lights, words, looks: [...document.querySelectorAll('[data-action="look"]')].filter(shown).length, night: document.querySelector("#sky").classList.contains("night") };
};
const SHOW = (at, panel) => import("/agents/page_link.js").then(({ page }) => {
  const state = page.get();
  page.update({ ...state, at, panel, card: null, notice: null, all: null, after: undefined, desk: null, keep: { ...state.keep, later: true } });
});

async function tab(t, width = 390, height = 844) {
  if (!chrome) return void t.skip(cannot);
  const page = await openTab(chrome, ROOT, { size: "390", less: true });
  t.after(() => page.close());
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: "const real = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /webgl/.test(kind) ? null : real.call(this, kind, ...rest); };" });
  await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 1100 });
  await page.load();
  page.open = async (at, panel = null) => { await page.run(SHOW, at, panel); await sleep(700); };
  page.seen = () => page.run(SEEN);
  page.light = () => page.press('[data-action="sky"]', { scroll: null, wait: 700 });
  return page;
}

const SIZES = [[390, 844], [320, 568], [1280, 800], [844, 390]];
const QUESTIONS = [null, "night", "rooms", "work", "food", "kids", "green", "safety", "money"];

test("no screen shows a Flat, House or City switch", IN_CHROME, async (t) => {
  for (const [width, height] of SIZES) {
    const page = await tab(t, width, height);
    if (!page) return;
    for (const [at, panel] of [[null, null], ["kreuzberg", null], ["kreuzberg", "rooms"], ["kreuzberg", "work"], ["list", null]]) {
      await page.open(at, panel);
      const { words, looks } = await page.seen();
      assert.deepEqual([words, looks], [[], 0], width + " x " + height + ", " + at + " " + panel);
    }
  }
});

// BH-088
test("a flat has one floating light button, on every question but the sun", IN_CHROME, async (t) => {
  for (const [width, height] of SIZES) {
    const page = await tab(t, width, height);
    if (!page) return;
    for (const id of QUESTIONS) {
      await page.open("kreuzberg", id);
      const { lights } = await page.seen(), said = width + " x " + height + ", " + (id ?? "no question") + ": " + JSON.stringify(lights);
      assert.equal(lights.length, 1, said);
      const [b] = lights;
      assert.ok(b.name && b.floats && b.inside && b.pressable && b.width >= 44 && b.height >= 44, "it has a name, floats over the picture and can be pressed, " + said);
    }
    await page.open("kreuzberg", "sun");
    assert.equal((await page.seen()).lights.length, 0, width + " x " + height + ": hidden on Sun");
    await page.open("kreuzberg", "food");
    assert.equal((await page.seen()).lights.length, 1, width + " x " + height + ": back after Sun");
  }
});

// BH-088
test("the start page and All flats have no light button: they are always night", IN_CHROME, async (t) => {
  for (const [width, height] of SIZES) {
    const page = await tab(t, width, height);
    if (!page) return;
    let seen = await page.seen();
    assert.deepEqual([seen.lights.length, seen.night], [0, true], width + " x " + height + ", the start");
    await page.open("kreuzberg", "food");
    await page.open("list");
    seen = await page.seen();
    assert.deepEqual([seen.lights.length, seen.night], [0, true], width + " x " + height + ", All flats after a flat by day");
  }
});

// BH-083, BH-088
test("pressed by hand: the light button darkens the flat and lights it again, and night noise is night", IN_CHROME, async (t) => {
  const page = await tab(t);
  if (!page) return;
  await page.sample("kreuzberg", 900);
  await sleep(900); // fixed: the assertion is that nothing happens
  assert.equal((await page.seen()).night, false, "as today: the first flat is day");
  await page.light();
  await sleep(700); // fixed: the assertion is that nothing happens
  assert.equal((await page.seen()).night, true, "dark");
  // Lead's ruling of 28 December: a flat with no open question opens on Cost.
  assert.equal(await page.run(() => import("/agents/page_link.js").then(({ page: p }) => p.get().panel)), "money", "and no other panel came with it");
  await page.light();
  assert.equal((await page.seen()).night, false, "light");
  await page.press('#pages [data-action="panel"][data-id="night"]', { wait: 900 });
  assert.equal((await page.seen()).night, true, "night noise is night");
});

/* ---------- how long a change takes, in the real 3D world ---------- */

/** About 0.4 s for a change of screen, and up to 0.8 s for a long camera flight. A frame of the stand is 20 ms.
 * The first flight from the start page takes about 3 s (BH-002, D-078, D-120). */
const CHANGE = 500, FLIGHT = 850, FIRST = [2700, 3350];
const square = (x, y, r) => [[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]];
/** An invented house, 5 floors high, with two others beside it. */
const invent = (id, east) => houseFrom({ id, centre: [east, 0], outline: [[east - 10, -6], [east + 10, -6], [east + 10, 6], [east - 10, 6]], floors: 5, floor: 2, street: [0, -1],
  around: [{ outline: square(east + 40, 0, 6), floors: 4 }, { outline: square(east, 60, 6), floors: 6 }] });
const PLACED = {
  noise: [[0, -6, 60], [0, 6, 40]], shops: [["Shop", 100, 0]], parks: [["Park", 0, 200]], kitas: [["Kita", 50, 50, 30]], school: ["School", 100, 100],
  area: [[-300, -300], [300, -300], [300, 300]], trip: { legs: [["U1", "#0a4c9e", [["Near", 5, 100, 0], ["Far", 15, 2000, 0]]]] }, cost: [{ title: "Rent", value: 900, share: 1, colour: "#34405c" }],
};
const A = invent("a", 0), B = invent("b", 3000), SAME = { ...invent("c", 0), id: "c" };
const FLATS = [{ id: "a", name: "Flat A", house: A, places: PLACED }, { id: "b", name: "Flat B", house: B }, { id: "c", name: "Flat C", house: SAME }];

/** The stand puts its own clock and timers on globalThis: they are given back after the test. */
async function stage(t, { reduced = false, ...more } = {}) {
  const was = ["setTimeout", "clearTimeout", "performance"].map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
  t.after(() => { for (const [name, d] of was) Object.defineProperty(globalThis, name, d); });
  const all = await openWorld(FLATS, { page: openPage({ reduced }), ...more });
  await all.page.play(3000, 20);
  return all;
}
/** The same, with the visitor at the first flat by day, however long the flight there takes. */
async function atHouse(t, more) {
  const all = await stage(t, more);
  all.world.flyTo("a");
  await all.page.play(9000, 20);
  return all;
}
const poseOf = ({ last: { lens } }) => [...lens.position.toArray(), lens.view.offsetX, lens.view.offsetY].map((n) => Math.round(n * 10) / 10);
/** The pose right after `ms`, and the pose where the change ends. */
async function change(page, act, ms) {
  act();
  await page.play(ms, 20);
  const then = poseOf(page);
  await page.play(9000, 20);
  return [then, poseOf(page)];
}

// BH-002, BH-023
test("the first flight from the night city takes about 3 s, to the house that stands there and to another one", LIMIT, async (t) => {
  for (const id of ["a", "b"]) {
    const { page, world, heard } = await stage(t);
    let landed = null;
    world.flyTo(id).then((yes) => (landed = yes));
    await page.play(FIRST[0], 20);
    assert.equal(landed, null, "to " + id + ": still on its way after 2.7 s");
    await page.play(FIRST[1] - FIRST[0], 20);
    assert.equal(landed, true, "to " + id + ": landed after about 3 s");
    assert.equal(heard.sky.at(-1).night, false, "and the day is there");
  }
});

// changed by the order of 31 December 2026 (D-078): to another building it is a flight of about 2.2 s. Two flats that
// share the ground stay at 0.8 s.
// BH-023, BH-095
test("from one flat to another building the flight takes about 2.2 s, to one that shares the ground at most 0.8 s", LIMIT, async (t) => {
  for (const [id, least, most] of [["b", 1900, 2450], ["c", 0, FLIGHT]]) {
    const { page, world } = await atHouse(t, { cross: true });
    let landed = null;
    world.flyTo(id).then((yes) => (landed = yes));
    await page.play(least, 20);
    if (least) assert.equal(landed, null, "to " + id + ": it is still on its way after 1.9 s");
    await page.play(most - least, 20);
    assert.equal(landed, true, "to " + id + ": there after " + most + " ms");
    assert.equal(world.shows(id), true, id);
  }
});

// BH-023
test("a question's view stands after about 0.4 s, and so does the house again when it is closed", LIMIT, async (t) => {
  const { page, world } = await atHouse(t);
  for (const name of ["food", "safety", "work", "green", "sun"]) {
    for (const [said, act] of [[name, () => world.showLayer(name)], [name + " closed", () => world.showLayer(null)]]) {
      const [then, end] = await change(page, act, CHANGE);
      assert.deepEqual(then, end, said + ": the camera stands after 0.5 s");
    }
  }
});

// BH-023
test("the city view of All flats stands after about 0.4 s", LIMIT, async (t) => {
  const { page, world } = await atHouse(t);
  for (const name of ["city", "house"]) {
    const [then, end] = await change(page, () => world.look(name), CHANGE);
    assert.deepEqual(then, end, name);
  }
});

// BH-023
test("night and day change in about 0.4 s", LIMIT, async (t) => {
  const { page, world, heard } = await atHouse(t);
  for (const night of [true, false]) {
    world.setNight(night);
    await page.play(CHANGE, 20);
    const then = heard.sky.at(-1);
    await page.play(3000, 20);
    assert.deepEqual(then, heard.sky.at(-1), "the sky is done after 0.5 s, night " + night);
    assert.equal(then.night, night);
  }
});

// BH-023
test("back to the start page the camera is there after at most 0.8 s, and it is night", LIMIT, async (t) => {
  const { page, world, heard } = await atHouse(t);
  world.home();
  await page.play(FLIGHT, 20);
  const high = () => [page.lens.position.y, page.lens.view.offsetX, page.lens.view.offsetY].map(Math.round);
  const then = high(), sky = heard.sky.at(-1);
  await page.play(6000, 20);
  assert.deepEqual(then, high(), "height and place of the picture after 0.8 s (the start page still swings)");
  assert.deepEqual(sky, heard.sky.at(-1));
  assert.equal(sky.night, true);
});

/** A flight from the flat map to "b": when the house is drawn, and when it lands. */
async function fromMap(page, world) {
  const got = { told: false, landed: null };
  world.flyTo("b", { map: () => ({ at: [0, 0], scale: 2, x: 195, y: 250 }), onHouse: () => (got.told = true) }).then((yes) => (got.landed = yes));
  await page.until(() => got.told, 600, 20);
  return got;
}

// BH-023
test("at any other time than out of the start page, the flight from the flat map down to the house takes at most 0.8 s, after the map's fade of 0.4 s", LIMIT, async (t) => {
  const { page, world } = await atHouse(t);
  const got = await fromMap(page, world);
  await page.play(400 + FLIGHT, 20); // the camera stands while the page fades its map out, then goes down
  assert.equal(got.landed, true);
});

// BH-002
test("out of the start page, the flight from the flat map down to the house takes about 3 s, after the map's fade of 0.4 s", LIMIT, async (t) => {
  const { page, world } = await stage(t);
  const got = await fromMap(page, world);
  await page.play(400 + FIRST[0], 20);
  assert.equal(got.landed, null, "still on its way after 2.7 s");
  await page.play(FIRST[1] - FIRST[0], 20);
  assert.equal(got.landed, true, "landed after about 3 s");
});

// BH-023
test("the walls of a plan that was just read stand after at most 0.8 s", LIMIT, async (t) => {
  const { page, world } = await atHouse(t);
  world.showLayer("rooms");
  await page.play(3000, 20);
  world.setFlat("a", { ...KREUZBERG_FLAT, street: "bottom" });
  const [then, end] = await change(page, () => {}, FLIGHT);
  assert.deepEqual(then, end, "the camera is inside");
});

// BH-023
test("as today: a change can be seen as a movement, it is not a jump", LIMIT, async (t) => {
  const { page, world } = await atHouse(t);
  for (const [name, act] of [["a question", () => world.showLayer("food")], ["the city", () => world.look("city")]]) {
    const from = poseOf(page), [then, end] = await change(page, act, 100);
    assert.notDeepEqual(then, from, name + ": on its way");
    assert.notDeepEqual(then, end, name + ": not there after 0.1 s");
  }
});

// BH-023
test("as today: with reduced motion every change is there at once", LIMIT, async (t) => {
  const { page, world, heard } = await atHouse(t, { reduced: true });
  for (const [name, act] of [["a question", () => world.showLayer("food")], ["closed", () => world.showLayer(null)], ["the city", () => world.look("city")], ["the house", () => world.look("house")]]) {
    const [then, end] = await change(page, act, 40);
    assert.deepEqual(then, end, name);
  }
  world.setNight(true);
  assert.equal(heard.sky.at(-1).night, true, "night at once");
  let landed = null;
  world.flyTo("b").then((yes) => (landed = yes));
  await page.play(100, 20);
  assert.equal(landed, true, "a flight at once");
});
