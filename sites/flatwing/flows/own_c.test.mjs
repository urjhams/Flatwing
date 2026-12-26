// Task C of 26 December: the same address added twice, the night tile's wall, a street without a figure, and the
// headline of a flat whose rent is above the official range.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import * as store from "../js/ui/store.js";
import { addText, createState, found, listed, undo } from "../js/ui/store.js";
import { flatView } from "../js/ui/views/flat.js";
import { startView } from "../js/ui/views/start.js";
import { addView } from "../js/ui/views/add.js";
import { listView } from "../js/ui/views/list.js";

const LIMIT = { timeout: 5000 };
const LABEL = "Karl-Marx-Allee 90, 10243 Friedrichshain";
const MATCH = { id: "a1", label: LABEL, district: "Friedrichshain", area: "02500101", at: [389000, 5820000] };
const own = (state) => listed(state).filter((f) => !f.sample);
const type = (state, line = "Karl-Marx-Allee 90") => {
  const next = addText(state, line);
  return next.waiting ? found(next, next.waiting, [MATCH]) : next;
};
const ASKS = "This house is already in your list. Is it another flat there?";

test("the same address again is asked about, on every screen where an address can be typed, and nothing is added yet", LIMIT, () => {
  const state = type(type(createState()));
  assert.equal(own(state).length, 1);
  assert.equal(state.waiting, null);
  assert.ok(startView({ ...state, at: null }).includes(ASKS), "start screen");
  assert.ok(flatView(state).includes(ASKS), "the open flat");
  assert.ok(listView({ ...state, at: "list" }).includes(ASKS), "All flats");
  assert.ok(addView({ ...state, adding: "street" }).includes(ASKS), "the form");
  assert.match(flatView(state), /data-action="twin" data-id="yes"[^]*data-action="twin" data-id="no"/);
});

test("the same address three times, each answered no, leaves one flat, and it is opened", LIMIT, () => {
  let state = type(createState());
  for (let i = 0; i < 2; i++) {
    state = store.answerTwin(type(store.open(state, null)), false);
    assert.equal(state.at, "added-1");
    assert.ok(!flatView(state).includes(ASKS));
  }
  assert.equal(own(state).length, 1);
});

test("answered yes, the house holds flats that can be told apart, by a number or by the floor that was typed", LIMIT, () => {
  let state = store.answerTwin(type(type(createState())), true);
  state = store.answerTwin(type(state), true);
  assert.deepEqual(own(state).map((f) => f.name), ["Karl-Marx-Allee 90", "Karl-Marx-Allee 90 (2)", "Karl-Marx-Allee 90 (3)"]);
  assert.equal(state.at, own(state)[2].id);
  assert.deepEqual(own(undo(state)).length, 2, "BH-018: Undo takes the second flat away again");
  const floored = store.answerTwin(type(type(createState()), "Karl-Marx-Allee 90, 3. OG"), true);
  assert.equal(own(floored)[1].name, "Karl-Marx-Allee 90, 3. OG");
});

test("a listing for an address-only flat still fills that flat, also while the question stands", LIMIT, () => {
  const state = addText(type(type(createState())), "Karl-Marx-Allee 90\nKaltmiete: 900 €\n60 m²", { join: true });
  assert.equal(own(state).length, 1);
  assert.equal(own(state)[0].rent, 900);
  assert.ok(!flatView(state).includes(ASKS));
});

