// Slice PG-11: the floor plan step inside the flat page. BH-006, BH-007, BH-008, BH-044.
//
// Reading a picture and the sentences for "not a floor plan", a blank page and a file over 30 MB belong to the plan
// step itself (packages/plan-reader, its own tests). Here: what the flat page does with it.
//
//   js/ui/plan.js
//     PLAN_READER  "./plan-reader/", relative to the site root (the deploy copies packages/plan-reader there)
//     PLAN_CSS     the plan step's style sheet, under PLAN_READER
//     createStep({ load, box, onFlat }) -> { show(host, flat) }
//         load    () => the plan step's module, which gives { mountPlanStep }
//         box     () => a new element. It lives across redraws of the page, so that a reading is not lost
//         onFlat  (flatId, reading or null)
//         show    after every redraw while the plan of this flat is open; host is the new place in the page
//     takePlan(state, flatId, reading or null) -> state   state.plans[flatId] is the reading, with "street" once said
//     turnPlan(state, flatId, "left"|"right"|"top"|"bottom") -> state
//     sleepIn(state, flatId, roomId) -> state             the room the visitor sleeps in, for a plan without names
//     planView(state, flatId) -> HTML                     buttons: data-action="street" or "sleep", data-id
//
// The tile "Add plan" opens the panel "rooms" (the world's layer of that name).
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { createStep, PLAN_CSS, PLAN_READER, planView, sleepIn, takePlan, turnPlan } from "../js/ui/plan.js";
import { createState, open, openPanel, ranking } from "../js/ui/store.js";
import { createBridge } from "../js/ui/world_bridge.js";
import { KREUZBERG_FLAT } from "../js/world/sample_flat.js";
import { seeing } from "./see_flat.mjs";

const ID = "kreuzberg";
const DASH = String.fromCharCode(0x2014);
const soon = () => new Promise((done) => setImmediate(done));
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
/** A reading as the plan step gives it: no street and no furniture. The bedroom's window is at the top of the drawing. */
const reading = () => {
  const { street, things, ...flat } = structuredClone(KREUZBERG_FLAT);
  return flat;
};
const unnamed = () => {
  const flat = reading();
  for (const room of flat.rooms) room.name = null;
  return flat;
};
const flatOf = (state) => state.flats.find((f) => f.id === ID);
const sideOpen = (state) => flatOf(state).open.some((q) => q.id === "side");
const read = (plan = reading()) => takePlan(open(createState(), ID), ID, plan);

test("the plan step is taken from ./plan-reader/ under the site root, which the deploy fills from packages/plan-reader", () => {
  assert.equal(PLAN_READER, "./plan-reader/");
  assert.equal(PLAN_CSS, "./plan-reader/ui/plan_step.css");
  for (const file of ["ui/plan_step.js", "ui/plan_step.css"]) assert.ok(existsSync(new URL(`../../../packages/plan-reader/${file}`, import.meta.url)), file);
});

/** A plan step that only writes down how it was mounted. */
function standIn() {
  const mounts = [], told = [];
  const step = createStep({
    load: async () => ({ mountPlanStep: (container, options) => { mounts.push({ container, ...options }); return { destroy() {}, setSize() {} }; } }),
    box: () => ({ textContent: "" }),
    onFlat: (...args) => told.push(args),
  });
  return { step, mounts, told };
}
const host = () => {
  const h = { held: null, append: (child) => (h.held = child), replaceChildren: (child) => (h.held = child) };
  return h;
};

// BH-006
test("the plan step is mounted once for a flat with its listed size, and a redraw keeps it", async () => {
  const { step, mounts, told } = standIn();
  const flat = flatOf(createState());
  const first = host(), redrawn = host();
  await step.show(first, flat);
  await step.show(redrawn, flat);
  await soon();
  assert.equal(mounts.length, 1, "a redraw does not start the step again");
  assert.equal(mounts[0].size, flat.size);
  assert.equal(first.held, mounts[0].container);
  assert.equal(redrawn.held, mounts[0].container, "the same step is put into the new page");

  const plan = reading();
  mounts[0].onFlat(plan, { kind: "scan" });
  mounts[0].onFlat(null, null);
  assert.deepEqual(told, [[ID, plan], [ID, null]]);
});

// BH-006
test("each flat has its own step, and a reading goes to its own flat", async () => {
  const { step, mounts, told } = standIn();
  const [kreuz, horst] = createState().flats;
  await step.show(host(), kreuz);
  await step.show(host(), horst);
  await soon();
  assert.equal(mounts.length, 2);
  assert.notEqual(mounts[0].container, mounts[1].container);
  mounts[0].onFlat(reading(), {});
  assert.equal(told[0][0], kreuz.id);
});

