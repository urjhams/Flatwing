// Fix round 3 on the weak points: what the five lenses found on pull request 8 at its third head. The document, the
// list of owners and the partners are stand-ins: no browser and no network.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { directory } from "../js/directory.js";
import { partners } from "../js/ui/partners.js";
import { allView } from "../js/ui/views/all.js";
import { signRow } from "../js/ui/views/signs.js";
import { takeAllPlans } from "./plans_taken.mjs";
import { test as waiting } from "../../../scripts/waiting.mjs";
import { atViewing, noMessage } from "./viewing.mjs";

takeAllPlans(); // these tests are about flats whose bedroom question is open

const LIMIT = { timeout: 20_000 };
const OWNERS = JSON.parse(readFileSync(new URL("../data/owners.json", import.meta.url), "utf8"));
// A second company for the test only: the Marzahn sample names Frau Weber.
const TWO = [...OWNERS, { name: "Frau Weber", domain: "weber.example", source: "demo company", date: "2026-12-23", agent: true, demo: true }];
const HOUSE = { geometry: { type: "Point", coordinates: [389000, 5820000] }, properties: { adressid: "a1", str_name: "Turmstraße", hnr: 21, plz: "10559", ort_name: "Mitte", plr_nr: "01100101" } };
const UNITS = { "lindenhof.example": [{ ref: "WS-101", known: true, pets: "yes", as_of: "2026-12-22" }, { ref: "WS-102", known: false }], "weber.example": [{ ref: "WS-103", known: true, pets: "no", as_of: "2026-12-22" }] };
const SITE = /from the company's own site/g;

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const soon = async () => {
  for (let i = 0; i < 40; i++) await new Promise((done) => setImmediate(done));
};
/** A wait that ends: a promise that never settles fails the test, it does not hang it. */
const within = (promise) => {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => (timer = setTimeout(() => reject(new Error("waited too long")), 2000)))]).finally(() => clearTimeout(timer));
};
const held = () => {
  let release;
  const reply = new Promise((done) => (release = done));
  return { reply, release: (value) => release(value) };
};

/** Where on the page a selector finds its first element, as far as these tests need it: an id or a class. */
const find = (html, selector) => {
  const id = /^#([\w-]+)$/.exec(selector)?.[1];
  const name = /^\.([\w-]+)$/.exec(selector)?.[1];
  const at = id ? html.indexOf(`id="${id}"`) : name ? html.search(new RegExp(`class="(?:[^"]*\\s)?${name}(?:\\s[^"]*)?"`)) : -1;
  return at < 0 ? -1 : html.lastIndexOf("<", at);
};

