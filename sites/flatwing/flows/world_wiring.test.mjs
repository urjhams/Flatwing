// The running page (js/ui/dom.js) with a stand-in 3D world and a stand-in plan step: every line that connects the
// page to the 3D and to the floor plan is pressed here, so that a merge that drops one is seen.
// What the bridge does with each call is world.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { page } from "../agents/page_link.js";
import { KREUZBERG_FLAT } from "../js/world/sample_flat.js";

// world_bridge.js loads "../world/index.js" by itself. Here it gets a world that writes down what it is asked.
const WORLD = `export function mountWorld(canvas, { onReady, onSky }) {
  queueMicrotask(() => onReady({}));
  return new Proxy({}, { get: (_, name) => (name === "then" ? undefined : (...args) => { globalThis.worldCalls.push([name, ...args]); return name === "flyTo" ? Promise.resolve(true) : true; }) });
}`;
registerHooks({
  resolve: (specifier, context, next) => (specifier === "../world/index.js" && context.parentURL.endsWith("/world_bridge.js")
    ? { url: `data:text/javascript,${encodeURIComponent(WORLD)}`, shortCircuit: true }
    : next(specifier, context)),
});

const calls = (globalThis.worldCalls = []);
const of = (name) => calls.filter(([n]) => n === name).map(([, ...args]) => args);
const soon = () => new Promise((done) => setImmediate(done));
async function until(condition, what) {
  for (const end = Date.now() + 5000; !condition(); ) {
    assert.ok(Date.now() < end, what);
    await new Promise((done) => setTimeout(done, 5));
  }
}

const HOUSE = { geometry: { type: "Point", coordinates: [389000, 5820000] }, properties: { adressid: "a1", str_name: "Turmstraße", hnr: 21, plz: "10559", ort_name: "Mitte", plr_nr: "01100101" } };
const BUILDING = { geometry: { type: "Polygon", coordinates: [[[388995, 5819995], [389005, 5819995], [389005, 5820005], [388995, 5820005], [388995, 5819995]]] }, properties: {} };
// changed by the plan of 2026-12-25, parts N and S (D-018, D-019): the points lie on the two sides, and a road runs in front of the street
const WALLS = [[40, 5], [62, -5]].map(([ges_n, y]) => ({ properties: { x: 389000, y: 5820000 + y, ges_n } }));
const ROAD = { properties: { kfz: 900 }, geometry: { type: "LineString", coordinates: [[388900, 5819985], [389100, 5819985]] } };

