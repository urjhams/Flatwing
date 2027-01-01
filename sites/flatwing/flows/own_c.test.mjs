// Task C of 26 December: the same address added twice, the night tile's wall, a street without a figure, and the
// headline of a flat whose rent is above the official range.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import * as store from "../js/ui/store.js";
import { createState, found, listed, undo } from "../js/ui/store.js";
import { tileWords } from "../js/ui/views/city.js";
import { flatView } from "../js/ui/views/flat.js";
import { startView } from "../js/ui/views/start.js";
import { addView } from "../js/ui/views/add.js";
import { listView } from "../js/ui/views/list.js";
import { addText, seeing } from "./see_flat.mjs";

const LIMIT = { timeout: 5000 };
const SOURCE = { source: "Sample register", date: "2026-12-24" };
const NOISE = (calculated) => ({ value: { quiet: 38, loud: 55, street: { db: 55, calculated, faces: "N" }, yard: { db: 38, calculated: false, faces: "S" } }, ...SOURCE });
const HOUSE_READ = { value: { floors: 5 }, ...SOURCE };
const SUN = { yard: 4, street: 1 };
/** A flat by its listing, placed at the house, with the city's noise. */
const listing = (says, noise, more = {}) => {
  const state = addText(createState(), `Karl-Marx-Allee 90\nKaltmiete: 900 €\n60 m²\n${says}`);
  const { id } = state.flats.at(-1);
  return store.learned(found(state, id, [MATCH]), id, { noise, house: HOUSE_READ, ...more });
};
const night = (state) => { const said = tileWords(state.flats.at(-1), "night"); return [said.value, said.label]; };
const YARD = "Das Schlafzimmer geht zum Hof raus.";

test("the night tile names the bedroom's wall as the sun tile does, not the entrance wall", LIMIT, () => {
  const state = listing(YARD, NOISE(false), { ring: { value: [], ...SOURCE } });
  assert.deepEqual(night(state), ["not calculated", "South wall"]);
  assert.match(flatView(state), /The listing says the bedroom faces the yard/);
  assert.deepEqual(night(listing("", NOISE(false))), ["not calculated", "North wall"], "no side known: the wall at the entrance, as before");
});

const HINTS = [
  { text: "2 bars or pubs within 100 m", why: "a reason to ask or to visit at night", source: "© OpenStreetMap contributors (ODbL)", date: "2026-12-20" },
  { text: "cobblestones on this street", why: "a reason to ask or to visit at night", source: "© OpenStreetMap contributors (ODbL)", date: "2026-12-20" },
  { text: "tram tracks in front", why: "a reason to ask or to visit at night", source: "City of Berlin, layer x, https://example.org", date: "2022" },
];