// ---- the running page ----
// The 3D, stood in for: nothing of it is needed here.
registerHooks({
  resolve: (specifier, context, next) => (specifier === "../world/index.js" && context.parentURL.endsWith("/world_bridge.js")
    ? { url: `data:text/javascript,${encodeURIComponent('export function mountWorld(canvas, options) { queueMicrotask(() => options.onReady({})); return new Proxy({}, { get: (_, name) => (name === "then" ? undefined : () => true) }); }')}`, shortCircuit: true }
    : next(specifier, context)),
});
const HOUSE = { geometry: { type: "Point", coordinates: [389000, 5820000] }, properties: { adressid: "a1", str_name: "Karl-Marx-Allee", hnr: 90, plz: "10243", ort_name: "Friedrichshain", plr_nr: "02500101" } };
const TWIN = { ...HOUSE, properties: { ...HOUSE.properties, adressid: "a2", plz: "10178", ort_name: "Mitte" } };
const soon = async () => {
  for (let i = 0; i < 30; i++) await new Promise((done) => setImmediate(done));
};
const element = (id) => {
  const on = new Set();
  return { id, on, dataset: {}, style: { setProperty() {} }, textContent: "", innerHTML: "", value: "", hidden: false, focused: 0, classList: { add: (c) => on.add(c), remove: (c) => on.delete(c), toggle() {}, contains: (c) => on.has(c) }, append() {}, setAttribute() {}, getAttribute: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], focus() { this.focused++; }, closest: () => null };
};
let visits = 0;
async function visit(t, { features = [HOUSE], status = 200, hold = false } = {}) {
  const made = {}, listeners = {}, windows = {}, moves = [];
  const byId = (id) => (made[id] ||= element(id));
  const body = Object.assign(element("body"), { className: "night land" });
  const document = { baseURI: new URL("../", import.meta.url).href, body, head: element("head"), activeElement: body, getElementById: byId, querySelector: (selector) => (/^#[\w-]+$/.test(selector) ? byId(selector.slice(1)) : element(selector)), querySelectorAll: () => [], createElement: element, addEventListener: (type, listener) => (listeners[type] ??= []).push(listener) };
  const stored = () => ({ getItem: () => null, setItem() {}, removeItem() {} });
  let release;
  const held = new Promise((done) => (release = done));
  const fetch = async (url) => {
    const register = /adress/i.test(String(url));
    if (hold && register) await held;
    return { ok: status === 200, status, json: async () => ({ features: register ? features : [] }) };
  };
  const history = { pushState: () => moves.push("push"), back: () => moves.push("back") };
  const globals = { document, history, location: { hostname: "flatwing.example", origin: "https://flatwing.example", href: "https://flatwing.example/", pathname: "/", search: "", hash: "" }, sessionStorage: stored(), localStorage: stored(), fetch, addEventListener: (type, listener) => (windows[type] ??= []).push(listener) };
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import(`../js/ui/dom.js?add_flat=${++visits}`);
  await soon();
  const fire = async (type, event, on = listeners) => {
    for (const listener of on[type] ?? []) listener(event);
    await soon();
  };
  const press = (action, id) => {
    const button = { dataset: { action, id }, closest: (selector) => (selector === "[data-action]" ? button : null) };
    return fire("click", { target: button });
  };
  const page = {
    byId, press, fire, moves, windows,
    release: async () => { release(); await soon(); },
    html: () => byId("pages").innerHTML,
    /** Fill a field of the form and send it: "street" or "text". */
    async give(which, text) {
      byId(`add-${which}`).value = text;
      await fire("submit", { target: { id: which === "street" ? "add-bar" : "add-more" }, preventDefault() {} });
    },
    key: (key) => fire("keydown", { key, target: {}, preventDefault() {} }),
  };
  /** A sample is open, and the plus was pressed. */
  page.form = async () => {
    await press("open", "marzahn");
    await press("add-flat");
  };
  return page;
}

test("on the page the two buttons answer: no opens the flat that is there, yes adds the second one", LIMIT, async (t) => {
  const page = await visit(t);
  const add = async () => {
    await page.press("add-flat");
    await page.give("street", "Karl-Marx-Allee 90");
  };
  await page.press("open", "marzahn");
  await add();
  await add();
  assert.ok(page.html().includes(ASKS));
  await page.press("twin", "no");
  assert.ok(!page.html().includes(ASKS));
  assert.equal(page.html().match(/<span>Karl-Marx-Allee 90/g).length, 1);
  await add();
  await page.press("twin", "yes");
  assert.ok(page.html().includes("<span>Karl-Marx-Allee 90 (2)</span>"));
});