test("in the running page the 3D and the floor plan are connected to the buttons", async (t) => {
  // A site root with a stand-in plan step where the deploy puts the real one.
  const site = mkdtempSync(join(tmpdir(), "flatwing-wiring-"));
  mkdirSync(join(site, "plan-reader", "ui"), { recursive: true });
  writeFileSync(join(site, "package.json"), '{"type":"module"}');
  writeFileSync(join(site, "plan-reader", "ui", "plan_step.js"), "export const mountPlanStep = (container, options) => { globalThis.planSteps.push(options); return { setSize: (size) => (options.resized = size) }; };\n");
  t.after(() => rmSync(site, { recursive: true, force: true }));
  const steps = (globalThis.planSteps = []);

  // The city answers the address at once, the noise map only when the test lets it.
  let noiseMap;
  const held = new Promise((done) => (noiseMap = done));
  const before = { fetch: globalThis.fetch, width: globalThis.innerWidth, document: Object.getOwnPropertyDescriptor(globalThis, "document") };
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("alkis_gebaeude") || u.includes("ua_stratlaerm")) await held;
    const features = u.includes("adressen_berlin") ? [HOUSE] : u.includes("dc_sonstigestr2022") ? [ROAD] : u.includes("ua_stratlaerm_2022%3Aaa") || u.includes("ua_stratlaerm_2022:aa") ? WALLS : u.includes("alkis_gebaeude") ? [BUILDING] : [];
    return { ok: true, status: 200, json: async () => (u.includes("journeys") ? { journeys: [] } : u.endsWith("crime.json") ? { areas: {}, berlin: {}, groups: [] } : { features }) };
  };
  globalThis.innerWidth = 390;

  const element = () => ({ innerHTML: "", textContent: "", value: "", classList: { add() {}, remove() {} }, focus() {}, append() {}, replaceChildren() {}, setAttribute() {}, querySelector: () => null });
  const elements = { land: element(), pages: element(), isle: element(), q: element(), go: element(), sky: element(), sheet: { offsetHeight: 452 }, c: { hidden: true } };
  elements.pages.querySelector = (selector) => (selector === "#planstep" && elements.pages.innerHTML.includes('id="planstep"') ? element() : null);
  const listeners = {};
  const meta = { content: "" };
  const document = { baseURI: `${pathToFileURL(site)}/`, body: { className: "" }, head: element(), getElementById: (id) => elements[id], querySelector: (selector) => (selector.includes("theme-color") ? meta : null), createElement: element, addEventListener: (type, listener) => (listeners[type] = listener) };
  Object.defineProperty(globalThis, "document", { value: document, configurable: true, writable: true });
  t.after(() => {
    globalThis.fetch = before.fetch;
    globalThis.innerWidth = before.width;
    before.document ? Object.defineProperty(globalThis, "document", before.document) : delete globalThis.document;
  });

  await import("../js/ui/dom.js?wiring");
  const press = async (action, id) => { listeners.click({ target: { closest: () => ({ dataset: { action, id } }) } }); await soon(); };
  const html = () => elements.pages.innerHTML;
  const flat = (id) => page.get().flats.find((f) => f.id === id);

  // BH-001: the world starts after the page stands, and from then on follows every redraw.
  await until(() => of("setSheet").length, "the world is mounted");
  await soon();
  await press("open", "kreuzberg");
  assert.deepEqual(of("flyTo").at(-1), ["kreuzberg"], "the page tells the world which flat is open");
  assert.deepEqual(of("setSheet").at(-1), [452], "and how high the sheet is on a phone");
  listeners.pointerdown();
  assert.equal(of("faster").length, 1, "a tap during a flight calls faster");
  await press("sky");
  assert.deepEqual(of("setNight").at(-1), [false], "the sun and moon button");

  // BH-006, BH-008: a reading reaches the page and the 3D, and both switches work.
  await press("panel", "rooms");
  await until(() => steps.length === 1, "the plan step is mounted");
  const reading = structuredClone(KREUZBERG_FLAT);
  delete reading.street;
  for (const room of reading.rooms) room.name = null;
  steps[0].onFlat(structuredClone(reading), {});
  await soon();
  assert.match(html(), /data-action="sleep"/, "the reading reaches the page");
  assert.equal(of("setFlat").at(-1)[0], "kreuzberg");
  await press("street", "bottom");
  assert.match(html(), /data-action="street" data-id="bottom" aria-pressed="true"/);
  await press("sleep", "2");
  assert.match(html(), /data-action="sleep" data-id="2" aria-pressed="true"/);
  assert.equal(flat("kreuzberg").facts.night_db.value, 39);
  assert.equal(of("setFlat").at(-1)[1].street, "bottom", "the 3D flat turns with the plan");

  // An address by hand: the plan is read before the noise map has answered.
  elements.q.value = "Turmstraße 21, 10559 Berlin";
  await listeners.submit({ preventDefault() {} });
  await until(() => flat("added-1")?.address, "the register answered");
  // Rooms is the open question and goes along to the new flat: a second press would close it (BH-089).
  await until(() => steps.length === 2, "the added flat has its own plan step");

  // BH-006: the listed size is typed under the plan step, and the step gets it.
  assert.match(html(), /data-field="size" data-plan-size/);
  listeners.change({ target: { value: "65", dataset: { field: "size", planSize: "" } } });
  await soon();
  assert.equal(flat("added-1").size, 65);
  assert.equal(steps[1].resized, 65, "the plan step reads again with that size");

  steps[1].onFlat(structuredClone(reading), {});
  await soon();
  await press("street", "top");
  await press("sleep", "2");
  assert.equal(flat("added-1").facts.night_db, undefined);
  noiseMap();
  await until(() => flat("added-1").facts.night_db, "the noise figure that arrives later reaches the ranking");
  assert.equal(flat("added-1").facts.night_db.value, 62);
  // The page still redraws with each city figure that comes in. The stand-in document stays until the last one is in.
  await until(() => flat("added-1").asking === false, "the page has every city figure");
});
