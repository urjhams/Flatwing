// What the fourth blind judge found on 26 December (task D). Stand-ins only: no browser and no network.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setTimeout as realTimeout } from "node:timers";
import { commute, crime, minutesTo } from "../js/berlin.js";
import { ADDRESS_FACTS } from "../agents/address_facts.js";
import { createState, onAfter, open, siteSaid, startOver } from "../js/ui/store.js";
import { cityPanel } from "../js/ui/views/city.js";
import { startView } from "../js/ui/views/start.js";
import { withGuide } from "../js/ui/views/after.js";
import { flatView } from "../js/ui/views/flat.js";
import { listView } from "../js/ui/views/list.js";
import { browser } from "./remembered_page.mjs";

const LIMIT = { timeout: 5000 };
const today = () => new Date().toISOString().slice(0, 10);
const realImmediate = setImmediate;
const soon = () => new Promise((done) => realImmediate(done));
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const SILENT = "the timetable service did not answer";
const HOUSE = { geometry: { type: "Point", coordinates: [389000, 5820000] }, properties: { adressid: "a1", str_name: "Karl-Marx-Allee", hnr: 90, plz: "10243", ort_name: "Friedrichshain", plr_nr: "02100101" } };
const TIMETABLE_HOST = "transport.rest";

/** Waits at most 3 s of the real clock, also where setTimeout is mocked. */
async function until(condition, what) {
  let late = false;
  const timer = realTimeout(() => { late = true; }, 3000);
  try {
    while (!condition()) {
      assert.ok(!late, "waited too long: " + what);
      await soon();
    }
  } finally {
    clearTimeout(timer);
  }
}
const within = (promise, what) => {
  let done, value;
  promise.then((v) => { done = true; value = v; });
  return until(() => done, what).then(() => value);
};

// ---- 1: the timetable service is down ----

// BH-020
test("a timetable that never answers is given up after four seconds, for the way and for the stops", LIMIT, async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const never = () => new Promise(() => {});
  const trip = minutesTo([13.4, 52.5], "900100003", "2026-12-29T08:30:00", never);
  const both = commute([13.4, 52.5], "900100003", "2026-12-29T08:30:00", never);
  await soon();
  t.mock.timers.tick(4000);
  assert.equal((await within(trip, "the way")).reason, SILENT);
  const figure = await within(both, "the way with the stops");
  assert.equal(figure.value, null);
  assert.equal(figure.reason, SILENT);
});

/** address_facts with a stand-in for the city, in which the timetable fails as `timetable` says. */
async function facts(t, timetable) {
  const before = globalThis.fetch;
  let asked = false;
  globalThis.fetch = async (url) => {
    if (!String(url).includes(TIMETABLE_HOST)) return { ok: true, status: 200, json: async () => ({ features: [HOUSE] }) };
    asked = true;
    return timetable();
  };
  t.after(() => { globalThis.fetch = before; });
  const answer = ADDRESS_FACTS.execute({ address: "Karl-Marx-Allee 90" });
  await until(() => asked, "the timetable is asked");
  return { answer };
}

// BH-020
test("address_facts answers without the way to the centre when the timetable says 503, and names why", LIMIT, async (t) => {
  const { answer } = await facts(t, () => ({ ok: false, status: 503 }));
  const out = await within(answer, "the answer");
  assert.equal(out.ok, true);
  assert.equal(out.transport.value, null);
  assert.equal(out.transport.reason, SILENT);
  assert.ok(out.noise && out.kitas && out.school && out.safety, "the other facts are there");
});

// BH-020
test("address_facts waits four seconds at most for a timetable that never answers", LIMIT, async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { answer } = await facts(t, () => new Promise(() => {}));
  t.mock.timers.tick(4000);
  const out = await within(answer, "the answer");
  assert.equal(out.ok, true);
  assert.equal(out.transport.reason, SILENT);
});

// ---- the page ----

