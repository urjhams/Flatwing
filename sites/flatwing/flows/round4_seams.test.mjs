// Where the parts of this round meet: the form that adds a flat (D-016) with the street names and "Did you mean" of the
// forgiving look-up, what other sites are told, and three findings of the review. No network: the register is a stand-in.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const LIMIT = { timeout: 5000 };
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const BAKED = JSON.parse(read("data/baked/streets.json"));
const house = (str_name, hnr, plz, ort_name) => ({ geometry: { type: "Point", coordinates: [393000, 5819000] }, properties: { adressid: `${str_name} ${hnr} ${plz}`, str_name, hnr, plz, ort_name, plr_nr: "02100101" } });
const HOUSES = [
  house("Karl-Marx-Allee", 90, "10243", "Friedrichshain"),
  house("Oranienstraße", 25, "10999", "Kreuzberg"),
  house("Schloßstraße", 7, "13507", "Tegel"),
  house("Schloßstraße", 7, "14059", "Charlottenburg"),
];
const register = (url) => {
  const filter = new URL(url).searchParams.get("cql_filter") ?? "";
  const name = /str_name ILIKE '((?:[^']|'')*)'/.exec(filter)?.[1].toLowerCase();
  const hnr = Number(/hnr=(\d+)/.exec(filter)?.[1]), plz = /plz='(\d+)'/.exec(filter)?.[1];
  return { features: HOUSES.filter(({ properties: p }) => p.str_name.toLowerCase() === name && p.hnr === hnr && (!plz || p.plz === plz)) };
};
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();

/** The running page with the form open on a sample. The document is a stand-in: an element is made when it is asked for. */
let visits = 0;
async function form(t) {
  const made = {}, listeners = {};
  const element = (id) => {
    const on = new Set(), attributes = {};
    return { id, on, attributes, dataset: {}, style: { setProperty() {} }, children: [], textContent: "", innerHTML: "", value: "", hidden: false, classList: { add: (c) => on.add(c), remove: (c) => on.delete(c), toggle() {} }, append(...more) { this.children.push(...more); }, setAttribute: (n, v) => (attributes[n] = v), removeAttribute: (n) => delete attributes[n], getAttribute: () => null, querySelector: () => null, querySelectorAll: () => [], focus() {}, closest: () => null };
  };
  const byId = (id) => (made[id] ||= element(id));
  const body = element("body");
  const document = { baseURI: new URL("../", import.meta.url).href, body, head: element("head"), activeElement: body, getElementById: byId, querySelector: (s) => element(s), querySelectorAll: () => [], createElement: () => element(), addEventListener: (type, listener) => (listeners[type] ??= []).push(listener) };
  const fetch = async (url) => ({ ok: true, status: 200, json: async () => (String(url).includes("streets.json") ? BAKED : register(url)) });
  const globals = { document, fetch, navigator: {}, history: { pushState() {}, back() {} }, innerHeight: 844, innerWidth: 390, addEventListener() {} };
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import(`../js/ui/dom.js?seams=${++visits}`);
  const settle = async () => { for (let i = 0; i < 30; i++) await new Promise((done) => setImmediate(done)); };
  const fire = async (type, event) => {
    for (const listener of listeners[type] ?? []) listener(event);
    await settle();
  };
  const press = (action, id) => {
    const button = { dataset: { action, id }, closest: (s) => (s === "[data-action]" ? button : null) };
    return fire("click", { target: button });
  };
  await press("open", "marzahn");
  await press("add-flat");
  // The field as the form draws it: its own mark, and the form it stands in.
  const field = byId("add-street");
  const [drawn] = byId("pages").innerHTML.match(/<input id="add-street"[^>]*>/);
  field.dataset.suggest = /data-suggest="([^"]*)"/.exec(drawn)?.[1];
  field.isConnected = true;
  const place = { left: 16, width: 358, top: 200, bottom: 280 };
  field.closest = (s) => (s === "form" ? { getBoundingClientRect: () => place } : null);
  return {
    byId, press, fire, field, place, body,
    html: () => byId("pages").innerHTML,
    list: () => body.children[0],
    async type(value) { field.value = value; await fire("input", { target: field }); },
    async give(which, text) {
      byId(`add-${which}`).value = text;
      await fire("submit", { target: { id: which === "street" ? "add-bar" : "add-more" }, preventDefault() {} });
    },
    key(key) {
      const event = { key, target: field, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
      return fire("keydown", event);
    },
  };
}
const FORM = /<h2>Add a flat to compare<\/h2>/;

