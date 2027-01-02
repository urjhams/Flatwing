// Fix round 2 of the product page's top layer: answers brought into view, a marked reply, the assistant's own forms,
// the names in the picture, the city on All flats, the sound of the two walls, and guards no test held.
// The document, the city's server, the 3D world and the audio are stand-ins: no browser, no network, no sound.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { seeing } from "./see_flat.mjs";

const OWNERS = JSON.parse(readFileSync(new URL("../data/directory.json", import.meta.url), "utf8"));
const HOUSE = { geometry: { type: "Point", coordinates: [389000, 5820000] }, properties: { adressid: "a5", str_name: "Turmstraße", hnr: 5, plz: "10559", ort_name: "Moabit", plr_nr: "01100101" } };
const AROUND_IT = { type: "Polygon", coordinates: [[[388995, 5819995], [389005, 5819995], [389005, 5820005], [388995, 5820005], [388995, 5819995]]] }; // the page reads where a building stands
const LISTING = "Schöne Wohnung\nTurmstraße 5\n10559 Berlin\n5. OG\nKaltmiete: 700 €\nWohnfläche: 50 m²\nObjekt-Nr.: 12345678";
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const soon = async () => {
  for (let i = 0; i < 20; i++) await new Promise((done) => setImmediate(done));
};

const WORLD = `export function mountWorld(canvas, options) {
  globalThis.worldOptions = options;
  queueMicrotask(() => options.onReady({}));
  return new Proxy({}, { get: (_, name) => (name === "then" ? undefined : (...args) => { globalThis.worldCalls.push([name, ...args]); return true; }) });
}`;
registerHooks({
  resolve: (specifier, context, next) => (specifier === "../world/index.js" && context.parentURL.endsWith("/world_bridge.js")
    ? { url: `data:text/javascript,${encodeURIComponent(WORLD)}`, shortCircuit: true }
    : next(specifier, context)),
});

/** Stands in for the browser's audio and writes down the level that is asked for. */
function fakeAudio() {
  const log = { contexts: 0, started: 0, levels: [] };
  const node = (more = {}) => ({ connect: (next) => next, ...more });
  class AudioContext {
    sampleRate = 100;
    currentTime = 0;
    destination = node();
    constructor() { log.contexts++; }
    createBuffer(channels, length) {
      const data = [new Float32Array(length), new Float32Array(length)];
      return { getChannelData: (i) => data[i] };
    }
    createBufferSource() { return node({ start: () => log.started++ }); }
    createBiquadFilter() { return node({ frequency: {} }); }
    createGain() { return node({ gain: { setTargetAtTime: (level) => log.levels.push(level) } }); }
    resume() {}
  }
  return { AudioContext, log };
}