let visits = 0;
async function visit(t, { ask = ({ domain }) => UNITS[domain], owners = OWNERS, buildings = [] } = {}) {
  // A call that a failed test left open ends here, while the globals are still this page's: else its time limit
  // fires inside a later test and that old page draws into the new one.
  const open = [];
  t.after(async () => { for (const end of open) end(new Error("the test is over")); await soon(); });
  const element = () => ({ innerHTML: "", textContent: "", value: "", classList: { add() {}, remove() {}, toggle() {} }, focus() {}, querySelector: () => null });
  const elements = {}, listeners = {}, revealed = [];
  const get = (id) => (elements[id] ||= element());
  get("pages").querySelector = (selector) => {
    const html = get("pages").innerHTML, at = find(html, selector);
    return at < 0 ? null : { focus() {}, scrollIntoView: (options) => revealed.push({ from: html.slice(at), options }) };
  };
  const meta = { content: "" };
  const document = { body: { className: "" }, getElementById: get, querySelector: () => meta, addEventListener: (type, listener) => (listeners[type] = listener) };
  const navigator = { clipboard: { writeText: async () => {}, readText: async () => "" } };
  const fetch = async (url) => ({ ok: true, status: 200, json: async () => ({ features: /gebaeude/.test(url) ? buildings : /adressen/.test(url) ? [HOUSE] : [] }) });
  directory.lines = owners; // the list of this visit
  t.after(() => (directory.lines = null));
  for (const [name, value] of Object.entries({ document, navigator, fetch })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  const real = { ...partners };
  t.after(() => Object.assign(partners, real));
  partners.ask = async (request) => within(Promise.race([Promise.resolve(ask(request)), new Promise((_, reject) => open.push(reject))]));
  await import(`../js/ui/dom.js?weak6=${++visits}`);

  const page = {
    get,
    revealed,
    html: () => get("pages").innerHTML,
    shown: () => words(get("pages").innerHTML),
    async click(action, id) {
      listeners.click({ target: { closest: () => ({ dataset: { action, id } }) } });
      await soon();
    },
    async submit(text) {
      get("q").value = text;
      await listeners.submit({ preventDefault() {} });
      await soon();
    },
  };
  return page;
}

const css = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8");
const lanes = (html) => Object.fromEntries([...html.matchAll(/<section class="lane([^"]*)" data-flat="([^"]+)"([^>]*)>([\s\S]*?)<\/section>/g)]
  .map(([, classes, id, attrs, inside]) => [id, { classes: classes.split(" ").filter(Boolean), attrs, inside, text: words(inside) }]));
const ms = (lane, name) => Number(new RegExp(`--${name}:(-?\\d+)ms`).exec(lane.attrs)?.[1] ?? NaN);
const asksPets = async (t, more) => {
  const page = await visit(t, more);
  await page.click("list");
  await page.click("all", "pets");
  return page;
};
const CARD = { domain: "lindenhof.example", name: "Lindenhof Homes", refs: ["WS-101"], sentence: "Flat WS-101: Are pets allowed?" };
const gone = { knows: false, name: "Lindenhof Homes" };

// BH-026
waiting("a flat its company does not know is not listed to check, and Marzahn has the question to check at the viewing (BH-026)", LIMIT, async (t) => {
  const page = await asksPets(t);
  await page.click("all-send");
  assert.match(lanes(page.html()).karlshorst.text, /Not ours\./, "premise");
  noMessage(page.html());
  await page.click("open", "karlshorst");
  assert.doesNotMatch(page.shown(), /Check at the viewing[\s\S]*(pets|cat|dog)/i, "nothing to ask of a flat its company does not know");
  await page.click("open", "marzahn");
  atViewing(page.html(), /pets|cat|dog/i);
});

// BH-026
waiting("the button does not count a flat its company does not know and no card names (BH-026)", () => {
  const flats = [{ id: "a", name: "A", ref: "WS-101" }, { id: "b", name: "B", ref: "WS-102", company: gone }, { id: "c", name: "C", ref: "WS-103" }];
  const html = allView({ flats, all: { fact: "side", fixed: true, cards: [CARD], notes: [], sending: null, flight: null } });
  assert.match(html, />Ask all two<\/button>/);
  assert.match(words(html), /1 flat is asked at Lindenhof Homes\./);
  assert.doesNotMatch(words(html), /message to copy/i);
});

// BH-026
waiting("the bird of a flat no site answers for leaves and comes straight back, and its row offers no message (BH-026)", LIMIT, async (t) => {
  const reply = held();
  const page = await asksPets(t, { ask: ({ domain }) => reply.reply.then(() => UNITS[domain]) });
  await page.click("all-send");
  const row = lanes(page.html()).marzahn;
  assert.deepEqual(row.classes, ["flies", "lands"], "it leaves and returns, while the site has not answered");
  assert.equal(ms(row, "back") - ms(row, "out"), 1150, "it turns as it reaches the end");
  assert.ok(ms(row, "home") > ms(row, "back"));
  assert.doesNotMatch(row.text, /By message|message to copy|gets a message/i);
  reply.release();
  await soon();
});

// BH-026, BH-014
test("a flat left out, one with no flat number and one its company already does not know get no flight", () => {
  const flats = [{ id: "asked", name: "A", ref: "WS-101" }, { id: "left", name: "B", ref: "WS-103" }, { id: "bare", name: "C" }, { id: "unknown", name: "D", ref: "WS-102", company: gone }, { id: "told", name: "E", ref: "XY-1" }];
  const rows = lanes(allView({ flats, all: { fact: "pets", fixed: true, cards: [CARD], notes: [], declined: ["WS-103"], sending: [CARD.domain], flight: { at: Date.now(), to: { asked: CARD }, back: {} } } }));
  assert.deepEqual(rows.told.classes, ["flies", "lands"], "premise: a flat that gets a message flies");
  for (const id of ["left", "bare", "unknown"]) {
    assert.deepEqual(rows[id].classes.filter((name) => name !== "no"), [], id);
    assert.doesNotMatch(rows[id].attrs, /--out/, id);
  }
});

// BH-026, BH-013
waiting("a site that does not answer: its flats' birds come home with no message (BH-026)", LIMIT, async (t) => {
  const page = await asksPets(t, { ask: () => { throw new Error("down"); } });
  await page.click("all-send");
  const rows = lanes(page.html());
  for (const id of ["kreuzberg", "karlshorst"]) {
    assert.deepEqual(rows[id].classes, ["flies", "lands"], id);
    assert.match(rows[id].text, /No answer from a site\./);
    assert.doesNotMatch(rows[id].text, /By message|message to copy|gets a message/i);
  }
});

// BH-036
test("the two rents the sign compares are headline figures in ink, their sources and dates small", () => {
  const flat = { text: "Kaltmiete: 690 €\nWohnfläche: 72 m²", sample: true, city: { rent: { value: { nearby: 16.39 }, source: "miet-check.de, average for the postcode", date: "2026-12-22" } } };
  const html = signRow(flat)({ id: "r", check: "rent_low", kind: "hm", says: "The rent is far below.", source: "x", date: null });
  const big = [...html.matchAll(/<strong>([^<]*)<\/strong>/g)].map((m) => m[1]);
  assert.deepEqual(big, ["This flat: 9.58 € per m²", "Others nearby ask: 16.39 € per m²."]);
  assert.match(words(html), /\(690 € cold, 72 m²\)\. A demo: The sample listing, invented, date not known\..*miet-check\.de, average for the postcode, 22 Dec 2026\./);
  const rule = /\.fit strong\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.ok(+/font-size:([\d.]+)px/.exec(rule)?.[1] >= 17, rule);
  assert.match(rule, /color:var\(--ink\)/);
});

// No behavior in BEHAVIORS.md fits: that a flat number is not cut at its hyphen is a look of the taste board.
test("flat numbers in the consent card and the rows do not break across lines", LIMIT, async (t) => {
  const reply = held();
  const page = await asksPets(t, { ask: ({ domain }) => reply.reply.then(() => UNITS[domain]) });
  assert.match(page.html(), /<p class="sent out">Flats <span class="ref">WS-101,<\/span> <span class="ref">WS-102:<\/span> Are pets allowed\?<\/p>/);
  assert.doesNotMatch(lanes(page.html()).kreuzberg.inside, /WS-101/);
  await page.click("all-send");
  assert.match(lanes(page.html()).kreuzberg.inside, /<span class="ref">WS-101\.\.\.<\/span>/);
  assert.match(css, /\.ref\{white-space:nowrap\}/);
  reply.release();
  await soon();
});

// BH-014, BH-015
for (const [how, before] of [
  ["Do not send", async (page) => page.click("all-decline", "weber.example")],
  ["a changed card", async (page) => {
    await page.click("remove", "marzahn");
    await page.click("list");
    await page.click("all-send");
  }],
]) {
  test(`after ${how}, "Nothing was sent." is gone once the button sends`, LIMIT, async (t) => {
    const reply = held();
    const page = await asksPets(t, { owners: TWO, ask: ({ domain }) => reply.reply.then(() => UNITS[domain]) });
    await before(page);
    assert.match(page.shown(), /Nothing was sent\./, "premise");
    await page.click("all-send");
    assert.match(page.shown(), /Being asked/, "premise: it sends");
    assert.doesNotMatch(page.shown(), /Nothing was sent/);
    reply.release();
    await soon();
    assert.doesNotMatch(page.shown(), /Nothing was sent/);
  });
}

// BH-018
test("Undo of a press takes its flight and cards away with its answers", LIMIT, async (t) => {
  const page = await asksPets(t);
  await page.click("all-send");
  await page.click("undo");
  assert.doesNotMatch(page.shown(), /No answer from a site|from the company's own site|Not ours/);
  assert.doesNotMatch(page.html(), /class="lane|id="asked"/);
  await page.click("all", "pets");
  assert.match(page.html(), /data-action="all-send"/, "and it can be asked again");
});

// BH-018
test("Undo right after the next press: nothing is sent for the panel that is gone, and asking works again", LIMIT, async (t) => {
  let calls = 0;
  const page = await asksPets(t, { ask: ({ domain }) => (calls++, UNITS[domain]) });
  await page.click("all-send");
  await page.click("all", "side");
  await Promise.all([page.click("all-send"), page.click("undo")]);
  assert.equal(calls, 1);
  await page.click("all", "side");
  await page.click("all-send");
  assert.equal(calls, 2);
});