// ---- street names while typing, in the form ----
// BH-017
test("the form's street field lists streets under its own form, and a tap writes the street into that field", LIMIT, async (t) => {
  const page = await form(t);
  await page.fire("focusin", { target: page.field });
  assert.equal(page.field.attributes.role, "combobox");
  await page.type("Oranienstr");
  assert.equal(page.list().hidden, false);
  assert.match(page.list().children[0].innerHTML, /data-action="pick-street" data-id="0"><b>Oranienstraße<\/b>/);
  assert.equal(page.list().style.top, "288px", "under the form, so its Go button stays free");
  await page.press("pick-street", "0");
  assert.equal(page.field.value, "Oranienstraße ");
  assert.equal(page.byId("q").value, "", "not into the page's question box");
  assert.match(page.html(), FORM, "nothing was sent");
  await page.type("Oranienstraße 25");
  assert.equal(page.list().hidden, true);
  await page.give("street", "Oranienstraße 25");
  assert.match(words(page.html()), /Oranienstraße 25, 10999 Kreuzberg/);
});

test("Escape closes the list, then the hint, and only then the form", LIMIT, async (t) => {
  const page = await form(t);
  await page.fire("focusin", { target: page.field });
  await page.type("Oranienstr");
  await page.key("Escape");
  assert.equal(page.list().hidden, true);
  assert.match(page.html(), FORM);
  await page.type("Oranienstra");
  await page.press("pick-street", "0");
  assert.equal(page.list().hidden, false, "premise: the hint about the house number stands");
  await page.key("Escape");
  assert.equal(page.list().hidden, true);
  assert.match(page.html(), FORM);
  await page.key("Escape");
  assert.doesNotMatch(page.html(), FORM);
});

test("a redraw that leaves the form as it is leaves its list open; closing the form closes it", LIMIT, async (t) => {
  const page = await form(t);
  await page.fire("focusin", { target: page.field });
  await page.type("Oranienstr");
  await page.press("want", "bike"); // any change of the page that is not in the form, as a figure that arrives
  assert.match(page.html(), FORM);
  assert.equal(page.list().hidden, false);
  await page.press("add-close");
  assert.equal(page.list().hidden, true);
});

// ---- "Did you mean" in the form ----
// BH-017
test("close names stand in the form under the field that was sent, and a tap looks the address up from there", LIMIT, async (t) => {
  for (const [which, end] of [["street", /The address is enough/], ["text", /Portal links cannot/]]) {
    const page = await form(t);
    await page.give(which, "Karl-Marks-Allee 90");
    const after = page.html().split(`id="add-${which}"`)[1].split(end)[0];
    assert.match(words(after), /I read: Karl-Marks-Allee 90\. Did you mean Karl-Marx-Allee 90\?/, which);
    assert.match(after, /<div class="meant"><button type="button" data-action="meant" data-id="0">Karl-Marx-Allee 90<\/button><\/div>/, which);
    assert.equal(page.html().match(/data-action="meant"/g).length, 1, which);
    assert.equal(page.byId("meant").innerHTML, "", "not above the box at the bottom");
    assert.doesNotMatch(page.byId("land").innerHTML, /data-action="meant"/, "not on the start screen");
    await page.press("meant", "0");
    assert.equal(page.byId("q").value, "", "the question box is not used");
    assert.doesNotMatch(page.html(), FORM);
    assert.match(words(page.html()), /Karl-Marx-Allee 90, 10243 Friedrichshain/, which);
  }
});

// BH-017
test("a corrected postcode is said on the flat that opens, or in the form above the choice", LIMIT, async (t) => {
  const one = await form(t);
  await one.give("street", "Oranienstraße 25, 10997");
  assert.doesNotMatch(one.html(), FORM);
  assert.match(words(one.html()), /I read: Oranienstraße 25, 10997\. The register has it under 10999\./);
  const several = await form(t);
  await several.give("street", "Schloßstraße 7, 10115");
  assert.match(several.html(), FORM);
  assert.match(words(several.html()), /The register does not have it under 10115, so choose the house\. Which one do you mean\? Schloßstraße 7, 13507 Tegel Schloßstraße 7, 14059 Charlottenburg The address is enough/);
  await several.press("choose", "Schloßstraße 7 14059");
  assert.doesNotMatch(several.html(), FORM);
  assert.match(words(several.html()), /Schloßstraße 7, 14059 Charlottenburg/);
});

