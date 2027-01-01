// Review round 3 of pull request 15: the findings about outside data, the register's late answer and the listing check.
import test from "node:test";
import assert from "node:assert/strict";
import { commute } from "../js/berlin.js";
import { answerTwin, createState, found, open, openAdd, undo } from "../js/ui/store.js";
import { cityPanel, tileWords } from "../js/ui/views/city.js";
import { capsuleView } from "../js/ui/views/capsule.js";
import { addText } from "./see_flat.mjs";

const LIMIT = { timeout: 5000 };
const MATCH = { id: "a1", label: "Oranienstraße 25, 10999 Berlin", district: "Kreuzberg", area: "020101", at: [392000, 5818000] };
const LISTING = "2-Zimmer-Wohnung\nOranienstr. 25, 10999 Berlin\nKaltmiete 900 €\nWohnfläche 60 m²";

// ---- 1: what the transit service says never becomes markup ----
const HOSTILE = ['red" onmouseover="x', "url(javascript:1)", "#fff;background:url(//x)", '"><meta http-equiv="refresh" content="0;url=//x">'];
const MARKUP = '<img src=x onerror="x">';
const START = "2027-01-12T08:30:00+01:00", END = "2027-01-12T08:50:00+01:00";
const stopAt = (name, latitude, arrival, departure) => ({ stop: { name, location: { latitude, longitude: 13.41 } }, plannedArrival: arrival, plannedDeparture: departure });
const service = (color, product = "subway") => async (url) => (String(url).includes("journeys")
  ? { journeys: [{ legs: [{ line: { name: "U5", product, color: { bg: color } }, plannedDeparture: START, plannedArrival: END, stopovers: [stopAt("Home stop", 52.517, null, START), stopAt("Alexanderplatz", 52.521, END, null)] }] }] }
  : []);
const colourFrom = async (color, product) => (await commute([13.45, 52.51], "900100003", START, service(color, product))).places.legs[0][1];

test("a line's colour from the service is taken only as a plain hex colour, else by its kind", LIMIT, async () => {
  for (const good of ["#0a4c9e", "#FFF"]) assert.equal(await colourFrom(good), good);
  for (const bad of [...HOSTILE, "#ffff", "#0a4c9e ", "red", ["#fff"], 7, undefined]) assert.equal(await colourFrom(bad), "#0a4c9e", String(bad));
  for (const product of ["ferry", "constructor", "__proto__"]) assert.equal(await colourFrom("red", product), "#0a5fd0", product);
});

/** A typed address whose city figures carry these words, as a hostile service would give them. */
const added = (colour, { name = MARKUP, id = "added-1", db = 40, stopName = name } = {}) => ({
  id, name: "Oranienstraße 25", facts: {}, info: {}, open: [],
  address: { label: "Oranienstraße 25, 10999 Berlin", at: [392000, 5818000] },
  city: {
    noise: { value: { quiet: db, loud: db }, source: "City", date: "2022" },
    commute: {
      value: { minutes: 20, lines: [name] }, source: "VBB", date: "2026-12-25",
      places: { legs: [[name, colour, [["A", 0, 0, 0], ["B", 9, 1, 1]]]], stops: { value: [{ name: stopName, metres: 90, lines: [[name, "subway"], ["M1", "constructor"]] }], source: "VBB", date: "2026-12-25" } },
    },
  },
});
/** Every tag of the page's own, with its attributes: a value that broke out of its quotes would show as a new one. */
const attributes = (html) => [...html.matchAll(/<[a-z][\w-]*((?:\s+[\w-]+(?:="[^"]*")?)*)\s*\/?>/gi)].flatMap(([, list]) => [...list.matchAll(/([\w-]+)(?:="[^"]*")?/g)].map(([, n]) => n));

test("a hostile colour, stop name or line name stays text in the trip panel, also without the check at the source", LIMIT, () => {
  for (const colour of HOSTILE) {
    const flat = added(colour);
    const html = cityPanel(flat, "work") + capsuleView(flat, "work") + Object.values(tileWords(flat, "work")).join(" ");
    assert.doesNotMatch(html, /<img|<meta/i, colour);
    assert.ok(html.includes("&#60;img src=x"), "the name is shown as text");
    for (const name of attributes(html)) assert.doesNotMatch(name, /^(on|http-equiv|content)/i, colour);
  }
});

test("every value in an attribute of the city's panels is escaped, figures and ids too", LIMIT, () => {
  const flat = added("#fff", { id: 'a" data-x="1', db: '4" data-y="1' });
  for (const html of [cityPanel(flat, "night"), cityPanel(flat, "work")]) {
    for (const name of attributes(html)) assert.doesNotMatch(name, /^data-[xy]$/);
    assert.doesNotMatch(html, /data-[xy]="1"/);
  }
});

// ---- 2: the district check never removes a flat that holds a listing ----
/** "Oranienstraße 25, Pankow" is typed, and before the register answers the listing is pasted, in the form or on the flat. */
function pastedEarly(how) {
  const asked = addText(openAdd(open(createState(), "marzahn")), "Oranienstraße 25, Pankow");
  const id = asked.waiting;
  const away = open(asked, how === "join" ? "kreuzberg" : id);
  const pasted = how === "join" ? addText(openAdd(away), LISTING, { join: true }) : addText(away, LISTING, { attach: id });
  assert.equal(pasted.flats.find((f) => f.id === id)?.text, LISTING, "premise: the listing fills the flat that is looked up");
  return { id, pasted };
}

// BH-018
test("a listing pasted while the address is looked up stays when the register answers with another district", LIMIT, () => {
  for (const how of ["join", "attach"]) {
    const { id, pasted } = pastedEarly(how);
    const state = found(pasted, id, [MATCH]);
    const flat = state.flats.find((f) => f.id === id);
    assert.equal(flat?.text, LISTING, how);
    assert.equal(flat.address?.label, MATCH.label, how);
    assert.ok(!flat.looking && !flat.district, how);
    assert.equal(state.at, id, how);
    assert.equal(state.notice, "I found Oranienstraße 25 in 10999 Berlin, not in Pankow. The listing text stays with it.", how);
    assert.equal(state.take, null, how);
    const back = undo(state).flats.find((f) => f.id === id);
    assert.ok(back && !back.text, `${how}: Undo takes the listing away again`);
    assert.equal(back.address?.label, MATCH.label, how);
  }
});

// ---- 3b: 21A is another house than 21 ----
// BH-017
test("a listing for the house with a letter is a new flat beside the one without it, and the other way round", LIMIT, () => {
  for (const [has, listed] of [["25", "25A"], ["25A", "25"]]) {
    const asked = addText(createState(), `Oranienstraße ${has}, 10999 Berlin`);
    const mine = found(asked, "added-1", [{ ...MATCH, label: `Oranienstraße ${has}, 10999 Berlin` }]);
    const listing = LISTING.replace("Oranienstr. 25", `Oranienstr. ${listed}`);
    for (const [how, state] of [["join", addText(openAdd(mine), listing, { join: true })], ["attach", addText(mine, listing, { attach: "added-1" })]]) {
      assert.ok(!state.flats.find((f) => f.id === "added-1").text, `${how} ${has}: the listing of ${listed} fills nothing`);
      assert.equal(state.flats.find((f) => f.id === "added-2")?.text, listing, `${how} ${has}`);
    }
  }
});

// ---- 4a: between two flats at one address the page does not guess ----
// BH-017
test("a listing whose address two flats without a listing have is a new flat", LIMIT, () => {
  const again = (state, id) => { const next = found(addText(state, "Oranienstraße 25, 10999 Berlin"), id, [MATCH]); return next.twin ? answerTwin(next, true) : next; }; // 26 December: a second flat in the house is a yes
  const two = again(again(createState(), "added-1"), "added-2");
  assert.equal(two.flats.filter((f) => !f.sample && f.address && !f.text).length, 2, "premise: two flats at one address");
  const state = addText(openAdd(two), LISTING, { join: true });
  assert.equal(state.at, "added-3");
  assert.deepEqual(state.flats.filter((f) => f.text && !f.sample).map((f) => f.id), ["added-3"]);
});

// ---- 3a: what the assistant's model wrote is never the visitor using the page ----
const soon = async () => {
  for (let i = 0; i < 30; i++) await new Promise((done) => setImmediate(done));
};
const element = () => ({ dataset: {}, style: { setProperty() {} }, textContent: "", innerHTML: "", value: "", hidden: false, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, append() {}, setAttribute() {}, getAttribute: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], focus() {}, closest: () => null });