test("where the wall has no calculated figure the night tile says what is known there first, and not calculated second", LIMIT, () => {
  const state = listing("", NOISE(false), { hints: HINTS });
  const [what, under] = night(state);
  // the sources stand in the night noise panel (D-040: the tile goes)
  const html = flatView(store.openPanel(state, "night")), from = html.slice(html.indexOf('class="pan"')).replace(/<[^>]*>/g, " ");
  assert.deepEqual([what, under], ["2 bars or pubs within 100 m, cobblestones on this street, tram tracks in front", "not calculated, North wall"]);
  // D-037: each source says what it is the source of.
  assert.match(from, /[Bb]ars[^.]*© OpenStreetMap contributors \(ODbL\), 2026-12-20|© OpenStreetMap contributors \(ODbL\), 2026-12-20[^.]*[Bb]ars/);
  assert.match(from, /(?:[Tt]ram|[Nn]oise)[^.]*City of Berlin, 2022|City of Berlin, 2022[^.]*(?:[Tt]ram|[Nn]oise)/);
  assert.equal(state.flats.at(-1).facts.night_db, undefined, "a hint is no figure for Quiet nights (D-018)");
  assert.deepEqual(night(listing("", NOISE(false), { hints: [] })), ["not calculated", "North wall"], "no hint: as before");
  assert.doesNotMatch(night(listing("", NOISE(true), { hints: HINTS })).join(" "), /bars/, "a calculated wall keeps its figure");
});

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
const fetched = [];
async function visit(t, { features = [HOUSE], status = 200, hold = false } = {}) {
  const made = {}, listeners = {}, windows = {}, moves = [];
  const byId = (id) => (made[id] ||= element(id));
  const body = Object.assign(element("body"), { className: "night land" });
  const document = { baseURI: new URL("../", import.meta.url).href, body, head: element("head"), activeElement: body, getElementById: byId, querySelector: (selector) => (/^#[\w-]+$/.test(selector) ? byId(selector.slice(1)) : element(selector)), querySelectorAll: () => [], createElement: element, addEventListener: (type, listener) => (listeners[type] ??= []).push(listener) };
  const stored = () => ({ getItem: () => null, setItem() {}, removeItem() {} });
  let release;
  const held = new Promise((done) => (release = done));
  const fetch = async (url) => {
    fetched.push(String(url));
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
      await seeing(() => fire("submit", { target: { id: which === "street" ? "add-bar" : "add-more" }, preventDefault() {} }));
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

/** The city with a house and points on its walls, and no road in front: the street is not calculated. */
const CITY = (url) => (url.includes("alkis") ? { features: [{ geometry: { type: "Polygon", coordinates: [[[389000, 5820000], [389010, 5820000], [389010, 5820010], [389000, 5820010], [389000, 5820000]]] }, properties: { bezgfk: "Wohnhaus" } }] }
  : url.includes("aa_fp_gesamt2022") ? { features: [[41, 5, 10], [41, 10, 5], [57, 5, 0], [57, 0, 5]].map(([ges_n, x, y]) => ({ properties: { x: 389000 + x, y: 5820000 + y, ges_n } })) } : null);

test("the night hints are asked for a tile without a figure, before the night panel is opened", LIMIT, async (t) => {
  const page = await visit(t);
  const plain = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const city = CITY(String(url));
    return city ? { ok: true, status: 200, json: async () => city } : plain(url);
  };
  await page.press("open", "marzahn");
  await page.press("add-flat");
  fetched.length = 0;
  await page.give("street", "Karl-Marx-Allee 90");
  const asked = () => fetched.some((url) => url.includes("night.json"));
  for (const end = Date.now() + 3000; !asked() && Date.now() < end;) await new Promise((done) => setTimeout(done, 20));
  await new Promise((done) => setTimeout(done, 100));
  assert.equal(fetched.filter((url) => url.includes("night.json")).length, 1, "asked once, also when nothing could be read");
  assert.ok(asked(), `${/<button[^>]*data-id="night"[^>]*>/.exec(page.html())?.[0]}\n${fetched.filter((url) => url.includes("laerm")).join("\n")}`);
});

const PLACE = { value: { wohnlage: "mittel", part: "Ost" }, ...SOURCE };
const headline = (state) => /<div class="lead"><h2>([^<]*)<\/h2>[^]*?<\/div>/.exec(flatView(state));
const dear = (says) => addText(createState(), `Karl-Marx-Allee 90\nKaltmiete: 2000 €\n60 m²\nBaujahr: 1960\n${says}`);
const placed = (state) => store.learned(found(state, state.flats.at(-1).id, [MATCH]), state.flats.at(-1).id, { noise: NOISE(true), place: PLACE });

test("a rent above the official range is said by the headline before the bedroom side, with the table it is from", LIMIT, () => {
  const state = placed(dear(YARD));
  const over = /asked rent is (\d[\d,]*)(?:&nbsp;| )€ a month above/.exec(flatView(store.openPanel(state, "rent")))[1];
  const [lead, head] = headline(state);
  // BH-354: the headline is one short line; the rent's sentence stands in the lines under it.
  assert.equal(head, "The listing says the bedroom faces the yard.");
  assert.ok(lead.includes(`The rent is ${over} € a month above the official range.`), lead);
  assert.match(lead, /Berliner Mietspiegel 2026/);
  assert.match(lead, /A reason to ask, never a verdict/);
  const inside = placed(addText(createState(), `Karl-Marx-Allee 90\nKaltmiete: 400 €\n60 m²\nBaujahr: 1960`));
  assert.doesNotMatch(headline(inside)[0], /official range|verdict/);
});

test("a hard sign still comes before the rent and before the bedroom", LIMIT, () => {
  const [lead, head] = headline(placed(dear(`${YARD}\nBitte überweisen Sie vor der Besichtigung eine Kaution von 500 €.`)));
  assert.doesNotMatch(head, /official range|bedroom/);
  assert.doesNotMatch(lead, /Mietspiegel/);
});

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
