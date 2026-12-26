// Fix round 3 of the product page's top layer: the world hears the wall, All flats shows its switch and names, refused
// text stays in the box, a restored correction is taken, the assistant's buttons stay its own, the pressed panel.
// The document, the city's server, the 3D world and the audio are stand-ins: no browser, no network, no sound.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { createBridge } from "../js/ui/world_bridge.js";

const OWNERS = JSON.parse(readFileSync(new URL("../data/directory.json", import.meta.url), "utf8"));
const HOUSE = { geometry: { type: "Point", coordinates: [389000, 5820000] }, properties: { adressid: "a5", str_name: "Turmstraße", hnr: 5, plz: "10559", ort_name: "Moabit", plr_nr: "01100101" } };
const LISTING = "Schöne Wohnung\nTurmstraße 5\n10559 Berlin\nKaltmiete: 700 €\nWohnfläche: 50 m²\nObjekt-Nr.: 12345678";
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

class AudioContext {
  sampleRate = 100;
  currentTime = 0;
  destination = {};
  createBuffer(channels, length) {
    const data = [new Float32Array(length), new Float32Array(length)];
    return { getChannelData: (i) => data[i] };
  }
  createBufferSource() { return { connect: (next) => next, start() {} }; }
  createBiquadFilter() { return { connect: (next) => next, frequency: {} }; }
  createGain() { return { connect: (next) => next, gain: { setTargetAtTime() {} } }; }
  resume() {}
}

function stand(t, values) {
  for (const [name, value] of Object.entries(values)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
}

let visits = 0;
/** Open the page. hold: the city's answers wait until release() is called. */
async function visit(t, { hold = false } = {}) {
  const element = (more = {}) => ({ innerHTML: "", textContent: "", value: "", dataset: {}, style: { setProperty() {} }, classList: { add() {}, remove() {} }, focus() {}, append() {}, setAttribute() {}, appendChild() {}, querySelector: () => null, ...more });
  const elements = {}, listeners = {}, scrolled = [], made = [];
  const get = (id) => (elements[id] ||= element(id === "c" ? { hidden: true } : {}));
  const views = ["flat", "house", "city"].map((id) => ({ dataset: { id }, pressed: null, setAttribute(name, value) { this.pressed = value; } }));
  // A redraw makes the page anew: the field of the rent is a new element that shows the figure the page knows.
  let sheet = "", field = null, page_ = null;
  Object.defineProperty(get("pages"), "innerHTML", {
    get: () => sheet,
    set: (html) => {
      const gone = field;
      sheet = html;
      const drawn = /<input data-field="rent" value="([^"]*)"/.exec(html);
      field = drawn && { value: drawn[1], dataset: { field: "rent" }, focus() {} };
      page_ = element({ scrollTop: 0 });
      // A browser tells a focused field that it lost the focus when a redraw takes it away.
      if (gone && document.activeElement === gone) listeners.focusout?.({ target: gone });
    },
  });
  get("pages").querySelector = (selector) => {
    if (selector === ".page") return page_;
    if (selector === '[data-field="rent"]') return field;
    // The browser's "nearest": an element whose top is at the top of the page is left where it is.
    if (selector === ".pan") return { scrollIntoView: (options) => { scrolled.push(options); if (options.block !== "nearest") page_.scrollTop += 500; } };
    return null;
  };
  const document = { body: element({ appendChild: (e) => made.push(e) }), head: element(), activeElement: null, getElementById: get, querySelector: () => ({ content: "" }), querySelectorAll: (selector) => (selector === "#views button" ? views : []), createElement: () => element(), addEventListener: (type, listener) => (listeners[type] = listener) };
  let release;
  const gate = new Promise((done) => (release = done));
  const fetch = async (url) => {
    if (String(url).endsWith("directory.json")) return { ok: true, status: 200, json: async () => OWNERS };
    const layer = /typeNames=([^&]+)/.exec(url)?.[1] ?? "";
    if (hold && !layer.startsWith("adressen")) await gate;
    return { ok: true, status: 200, json: async () => ({ features: layer.startsWith("adressen") ? [HOUSE] : [], journeys: [] }) };
  };
  const storage = () => ({ getItem: () => null, setItem() {}, removeItem() {} });
  stand(t, { document, navigator: { clipboard: { readText: async () => "" } }, fetch, localStorage: storage(), sessionStorage: storage(), AudioContext, innerWidth: 1280 });
  const calls = (globalThis.worldCalls = []);
  delete globalThis.worldOptions;
  await import(`../js/ui/dom.js?fix3=${++visits}`);
  for (const end = Date.now() + 2000; !globalThis.worldOptions; await soon()) assert.ok(Date.now() < end, "the world is mounted");
  await soon();

  const page = {
    get, listeners, document, calls, scrolled, views, made, release,
    html: () => sheet,
    field: () => field,
    scrollTop: () => page_.scrollTop,
    heard: () => calls.filter(([name]) => name === "hear").map(([, side]) => side),
    async click(action, id, more = {}) {
      listeners.click({ target: { closest: (selector) => (selector === "[data-action]" ? { dataset: { action, ...(id && { id }), ...more } } : null) } });
      await soon();
    },
    async type(text) {
      get("q").value = text;
      await listeners.submit({ target: {}, preventDefault() {} });
      await soon();
    },
  };
  return page;
}

