// The samples come with their rooms, and a flat without rooms has no Flat tab.
//
//   js/ui/plan.js
//     planOf(state, flatId)     the reading the visitor added, or else the sample's own plan, or nothing
//     withSamplePlans(state)    the state as the 3D gets it: the samples' plans under the visitor's readings
//
// The document, the 3D world, the plan step and the city's server are stand-ins: no browser and no network.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { page } from "../agents/page_link.js";
import { planOf, planView, takePlan, turnPlan, withSamplePlans } from "../js/ui/plan.js";
import { createState, open, openPanel } from "../js/ui/store.js";
import { flatView } from "../js/ui/views/flat.js";
import { listView } from "../js/ui/views/list.js";
import { startView } from "../js/ui/views/start.js";
import { KREUZBERG_FLAT } from "../js/world/sample_flat.js";

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const tile = (state, id) => words(flatView(open(state, id)).match(/<button class="tile"[^>]*data-id="rooms"[^>]*>([\s\S]*?)<\/button>/)[1]);
const flatOf = (state, id) => state.flats.find((f) => f.id === id);
/** A reading as the plan step gives it: no street and no furniture. */
const reading = () => {
  const { street, things, ...flat } = structuredClone(KREUZBERG_FLAT);
  return flat;
};

// BH-006
test("all three samples open with their plan read", () => {
  const state = createState();
  assert.equal(tile(state, "kreuzberg"), "4 rooms walk in");
  assert.equal(tile(state, "karlshorst"), "4 rooms walk in");
  assert.equal(tile(state, "marzahn"), "4 rooms walk in");
  assert.equal(planOf(state, "marzahn").street, "left");
  assert.equal(state.plans, undefined, "a sample's plan is not something the visitor did");
  const world = withSamplePlans(state).plans;
  assert.deepEqual(Object.keys(world).sort(), ["karlshorst", "kreuzberg", "marzahn"]);
  assert.equal(world.kreuzberg.street, "bottom", "the living room is on the street, the bedroom on the yard");
  assert.equal(world.kreuzberg.things.length, KREUZBERG_FLAT.things.length, "with its furniture");
});

// BH-006
test("a visitor's own reading stands before the sample's plan", () => {
  const own = reading();
  const state = { ...createState(), plans: { kreuzberg: own } };
  assert.equal(planOf(state, "kreuzberg"), own);
  assert.equal(withSamplePlans(state).plans.kreuzberg, own);
});

test("a sample's plan panel lists its rooms and leaves the bedroom question open until the street is pressed", () => {
  for (const id of ["kreuzberg", "karlshorst"]) {
    const state = openPanel(open(takePlan(createState(), id, null), id), "rooms"); // the sample's plan taken away
    const html = planView(state, id);
    for (const name of ["Bedroom", "Living room", "Kitchen", "Study"]) assert.match(words(html), new RegExp(name), id);
    assert.match(html, /data-id="bottom" aria-pressed="true"/);
    assert.match(words(html), /This sample plan has not answered where the bedroom is\. Press the street side to use it\./);
    assert.ok(flatOf(state, id).open.some((q) => q.id === "side"), id);
    const said = turnPlan(state, id, "bottom");
    assert.equal(flatOf(said, id).facts.night_db.value, flatOf(state, id).info.night[0], "the bedroom is on the yard");
    assert.doesNotMatch(words(planView(said, id)), /sample plan/);
  }
});

// BH-008
test("the street pressed on a sample's plan is not carried to the visitor's own picture", () => {
  const said = turnPlan(createState(), "kreuzberg", "top");
  const own = takePlan(said, "kreuzberg", reading());
  assert.equal(own.plans.kreuzberg.street, undefined);
  assert.equal(flatOf(own, "kreuzberg").facts.night_db, undefined, "and the answer it gave is taken back");
  assert.ok(flatOf(own, "kreuzberg").open.some((q) => q.id === "side"));
});

test("where the page says the samples are invented, it says so of their rooms too", () => {
  const note = /their rents, their sizes and their rooms are invented/;
  const state = createState();
  assert.match(flatView(open(state, "kreuzberg")), note);
  assert.match(listView(open(state, "list")), note);
  assert.match(startView(state), note); // at the "Sample" labels of the start screen
});

