// What a first-time visitor and the builder stumbled on in the page's controls: the black pill, the arrow, All flats,
// the flat tabs, the code from the chat, the start cards, the moon and the favicon.
//
// The document, the city and the partner are stand-ins: no browser and no network.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { partners } from "../js/ui/partners.js";
import * as store from "../js/ui/store.js";
import { allView } from "../js/ui/views/all.js";
import { originOf } from "./peer_stand_in.mjs";
import { takeAllPlans } from "./plans_taken.mjs";

const answers = originOf("answers");

takeAllPlans(); // these tests are about flats whose bedroom question is open

const LIMIT = { timeout: 5000 };
const css = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8");
const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const OWNERS = JSON.parse(readFileSync(new URL("../data/directory.json", import.meta.url), "utf8"));
const HOUSE = { geometry: { type: "Point", coordinates: [389000, 5820000] }, properties: { adressid: "a1", str_name: "Turmstraße", hnr: 21, plz: "10559", ort_name: "Mitte", plr_nr: "01100101" } };
const UNITS = [{ ref: "WS-101", known: true, pets: "yes", as_of: "2026-12-22" }, { ref: "WS-102", known: false }];

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/\s+/g, " ").trim();
const buttons = (html) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map(([, attrs, inside]) => ({
  attrs, text: words(inside), data: Object.fromEntries([...attrs.matchAll(/data-([a-z]+)="([^"]*)"/g)].map(([, k, v]) => [k, v])),
}));
const lanes = (html) => Object.fromEntries([...html.matchAll(/<section class="lane[^"]*" data-flat="([^"]+)"[^>]*>([\s\S]*?)<\/section>/g)].map((m) => [m[1], words(m[2])]));
const soon = async () => {
  for (let i = 0; i < 20; i++) await new Promise((done) => setImmediate(done));
};

let visits = 0;
/** Open the page. With `hold`, the city answers the address at once and everything else when release() is called. */
async function visit(t, { width = 390, hold = false, ask = () => [] } = {}) {
  const element = () => {
    const on = new Set();
    return { innerHTML: "", textContent: "", value: "", on, classList: { add: (c) => on.add(c), remove: (c) => on.delete(c), toggle() {} }, focus() {}, append() {}, setAttribute() {}, querySelector: () => null };
  };
  const elements = {};
  const get = (id) => (elements[id] ||= element());
  const views = ["flat", "house", "city"].map((id) => ({ dataset: { id }, hidden: false, pressed: "false", setAttribute(name, value) { if (name === "aria-pressed") this.pressed = value; }, focus() {} }));
  const listeners = {};
  const meta = { content: "" };
  const document = {
    body: { className: "" }, activeElement: null, getElementById: get, querySelector: () => meta,
    querySelectorAll: (selector) => (selector === "#views button" ? views : []), addEventListener: (type, listener) => (listeners[type] = listener),
  };
  let release;
  const held = new Promise((done) => (release = done));
  const asked = [], sent = [];
  const fetch = async (url) => {
    const address = String(url);
    asked.push(address);
    if (address.endsWith("directory.json")) return { ok: true, status: 200, json: async () => OWNERS };
    if (hold && !address.includes("adressen_berlin")) await held;
    return { ok: true, status: 200, json: async () => ({ features: address.includes("adressen_berlin") ? [HOUSE] : [] }) };
  };
  for (const [name, value] of Object.entries({ document, fetch, navigator: { clipboard: { readText: async () => "" } }, innerWidth: width })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  const real = partners.ask;
  partners.ask = async (request) => (sent.push(request), ask(request));
  t.after(() => (partners.ask = real));
  await import(`../js/ui/dom.js?visit=controls-${++visits}`);

  const page = {
    asked, sent, release, get, views,
    html: () => get("pages").innerHTML,
    shown: () => words(get("pages").innerHTML),
    async click(action, id) {
      listeners.click({ target: { closest: () => ({ dataset: { action, id } }) } });
      await soon();
    },
    async submit(text) {
      get("q").value = text;
      await listeners.submit({ preventDefault() {}, target: { id: "ask-bar" } });
      await soon();
    },
    /** The visible views whose marker is drawn. */
    marked: () => views.filter((v) => !v.hidden && v.pressed === "true").map((v) => v.dataset.id),
    shownViews: () => views.filter((v) => !v.hidden).map((v) => v.dataset.id),
  };
  return page;
}

/* The view switch and the black pill */

test("the black pill goes when there is nothing left to say: no empty shape over the view switch", LIMIT, async (t) => {
  const page = await visit(t, { hold: true });
  await page.submit("Turmstraße 21, 10559 Berlin");
  page.get("adno").value = "x";
  await page.click("adno");
  const isle = page.get("isle");
  assert.ok(isle.on.has("on") && isle.textContent, "premise: the pill says something");
  page.release(); // the city's figures arrive and redraw the page
  await soon();
  assert.equal(isle.textContent, "", "premise: nothing left to say");
  assert.ok(!isle.on.has("on"), "so the pill is not shown");
});

test("the view switch has one marker, under the chosen view, with two views and with three, on a phone and a desktop", LIMIT, async (t) => {
  assert.match(css, /\.seg\[hidden\],\.seg button\[hidden\]\{display:none\}/);
  for (const width of [390, 1180]) {
    const page = await visit(t, { width });
    await page.click("open", "kreuzberg");
    assert.deepEqual([page.shownViews(), page.marked()], [["flat", "house", "city"], ["house"]], `${width}, a sample`);
    await page.click("look", "city");
    assert.deepEqual(page.marked(), ["city"]);
    await page.click("list");
    await page.submit("Turmstraße 21, 10559 Berlin");
    assert.deepEqual([page.shownViews(), page.marked()], [["house", "city"], ["house"]], `${width}, an added address`);
  }
});

/* The arrow */

// BH-009, BH-014
test("on one flat the arrow on the empty box asks the example question for it, and nothing is sent yet", LIMIT, async (t) => {
  const page = await visit(t);
  await page.click("open", "kreuzberg");
  await page.submit("");
  assert.match(page.shown(), /Pets allowed\?.*Ask Lindenhof Homes\?/);
  assert.ok(buttons(page.html()).some((b) => b.text === "Do not send"));
  assert.equal(page.sent.length, 0);
  assert.ok(!page.asked.some((url) => url.includes("relay")), "no model call");
});

/* All flats */

// BH-026
test("the All flats panel opens with the asked question as its title, and closes", LIMIT, async (t) => {
  const page = await visit(t);
  await page.click("list");
  await page.submit("");
  assert.match(page.html(), /id="asked"><header>[\s\S]*?<b>Are pets allowed\?<\/b><button class="x" data-action="all-shut" aria-label="Close">/);
  await page.click("all-shut");
  assert.doesNotMatch(page.html(), /id="asked"/);
  await page.click("all", "side");
  assert.match(page.html(), /<b>Does the bedroom face the street or the yard\?<\/b>/, "the next question opens it again");
});

// BH-026
test("before the press a row is its name and its door, and a flat with no site says it gets a message", LIMIT, async (t) => {
  const page = await visit(t);
  await page.click("list");
  await page.submit("");
  const rows = lanes(page.html());
  assert.equal(rows.kreuzberg, "Kreuzberg Lindenhof Homes has an agent");
  assert.equal(rows.karlshorst, "Karlshorst Lindenhof Homes has an agent");
  assert.equal(rows.marzahn, "Marzahn By message you send it It gets a message to copy.");
  assert.doesNotMatch(page.shown(), /No answer from a site/);
});

// BH-026
test("after the press the panel does not say again in a note what a row says", LIMIT, async (t) => {
  const page = await visit(t, { ask: () => UNITS });
  await page.click("list");
  await page.submit("");
  await page.click("all-send");
  assert.match(lanes(page.html()).karlshorst, /Not ours\. Lindenhof Homes does not know this flat\./, "premise");
  assert.doesNotMatch(page.shown(), /does not know flat WS-102/);
});

// BH-022
test("on a phone the sheet is full height while the All flats panel is open, so the consent and its button are on the first screen", () => {
  assert.match(css, /@media\(max-width:859px\)\{body\.work #sheet:has\(#asked\)\{height:calc\(100dvh - env\(safe-area-inset-top,0px\) - 66px\)\}\}/);
  const flats = [{ id: "a", name: "A", ref: "WS-101" }];
  assert.doesNotMatch(allView({ flats, all: { fact: "pets", fixed: true, cards: [], notes: [], shut: true } }), /id="asked"/, "closed, it gives the height back");
});

// BH-022
test("the All flats control stays in view when a later flat is chosen, and has a name a person can read", LIMIT, async (t) => {
  const page = await visit(t);
  await page.click("open", "marzahn");
  const all = buttons(page.html()).find((b) => b.data.action === "list" && b.attrs.includes('class="all"'));
  assert.match(css, /\.tabs \.all::after\{content:"All"\}/, "the word beside the sign");
  assert.match(all.attrs, /aria-label="All flats"/);
  assert.match(css, /\.tabs \.all\{[^}]*position:sticky;left:0;/);
  assert.match(css, /\.tabs button\{scroll-margin-left:/, "an opened tab is not brought in under it");
});

/* The code from the chat */

// BH-029
test("where a code from the chat is asked for, one line says how an owner without a website makes an answer card", LIMIT, async (t) => {
  const page = await visit(t);
  await page.click("open", "marzahn");
  await page.click("ask", "side");
  assert.match(page.shown(), /A code from the chat\?/, "premise");
  assert.match(page.shown(), /An owner without a website can make an answer card/);
  assert.ok(page.html().includes(`<a href="${answers}" target="_blank" rel="noopener">make an answer card</a>`));
  assert.doesNotMatch(/<p class="sent out">([\s\S]*?)<\/p>/.exec(page.html())[1], /http|answer card/, "the message to the owner is not changed");
});

/* The start cards */

// BH-001
test("the start cards say that their rent is the cold rent", LIMIT, async (t) => {
  const page = await visit(t);
  const land = words(page.get("land").innerHTML);
  for (const said of ["Kreuzberg 1,080 € cold", "Karlshorst 690 € cold", "Marzahn 450 € cold"]) assert.ok(land.includes(said), land);
});

/* The moon (DS-02) */

// BH-005
test("night at a flat with two night figures opens its night panel, with a bar for each wall", LIMIT, async (t) => {
  const page = await visit(t);
  await page.click("open", "kreuzberg");
  assert.doesNotMatch(page.html(), /data-action="listen"/, "premise");
  await page.click("sky");
  assert.equal(buttons(page.html()).filter((b) => b.data.action === "listen").length, 2);
  await page.click("shut");
  await page.click("sky"); // back to day
  assert.doesNotMatch(page.html(), /data-action="listen"/, "day opens nothing");
});

test("night at a flat without two night figures opens nothing", LIMIT, async (t) => {
  const page = await visit(t, { hold: true });
  await page.submit("Turmstraße 21, 10559 Berlin");
  await page.click("sky");
  assert.doesNotMatch(page.html(), /class="pan"/);
});

test("the moon on All flats before any flight turns the start night to day, so the next moon press at a flat is night", LIMIT, async (t) => {
  const page = await visit(t);
  await page.click("list");
  await page.click("sky"); // the start page's night goes
  await page.click("open", "kreuzberg");
  await page.click("sky");
  assert.match(page.html(), /data-action="listen"/);
});

/* The favicon */

// No behavior in BEHAVIORS.md fits: the mark in the browser's tab is part of the look (D-001).
test("the page has its own mark as its favicon, from its own folder", () => {
  assert.match(index, /<link rel="icon" href="favicon\.svg" type="image\/svg\+xml">/);
  const file = new URL("../favicon.svg", import.meta.url);
  assert.ok(existsSync(file));
  const svg = readFileSync(file, "utf8");
  for (const path of index.match(/ d="M(?:3 13|37 13|20 23)[^"]*"/g)) assert.ok(svg.includes(path), path);
  assert.match(readFileSync(new URL("../_headers", import.meta.url), "utf8"), /img-src 'self'/);
});

/* The leftovers of pull request 8 */

const held = (value) => ({ pets: { value, source: "site", by: "Lindenhof Homes", date: "2026-12-24" } });
const card = (got, cats) => {
  const state = store.createState();
  const flats = state.flats.map((f) => (f.id === "kreuzberg" ? { ...f, got } : f));
  return store.cardSaid({ ...state, flats }, "kreuzberg", { known: true, answers: { cats }, as_of: "2026-12-24" }, "2026-12-24").said;
};

// BH-012
test("a card's cats answer that agrees with the company's own words is not called outranked", () => {
  assert.equal(card(held("One cat is fine."), "yes"), null);
  assert.equal(card(held("No pets."), "no"), null);
  assert.match(card(held("No pets."), "yes"), /^The card says: cats allowed\..*No pets\..*that stands\.$/);
  assert.match(card(held("Keine Haustiere."), "yes"), /that stands/);
  assert.match(card(held("only one cat"), "no"), /that stands/);
});

// BH-018
test("Undo of an older press leaves a newer All flats panel and its cards", () => {
  const said = [{ flat: "kreuzberg", value: "One cat is fine.", source: "site", by: "Lindenhof Homes", date: "2026-12-24" }];
  const listed = store.open(store.createState(), "list");
  const first = store.partnerSaid(store.onAll(listed, { id: 1, cards: [] }), "pets", said, [], 1);
  const newer = store.onAll(first, { id: 2, fact: "side", cards: [{ domain: "lindenhof.example" }] });
  const back = store.undo(newer);
  assert.equal(back.flats.find((f) => f.id === "kreuzberg").got?.pets, undefined, "the answer is taken back");
  assert.deepEqual([back.all?.id, back.all?.cards.length], [2, 1]);
  assert.equal(store.undo(first).all, null, "its own panel goes");
});