// BH-007
test("a plan step that cannot load says so in its place and breaks nothing", async () => {
  let box;
  const step = createStep({ load: async () => { throw new Error("404"); }, box: () => (box = { textContent: "" }), onFlat: () => assert.fail("there is no reading") });
  const place = host();
  await step.show(place, flatOf(createState()));
  await soon();
  assert.equal(place.held, box);
  assert.match(box.textContent, /plan/i);
  assert.ok(!box.textContent.includes(DASH) && !box.textContent.includes("404"), box.textContent);
});

// BH-006, BH-044
test("the page shows the rooms with their areas and says what works best for a photo", () => {
  const before = words(planView(open(createState(), ID), ID));
  assert.match(before, /scan or a screenshot of the plan works best/i);
  const shown = words(planView(read(), ID));
  for (const room of reading().rooms) assert.ok(shown.includes(`${room.m2.toFixed(1)} m²`), `${room.name} ${room.m2}`);
  assert.match(shown, /scan or a screenshot of the plan works best/i);
  assert.ok(!shown.includes(DASH));
});

// BH-008
test("the street side switch answers where the bedroom faces, and the ranking follows in place", () => {
  const [quiet, loud] = flatOf(createState()).info.night;
  const state = read();
  const html = planView(state, ID);
  for (const side of ["top", "bottom"]) assert.match(html, new RegExp(`<button[^>]*data-action="street"[^>]*data-id="${side}"`), side);

  const yard = turnPlan(state, ID, "bottom");
  assert.equal(yard.plans[ID].street, "bottom");
  assert.equal(sideOpen(yard), false);
  assert.equal(flatOf(yard).facts.night_db.value, quiet);
  assert.equal(flatOf(yard).got.side.source, "plan");
  assert.equal(yard.at, ID, "no page change");
  assert.match(planView(yard, ID), /<button[^>]*data-id="bottom"[^>]*aria-pressed="true"/);

  const street = turnPlan(yard, ID, "top");
  assert.equal(flatOf(street).facts.night_db.value, loud);
  assert.equal(flatOf(street).got.side.source, "plan");
  const mid = (s) => ranking(s).find((r) => r.id === ID).mid;
  assert.ok(mid(yard) > mid(street), "a quiet bedroom ranks higher");
});

// BH-008
test("a street on a side where the bedroom has no window on it or opposite leaves the question open", () => {
  const state = turnPlan(turnPlan(read(), ID, "bottom"), ID, "left");
  assert.equal(state.plans[ID].street, "left");
  assert.equal(sideOpen(state), true);
  assert.equal(flatOf(state).facts.night_db, undefined);
});

// BH-006, BH-008
test("on a plan without room names the visitor says where they sleep, nothing is guessed", () => {
  const turned = turnPlan(read(unnamed()), ID, "bottom");
  assert.equal(sideOpen(turned), true);
  assert.match(planView(turned, ID), /<button[^>]*data-action="sleep"[^>]*data-id="2"/);
  const chosen = sleepIn(turned, ID, 2);
  assert.equal(sideOpen(chosen), false);
  assert.equal(flatOf(chosen).facts.night_db.value, flatOf(createState()).info.night[0]);
});

// BH-007
test("a reading that no longer holds takes its answer with it", () => {
  const state = takePlan(turnPlan(read(), ID, "bottom"), ID, null);
  assert.equal(state.plans?.[ID], undefined);
  assert.equal(sideOpen(state), true);
  assert.equal(flatOf(state).facts.night_db, undefined);
  assert.doesNotThrow(() => takePlan(createState(), ID, null));
});

// BH-008
test("turning the plan keeps its rooms, so that the 3D flat is not built again", () => {
  const state = read();
  assert.equal(turnPlan(state, ID, "top").plans[ID].rooms, state.plans[ID].rooms);
});

// BH-008
test("the 3D flat gets the plan, turns with the same rooms, and loses it with the reading", async () => {
  const calls = [];
  const world = new Proxy({}, { get: (_, name) => (name === "then" ? undefined : (...args) => { calls.push([name, ...args]); return name === "flyTo" ? Promise.resolve(true) : true; }) });
  const bridge = createBridge({ canvas: { hidden: true }, meta: { content: "" }, load: async () => ({ mountWorld: (_, { onReady }) => { queueMicrotask(() => onReady({})); return world; } }) });
  const set = () => calls.filter(([n]) => n === "setFlat").map(([, ...args]) => args);
  await bridge.start(createState());
  const plan = reading();
  const held = (more) => ({ ...openPanel(open(createState(), ID), "rooms"), ...more });

  bridge.update(held({ plans: { [ID]: plan } }));
  await soon();
  assert.equal(set().length, 1);
  assert.equal(set()[0][0], ID);
  assert.equal(set()[0][1].rooms, plan.rooms);
  bridge.update(held({ plans: { [ID]: plan }, notice: "a redraw" }));
  assert.equal(set().length, 1, "a redraw sets nothing again");

  bridge.update(held({ plans: { [ID]: { ...plan, street: "top" } } }));
  assert.equal(set().length, 2);
  assert.equal(set()[1][1].street, "top");
  assert.equal(set()[1][1].rooms, plan.rooms, "the same rooms: the flat turns in place");

  bridge.update(held({ plans: {} }));
  assert.deepEqual(set()[2], [ID, null]);
});