/** The running page, as far as its listeners need one. No 3D: the canvas is hidden. */
async function visit(t) {
  const made = {}, listeners = {}, asked = [];
  const byId = (id) => (made[id] ||= element());
  const body = Object.assign(element(), { className: "night land" });
  const document = { baseURI: new URL("../", import.meta.url).href, body, head: element(), activeElement: body, getElementById: byId, querySelector: (selector) => (/^#[\w-]+$/.test(selector) ? byId(selector.slice(1)) : element()), querySelectorAll: () => [], createElement: element, addEventListener: (type, listener) => (listeners[type] = listener) };
  const stored = () => ({ getItem: () => null, setItem() {}, removeItem() {} });
  const fetch = async (url) => (asked.push(String(url)), { ok: true, status: 200, json: async () => ({ features: [] }) });
  const globals = { document, location: { hostname: "flatwing.example", origin: "https://flatwing.example", href: "https://flatwing.example/", pathname: "/", search: "", hash: "" }, sessionStorage: stored(), localStorage: stored(), fetch, addEventListener() {} };
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import("../js/ui/dom.js?review15_round3a");
  await soon();
  const fire = async (type, event) => {
    listeners[type]({ preventDefault() {}, ...event });
    await soon();
  };
  return { byId, fire, asked };
}
/** An element inside the part of the panel that holds what the model wrote, or outside it. */
const target = (inside, more) => ({ ...more, closest: (selector) => (inside && selector === "#ai-said" ? {} : null) });

test("a form and a field that the model wrote into its answer do nothing on the page", LIMIT, async (t) => {
  const page = await visit(t);
  const press = { dataset: { action: "open", id: "marzahn" }, closest: (selector) => (selector === "[data-action]" ? press : null) };
  await page.fire("click", { target: press });
  const before = page.byId("pages").innerHTML;
  const field = (inside) => target(inside, { value: "1", dataset: { field: "rent" } });
  page.byId("q").value = "Oranienstraße 25, 10999 Berlin";
  const asked = page.asked.length;
  await page.fire("submit", { target: target(true, { id: "model-form" }) });
  await page.fire("change", { target: field(true) });
  assert.equal(page.byId("q").value, "Oranienstraße 25, 10999 Berlin", "the box is not sent");
  assert.equal(page.asked.length, asked, "nothing is asked");
  assert.equal(page.byId("pages").innerHTML, before, "nothing is changed");
  // Premise: the same two, from the page itself, do act.
  await page.fire("change", { target: field(false) });
  assert.notEqual(page.byId("pages").innerHTML, before);
  await page.fire("submit", { target: target(false, { id: "ask-bar" }) });
  assert.ok(page.asked.length > asked);
});