const element = () => {
  const on = new Set();
  return { innerHTML: "", textContent: "", value: "", classList: { add: (c) => on.add(c), remove: (c) => on.delete(c) }, focus() {}, querySelector: () => null };
};
let visits = 0;
/** The real js/ui/dom.js on a stand-in document. `fetch` is what the city and the timetable answer. */
async function visit(t, fetch, { storage, views = [] } = {}) {
  const elements = { land: element(), pages: element(), isle: element(), q: element(), go: element() };
  const listeners = {};
  const document = { body: { className: "night land" }, querySelectorAll: (selector) => (selector === "#views button" ? views : []), getElementById: (id) => elements[id], querySelector: () => ({ content: "" }), addEventListener: (type, listener) => (listeners[type] = listener) };
  const kept = new Map();
  const store = { get length() { return kept.size; }, key: (i) => [...kept.keys()][i] ?? null, getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) };
  for (const [name, value] of Object.entries({ document, fetch, ...(storage && { localStorage: store, sessionStorage: { ...store, getItem: () => null, setItem() {} } }) })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import(`../js/ui/dom.js?own_d=${++visits}`);
  const html = () => elements.land.innerHTML + elements.pages.innerHTML;
  return {
    ...elements, html,
    shown: () => words(html()),
    async add(text) {
      elements.q.value = text;
      await listeners.submit({ preventDefault() {} });
      await soon();
    },
    async press(match) {
      const all = [...html().matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)];
      const found = all.find(([, attrs, inside]) => match.test(`${attrs} ${words(inside)}`));
      assert.ok(found, `a button ${match} is on the page`);
      const dataset = Object.fromEntries([...found[1].matchAll(/data-(action|id)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
      listeners.click({ target: { closest: () => ({ dataset }) } });
      await soon();
    },
  };
}
const commuteTile = (page) => /<button class="tile[^"]*"[^>]*data-head="Commute"[^>]*>[\s\S]*?<\/button>/.exec(page.pages.innerHTML)?.[0] ?? "";

test("the commute tile says that the timetable did not answer, and Try again asks it once more", { timeout: 15000 }, async (t) => {
  let down = true, asked = 0;
  const page = await visit(t, async (url) => {
    if (!String(url).includes(TIMETABLE_HOST)) return { ok: true, status: 200, json: async () => ({ features: [HOUSE] }) };
    asked++;
    if (down) return { ok: false, status: 503 };
    const at = (m) => `2026-12-29T08:${30 + m}:00+01:00`;
    const body = String(url).includes("/journeys") ? { journeys: [{ legs: [{ plannedDeparture: at(0), plannedArrival: at(12), line: { name: "U5" } }] }] } : [];
    return { ok: true, status: 200, json: async () => body };
  });
  await page.add("Karl-Marx-Allee 90");
  await until(() => /Try again/.test(commuteTile(page)), "the tile offers to try again");
  assert.match(words(commuteTile(page)), /Try again timetable did not answer/);
  assert.doesNotMatch(commuteTile(page), /no figure/);

  down = false;
  const before = asked;
  await page.press(/data-action="commute-again"/);
  await until(() => /12 min/.test(commuteTile(page)), "the figure arrives");
  assert.ok(asked > before);
  assert.match(page.shown(), /U5/);
});

// ---- 2: the question about remembering, on a phone ----

test("a flat that opens is read from the question about remembering, so no tab covers it", { timeout: 15000 }, async (t) => {
  const page = await visit(t, async () => ({ ok: true, status: 200, json: async () => ({ features: [HOUSE] }) }), { storage: true });
  const sheet = { clientHeight: 400, scrollTop: 0 };
  const part = (offsetTop) => ({ offsetTop, offsetParent: sheet, closest: () => sheet });
  const parts = { ".page": sheet, ".keep-ask": part(40), ".lead": part(130) };
  page.pages.querySelector = (selector) => (selector === ".page" || page.pages.innerHTML.includes(`class="${selector.slice(1)}"`) ? parts[selector] ?? null : null);
  await page.add("Karl-Marx-Allee 90");
  await until(() => /class="keep-ask"/.test(page.pages.innerHTML) && sheet.scrollTop > 0, "the flat is read from its top");
  assert.equal(sheet.scrollTop, 40 - 12);
});

// ---- 3: the wishes row ----

// The measure in Chrome is scripts/check_first.mjs: here the rules that make it are held.
const taskBlock = () => readFileSync(new URL("../styles/page.css", import.meta.url), "utf8").split("26 December, task D")[1] ?? "";

test("on the laptop the wishes wrap so that all six are seen, on the phone the one row shows that it scrolls", LIMIT, () => {
  // The order of 27 December replaces "860 px wide" by the shape of the screen: the two rules are found by what they style.
  const blocks = [...taskBlock().matchAll(/@media[^{]*\{(.*)\}/g)].map(([, body]) => body);
  const [wide, narrow] = [blocks.find((body) => body.includes(".chips[role=group].chips.wishes")) ?? "", blocks.find((body) => body.includes('content:"›"')) ?? ""];
  assert.match(wide, /\.chips\[role=group\]\.chips\.wishes\{[^}]*flex-wrap:wrap[^}]*mask-image:none/);
  assert.match(narrow, /\.chips\.wishes::after\{[^}]*content:"›"[^}]*position:sticky/);
  assert.doesNotMatch(narrow, /flex-wrap:wrap/);
});