function stand(t, values) {
  for (const [name, value] of Object.entries(values)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
}

let visits = 0;
/** Open the page. floors: what the register of buildings answers for the address. */
async function visit(t, { floors = [], world = false, audio = fakeAudio() } = {}) {
  const made = [], scrolled = [], marked = new Map();
  const element = (more = {}) => ({ innerHTML: "", textContent: "", value: "", dataset: {}, style: { setProperty() {} }, classList: { add() {}, remove() {} }, focus() {}, append() {}, setAttribute() {}, appendChild() {}, querySelector: () => null, ...more });
  const elements = {};
  const get = (id) => (elements[id] ||= element(id === "c" ? { hidden: true } : {}));
  // A redraw gives a new page, scrolled to its start.
  let sheet = "", page_ = element({ scrollTop: 0 });
  Object.defineProperty(get("pages"), "innerHTML", {
    get: () => sheet,
    set: (html) => {
      sheet = html;
      page_ = element({ scrollTop: 0 });
    },
  });
  const focused = [];
  get("pages").querySelector = (selector) => {
    if (selector === ".page") return page_;
    if (selector === ".pan" || selector === "#asked") return sheet.includes('class="pan"') ? { scrollIntoView: (options) => { scrolled.push(options); if (options.block === "start") page_.scrollTop = 500; } } : null;
    if (selector.startsWith('[data-action="')) return { focus: () => focused.push(selector) };
    return null;
  };
  // The two wall buttons of the night panel (views/city.js).
  get("pages").querySelectorAll = (selector) => (selector === '[data-action="listen"]' ? ["yard", "street"].map((id) => ({ dataset: { id }, setAttribute: (name, value) => marked.set(id, value) })) : []);
  const listeners = {};
  const document = { body: element({ appendChild: (e) => made.push(e) }), head: element(), activeElement: null, getElementById: get, querySelector: () => ({ content: "" }), createElement: () => element(), addEventListener: (type, listener) => (listeners[type] = listener) };
  let read = 0;
  const fetch = async (url) => {
    if (String(url).endsWith("directory.json")) return { ok: true, status: 200, json: async () => OWNERS };
    const layer = /typeNames=([^&]+)/.exec(url)?.[1] ?? "";
    const features = layer.startsWith("adressen") ? [HOUSE] : layer.startsWith("alkis") ? floors.map((aog) => ({ geometry: AROUND_IT, properties: { aog, bezgfk: "Wohnhaus" } })) : [];
    return { ok: true, status: 200, json: async () => ({ features, journeys: [] }) };
  };
  const navigator = { clipboard: { readText: async () => { read++; return LISTING; } } };
  const storage = () => ({ getItem: () => null, setItem() {}, removeItem() {} });
  stand(t, { document, navigator, fetch, localStorage: storage(), sessionStorage: storage(), AudioContext: audio.AudioContext, innerWidth: 390 });
  const calls = (globalThis.worldCalls = []);
  delete globalThis.worldOptions;
  if (!world) delete elements.c, (elements.c = null);
  await import(`../js/ui/dom.js?fix2=${++visits}`);
  if (world) for (const end = Date.now() + 2000; !globalThis.worldOptions; await soon()) assert.ok(Date.now() < end, "the world is mounted");
  await soon();

  const event = (target) => ({ target, preventDefault() {} });
  const page = {
    get, made, scrolled, marked, focused, calls, document, listeners,
    audio: audio.log,
    clipboardReads: () => read,
    scrollTop: () => page_.scrollTop,
    html: () => sheet,
    shown: () => words(sheet),
    async click(action, id, more = {}) {
      listeners.click({ target: { closest: () => ({ dataset: { action, ...(id && { id }), ...more } }) } });
      await soon();
    },
    async submit(target) {
      await seeing(async () => { await listeners.submit(event(target)); await soon(); });
    },
    async type(text) {
      get("q").value = text;
      await page.submit();
    },
  };
  return page;
}

// BH-026
test("the answers to a question typed into the bottom box come into view and stay there", async (t) => {
  const page = await visit(t);
  await page.click("open", "marzahn");
  await page.type("Can I bring my cat?");
  assert.deepEqual(page.scrolled.at(-1), { block: "start" });
  await page.click("want", "quiet"); // any redraw of the list
  assert.equal(page.scrollTop(), 500);
});

// BH-026, DS-05
test("the arrow on the empty box of All flats brings its answers into view too", async (t) => {
  const page = await visit(t);
  await page.click("list");
  await page.submit();
  assert.deepEqual(page.scrolled.at(-1), { block: "start" });
});

// BH-035
test("a reply that does not answer but carries a warning says that the line is marked", async (t) => {
  const page = await visit(t);
  await page.click("open", "kreuzberg");
  await page.click("ask", "side");
  page.get("reply").value = "Please send the deposit by Western Union before the viewing.";
  await page.click("read");
  assert.match(page.shown(), /This reply does not clearly answer the question\. The line is marked\./);
  assert.doesNotMatch(page.shown(), /nothing changed/);
});

test("an empty reply is not read", async (t) => {
  const page = await visit(t);
  await page.click("open", "kreuzberg");
  await page.click("ask", "side");
  page.get("reply").value = "   ";
  await page.click("read");
  assert.equal(page.get("isle").textContent, "Paste the reply first.");
  assert.doesNotMatch(page.shown(), /does not clearly answer/);
});

test("words that are no listing number are turned down", async (t) => {
  const page = await visit(t);
  await page.click("open", "kreuzberg");
  page.get("adno").value = "no idea";
  await page.click("adno");
  assert.equal(page.get("isle").textContent, "That does not look like a listing number.");
});

test("a form or a field built by the assistant does not work the page", async (t) => {
  const page = await visit(t);
  const inside = { closest: (selector) => (selector === "#agent-app" ? {} : null) };
  await page.submit(inside);
  assert.equal(page.clipboardReads(), 0);
  await page.click("open", "kreuzberg");
  const before = page.html();
  page.listeners.change({ target: { ...inside, dataset: { field: "rent" }, value: "1" } });
  assert.equal(page.html(), before);
  assert.equal(page.get("isle").textContent, "");
});

// BH-034
test("of two residential buildings at one address the taller one counts", async (t) => {
  for (const [floors, warned] of [[[2], true], [[2, 8], false]]) {
    await t.test(`floors ${floors}`, async (t) => {
      const page = await visit(t, { floors });
      await page.type(LISTING);
      assert.equal(page.shown().includes("5th floor, it says"), warned, page.shown());
    });
  }
});

// BH-022
test("a redraw gives the focus to the successor of the pressed button", async (t) => {
  const page = await visit(t);
  await page.click("open", "kreuzberg");
  page.document.activeElement = { dataset: { action: "panel", id: "night" } };
  await page.click("panel", "night");
  assert.deepEqual(page.focused, ['[data-action="panel"][data-id="night"]']);
});

// BH-022
test("what stays on the page keeps the focus over a redraw", async (t) => {
  const page = await visit(t);
  let focus = 0;
  page.document.activeElement = { closest: () => ({}), isConnected: true, focus: () => focus++ };
  await page.click("open", "kreuzberg");
  assert.equal(focus, 1);
});

// BH-005
test("the pins and the floor sign get the names the world sends", async (t) => {
  const page = await visit(t, { world: true });
  await page.click("open", "kreuzberg");
  const label = (id, title, small, kind, left, top, first = false) => ({ id, title, small, kind, left, top, first, front: true });
  globalThis.worldOptions.onLabels([
    label("mark0", "Corner <shop>", "202 m", "roof", 120, 300, true),
    label("mark1", "Covered", "", "roof", 122, 301),
    label("sign", "5th floor?", "The house ends below", "roof", 260, 200, true),
    { ...label("mark2", "Behind the camera", "", "roof", 60, 500, true), front: false },
  ]);
  assert.deepEqual(page.made.map((tag) => tag.innerHTML), ["Corner &#60;shop&#62;<small>202 m</small>", "5th floor?<small>The house ends below</small>"]);
  assert.deepEqual(page.made.map((tag) => [tag.className, tag.style.opacity]), [["tag roof", "1"], ["tag roof", "1"]]);
  assert.match(page.made[0].style.transform, /^translate\(120px, 300px\)/);
  await page.click("list");
  assert.deepEqual(page.made.map((tag) => tag.style.opacity), ["0", "0"], "no pin stays on another screen");
});

test("All flats shows the city, and an opened flat its house again", async (t) => {
  const page = await visit(t, { world: true });
  const camera = () => page.calls.filter(([name]) => ["look", "flyTo", "home"].includes(name));
  await page.click("open", "kreuzberg");
  page.calls.length = 0;
  await page.click("list");
  // changed by the judge's defect 9: the picture marks the first flat of the list, which is Marzahn here
  assert.deepEqual(camera(), [["flyTo", "marzahn"], ["look", "city"]]);
  page.calls.length = 0;
  await page.click("open", "marzahn");
  assert.deepEqual(camera(), [["look", "house"]]);
  await page.click("list");
  page.calls.length = 0;
  await page.click("open", "kreuzberg");
  assert.deepEqual(camera(), [["flyTo", "kreuzberg"]]);
});

test("All flats from the start screen and back home ends the city view", async (t) => {
  const page = await visit(t, { world: true });
  await page.click("list");
  page.calls.length = 0;
  await page.click("home");
  assert.ok(page.calls.some(([name]) => name === "home"));
});

// DS-02
test("a wall button plays its wall, a second press stops it, and closing the panel stops it", async (t) => {
  const audio = fakeAudio();
  const { playWall } = await import("../js/ui/sound.js");
  assert.equal(typeof playWall, "function");
  const page = await visit(t, { audio });
  await page.click("open", "kreuzberg");
  await page.click("panel", "night");
  const heard = () => [page.marked.get("yard"), page.marked.get("street")];
  await page.click("listen", "yard", { db: "39" });
  const quiet = audio.log.levels.at(-1);
  assert.ok(quiet > 0);
  assert.deepEqual(heard(), ["true", "false"]);
  await page.click("listen", "street", { db: "60" });
  assert.equal(audio.log.levels.at(-1), 0.55);
  assert.ok(audio.log.levels.at(-1) > quiet);
  assert.deepEqual(heard(), ["false", "true"]);
  await page.click("listen", "street", { db: "60" });
  assert.equal(audio.log.levels.at(-1), 0);
  assert.deepEqual(heard(), ["false", "false"]);
  await page.click("panel", "night"); // closes it, as a second tap does (BH-089)
  for (const leave of [["open", "kreuzberg"], ["open", "marzahn"]]) {
    await page.click("panel", "night");
    await page.click("listen", "yard", { db: "39" });
    await page.click(...leave);
    assert.equal(audio.log.levels.at(-1), 0, leave.join(" "));
    assert.deepEqual(heard(), ["false", "false"]);
  }
  // changed by the plan of 2026-12-25, parts N and S (N5): the yard has a sound of its own, without passing cars
  assert.equal(audio.log.started, 2 * audio.log.contexts, "one looped street and one looped yard for each context");
});

test("without audio in the browser nothing is played, nothing is marked and nothing breaks", async (t) => {
  stand(t, { AudioContext: undefined, webkitAudioContext: undefined });
  const { playWall, stopSound } = await import("../js/ui/sound.js?none");
  assert.equal(playWall("yard", 39), false);
  stopSound();
});