// The running page.
const WORLD = `export function mountWorld(canvas, { onReady }) {
  queueMicrotask(() => onReady({}));
  return new Proxy({}, { get: (_, name) => (name === "then" ? undefined : (...args) => { globalThis.worldCalls.push([name, ...args]); return name === "flyTo" ? Promise.resolve(true) : true; }) });
}`;
registerHooks({
  resolve: (specifier, context, next) => (specifier === "../world/index.js" && context.parentURL.endsWith("/world_bridge.js")
    ? { url: `data:text/javascript,${encodeURIComponent(WORLD)}`, shortCircuit: true }
    : next(specifier, context)),
});

const soon = async () => {
  for (let i = 0; i < 20; i++) await new Promise((done) => setImmediate(done));
};
async function until(condition, what) {
  for (const end = Date.now() + 3000; !condition(); ) {
    assert.ok(Date.now() < end, what);
    await new Promise((done) => setTimeout(done, 5));
  }
}
const HOUSE = { geometry: { type: "Point", coordinates: [389000, 5820000] }, properties: { adressid: "a1", str_name: "Turmstraße", hnr: 21, plz: "10559", ort_name: "Mitte", plr_nr: "01100101" } };

let loaded;
/** The page, opened once for all tests below. Each test begins with "Start over". */
async function running() {
  if (loaded) return loaded.fresh();
  const site = mkdtempSync(join(tmpdir(), "flatwing-rooms-"));
  mkdirSync(join(site, "plan-reader", "ui"), { recursive: true });
  writeFileSync(join(site, "package.json"), '{"type":"module"}');
  writeFileSync(join(site, "plan-reader", "ui", "plan_step.js"), "export const mountPlanStep = (container, options) => { globalThis.planSteps.push(options); return { setSize() {} }; };\n");
  process.on("exit", () => rmSync(site, { recursive: true, force: true }));
  const steps = (globalThis.planSteps = []);
  const calls = (globalThis.worldCalls = []);

  const element = () => ({ innerHTML: "", textContent: "", value: "", dataset: {}, classList: { add() {}, remove() {} }, focus() {}, append() {}, replaceChildren() {}, setAttribute() {}, querySelector: () => null });
  const elements = {};
  const get = (id) => (elements[id] ||= element());
  get("c").hidden = true;
  get("pages").querySelector = (selector) => (selector === "#planstep" && get("pages").innerHTML.includes('id="planstep"') ? element() : null);
  const views = ["flat", "house", "city"].map((id) => ({
    dataset: { action: "look", id }, hidden: false, pressed: null,
    setAttribute(name, value) { this.pressed = value; },
    focus() { document.activeElement = this; },
  }));
  const listeners = {};
  const document = {
    baseURI: `${pathToFileURL(site)}/`, body: { className: "" }, head: element(), activeElement: null, getElementById: get, querySelector: () => ({ content: "" }),
    querySelectorAll: (selector) => (selector === "#views button" ? views : []), createElement: element, addEventListener: (type, listener) => (listeners[type] = listener),
  };
  globalThis.document = document;
  globalThis.innerWidth = 1280;
  globalThis.fetch = async (url) => ({ ok: true, status: 200, json: async () => (String(url).includes("journeys") ? { journeys: [] } : String(url).endsWith(".json") ? (String(url).endsWith("crime.json") ? { areas: {}, berlin: {}, groups: [] } : []) : { features: String(url).includes("adressen_berlin") ? [HOUSE] : [] }) });
  await import("../js/ui/dom.js?rooms");
  await until(() => calls.some(([n]) => n === "setFlat"), "the world is mounted");

  const press = async (action, id) => {
    listeners.click({ target: { closest: (selector) => (selector === "[data-action]" ? { dataset: { action, ...(id !== undefined && { id }) } } : null) } });
    await soon();
  };
  loaded = {
    press, views, document, calls,
    said: () => get("isle").textContent,
    switchHidden: () => get("views").hidden,
    tabs: () => views.filter((v) => !v.hidden).map((v) => v.dataset.id),
    pressed: () => views.find((v) => v.pressed === "true")?.dataset.id,
    /** Opens the plan of the open flat and gives its plan step's "told". */
    async plan() {
      const before = steps.length;
      await press("panel", "rooms");
      await until(() => steps.length > before, "the plan step is mounted");
      const { onFlat } = steps.at(-1);
      return async (read) => { onFlat(read, {}); await soon(); };
    },
    async add(text) {
      get("q").value = text;
      await listeners.submit({ target: {}, preventDefault() {} });
      await until(() => page.get().flats.find((f) => f.id === page.get().at)?.address, "the register answered");
    },
    async fresh() {
      await press("restart");
      document.activeElement = null;
      return loaded;
    },
  };
  await soon();
  return loaded.fresh();
}
const ALL = ["flat", "house", "city"], TWO = ["house", "city"];
const setFlats = (calls) => new Map(calls.filter(([n]) => n === "setFlat").map(([, id, plan]) => [id, plan]));

