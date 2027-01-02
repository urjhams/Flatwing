// An added address gets the figures a sample has: night noise, sun, the next shop and park (SPEC section 6).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import * as berlin from "../js/berlin.js";
import { cityOf, readCase } from "../tests/noise_sun.mjs";
import { addText, createState, found, learned, openPanel } from "../js/ui/store.js";
import { tileWords } from "../js/ui/views/city.js";
import { flatView } from "../js/ui/views/flat.js";
import { connect, page } from "../agents/page_link.js";
import { registerActions } from "../agents/site-actions.js";

const read = (name) => JSON.parse(readFileSync(new URL(`../data/tests/fixtures/${name}.json`, import.meta.url), "utf8"));
/** The city's real answers of 24 December 2026, cut to the fields that are read. */
const stand = (answers) => async (url) => ({ features: answers[/typeNames=[^&:]+:([^&]+)/.exec(url)[1]] ?? [] });

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const MATCH = { id: "a1", label: "Oranienstraße 25, 10999 Kreuzberg", at: [392799.583, 5817935.409], lonLat: [13.42, 52.5], area: "023003" };
const flatWith = (city, asking = false) => learned(found(addText(createState(), "Oranienstraße 25, 10999 Berlin"), "added-1", [MATCH]), "added-1", city, asking);
const panel = (state, id) => {
  const html = flatView(openPanel(state, id));
  return words(html.slice(html.indexOf('<div class="pan">'), html.indexOf("<h3>What the city knows")));
};
const figure = (state, id) => { const said = tileWords(state.flats.find((f) => f.id === state.at), id); return `${said.value} ${said.label}`.replace(/&#39;|&amp;#39;/g, "'"); };
const lead = (state) => words(/<div class="lead">([\s\S]*?)<\/div>/.exec(flatView(state))[1]);

const RING = [[392795, 5817930], [392805, 5817930], [392805, 5817940], [392795, 5817940], [392795, 5817930]];
const HOUSE = { value: { floors: 5, outline: [RING], around: [], ground: { centre: MATCH.at, outline: RING, floors: 5, street: [0, -1], around: [] } }, source: "Sample register", date: "2026-12-24" };

test("a house with no noise figure of its own gets the figures of the house next door, and says so", async () => {
  const noise = await berlin.nightNoise(MATCH.at, stand(read("noise_oranienstrasse_25")));
  // changed by the plan of 2026-12-25, parts N and S (D-019): the figure also has its two sides, held in plan_ns_engine.test.mjs
  const { street, yard, ...house } = noise.value;
  assert.deepEqual(house, { quiet: 39, loud: 60, points: 10, next: 9 });
  // changed by the plan of 2026-12-25, parts N and S (D-018, D-019): the tile gives the middle of each side, and only with the road data
  const state = flatWith({ noise: await berlin.nightNoise(MATCH.at, cityOf(readCase("no_points_next_door"))) });
  assert.equal(figure(state, "night"), "No figure for this house. Next door: 39 dB at the back, 59 dB at the street");
  assert.match(panel(state, "night"), /no night noise for the walls of the house at this address.*house next door, 9 m from the address/);
});

test("a house with its own figures is read as before", async () => {
  // changed by the plan of 2026-12-25, parts N and S (D-019): the figure also has its two sides, held in plan_ns_engine.test.mjs
  const { street, yard, ...value } = (await berlin.nightNoise([391255.121, 5818992.894], stand(read("noise_leipziger_47")))).value;
  assert.deepEqual(value, { quiet: 40, loud: 55, points: 22 });
});

// BH-003
test("without a figure near the house the panel says why, and the headline does not ask for the bedroom", async () => {
  const answers = read("noise_oranienstrasse_25");
  const noise = await berlin.nightNoise(MATCH.at, stand({ ...answers, aa_fp_gesamt2022: [] }));
  assert.equal(noise.value, null);
  const state = flatWith({ noise });
  assert.match(panel(state, "night"), /No figure: the city calculated no night noise on the walls of this house or of one within 25 m/);
  assert.equal(lead(state).split(" Oranienstraße")[0], "The city has no night noise figure for this house.");
});

test("the sun of an added address is worked out from the register's house, and waits for it", () => {
  const state = flatWith({ house: HOUSE });
  // changed by the check of 2026-12-25 (D-021): a single figure while the floor is not known says that it is the same on every floor
  assert.match(figure(state, "sun"), /^1[12](\.\d)? h on every floor street side$/);
  const text = panel(state, "sun");
  // changed by the plan of 2026-12-25, parts N and S (D-021): three dates, and the walls in two columns
  assert.match(text, /Street wall Yard wall 21 March 1[12](\.\d)? h on every floor 0(\.\d)? h on every floor/);
  assert.match(text, /our own calculation from the city of Berlin's building model, clear sky, 21 March, 21 June and 21 December, 24 Dec 2026/);
  assert.equal(figure(flatWith({}, true), "sun"), "looking it up street side");
});

test("a register that failed, or has no floors, gives the reason in the sun panel", () => {
  const failed = { value: null, source: "Sample register", why: "failed", reason: "the source could not be read" };
  assert.match(panel(flatWith({ house: failed }), "sun"), /No figure: the source could not be read/);
  const bare = { ...HOUSE, value: { outline: [RING], around: [], ground: null } };
  assert.match(panel(flatWith({ house: bare }), "sun"), /No figure: the register gives no number of floors for this house/);
});

test("the next parks come from the city's green spaces of at least 3,000 m², to their nearest edge", async () => {
  const answers = read("parks_oranienstrasse_25");
  const parks = await berlin.parks(MATCH.at, stand(answers));
  assert.deepEqual(parks.value, [{ name: "Skalitzer Str. 121", metres: 202 }, { name: "Bethanien", metres: 235 }, { name: "Mariannenplatz", metres: 265 }]);
  assert.match(parks.source, /gruenanlagen:gruenanlagen, https:\/\/gdi\.berlin\.de/);
  assert.match(parks.date, /^20\d\d-\d\d-\d\d$/);
  const state = flatWith({ parks });
  assert.equal(figure(state, "green"), "202 m Skalitzer Str. 121");
  assert.match(panel(state, "green"), /Bethanien: 235 m.*gruenanlagen.*date it was read, \d{1,2} [A-Z][a-z]{2} 20\d\d/);
  const none = await berlin.parks(MATCH.at, stand({}));
  assert.equal(none.value, null);
  assert.match(none.reason, /no green space of 3,000 m² or more within 1 km/);
});

const BAKED = { date: "2026-12-24", shops: [["Far", "supermarket", 392799, 5818935], ["", "grocery", 392799, 5817985], ["Near", "supermarket", 392830, 5817935]] };

test("the next shops come from the baked OpenStreetMap list, with its date and credit", async () => {
  const shops = await berlin.shops(MATCH.at, async () => BAKED);
  assert.deepEqual(shops.value, [{ name: "Near", metres: 30 }, { name: "Grocery shop", metres: 50 }, { name: "Far", metres: 1000 }]);
  assert.equal(shops.date, "2026-12-24");
  assert.match(shops.source, /© OpenStreetMap contributors/);
  const state = flatWith({ shops });
  assert.equal(figure(state, "food"), "30 m Near");
  assert.match(panel(state, "food"), /Grocery shop 50 m.*straight line.*© OpenStreetMap contributors.*24 Dec 2026/);
  assert.equal(state.flats.at(-1).facts.supermarket_m.value, 30);
  const failed = await berlin.shops(MATCH.at, async () => { throw new Error("down"); });
  assert.equal(failed.value, null);
  assert.match(failed.reason, /list of shops could not be read/);
});

test("the baked list of shops is there, dated, credited and covers Berlin", async () => {
  const baked = JSON.parse(readFileSync(new URL("../data/baked/shops.json", import.meta.url), "utf8"));
  assert.match(baked.date, /^20\d\d-\d\d-\d\d$/);
  assert.match(baked.credit, /© OpenStreetMap contributors/);
  assert.match(baked.licence, /ODbL/);
  const { value } = await berlin.shops(MATCH.at, async () => baked);
  assert.ok(value[0].metres < 500, `a shop within 500 m of Oranienstraße: ${value[0].metres}`);
});

test("an agent can show parks and the cost of an added flat once the page has them", async () => {
  const actions = new Map();
  registerActions({ register: (action) => actions.set(action.name, action) });
  let state = learned(found(addText(createState(), "Oranienstraße 25, 10999 Berlin\nWarmmiete: 900 €"), "added-1", [MATCH]), "added-1", { parks: { value: [{ name: "Sample park", metres: 90 }], source: "Sample", date: "2026-12-24" } }, false);
  state = { ...state, flats: state.flats.map((f) => (f.id === "added-1" ? { ...f, facts: { ...f.facts, monthly_eur: { value: 900 } } } : f)) };
  connect({ get: () => state, update: (next) => (state = next) });
  try {
    for (const property of ["parks", "cost"]) {
      assert.deepEqual(await actions.get("show_on_map").execute({ flat: "added-1", property }), { ok: true, flat: "added-1", property });
    }
  } finally {
    connect(null);
  }
});

// The running page: the 3D stands still, the network is a stand-in.
registerHooks({
  resolve: (specifier, context, next) => (specifier === "../world/index.js" && context.parentURL.endsWith("/world_bridge.js")
    ? { url: "data:text/javascript,export const mountWorld = () => new Proxy({}, { get: (_, name) => (name === 'then' ? undefined : () => true) });", shortCircuit: true }
    : next(specifier, context)),
});

test("the running page asks for the shops and parks of an added address", async (t) => {
  const answers = read("parks_oranienstrasse_25");
  const register = { geometry: { type: "Point", coordinates: MATCH.at }, properties: { adressid: "a1", str_name: "Oranienstraße", hnr: 25, plz: "10999", ort_name: "Kreuzberg", plr_nr: "02300310" } };
  const before = { fetch: globalThis.fetch, document: Object.getOwnPropertyDescriptor(globalThis, "document") };
  globalThis.fetch = async (url) => {
    const u = String(url);
    const features = u.includes("adressen_berlin") ? [register] : u.includes("gruenanlagen") ? answers.gruenanlagen : [];
    return { ok: true, status: 200, json: async () => (u.endsWith("shops.json") ? BAKED : u.includes("journeys") ? { journeys: [] } : u.endsWith("crime.json") ? { areas: {}, berlin: {}, groups: [] } : { features }) };
  };
  const element = () => ({ innerHTML: "", textContent: "", value: "", classList: { add() {}, remove() {} }, focus() {}, append() {}, replaceChildren() {}, setAttribute() {}, querySelector: () => null });
  const elements = { land: element(), pages: element(), isle: element(), q: element(), go: element(), sky: element(), sheet: { offsetHeight: 452 }, c: { hidden: true } };
  const document = { baseURI: "file:///nowhere/", body: { className: "" }, head: element(), getElementById: (id) => elements[id], querySelector: () => ({ content: "" }), createElement: element, addEventListener() {} };
  Object.defineProperty(globalThis, "document", { value: document, configurable: true, writable: true });
  t.after(() => {
    globalThis.fetch = before.fetch;
    before.document ? Object.defineProperty(globalThis, "document", before.document) : delete globalThis.document;
  });

  await import("../js/ui/dom.js?figures");
  const actions = new Map();
  registerActions({ register: (action) => actions.set(action.name, action) });
  const { added } = await actions.get("add_listing").execute({ text: "Oranienstraße 25, 10999 Berlin" });
  const city = () => page.get().flats.find((f) => f.id === added).city;
  for (const end = Date.now() + 5000; !(city()?.shops && city()?.parks); ) {
    assert.ok(Date.now() < end, "the shops and the parks arrive");
    await new Promise((done) => setTimeout(done, 5));
  }
  assert.equal(city().shops.value[0].name, "Near");
  assert.equal(city().parks.value[0].metres, 202);
});
