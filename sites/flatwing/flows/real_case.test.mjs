// A real address typed by a visitor on the start screen: no jump, one thing asked, and what is missing is said.
// The document and the city's register below are stand-ins: no browser and no network.
import test from "node:test";
import assert from "node:assert/strict";
import { createState, dropWaiting, failed, found, isQuestion, learned, open, removeFlat } from "../js/ui/store.js";
import { typedForm } from "../js/read_input.js";
import { startView } from "../js/ui/views/start.js";
import { flatView } from "../js/ui/views/flat.js";
import { addText, seeing } from "./see_flat.mjs";
import { test as waiting } from "../../../scripts/waiting.mjs";

const LIMIT = { timeout: 5000 };
const PORTAL = "I can't open this link. Type the address, or paste the listing text.";
const HOUSE = { geometry: { type: "Point", coordinates: [393000, 5819000] }, properties: { adressid: "k90", str_name: "Karl-Marx-Allee", hnr: 90, plz: "10243", ort_name: "Friedrichshain", plr_nr: "02100101" } };
const MATCH = { id: "k90", label: "Karl-Marx-Allee 90, 10243 Friedrichshain", at: [393000, 5819000], lonLat: [13.44, 52.51] };
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
const soon = () => new Promise((done) => setImmediate(done));
const element = () => ({ innerHTML: "", textContent: "", value: "", classList: { add() {}, remove() {} }, focus() {} });

