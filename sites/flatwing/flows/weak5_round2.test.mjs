// Fix round 2 on the weak points: what the five lenses found on pull request 8 at its second head. The document,
// the list of owners, the register and the partners are stand-ins: no browser and no network.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { directory } from "../js/directory.js";
import { partners } from "../js/ui/partners.js";
import { allView } from "../js/ui/views/all.js";
import { test as waiting } from "../../../scripts/waiting.mjs";

const LIMIT = { timeout: 20_000 };
const OWNERS = JSON.parse(readFileSync(new URL("../data/owners.json", import.meta.url), "utf8"));
// A second company for the test only: the Marzahn sample names Frau Weber.
const TWO = [...OWNERS, { name: "Frau Weber", domain: "weber.example", source: "demo company", date: "2026-12-23", agent: true, demo: true }];
const HOUSE = { geometry: { type: "Point", coordinates: [389000, 5820000] }, properties: { adressid: "a1", str_name: "Turmstraße", hnr: 21, plz: "10559", ort_name: "Mitte", plr_nr: "01100101" } };
const UNITS = { "lindenhof.example": [{ ref: "WS-101", known: true, pets: "yes", as_of: "2026-12-22" }, { ref: "WS-102", known: true, pets: "yes", as_of: "2026-12-22" }], "weber.example": [{ ref: "WS-103", known: true, pets: "no", as_of: "2026-12-22" }] };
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
  partners.ask = async (request) => within(Promise.resolve(ask(request)));
  await import(`../js/ui/dom.js?weak5=${++visits}`);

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

// BH-026
for (const [how, ask] of [["the arrow on the empty box", (page) => page.submit("")], ["a question typed into the bottom box", (page) => page.submit("Can I bring my cat?")]]) {
  test(`${how} on All flats brings the question's result into view, not the card above it`, LIMIT, async (t) => {
    const page = await visit(t);
    await page.click("list");
    await ask(page);
    assert.ok(page.shown().includes("Go and see it"), "premise: the card above the result is on the screen");
    const { from, options } = page.revealed.at(-1);
    assert.deepEqual(options, { block: "start" });
    assert.match(from, /^<div class="pan" id="asked">/);
    assert.ok(from.includes("Go and see it"), "D-013: the answers stand above that card");
    assert.match(words(from), /Flats WS-101, WS-102: Are pets allowed\?/);
    assert.match(from, /class="all3"/);
    assert.match(from, /data-action="all-send"/);
  });
}

const sendsPets = async (t, more) => {
  const page = await visit(t, { owners: TWO, ...more });
  await page.click("list");
  await page.click("all", "pets");
  await page.click("all-send");
  return page;
};

// BH-026
test("one company has answered and the other is pending: its status, no Do not send, no Ask button, and the first answers stay", LIMIT, async (t) => {
  const weber = held();
  const page = await sendsPets(t, { ask: ({ domain }) => (domain === "weber.example" ? weber.reply : UNITS[domain]) });
  assert.equal(page.shown().match(SITE)?.length, 2, page.shown());
  assert.match(page.html(), /<p class="asking" role="status">Asking Frau Weber \(demo company\) about WS-103, after your yes<\/p>/);
  assert.match(page.shown(), /Being asked with flat number WS-103\.\.\./);
  assert.doesNotMatch(page.html(), /Asking Lindenhof Homes/);
  assert.doesNotMatch(page.html(), /data-action="all-decline"/, "its request has left");
  assert.doesNotMatch(page.html(), /data-action="all-send"/);
  weber.release(UNITS["weber.example"]);
  await soon();
  assert.equal(page.shown().match(SITE)?.length, 3, page.shown());
  assert.doesNotMatch(page.shown(), /Asking |Being asked/);
});

// BH-026, BH-013
test("both companies fail, one after the other: both notes show", LIMIT, async (t) => {
  const weber = held();
  const page = await sendsPets(t, {
    ask: ({ domain }) => {
      if (domain !== "weber.example") throw new Error("down");
      return weber.reply.then(() => { throw new Error("down"); });
    },
  });
  assert.match(page.shown(), /Lindenhof Homes did not answer\. Nothing changed\./);
  weber.release();
  await soon();
  assert.match(page.shown(), /Lindenhof Homes did not answer\. Nothing changed\./);
  assert.match(page.shown(), /Frau Weber did not answer\. Nothing changed\./);
});