// BH-006
test("in the running page the tile Add plan opens the plan inside the flat page", async (t) => {
  const element = () => ({ innerHTML: "", textContent: "", value: "", classList: { add() {}, remove() {} }, focus() {}, append() {}, replaceChildren() {}, querySelector: () => null });
  const elements = { land: element(), pages: element(), isle: element(), q: element(), go: element() };
  const listeners = {};
  const document = { body: { className: "" }, head: element(), getElementById: (id) => elements[id], querySelector: () => ({ content: "" }), createElement: element, addEventListener: (type, listener) => (listeners[type] = listener) };
  const before = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", { value: document, configurable: true, writable: true });
  t.after(() => (before ? Object.defineProperty(globalThis, "document", before) : delete globalThis.document));
  await import("../js/ui/dom.js?plan");
  const press = async (dataset) => { listeners.click({ target: { closest: () => ({ dataset }) } }); await soon(); };

  elements.q.value = "Kaltmiete: 700 €\nWohnfläche: 50 m²"; // a flat without rooms: every sample comes with its rooms
  await seeing(async () => { await listeners.submit({ target: {}, preventDefault() {} }); await soon(); });
  const tile = [...elements.pages.innerHTML.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].find(([, attrs]) => attrs.includes('data-id="rooms"')); // the invitation is the Rooms question since D-040
  assert.ok(tile, "the flat page has a button Rooms");
  assert.match(tile[1], /data-action="panel"/);
  assert.match(words(tile[2]), /\bRooms\b/);

  await press({ action: "panel", id: "rooms" });
  // lead's ruling, 23 December: the h2 says what the facts mean, the selected tab shows which flat is open.
  assert.match(elements.pages.innerHTML, /data-id="added-1" aria-current="true"/, "the same page");
  assert.match(words(elements.pages.innerHTML), /scan or a screenshot of the plan works best/i);
});

// BH-006
test("in the running page the first opening of Add plan brings the plan step and its style from ./plan-reader/", async (t) => {
  // A site root with a stand-in plan step where the deploy puts the real one.
  const site = mkdtempSync(join(tmpdir(), "flatwing-site-"));
  mkdirSync(join(site, "plan-reader", "ui"), { recursive: true });
  writeFileSync(join(site, "package.json"), '{"type":"module"}');
  writeFileSync(join(site, "plan-reader", "ui", "plan_step.js"), "export const mountPlanStep = (container, options) => { container.mounted = options; };\n");
  t.after(() => rmSync(site, { recursive: true, force: true }));

  const element = () => ({ innerHTML: "", textContent: "", value: "", classList: { add() {}, remove() {} }, focus() {}, append() {}, replaceChildren() {}, querySelector: () => null });
  const elements = { land: element(), pages: element(), isle: element(), q: element(), go: element() };
  const place = host();
  elements.pages.querySelector = (selector) => (selector === "#planstep" && elements.pages.innerHTML.includes('id="planstep"') ? place : null);
  const inHead = [];
  const listeners = {};
  const document = { baseURI: `${pathToFileURL(site)}/`, body: { className: "" }, head: { append: (...children) => inHead.push(...children) }, getElementById: (id) => elements[id], querySelector: () => ({ content: "" }), createElement: element, addEventListener: (type, listener) => (listeners[type] = listener) };
  const before = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", { value: document, configurable: true, writable: true });
  t.after(() => (before ? Object.defineProperty(globalThis, "document", before) : delete globalThis.document));
  await import("../js/ui/dom.js?planstep");
  const press = async (dataset) => { listeners.click({ target: { closest: () => ({ dataset }) } }); await soon(); };
  const styles = () => inHead.filter((c) => c.rel === "stylesheet" && c.href === PLAN_CSS).length;

  await press({ action: "open", id: ID });
  assert.equal(styles(), 0, "nothing of the plan step is fetched before it is opened");

  await press({ action: "panel", id: "rooms" });
  assert.equal(styles(), 1, "the plan step's style sheet is in the head");
  for (const end = Date.now() + 5000; !place.held?.mounted && !place.held?.textContent && Date.now() < end; ) await new Promise((done) => setTimeout(done, 5));
  assert.equal(place.held?.textContent, "", "the plan step loaded");
  assert.equal(place.held.mounted?.size, flatOf(createState()).size, "the plan step is mounted with the listed size");
});