// ---- the list and the sheet on a phone ----
const css = read("styles/page.css").replace(/\/\*[^]*?\*\//g, "");
const rule = (selector) => css.split("}").map((part) => part.split("{")).filter(([s]) => s.trim() === selector).map(([, body]) => body).join(";");

test("the list hangs in the page, not in the sheet that cuts, and stays in the room the keyboard leaves", LIMIT, async (t) => {
  const layer = (selector) => Number(/z-index:(\d+)/.exec(rule(selector))[1]);
  assert.match(rule("#sheet"), /overflow:hidden/, "premise: the sheet cuts what stands in it");
  assert.match(rule(".streets"), /position:fixed/);
  assert.ok(layer(".streets") > layer("#sheet"));
  const page = await form(t);
  globalThis.visualViewport = { offsetTop: 0, height: 508 }; // 844 px with the keyboard up
  t.after(() => delete globalThis.visualViewport);
  // The sheet grows when the field gets the focus, and the field moves up with it: the list is measured after that.
  Object.assign(page.place, { top: 440, bottom: 520 });
  page.byId("sheet").classList.add = (c) => { page.byId("sheet").on.add(c); Object.assign(page.place, { top: 190, bottom: 270 }); };
  page.field.value = "Oranienstr";
  await page.fire("focusin", { target: page.field });
  assert.ok(page.byId("sheet").on.has("typing"));
  assert.ok(page.body.children.includes(page.list()));
  assert.equal(page.list().hidden, false);
  const { top, maxHeight } = page.list().style;
  assert.equal(top, "278px");
  assert.ok(parseInt(top) + parseInt(maxHeight) <= 508, `ends at ${top} + ${maxHeight}`);
});

// ---- what other sites are told ----
// BH-020
test("address_facts says the goal as the page does, in the same shape", LIMIT, async (t) => {
  const { ADDRESS_FACTS } = await import("../agents/address_facts.js");
  t.mock.method(globalThis, "fetch", async (url) => ({ ok: true, json: async () => (String(url).includes("adressen") ? register(url) : { features: [] }) }));
  const answer = await ADDRESS_FACTS.execute({ address: "Karl-Marx-Allee 90" });
  assert.equal(answer.transport.to, "Alexanderplatz, the city centre");
  assert.deepEqual(Object.keys(answer), ["ok", "address", "noise", "kitas", "school", "transport", "safety"]);
  assert.match(ADDRESS_FACTS.description, /the way to Alexanderplatz, the city centre, and police figures/);
});

const contract = read("../../docs/agent/CONTRACTS.md").split("## City figure")[1].split("\n## ")[0];
test("the contract of a city figure names the places the page draws, and that other sites do not get them", LIMIT, async (t) => {
  assert.match(contract, /`places`/);
  assert.match(contract, /`places\.stops`/);
  assert.match(contract, /address_facts` strips `places`/);
  // As the code has it: the stops come under the trip, as a figure of their own, and neither leaves the page.
  const { commute } = await import("../js/berlin.js");
  const { ADDRESS_FACTS } = await import("../agents/address_facts.js");
  const start = "2027-01-12T08:30:00+01:00", end = "2027-01-12T08:41:00+01:00";
  const halt = (name, latitude, arrival, departure) => ({ stop: { name, location: { latitude, longitude: 13.43 } }, plannedArrival: arrival, plannedDeparture: departure });
  const journeys = [{ legs: [{ line: { name: "U5", product: "subway" }, plannedDeparture: start, plannedArrival: end, stopovers: [halt("Home stop", 52.517, null, start), halt("Alexanderplatz", 52.521, end, null)] }] }];
  const nearby = [{ name: "Near stop", location: { latitude: 52.5171, longitude: 13.43 }, lines: [{ name: "U5", product: "subway" }] }];
  const get = async (url) => (String(url).includes("/journeys?") ? { journeys } : String(url).includes("/locations/nearby") ? nearby : String(url).includes("adressen") ? register(url) : { features: [] });
  const trip = await commute([13.43, 52.517], "900100003", start, get);
  assert.deepEqual(Object.keys(trip.places).sort(), ["legs", "stops"]);
  assert.deepEqual(trip.places.stops.value.map((s) => [s.name, s.lines]), [["Near stop", [["U5", "subway"]]]]);
  assert.equal(trip.places.stops.places[0][0], "Near stop");
  HOUSES[0].geometry.coordinates = [13.43, 52.517]; // the stand-in gives one place for both of the register's grids
  t.after(() => (HOUSES[0].geometry.coordinates = [393000, 5819000]));
  t.mock.method(globalThis, "fetch", async (url) => ({ ok: true, json: () => get(url) }));
  const answer = await ADDRESS_FACTS.execute({ address: "Karl-Marx-Allee 90" });
  assert.equal(answer.transport.value.minutes, 11);
  assert.doesNotMatch(JSON.stringify(answer), /places"|Near stop|Home stop/);
});

// ---- findings of the review ----
// BH-005
test("a typed address gets the places of the four shops it lists, and no more", LIMIT, async () => {
  const { shops } = await import("../js/berlin.js");
  const near = Array.from({ length: 9 }, (_, i) => [`Shop ${i + 1}`, "supermarket", 393000 + 40 * (i + 1), 5819000]);
  const { value, places } = await shops([393000, 5819000], async () => ({ date: "2026-12-24", shops: near }));
  assert.deepEqual(places, [["Shop 1", 40, 0], ["Shop 2", 80, 0], ["Shop 3", 120, 0], ["Shop 4", 160, 0]]);
  assert.deepEqual(places.map(([name]) => name), value.map(({ name }) => name));
});

// BH-003, BH-017
test("a range of numbers after any street's name is its first number, and the page says so", LIMIT, async () => {
  const { addText, createState, found } = await import("../js/ui/store.js");
  for (const [text, street, range] of [
    ["Alt-Moabit 5-7", "Alt-Moabit", "5-7"],
    ["Alt-Moabit 5 - 7", "Alt-Moabit", "5 - 7"],
    ["Am Friedrichshain 5-7", "Am Friedrichshain", "5-7"],
    ["Am Friedrichshain 5a-5c, 10407", "Am Friedrichshain", "5a-5c"],
    ["Alt-Moabit 5/7, 2. OG", "Alt-Moabit", "5/7"],
    ["Straße des 17. Juni 110-114", "Straße des 17. Juni", "110-114"],
  ]) {
    const first = range.split(/\s?[-/]/)[0];
    const asked = addText(createState(), text);
    assert.match(asked.flats.at(-1).query ?? "", new RegExp(`^${street} ${first}(, 10407)?$`, "i"), text);
    const label = `${street} ${first}, 10559 Moabit`;
    const state = found(asked, "added-1", [{ id: "m", label, district: "Moabit", area: "010101", at: [387000, 5820000] }]);
    assert.equal(state.notice, `${label}: You typed ${range}, so I took ${first}.`, text);
  }
  // No range of houses: a phone number, a sum, a size. They are answered as before.
  for (const text of ["Anna 176-2345", "Tel 030-1234", "Miete 500-900", "Wohnung 50-60 m²", "Suche 2-3 Zimmer"]) assert.equal(addText(createState(), text).flats.at(-1).query, undefined, text);
});

// BH-017
test("the house the page offers to take stays offered when the register answers for another flat", LIMIT, async () => {
  const { addText, createState, found, open } = await import("../js/ui/store.js");
  const { startView } = await import("../js/ui/views/start.js");
  const match = (street, plz, district) => ({ id: street, label: `${street}, ${plz} ${district}`, district, area: "020101", at: [393000, 5819000] });
  // The first flat is still looked up while the second one is typed.
  const both = addText(open(addText(createState(), "Oranienstraße 25"), null), "Karl-Marx-Allee 90, Pankow");
  assert.ok(both.flats.some((f) => f.id === "added-1" && f.looking), "premise");
  const offered = found(both, "added-2", [match("Karl-Marx-Allee 90", "10243", "Friedrichshain")]);
  const button = />Take Karl-Marx-Allee 90, 10243 Friedrichshain<\/button>/;
  assert.match(startView(offered), button, "premise");
  const later = found(offered, "added-1", [match("Oranienstraße 25", "10999", "Kreuzberg")]);
  assert.ok(later.flats.find((f) => f.id === "added-1").address, "the other flat has its house");
  assert.deepEqual([later.take, later.retry, later.notice], [offered.take, offered.retry, offered.notice]);
  assert.match(startView(later), button);
});
