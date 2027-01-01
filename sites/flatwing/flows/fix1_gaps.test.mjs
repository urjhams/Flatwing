// Fix round 1: behaviors the tests did not hold yet. BH-019 (the daily limit of a free AI) has no test here:
// it is not built. Without the visitor's own key the page calls no AI at all.
// The document, the city's server and the partners are stand-ins: no browser and no network.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { partners } from "../js/ui/partners.js";

const FILE = "fix1-gaps";
const OWNERS = JSON.parse(readFileSync(new URL("../data/directory.json", import.meta.url), "utf8"));
const HOUSE = { geometry: { type: "Point", coordinates: [389000, 5820000] }, properties: { adressid: "a5", str_name: "Turmstraße", hnr: 5, plz: "10559", ort_name: "Moabit", plr_nr: "01100101" } };
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const soon = async () => {
  for (let i = 0; i < 20; i++) await new Promise((done) => setImmediate(done));
};

let visits = 0;
/** Open the page on stand-ins. `floors` is what the city's register of buildings answers, `hold` keeps the city back. */
async function visit(t, { onLine, clipboard = "", buildings, hold = false, ask = () => [], card = () => ({}), register = () => ({}) } = {}) {
  const elements = {};
  const scrolled = [];
  const element = () => ({ innerHTML: "", textContent: "", value: "", dataset: {}, classList: { add() {}, remove() {}, toggle() {} }, focus() {}, querySelector: () => null });
  const get = (id) => (elements[id] ||= element());
  // A redraw takes what was in a field of the sheet with it, as in a browser.
  let sheet = "";
  Object.defineProperty(get("pages"), "innerHTML", {
    get: () => sheet,
    set: (html) => {
      sheet = html;
      for (const id of ["reply", "all"]) if (elements[id]) elements[id].value = "";
    },
  });
  // Only what is on the page can be found, and each find remembers what was scrolled into view.
  get("pages").querySelector = (selector) => {
    const mark = selector === ".pan" ? 'class="pan"' : selector === '.tabs [aria-current="true"]' ? 'aria-current="true"' : null;
    return mark && sheet.includes(mark) ? { focus() {}, scrollIntoView: (options) => scrolled.push({ selector, options }) } : null;
  };
  const listeners = {};
  const sent = [];
  const fetched = [];
  const stored = [];
  const storage = () => ({ getItem: () => null, setItem: (key, value) => stored.push([key, value]), removeItem() {} });
  const document = { body: { className: "" }, getElementById: get, querySelector: () => ({ content: "" }), addEventListener: (type, listener) => (listeners[type] = listener) };
  let release;
  const held = new Promise((done) => (release = done));
  const fetch = async (url) => {
    fetched.push(String(url));
    if (String(url).endsWith("directory.json")) return { ok: true, status: 200, json: async () => OWNERS };
    if (hold) await held;
    const layer = /typeNames=([^&]+)/.exec(url)?.[1] ?? "";
    const features = layer.startsWith("adressen") ? [HOUSE] : layer.startsWith("alkis") ? (buildings ?? []) : [];
    return { ok: true, status: 200, json: async () => ({ features, journeys: [] }) };
  };
  const navigator = { onLine, clipboard: { readText: async () => clipboard, writeText: async () => {} } };
  for (const [name, value] of Object.entries({ document, navigator, fetch, localStorage: storage(), sessionStorage: storage() })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  for (const [name, stand] of Object.entries({ ask, card, register })) {
    const real = partners[name];
    partners[name] = async (request) => {
      sent.push(request);
      return stand(request);
    };
    t.after(() => (partners[name] = real));
  }
  await import(`../js/ui/dom.js?visit=${FILE}-${++visits}`);

  const page = {
    get,
    sent,
    fetched,
    stored,
    scrolled,
    navigator,
    html: () => get("pages").innerHTML,
    land: () => get("land").innerHTML,
    shown: () => words(get("pages").innerHTML),
    release: async () => {
      release();
      await soon();
    },
    async click(action, id) {
      listeners.click({ target: { closest: () => ({ dataset: { action, ...(id && { id }) } }) } });
      await soon();
    },
    async submit() {
      await seeing(async () => { await listeners.submit({ preventDefault() {} }); await soon(); });
    },
    async type(text) {
      get("q").value = text;
      await page.submit();
    },
    async paste(text) {
      get("q").value = "";
      await seeing(async () => { listeners.paste({ preventDefault() {}, target: Object.assign(get("q"), { id: "q" }), clipboardData: { getData: () => text } }); await page.submit(); });
    },
  };
  return page;
}

import { createState, partnerSaid, openPanel, open, setWeight, removeFlat, undo } from "../js/ui/store.js";
import { ladderView } from "../js/ui/views/ladder.js";
import { seeing } from "./see_flat.mjs";

const square = (bezgfk, aog, x = 389000) => ({ geometry: { type: "Polygon", coordinates: [[[x, 5820000], [x + 10, 5820000], [x + 10, 5820010], [x, 5820010], [x, 5820000]]] }, properties: { bezgfk, aog } });
const FIFTH_FLOOR = readFileSync(new URL("../tests/fixtures/listings/ws-102.txt", import.meta.url), "utf8")
  .replace(/^Anbieter:.*\n/m, "")
  .replace("10318 Berlin, Karlshorst", "Turmstraße 5\n10559 Berlin")
  .replace(/^Die Nachfrage.*$/m, "");

// BH-039
test("a pasted reply stays in this page: nothing is sent or stored, and a new page has no answer", async (t) => {
  const first = await visit(t);
  await first.click("open", "marzahn");
  await first.click("ask", "side");
  const fetched = first.fetched.length;
  first.get("reply").value = "2";
  await first.click("read");
  await first.click("heard", "yes");
  assert.match(first.shown(), /The owner wrote|Street side/);
  assert.equal(first.fetched.length, fetched, "no request");
  assert.equal(first.sent.length, 0);
  assert.deepEqual(first.stored, []);

  const second = await visit(t);
  await second.click("open", "marzahn");
  await second.click("ask", "side");
  assert.doesNotMatch(second.shown(), /The owner wrote|Street side/);
});

// BH-018
test("one question that changed two flats is one Undo", () => {
  const start = createState();
  const answers = ["kreuzberg", "karlshorst"].map((flat) => ({ flat, value: "yes", source: "site", by: "Lindenhof Homes", date: "2026-12-20" }));
  const asked = partnerSaid(start, "pets", answers, []);
  const got = (state) => state.flats.filter((f) => f.got?.pets).map((f) => f.id);
  assert.deepEqual(got(asked).sort(), ["karlshorst", "kreuzberg"]);
  assert.equal(asked.history.length, 1);
  assert.deepEqual(got(undo(asked)), []);
});

// BH-018
test("two changes by hand are two steps: one Undo takes back the last one only", () => {
  const removed = removeFlat(setWeight(createState(), "bike", 1), "marzahn");
  const back = undo(removed);
  assert.equal(back.flats.length, 3);
  assert.equal(back.wants.bike, 1);
});

// BH-011
test("an owner's reply with an HTML tag is shown as text", () => {
  const start = openPanel(open(createState(), "marzahn"), "ask");
  const reply = { fact: "side", words: "<img src=x onerror=alert(1)>", clear: true, date: "2026-12-23" };
  const flat = { ...start.flats.find((f) => f.id === "marzahn"), replies: [reply] };
  const state = { ...start, flats: start.flats.map((f) => (f.id === flat.id ? flat : f)), card: { fact: "side", flat: flat.id } };
  const html = ladderView(state, flat);
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /&#60;img src=x/);
});

// BH-011
test("a reply typed but not read yet survives a figure of the city", async (t) => {
  const page = await visit(t, { hold: true });
  await page.paste(FIFTH_FLOOR);
  await page.click("ask", "side");
  assert.match(page.html(), /id="reply"/);
  page.get("reply").value = "Zur Straße";
  const before = page.html();
  await page.release();
  assert.notEqual(page.html(), before, "the city's answer redrew the page");
  assert.equal(page.get("reply").value, "Zur Straße");
});

// BH-034
test("a garage with more floors than the house does not count", async (t) => {
  const page = await visit(t, { buildings: [square("Garage", 9), square("Wohnhaus", 3)] });
  await page.paste(FIFTH_FLOOR);
  await page.click("offer");
  assert.match(page.shown(), /floor 5, the city counts 3 floors for the house/);
});
