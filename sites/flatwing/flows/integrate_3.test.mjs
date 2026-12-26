// The flat map until the 3D is ready, met by two other lines of work: a flat that came back from the browser's storage (its
// map, then its 3D, and no request), and the wall of the bedroom, which the 3D turns to once it has taken over from the map.
// The real js/ui/dom.js runs. Document, storage, city and world are stand-ins.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { connect, page as running } from "../agents/page_link.js";
import { directory } from "../js/directory.js";
import { ANSWERS } from "../js/world/tests/answers.mjs";

const LIMIT = { timeout: 20_000 }, AT = ANSWERS.kreuzberg.at, SEEN = { scale: 1.7, x: 195, y: 182 };
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const WORLD = `export function mountWorld(canvas, options) {
  const calls = globalThis.calls3;
  queueMicrotask(() => options.onReady({}));
  options.onSky({ night: true, themeColor: "#050a1f" });
  return new Proxy({}, { get: (_, name) => (...args) => {
    if (name === "flies") return false;
    if (name !== "flyTo") { calls.push([name, ...args]); return true; }
    return new Promise((land) => calls.push([name, args[0], { ...args[1], land }]));
  } });
}`;
registerHooks({
  resolve: (specifier, context, next) => (specifier === "../world/index.js" && context.parentURL.includes("/world_bridge.js")
    ? { url: "data:text/javascript," + encodeURIComponent(WORLD), shortCircuit: true } : next(specifier, context)),
});
const POINT = { geometry: { type: "Point", coordinates: AT }, properties: { adressid: "o25", str_name: "Oranienstraße", hnr: 25, plz: "10999", ort_name: "Kreuzberg", plr_nr: "02300314" } };
const store = (map) => ({ get length() { return map.size; }, key: (i) => [...map.keys()][i] ?? null, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, String(v)), removeItem: (k) => void map.delete(k) });

let visits = 0;
/** Opens the page. The same kept again is a reload. */
async function visit(t, kept = new Map()) {
  const made = {}, listeners = {}, asked = [], calls = (globalThis.calls3 = []);
  const element = () => ({ innerHTML: "", textContent: "", value: "", style: {}, classList: { add() {}, remove() {}, toggle() {} }, focus() {}, setAttribute() {}, querySelector: () => null });
  const get = (id) => (made[id] ??= element());
  get("c").hidden = true;
  get("sky").querySelector = (selector) => {
    const at = selector === "svg[data-at]" && /data-at="([^"]+)"/.exec(get("sky").innerHTML)?.[1];
    return at ? { dataset: { at }, getScreenCTM: () => ({ a: SEEN.scale, e: SEEN.x, f: SEEN.y }) } : null;
  };
  directory.lines = null;
  const globals = {
    document: { body: { className: "", appendChild() {} }, activeElement: null, getElementById: get, querySelector: () => ({ content: "" }), createElement: element, addEventListener: (type, listener) => (listeners[type] = listener) },
    sessionStorage: store(kept), localStorage: store(new Map()),
    fetch: async (url) => {
      const u = String(url);
      asked.push(u);
      const body = u.includes("propertyName=geom,aog,bezgfk") ? ANSWERS.kreuzberg : { features: u.includes("adressen_berlin") ? [POINT] : [], journeys: [], areas: {}, berlin: {}, groups: [] };
      return { ok: true, status: 200, json: async () => structuredClone(body) };
    },
  };
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import("../js/ui/dom.js?integrate3=" + ++visits);
  t.after(() => connect(null));
  const until = async (what, why) => { for (const end = Date.now() + 3000; !what(); ) { assert.ok(Date.now() < end, "waited too long: " + why); await new Promise((done) => setTimeout(done, 5)); } };
  return {
    kept, asked, calls, until, map: () => get("sky").innerHTML, flat3D: () => !get("c").hidden, shown: () => words(get("pages").innerHTML),
    own: () => running.get().flats.filter((f) => !f.sample), flights: () => calls.filter(([name]) => name === "flyTo"),
    press(action, id) { listeners.click({ target: { closest: (selector) => (selector === "[data-action]" ? { dataset: { action, id } } : null) } }); },
    type(text) { get("q").value = text; listeners.submit({ target: {}, preventDefault() {} }); },
  };
}

/** A page with one looked-up flat whose 3D stands. */
async function oneFlat(t) {
  const page = await visit(t);
  page.type("Oranienstraße 25, 10999 Berlin");
  await page.until(() => page.flights().length && page.own()[0]?.asking === false, "the flat");
  page.flights()[0][2].onHouse();
  page.flights()[0][2].land(true);
  return page;
}

// BH-062, BH-004, BH-024
test("a reload on a kept flat shows its map with its houses, then its 3D takes over from it, and nothing is asked", LIMIT, async (t) => {
  const first = await oneFlat(t), back = await visit(t, first.kept), [flat] = back.own();
  assert.equal(running.get().at, flat?.id, "premise: the kept flat is open");
  await back.until(() => /class="own"/.test(back.map()), "the map of the house");
  assert.equal(back.flat3D(), false, "the map stands, not an empty scene");
  await back.until(() => back.flights().length, "the 3D is made behind the map");
  const [, to, { map, onHouse, land }] = back.flights()[0];
  assert.deepEqual([to.id, map()], [flat.id, { at: [0, 0], ...SEEN }], "the camera begins where the map looks");
  assert.equal(back.flat3D(), false);
  onHouse();
  assert.equal(back.flat3D(), true);
  land(true);
  await new Promise((done) => setTimeout(done, 50));
  assert.equal(back.flights().length, 1);
  assert.deepEqual(back.asked.filter((url) => !url.startsWith("file:")), [], "neither the map nor the 3D asks the register");
});

// BH-005, BH-024
test("the night panel opened over the map: once the 3D takes over it gets the names of both walls and turns to the bedroom's", LIMIT, async (t) => {
  const first = await oneFlat(t);
  first.press("panel", "night");
  first.press("wall", "yard");
  assert.equal(first.own()[0].got.side?.value, "yard", "premise: the wall is chosen");
  const back = await visit(t, first.kept);
  await back.until(() => back.flights().length, "the 3D is made behind the map");
  back.press("panel", "night");
  assert.equal(back.flat3D(), false);
  const told = () => back.calls.filter(([name]) => name === "showLayer" || name === "showWall");
  assert.deepEqual(told().filter(([, name]) => name), [], "a world that is not seen is told nothing yet");
  back.flights()[0][2].onHouse();
  assert.equal(back.flat3D(), true);
  const [layer, wall] = told().filter(([, name]) => name);
  assert.deepEqual([layer[0], layer[1], Object.keys(layer[2].names).sort()], ["showLayer", "night", ["compass", "street", "yard"]]);
  assert.deepEqual(wall, ["showWall", "yard"]);
});