// BH-006
test("the 3D gets the rooms of the three samples, and their Flat view is one press away", async () => {
  const app = await running();
  const set = setFlats(app.calls);
  assert.equal(set.get("kreuzberg").street, "bottom");
  assert.equal(set.get("karlshorst").rooms, set.get("kreuzberg").rooms);
  assert.equal(set.get("marzahn").street, "left");
  for (const id of ["kreuzberg", "karlshorst", "marzahn"]) {
    await app.press("open", id);
    assert.deepEqual(app.tabs(), ALL, id);
    await app.press("look", "flat");
    assert.equal(app.pressed(), "flat", id);
    assert.deepEqual(app.calls.filter(([n]) => n === "look").at(-1), ["look", "flat"]);
    assert.equal(app.said(), "", "nothing asks for a plan");
  }
});

// BH-006
test("a flat without rooms has two tabs until its plan is read, and loses the third when the reading is taken back", async () => {
  const app = await running();
  await app.add("Turmstraße 21, 10559 Berlin"); // every sample comes with its rooms
  const added = page.get().at;
  assert.deepEqual(app.tabs(), TWO);
  assert.equal(app.switchHidden(), false);
  const told = await app.plan();
  await told(reading());
  assert.deepEqual(app.tabs(), ALL);
  await told(null);
  assert.deepEqual(app.tabs(), TWO);

  await app.press("open", "kreuzberg");
  await app.press("look", "flat");
  app.views[0].focus();
  await app.press("open", added);
  assert.deepEqual(app.tabs(), TWO, "a hidden button takes no focus and is not read out");
  assert.equal(app.pressed(), "house", "the Flat view was open: the page goes to House");
  assert.equal(app.document.activeElement, app.views[1], "the keyboard is on House, not on a button that is gone");
});

test("another flat without rooms, opened from the Flat view, is seen at its house with two tabs", async () => {
  const app = await running();
  await app.press("open", "kreuzberg");
  await app.press("look", "flat");
  await app.add("Turmstraße 21, 10559 Berlin");
  assert.deepEqual(app.tabs(), TWO);
  assert.equal(app.pressed(), "house");
});

test("All flats follows the sample it marks: every sample has rooms, so the Flat tab is there", async () => {
  const app = await running();
  await app.press("open", "marzahn");
  await app.press("list");
  assert.deepEqual(app.tabs(), ALL);
  await app.press("open", "kreuzberg");
  await app.press("list");
  assert.deepEqual(app.tabs(), ALL);
});

test("Start over takes an added plan and its Flat tab away", async () => {
  const app = await running();
  await app.add("Turmstraße 21, 10559 Berlin");
  await (await app.plan())(reading());
  assert.deepEqual(app.tabs(), ALL);
  await app.press("restart");
  await app.add("Turmstraße 21, 10559 Berlin");
  assert.deepEqual(app.tabs(), TWO);
});

test("an added address has House and City, and says that there is no city picture for it", async () => {
  const app = await running();
  await app.add("Turmstraße 21, 10559 Berlin");
  assert.equal(app.switchHidden(), false);
  assert.deepEqual(app.tabs(), TWO);
  await app.press("look", "city");
  assert.equal(app.said(), "The city's register has no building at this address, so there is no 3D view of it.");
  assert.equal(app.pressed(), "house", "nothing moved, so nothing says it did");

  await (await app.plan())(reading());
  assert.deepEqual(app.tabs(), ALL);
  await app.press("look", "flat");
  assert.equal(app.said(), "The city's register has no building at this address, so there is no 3D view of it.");
  assert.equal(app.pressed(), "house");
});
