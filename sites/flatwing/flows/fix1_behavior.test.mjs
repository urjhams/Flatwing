// Fix round 1 of the product page: a question typed into the box, a pasted card code, asking offline,
// Start over after a floor plan, and bringing the open tab and the open panel into view.
// The document, the city's server and the partners are stand-ins: no browser and no network.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { partners } from "../js/ui/partners.js";

const FILE = "fix1-behavior";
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
    /** Search alone: without "See this flat". */
    async search() {
      await listeners.submit({ preventDefault() {} });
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
      await seeing(() => page.pasteOnly(text));
    },
    /** A paste alone: a listing becomes a row. */
    pasteRow(text) {
      get("q").value = "";
      listeners.paste({ preventDefault() {}, target: Object.assign(get("q"), { id: "q" }), clipboardData: { getData: () => text } });
    },
    async pasteOnly(text) {
      page.pasteRow(text);
      await listeners.submit({ preventDefault() {} });
      await soon();
    },
    /** A pasted listing, then "See this flat" (BH-280) where the flat did not open by itself: the card is asked for there. */
    async pasteAndSee(text) {
      await page.pasteOnly(text);
      const state = running.get(), flat = state.flats.filter((f) => f.text).at(-1);
      if (state.at !== flat.id) await page.click("see-flat", flat.id);
    },
  };
  return page;
}

import { createState, cardCode } from "../js/ui/store.js";
import { startView } from "../js/ui/views/start.js";
import { takeAllPlans } from "./plans_taken.mjs";
import { seeing } from "./see_flat.mjs";
import { test as waiting } from "../../../scripts/waiting.mjs";
import { atViewing } from "./viewing.mjs";
import { listView } from "../js/ui/views/list.js";
import { page as running } from "../agents/page_link.js";

takeAllPlans(); // these tests are about flats whose bedroom question is open

const PETS = "Flats WS-101, WS-102: Are pets allowed?";
const NEEDS = "Asking needs a connection. Nothing was sent.";
const LISTING = "Schöne Wohnung\nTurmstraße 5\n10559 Berlin\nKaltmiete: 700 €\nWohnfläche: 50 m²\nObjekt-Nr.: 12345678";

// BH-026, DS-05
for (const question of ["Can I bring my cat?", "can i bring my cat", "Darf ich meine Katze mitbringen?"]) {
  test(`"${question}" typed into the box asks all flats, as its own box does`, async (t) => {
    const page = await visit(t);
    await page.click("open", "marzahn");
    await page.type(question);
    assert.ok(page.shown().includes(PETS), page.shown());
    assert.equal(page.get("all").value, question);
    assert.equal(page.get("q").value, "", "the box is free again");
    assert.equal(page.sent.length, 0, "nothing leaves before Send it");
  });
}

// BH-026
waiting("a question nobody offers stands to check at the viewing, as typed (BH-026)", async (t) => {
  const page = await visit(t);
  // Since the free assistant, such a question typed in the page's box goes there: by message it is asked on All flats.
  await page.click("list");
  page.get("all").value = "Is there a lift?";
  await page.click("all");
  assert.match(page.shown(), /One question for all flats/);
  await page.click("open", "marzahn");
  atViewing(page.html(), /Is there a lift\?/);
});

// DS-05
test("on All flats, the arrow on the empty box asks the question the box shows", async (t) => {
  const page = await visit(t, { clipboard: LISTING });
  await page.click("list");
  await page.submit();
  assert.ok(page.shown().includes(PETS), page.shown());
});

test("an address that ends in a question mark is still an address, and other words are not a question", async (t) => {
  const page = await visit(t);
  await page.type("Turmstraße 5, 10559 Berlin?");
  assert.match(page.html(), /aria-current="true"><i>[^<]*<\/i><span>Turmstraße 5<\/span><\/button>/);
  await page.type("nice sunny home");
  assert.doesNotMatch(page.shown(), /One question for all flats/);
  // changed by the plan of 2026-12-25, part A: two words or more go to the assistant, after the line that says so
  assert.match(page.get("free-ask").innerHTML, /free AI model/);
});

// BH-026
test("with no flat left, a question says that a flat is needed first", async (t) => {
  const page = await visit(t);
  for (const id of ["kreuzberg", "karlshorst", "marzahn"]) await page.click("remove", id);
  await page.type("Can I bring my cat?");
  assert.equal(page.get("isle").textContent, "Add a flat first, then I can ask about it.");
  assert.doesNotMatch(page.shown(), /Message for/);
});

// BH-032
test("a pasted listing with a card code shows the card's consent, and the code leaves only after Send it", async (t) => {
  const page = await visit(t, { card: () => ({ ref: "12345678", other_listing: true }) });
  await page.pasteAndSee(`${LISTING}\nCode: FW-7K2M`);
  assert.match(page.shown(), /Open the answer card\? FW-7K2M, listing 12345678/);
  assert.equal(page.sent.length, 0);
  await page.click("card-send");
  assert.deepEqual(page.sent, [{ code: "FW-7K2M", ref: "12345678" }]);
  assert.match(page.shown(), /This code belongs to another listing\. The text may be copied\./);
});