test("the bridge passes the wall that is heard to the world", async () => {
  const heard = [];
  const bridge = createBridge({ canvas: { hidden: true }, meta: {}, load: async () => ({ mountWorld: () => ({ hear: (side) => heard.push(side), setSheet() {}, home() {} }) }) });
  bridge.hear("yard"); // before the world is there: nothing happens
  await bridge.start({ flats: [], at: null });
  bridge.hear("street");
  bridge.hear(null);
  assert.deepEqual(heard, ["street", null]);
});

// BH-005, DS-02
test("listening to a wall shows it in the world, and stopping ends that", async (t) => {
  const page = await visit(t);
  await page.click("open", "kreuzberg");
  await page.click("panel", "night");
  await page.click("listen", "yard", { db: "39" });
  assert.equal(page.heard().at(-1), "yard");
  await page.click("listen", "yard", { db: "39" });
  assert.equal(page.heard().at(-1), null);
  await page.click("listen", "street", { db: "60" });
  await page.click("shut");
  assert.equal(page.heard().at(-1), null, "the closed panel is silent in the world too");
});

// BH-017
test("text the page refuses stays in the box, and a flat that is added empties it", async (t) => {
  const page = await visit(t);
  await page.type("blue");
  assert.equal(page.html(), "", "nothing was added");
  assert.equal(page.get("q").value, "blue");
  await page.type(LISTING);
  assert.equal(page.get("q").value, "");
});

/** A flat with its figures open, the rent half corrected when an answer of the city redraws the page. */
async function halfTyped(t) {
  const page = await visit(t, { hold: true });
  await page.type(LISTING);
  await page.click("offer");
  const before = page.field();
  page.document.activeElement = before;
  before.value = "75";
  // After the redraw the keyboard is in the new field.
  before.focus = () => {};
  page.release();
  await soon();
  assert.notEqual(page.field(), before, "the page was drawn again");
  assert.equal(page.field().value, "75", "what was typed is back");
  page.document.activeElement = page.field();
  return page;
}

// BH-041
for (const [how, event] of [["leaving the field", (field) => ["focusout", { target: field }]], ["Enter", (field) => ["keydown", { key: "Enter", target: field }]]]) {
  test(`a correction put back after a redraw is taken on ${how}`, async (t) => {
    const page = await halfTyped(t);
    const [type, what] = event(page.field());
    page.listeners[type](what);
    await soon();
    assert.match(page.html(), /data-field="rent" value="75"/);
  });
}

// BH-028
test("a button inside the assistant's forms does not work the page", async (t) => {
  const page = await visit(t);
  await page.click("open", "kreuzberg");
  const before = page.html();
  const button = { dataset: { action: "home" }, closest: (selector) => (selector === "#agent-app" ? { id: "agent-app" } : null) };
  page.listeners.click({ target: { closest: (selector) => (selector === "[data-action]" ? button : button.closest(selector)) } });
  await soon();
  assert.equal(page.html(), before);
});

test("All flats shows the view switch with City pressed and names the marked house", async (t) => {
  const page = await visit(t);
  await page.click("open", "kreuzberg");
  await page.click("list");
  assert.equal(page.get("views").hidden, false);
  assert.deepEqual(page.views.map((v) => v.pressed), ["false", "false", "true"]);
  const name = globalThis.worldOptions.flats[0].name;
  const label = (title) => ({ id: "house", title, small: "", kind: "house", left: 700, top: 300, first: true, front: true });
  page.get("name").style = { setProperty() {} };
  globalThis.worldOptions.onLabels([label(name)]);
  assert.equal(page.get("name").textContent, name);
  assert.equal(page.get("name").style.opacity, "1");
  await page.click("want", "quiet"); // a redraw of the list: the picture stands still, so the name must stay
  assert.equal(page.get("name").style.opacity, "1");
  globalThis.worldOptions.onLabels([label("A house that is in no list")]);
  assert.equal(page.get("name").style.opacity, "0");
});

test("on All flats the switch moves the camera and does not ask for a plan of no flat", async (t) => {
  const page = await visit(t);
  await page.click("list");
  await page.click("look", "house");
  assert.deepEqual(page.calls.filter(([n]) => n === "look").at(-1), ["look", "house"]);
  assert.equal(page.views[1].pressed, "true");
});

// BH-022
test("a pressed panel is revealed without moving a page on which it already is at the top", async (t) => {
  const page = await visit(t);
  await page.click("open", "kreuzberg");
  await page.click("panel", "side");
  assert.deepEqual(page.scrolled.at(-1), { block: "nearest" });
  assert.equal(page.scrollTop(), 0);
});