let visits = 0;
/** Open the page. The register knows one house, only under its own postcode. */
async function visit(t, { features = [HOUSE], status = 200, hold = false } = {}) {
  const elements = { land: element(), pages: element(), isle: element(), q: element(), go: element() };
  let start = "";
  // Drawing the start screen again gives a new, empty box.
  Object.defineProperty(elements.land, "innerHTML", { get: () => start, set: (html) => { start = html; elements.q.value = ""; } });
  const listeners = {};
  const meta = { content: "" };
  const document = { body: { className: "night land" }, getElementById: (id) => elements[id], querySelector: () => meta, addEventListener: (type, listener) => (listeners[type] = listener) };
  let release;
  const held = new Promise((done) => (release = done));
  const asked = [];
  const fetch = async (url) => {
    asked.push(url);
    if (hold) await held;
    const filter = decodeURIComponent(url);
    const wrong = /plz='(\d+)'/.exec(filter);
    return { ok: status === 200, status, json: async () => ({ features: wrong && wrong[1] !== "10243" ? [] : features }) };
  };
  for (const [name, value] of Object.entries({ document, navigator: {}, fetch })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import(`../js/ui/dom.js?real=${++visits}`);
  const page = {
    ...elements,
    asked,
    shown: () => words(elements.land.innerHTML + elements.pages.innerHTML),
    async release() { release(); for (let i = 0; i < 5; i++) await soon(); },
    async add(text) {
      elements.q.value = text;
      await seeing(async () => { await listeners.submit({ preventDefault() {} }); for (let i = 0; i < 5; i++) await soon(); });
    },
    async press(match) {
      const all = [...(elements.land.innerHTML + elements.pages.innerHTML).matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)];
      const hit = all.find(([, attrs, inside]) => match.test(`${attrs} ${words(inside)}`));
      assert.ok(hit, `a button ${match} is on the page`);
      const dataset = Object.fromEntries([...hit[1].matchAll(/data-(action|id)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
      listeners.click({ target: { closest: () => ({ dataset }) } });
      for (let i = 0; i < 5; i++) await soon();
    },
  };
  return page;
}

// BH-004
// D-012: a bare address waits on the start screen until the register answers.
test("after Go the start screen stays and says Looking it up, and the flat opens once the register answers", LIMIT, async (t) => {
  const page = await visit(t, { hold: true });
  await page.add("Karl-Marx-Allee 90");
  assert.equal(page.pages.innerHTML, "");
  assert.equal(page.q.value, "Karl-Marx-Allee 90");
  assert.match(page.shown(), /Asking the city of Berlin for this address/);
  assert.doesNotMatch(page.shown(), /Your flats/);
  await page.release();
  assert.match(page.pages.innerHTML, /data-id="added-1" aria-current="true"/);
  assert.equal(page.q.value, "", "the flat was added, so the box is free");
});

// BH-017
test("on a miss the typed text stays in the box, with one sentence beside it", LIMIT, async (t) => {
  const page = await visit(t, { features: [], hold: true });
  await page.add("Nirgendweg 999");
  await page.release();
  assert.equal(page.pages.innerHTML, "");
  assert.equal(page.q.value, "Nirgendweg 999");
  assert.match(page.shown(), /I read: Nirgendweg 999\. The city's register does not know this address\./);
  assert.doesNotMatch(page.shown(), /Asking the city of Berlin for this address/);
});

// BH-016
test("a register that cannot be reached keeps the text and says so", LIMIT, async (t) => {
  const page = await visit(t, { status: 503 });
  await page.add("Karl-Marx-Allee 90");
  assert.equal(page.pages.innerHTML, "");
  assert.equal(page.q.value, "Karl-Marx-Allee 90");
  assert.match(page.shown(), /I can't reach the city's register\./);
  assert.doesNotMatch(page.shown(), /Start over/, "nothing is left for Undo");
});

test("a second press while the register is asked adds nothing twice, and a newer text takes over", LIMIT, async (t) => {
  const page = await visit(t, { hold: true });
  await page.add("Karl-Marx-Allee 90");
  const once = page.asked.length;
  await page.add("Karl-Marx-Allee 90");
  assert.equal(page.asked.length, once);
  await page.add("Karl-Marx-Allee 92");
  await page.release();
  assert.match(page.pages.innerHTML, /Karl-Marx-Allee 92/);
  assert.doesNotMatch(page.pages.innerHTML, /data-id="added-1"/, "the first one is gone");
});

// BH-017
test("an address under another postcode opens, and the answer names the register's postcode", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add("Karl-Marx-Allee 90, 10245 Berlin");
  assert.match(page.shown(), /I read: Karl-Marx-Allee 90, 10245\. The register has it under 10243\./);
  assert.match(page.pages.innerHTML, /data-id="added-1" aria-current="true"/);
  assert.equal(page.q.value, "");
});

waiting("the start box says what can be dropped or pasted, with Choose files and Search (BH-261)", () => {
  const html = startView(createState());
  for (const said of ["Drop PDFs here, or paste a link, the text or an address", "Paste a link, the text or an address", "Choose files", "PDF or photo", "Search"]) assert.ok(html.includes(said), said);
  const [input] = html.match(/<textarea id="q"[^>]*>/);
  for (const part of ['placeholder="One or several"', 'autocorrect="off"', 'autocapitalize="off"', 'spellcheck="false"', 'data-agent-check="input"']) assert.ok(input.includes(part), part);
  assert.doesNotMatch(words(html), /That is enough/);
});

// BH-003
test("forms a visitor types are read: district, range, number first, floor", () => {
  for (const [typed, query] of [
    ["Karl-Marx-Allee 90, Friedrichshain", "Karl-Marx-Allee 90"],
    ["Karl-Marx-Allee 90 Friedrichshain", "Karl-Marx-Allee 90"],
    ["Karl-Marx-Allee 90-92", "Karl-Marx-Allee 90"],
    ["90 Karl-Marx-Allee", "Karl-Marx-Allee 90"],
    ["90, Karl-Marx-Allee, 10243 Berlin", "Karl-Marx-Allee 90, 10243"],
    ["Karl-Marx-Allee 90, 2. OG, 10243 Berlin", "Karl-Marx-Allee 90, 10243"],
  ]) assert.equal(addText(createState(), typed).flats.at(-1).query, query, typed);
});

test("a typed floor is kept for the flat", () => {
  assert.deepEqual(typedForm("Karl-Marx-Allee 90, 2. OG, 10243 Berlin"), { line: "Karl-Marx-Allee 90, 10243 Berlin", floor: 2 });
  assert.equal(typedForm("Karl-Marx-Allee 90, EG").floor, 0);
  assert.equal(typedForm("Karl-Marx-Allee 90, 3rd floor").floor, 3);
  assert.deepEqual(addText(createState(), "Karl-Marx-Allee 90, 2. OG").flats.at(-1).fix, { floor: 2 });
});

// BH-017
test("what is missing or cannot be used is said in one sentence", () => {
  for (const [typed, notice] of [
    ["Karl-Marx-Allee", "I read: Karl-Marx-Allee. There is no house number: type it after the street name."],
    ["Karl-Marx-Allee 90 near the park", 'I read: Karl-Marx-Allee 90. I can\'t use "near the park", so type only the street and house number.'],
    ["https://www.immowelt.de/expose/abc", PORTAL],
    ["Hauptstraße 5, 14467 Potsdam", "I read: Hauptstraße 5, 14467 Potsdam. Flatwing knows Berlin only for now."],
  ]) assert.equal(addText(createState(), typed).notice, notice, typed);
  assert.equal(isQuestion(createState(), "https://www.immowelt.de/expose/abc?"), false);
  assert.match(addText(createState(), "Karl-Marx-Allee 90 ist es ruhig?").notice, /^I can't find an address or a listing/);
});

test("a pasted listing opens at once, as before", () => {
  const state = addText(createState(), "Karl-Marx-Allee 90\n10243 Berlin\nKaltmiete: 700 €");
  assert.equal(state.at, "added-1");
  assert.equal(state.waiting, null);
});

test("leaving the start screen or removing the flat ends the wait", () => {
  const state = addText(createState(), "Karl-Marx-Allee 90");
  assert.equal(found(open(state, "kreuzberg"), "added-1", [MATCH]).at, "kreuzberg");
  assert.equal(removeFlat(state, "added-1").waiting, null);
  const dropped = dropWaiting(state);
  assert.equal(dropped.flats.length, createState().flats.length);
  assert.deepEqual([dropped.waiting, dropped.history.length], [null, 0]);
  assert.equal(failed(state, "added-1").flats.length, createState().flats.length);
});

test("sun and shops of an added address say why they are empty", () => {
  const state = learned(found(addText(createState(), "Karl-Marx-Allee 90"), "added-1", [MATCH]), "added-1", {}, false);
  for (const [panel, why] of [["sun", /No figure yet\. Nothing here is guessed\./], ["food", /No figure yet\. Nothing here is guessed\./]]) assert.match(words(flatView({ ...state, panel })), why, panel);
});