// ---- 4: an answer about a sample ----

const answeredPets = (state) => siteSaid(state, "kreuzberg", "pets", { answer: { value: "yes", source: "site", by: "Lindenhof Homes", date: today() } });
const pets = (tab) => tab.state.flats.find((f) => f.id === "kreuzberg").got?.pets?.value;

test("an answer about a sample stays with it while the tab is open: samples hidden, shown, and the page loaded again", LIMIT, (t) => {
  const tabs = browser(t);
  const tab = tabs.open();
  tab.update(answeredPets(tab.state));
  tab.add("Karl-Marx-Allee 90");
  tab.update(open(open(tab.state, "list"), "samples"));
  tab.update(open(tab.state, "samples"));
  assert.equal(pets(tab), "yes", "hidden and shown");

  const again = tab.reload();
  again.update(open(open(again.state, "list"), "samples"));
  assert.equal(pets(again), "yes", "loaded again");
  assert.equal(again.state.flats.find((f) => f.id === "kreuzberg").facts.pets_ok?.value, tab.state.flats.find((f) => f.id === "kreuzberg").facts.pets_ok?.value);
  assert.equal(pets(tabs.open()), undefined, "another tab starts with the samples as they are");

  again.update(startOver(again.state));
  assert.equal(pets(again.reload()), undefined, "cleared with Start over");

  const only = browser(t).open();
  only.update(answeredPets(only.state));
  assert.equal(only.session.size, 0, "with no flat of his own nothing is written");
});

test("what a browser keeps about a sample is checked before the page takes it", LIMIT, (t) => {
  const tabs = browser(t);
  const own = tabs.open();
  own.add("Karl-Marx-Allee 90");
  const kept = [...own.session];
  for (const text of ["no json", "{}", JSON.stringify([{ id: "kreuzberg", got: { pets: { value: {}, source: "<b>" } }, open: ["nothing"], facts: {} }, { id: "other" }])]) {
    const flats = tabs.open({ session: new Map([...kept, ["flatwing-samples", text]]) }).state.flats;
    assert.deepEqual(flats.filter((f) => f.sample).map((f) => f.id), ["kreuzberg", "karlshorst", "marzahn"], text);
    assert.equal(flats.find((f) => f.id === "kreuzberg").got?.pets, undefined, text);
  }
});

// ---- 5: the guide's answer, and "What matters to you" ----

const REPLY = { applies: true, deadline: { text: "Within two weeks." }, documents: [], sources: [] };