// BH-026, BH-014
waiting("a flat left out or with no flat number keeps a still row with no message, one with no site flies and returns (BH-026)", () => {
  const card = { domain: "lindenhof.example", name: "Lindenhof Homes", refs: ["WS-101"], sentence: "Flat WS-101: Are pets allowed?" };
  const flats = [{ id: "asked", name: "A", ref: "WS-101" }, { id: "left", name: "B", ref: "WS-103" }, { id: "bare", name: "C" }, { id: "other", name: "D", ref: "XY-1" }];
  const html = allView({ flats, all: { fact: "pets", fixed: true, cards: [card], notes: [], declined: ["WS-103"], sending: [card.domain], flight: { at: Date.now(), to: { asked: card }, back: {} } } });
  const rows = Object.fromEntries([...html.matchAll(/<section class="lane([^"]*)" data-flat="([^"]+)"([^>]*)>([\s\S]*?)<\/section>/g)].map(([, classes, id, attrs, inside]) => [id, { classes, attrs, text: words(inside) }]));
  assert.match(rows.asked.classes, /flies/);
  for (const id of ["left", "bare"]) {
    assert.equal(rows[id].classes, "", `${id}: no flight`);
    assert.doesNotMatch(rows[id].attrs, /--out/);
  }
  assert.equal(rows.other.classes.trim(), "flies lands", "its bird has a way back");
  for (const id of ["left", "bare", "other"]) assert.doesNotMatch(rows[id].text, /By message|message to copy|gets a message/i);
});

const map = async (t, geometry) => {
  const page = await visit(t, { buildings: [{ geometry, properties: { aog: 5 } }] });
  await page.submit("Turmstr. 21, 10559 Berlin");
  return page.get("sky").innerHTML;
};
const RING = [[388992, 5819995], [389008, 5819995], [389008, 5820005], [388992, 5820005], [388992, 5819995]];

// BH-024
test("the flat map's caption and source stand under the map as text of at least 14 px, not over the drawing", LIMIT, async (t) => {
  const html = await map(t, { type: "Polygon", coordinates: [RING] });
  assert.doesNotMatch(html, /<text\b/);
  const [, under] = /<\/svg>\s*<figcaption>([\s\S]*)<\/figcaption>/.exec(html) ?? [];
  assert.match(words(under ?? ""), /^Turmstraße 21 Only this house is in the data: no neighbours, no streets\. Berlin city register of buildings \(ALKIS\), read \d{1,2} \w{3,4} 20\d\d$/);
  const css = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8");
  const sizes = [...css.matchAll(/#sky figcaption[^{]*\{[^}]*\}/g)].flatMap(([rule]) => [...rule.matchAll(/font-size:([\d.]+)px/g)].map((m) => +m[1]));
  assert.ok(sizes.length && sizes.every((size) => size >= 14), `${sizes}`);
  // The map gives the caption its room: on a phone both stand above the sheet, on a wide screen beside the panel.
  assert.match(css, /#sky figure\{display:flex;flex-direction:column;[^}]*height:46dvh;padding-top:64px\}/);
  assert.match(css, /#sky figure svg\{[^}]*flex:1;min-height:0/);
  // Order of 27 December, part 7: by shape, not by width (where it stands is measured in sheet_stops_cases_test.mjs).
  assert.match(css, /#sky figure\{[^}]*position:absolute/);
  assert.doesNotMatch(css, /@media\(min-width:860px\)\{#sky figure\{/);
});

// BH-024
test("a building outline that is one polygon is drawn on the flat map", LIMIT, async (t) => {
  assert.match(await map(t, { type: "Polygon", coordinates: [RING] }), /<polygon class="own"[^>]* points="-8,5 8,5 8,-5 -8,-5/);
});

// BH-026
test("a question whose 200th character is the first half of an emoji is cut without leaving half a character", LIMIT, async (t) => {
  const page = await visit(t);
  const start = "Can I bring my cat? " + "x".repeat(179); // one offered question, so it stays in code
  assert.equal(start.length, 199);
  await page.submit(`${start}🐈 and my dog.`);
  assert.ok(page.shown().includes(`so it was shortened to: “${start}”`), page.shown());
  assert.doesNotMatch(page.html(), /\p{Cs}/u);
});