// BH-032
test("with two rows, Search asks about the card code of the listing that opens", async (t) => {
  const page = await visit(t);
  page.pasteRow(`${LISTING}\nCode: FW-7K2M`);
  page.pasteRow(LISTING.replace("Turmstraße 5", "Turmstraße 7"));
  await page.search();
  assert.doesNotMatch(page.shown(), /Open the answer card\?/, "Search opens no flat page (BH-280)");
  await page.click("see-flat", running.get().flats.find((f) => !f.sample).id);
  assert.match(page.shown(), /Open the answer card\? FW-7K2M, listing 12345678/);
  assert.equal(page.sent.length, 0);
});

// BH-032
test("a code is never read out of a link, and two different codes are not guessed between", () => {
  assert.equal(cardCode("see fw-7k2m."), "FW-7K2M");
  assert.equal(cardCode("https://www.immobilienscout24.de/expose/1?c=FW-7K2M"), undefined);
  assert.equal(cardCode("immowelt.de/expose/FW-7K2M"), undefined);
  assert.equal(cardCode("FW-7K2M or FW-AB12"), undefined);
  assert.equal(cardCode("XFW-7K2M FW-7K2MX"), undefined);
});

// BH-016
test("offline: the ladder still opens and says that asking needs a connection", async (t) => {
  const page = await visit(t, { onLine: false });
  await page.click("open", "kreuzberg");
  await page.click("ask", "side");
  assert.ok(page.shown().includes(NEEDS), page.shown());
});

// BH-016
test("offline: Send it on a company's card sends nothing and says why", async (t) => {
  const page = await visit(t);
  await page.click("open", "kreuzberg");
  await page.click("ask", "side");
  page.navigator.onLine = false;
  await page.click("send");
  assert.equal(page.sent.length, 0);
  assert.ok(page.shown().includes(NEEDS), page.shown());
});

// BH-016
test("offline: asking all flats says that it needs a connection, before and after Send it", async (t) => {
  const page = await visit(t);
  await page.click("list");
  await page.click("all", "pets");
  page.navigator.onLine = false;
  await page.click("all-send", "lindenhof.example");
  assert.equal(page.sent.length, 0);
  assert.ok(page.shown().includes(NEEDS), page.shown());
  await page.click("all", "side");
  assert.ok(page.shown().includes(NEEDS), page.shown());
});

// BH-016
test("offline: the answer card says the same and nothing is tried", async (t) => {
  const page = await visit(t, { onLine: false });
  await page.pasteAndSee(`${LISTING}\nCode: FW-7K2M`);
  await page.click("card-send");
  assert.ok(page.shown().includes(NEEDS), page.shown());
  assert.equal(page.sent.length, 0);
});

// BH-016, BH-021
test("offline: the registration guide says the same and nothing is tried", async (t) => {
  const page = await visit(t, { onLine: false });
  await page.click("remove", "karlshorst");
  await page.click("remove", "marzahn");
  // The guide is offered once no question can change the first place: the owner's replies close them.
  for (const fact of ["genuine", "side", "heating"]) {
    await page.click("open", "kreuzberg");
    await page.click("ask", fact);
    page.get("reply").value = "1";
    await page.click("read");
  }
  await page.click("list");
  assert.equal(page.sent.length, 0);
});

waiting("BH-324 offline: the registration guide says the same and nothing is tried", async (t) => {
  const page = await visit(t, { onLine: false });
  await page.click("open", "kreuzberg");
  assert.match(page.html(), /data-action="register-papers"/);
  await page.click("register-papers");
  await page.click("register-group", "eu");
  await page.click("consent-yes");
  assert.ok(page.shown().includes(NEEDS), page.shown());
  assert.equal(page.sent.length, 0);
});

// DS-00
waiting("Start over is at the end of All flats when only a floor plan was added (BH-276)", async (t) => {
  const plain = createState(), planned = { ...plain, plans: { marzahn: { rooms: [] } } };
  const all = (state) => listView({ ...state, at: "list" });
  assert.doesNotMatch(all(plain), /data-action="restart"/);
  assert.doesNotMatch(all({ ...plain, plans: {} }), /data-action="restart"/);
  assert.match(all(planned), /data-action="restart"/);
  assert.doesNotMatch(startView(planned), /data-action="restart"/);
});

// D-031: the row keeps its place. That the open tab is in view is measured in switcher_cases_test.mjs.
test("a redraw of the same flat does not scroll its tab into view again", async (t) => {
  const page = await visit(t);
  const calls = [];
  const tab = { dataset: { id: "marzahn" }, offsetLeft: 300, offsetWidth: 100, getAttribute: () => "true", focus() {} };
  const run = { scrollLeft: 0, scrollWidth: 600, clientWidth: 200, style: { setProperty() {} }, classList: { toggle() {} }, querySelector: () => ({ style: {} }), querySelectorAll: () => [tab], scrollTo: (to) => calls.push(to) };
  page.get("strip").querySelector = (selector) => (selector === ".run" ? run : null);
  await page.click("open", "marzahn");
  const before = calls.length;
  assert.ok(before > 0, "premise: the opened flat's tab was scrolled to, so the count sees it");
  await page.click("panel", "night");
  assert.equal(calls.length, before);
});

// BH-005
test("a pressed fact brings its panel into view", async (t) => {
  const page = await visit(t);
  await page.click("open", "marzahn");
  for (const [action, id] of [["panel", "night"], ["ask", "side"]]) {
    page.scrolled.length = 0;
    await page.click(action, id);
    assert.deepEqual(page.scrolled.at(-1), { selector: ".pan", options: { block: "nearest" } }, action);
  }
});