// BH-025
test("the guide's answer shows on the screen of the flat it was asked for, and not on All flats", LIMIT, () => {
  const asked = onAfter(open(createState(), "kreuzberg"), { group: "eu", activity: "student", at: "kreuzberg", reply: REPLY });
  const list = open(asked, "list");
  assert.doesNotMatch(withGuide(listView(list), list), /Within two weeks|Moving in\?/);
  const other = open(asked, "marzahn");
  assert.doesNotMatch(withGuide(flatView(other), other), /Within two weeks/);
  const unsent = open(onAfter(open(createState(), "kreuzberg"), { group: "eu", activity: "student", at: "kreuzberg" }), "list");
  assert.match(withGuide(listView(unsent), unsent), /register-send/, "a card that was not sent waits on All flats");
  const back = open(asked, "kreuzberg");
  assert.match(withGuide(flatView(back), back), /Within two weeks/);
  const there = onAfter(list, { group: "eu", activity: "student", at: "list", reply: REPLY });
  assert.match(withGuide(listView(there), there), /Within two weeks/);
});

test("What matters to you brings the wishes into view", { timeout: 15000 }, async (t) => {
  const page = await visit(t, async () => ({ ok: true, status: 200, json: async () => ({ features: [] }) }));
  const sheet = { clientHeight: 400, scrollTop: 0 };
  const wants = { offsetTop: 300, offsetParent: sheet, closest: () => sheet };
  page.pages.querySelector = (selector) => (selector === ".page" ? sheet : selector === ".wants" && /class="lead wants"/.test(page.pages.innerHTML) ? wants : null);
  page.land.innerHTML += '<button data-action="list" data-id="wants"></button>';
  await page.press(/data-action="list" data-id="wants"/);
  assert.equal(sheet.scrollTop, 300 - 12);
});

// ---- 6: the view switch ----

test("opening the floor plan presses Flat in the view switch, and another panel presses House", { timeout: 15000 }, async (t) => {
  const views = ["flat", "house", "city"].map((id) => ({ dataset: { id }, hidden: false, pressed: null, setAttribute(name, value) { if (name === "aria-pressed") this.pressed = value; }, getBoundingClientRect: () => ({ height: 0 }) }));
  const pressed = () => views.filter((b) => b.pressed === "true").map((b) => b.dataset.id);
  const page = await visit(t, async () => ({ ok: false, status: 503 }), { views });
  await page.press(/data-id="kreuzberg"/);
  assert.deepEqual(pressed(), ["house"]);
  await page.press(/data-action="panel" data-id="rooms"/);
  assert.deepEqual(pressed(), ["flat"]);
  await page.press(/data-action="panel" data-id="night"/);
  assert.deepEqual(pressed(), ["house"]);
});

// ---- 7: small words ----

test("That is enough goes when an error stands under the box, and stays while the address is looked up", LIMIT, () => {
  const error = startView({ ...createState(), notice: "This is not an address." });
  assert.doesNotMatch(error, /That is enough/);
  assert.match(error, /This is not an address\./);
  assert.match(startView(createState()), /That is enough/);
  assert.match(startView({ ...createState(), waiting: "added-1" }), /That is enough/);
});

test("the safety panel names the police table and links it, without printing its address", LIMIT, async () => {
  const table = JSON.parse(readFileSync(new URL("../data/baked/crime.json", import.meta.url), "utf8"));
  const found = await crime(Object.keys(table.areas)[0], async () => table);
  const url = "https://www.berlin.de/polizei/_assets/dienststellen/lka/fallzahlen_hz-2016-2025.xlsx";
  const state = open(createState(), "kreuzberg");
  const flat = { ...state.flats.find((f) => f.id === "kreuzberg"), sample: false, city: { crime: found } };
  const html = cityPanel(flat, "safety");
  assert.match(html, new RegExp(`<a href="${url.replaceAll(".", "\\.")}" target="_blank" rel="noopener noreferrer">Police Berlin, Kriminalitätsatlas</a>`));
  assert.doesNotMatch(words(html), /https:|xlsx/);
  assert.match(words(html), /Police Berlin, Kriminalitätsatlas ?, 2025/);
});
