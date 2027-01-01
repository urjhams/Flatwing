// The second judge's report (2026-12-26), task B: no broken form, no hidden message, no dead end.
// No browser and no network: the page is the real js/ui/dom.js on the stand-ins of remembered_page.mjs.
// The same on the real page in Chrome, at 390 by 844 and 1280 by 820: scripts/check_view.mjs and the report.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createState, found, open, openFit, openPanel, OFFLINE } from "../js/ui/store.js";
import { createSuggest } from "../js/ui/suggest.js";
import { fitView } from "../js/ui/views/fit.js";
import { flatView } from "../js/ui/views/flat.js";
import { allView } from "../js/ui/views/all.js";
import { DOCK_BOX, START_BOX } from "../js/ui/views/start.js";
import { KARL, LEIPZIGER, soon, until, visit, words } from "./remembered_page.mjs";
import { addText, seeing } from "./see_flat.mjs";
import { element } from "./owner_page.mjs";

const LIMIT = { timeout: 20_000 };
const CSS = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8");
const BLOCK = CSS.slice(CSS.indexOf("judge 2, task B"));

// ---- defect 4: the correction form of a one-line listing ----
const ONE_LINE = "2-Zimmer-Wohnung, Oranienstraße 25, 10999 Berlin. Wohnfläche 58 m², 3. OG, Kaltmiete 890 €, Nebenkosten 120 €, Heizkosten 80 €, Warmmiete 1.090 €. Kaution 2.670 €. Baujahr 1905. Schlafzimmer zum Hof. Frei ab 01.02.2027. Haustiere nach Absprache. Vermietung durch Guthmann Estate GmbH.";
const ENGLISH = "Bright flat to let in a quiet house near the park, with a balcony and a new kitchen, Leipziger Straße 47, 10117 Berlin, living space 64 m², 4th floor, cold rent 1.150 €, 3 rooms, no agency fee, move in at once.";
const SEMICOLONS = "Frankfurter Allee 172; 10365 Berlin; Zimmer: 2; Etage: 5. OG; Wohnfläche: 61,5 m²; Nettokaltmiete: 720 €; Nebenkosten: 150 €; Heizkosten: 90 €; Kaution: drei Monatsmieten; Baujahr: 1962";
const SHOWN = (html) => [...html.matchAll(/<label class="size"><span>([^<]*)<small class="hint">([\s\S]*?)<\/small><\/span>/g)]
  .map(([, label, small]) => [label, /In the listing: <span class="read">([^<]*)<\/span>/.exec(small)?.[1], words(small)]);

test("under each field of a one-line listing stands only the short piece the figure was read from", LIMIT, () => {
  for (const [listing, figures] of [
    [ONE_LINE, { "Cold rent in €": "Kaltmiete 890 €", "Size in m²": "58 m²", Rooms: "2-Zimmer", Floor: "3. OG" }],
    [ENGLISH, { "Cold rent in €": "cold rent 1.150 €", "Size in m²": "64 m²", Rooms: "3 rooms", Floor: "4th floor" }],
    [SEMICOLONS, { "Cold rent in €": "Nettokaltmiete: 720 €", "Size in m²": "61,5 m²", Rooms: "Zimmer: 2", Floor: "5. OG" }],
  ]) {
    const state = openFit(addText(createState(), listing));
    const rows = SHOWN(fitView(state));
    assert.equal(rows.length, 4, listing);
    for (const [label, piece, all] of rows) {
      assert.ok(piece, label + ": " + all);
      assert.ok(piece.length <= 80, label + " is " + piece.length + " long: " + piece);
      assert.ok(piece.includes(figures[label]), label + ": " + piece);
      assert.ok(piece.indexOf(figures[label]) <= 32, "the figure is near the start, so an ellipsis cuts after it: " + piece);
    }
  }
});

test("a short line of a listing stays whole, and a line with no figure says so", LIMIT, () => {
  const state = openFit(addText(createState(), "Schöne Wohnung\n10318 Berlin\nKaltmiete: 690 €\nWohnfläche: 72 m²"));
  const rows = Object.fromEntries(SHOWN(fitView(state)).map(([label, piece, all]) => [label, piece ?? all]));
  assert.equal(rows["Cold rent in €"], "Kaltmiete: 690 €");
  assert.equal(rows["Size in m²"], "Wohnfläche: 72 m²");
  assert.match(rows.Rooms, /No line of the listing gives this\./);
});

test("the quoted line is whole beside its field, and a field for a number holds six digits", LIMIT, () => {
  assert.match(BLOCK, /\.size \.read\{display:block;white-space:normal;overflow-wrap:anywhere\}/);
  const [, width] = /\.size input,\.pan \[data-plan-size\]\{flex:none;width:(\d+)px\}/.exec(BLOCK) ?? [];
  assert.ok(+width >= 96, "24 px of padding and six digits of 17 px");
});

// ---- defect 7: a message is never covered by the street names ----
const LIST = [{ name: "Oranienstraße", key: "oranienstrasse", districts: ["Kreuzberg"] }];
/** A field in a form, with what stands after the form. Each part: { is, top, bottom }. */
function stage(after) {
  const made = [];
  const element = () => {
    const one = { style: {}, attributes: {}, hidden: false, children: [], append(...n) { this.children.push(...n); }, setAttribute(k, v) { this.attributes[k] = v; }, removeAttribute() {} };
    made.push(one);
    return one;
  };
  const rect = (top, bottom) => () => ({ top, bottom, left: 20, width: 350, height: bottom - top });
  const parts = after.map(({ is, top, bottom }) => ({ tagName: is === "form" ? "FORM" : "DIV", matches: (wanted) => wanted.split(",").some((w) => w.trim() === is), getBoundingClientRect: rect(top, bottom) }));
  parts.forEach((part, i) => (part.nextElementSibling = parts[i + 1] ?? null));
  const form = { getBoundingClientRect: rect(330, 390), nextElementSibling: parts[0] ?? null };
  const field = { value: "Oranienstraße", isConnected: true, closest: () => form, setAttribute() {}, removeAttribute() {}, focus() {} };
  const doc = { createElement: element, body: element() };
  const suggest = createSuggest({ doc, load: async () => {}, win: { innerHeight: 844 } });
  return { suggest, field, box: () => made.find((m) => m.attributes.id === "streets") };
}

test("the street names open under the message about what was typed, never over it", LIMIT, async () => {
  const { loadStreets } = await import("../js/ui/suggest.js");
  await loadStreets(async () => JSON.parse(readFileSync(new URL("../data/baked/streets.json", import.meta.url), "utf8")));
  for (const [after, top, what] of [
    [[{ is: '[role="status"]', top: 402, bottom: 450 }], "458px", "no house number, not in Berlin, a portal link, nothing found, the city"],
    [[{ is: "#free-words", top: 394, bottom: 394 }, { is: '[role="status"]', top: 402, bottom: 450 }, { is: ".meant", top: 460, bottom: 520 }], "528px", "Did you mean, with its buttons"],
    [[{ is: '[role="status"]', top: 402, bottom: 440 }, { is: "p", top: 446, bottom: 470 }, { is: "form", top: 480, bottom: 600 }, { is: '[role="status"]', top: 610, bottom: 640 }], "448px", "the form that adds a flat: only the street field's own message"],
    [[{ is: "p", top: 402, bottom: 450 }], "398px", "no message: right under the field"],
    [[{ is: '[role="status"]', top: 0, bottom: 0 }], "398px", "a message that is not shown"],
  ]) {
    const { suggest, field, box } = stage(after);
    await suggest.focus(field);
    suggest.input(field);
    assert.equal(box().hidden, false, what);
    assert.equal(box().style.top, top, what);
  }
});

test("a message that comes while the list is open moves the list under it at the next redraw", LIMIT, async () => {
  const after = [{ is: '[role="status"]', top: 402, bottom: 402 }];
  const { suggest, field, box } = stage(after);
  await suggest.focus(field);
  suggest.input(field);
  assert.equal(box().style.top, "398px");
  field.closest().nextElementSibling.getBoundingClientRect = () => ({ top: 402, bottom: 470, height: 68 });
  suggest.redrawn();
  assert.equal(box().style.top, "478px");
});

// ---- the listing in a field of several lines ----
test("the question box is a field that can take several lines, on the start and under a flat", LIMIT, () => {
  for (const html of [START_BOX, DOCK_BOX]) assert.match(html, /<textarea id="q" name="q" rows="1" [^>]*enterkeyhint="go"[^>]*><\/textarea>/);
  assert.match(BLOCK, /\.bar\{height:auto;min-height:\d+px\}/);
  assert.match(BLOCK, /\.bar textarea\{[^}]*border:solid transparent;border-width:\d+px 0/, "what scrolls in a long text stays clear of the rim");
});

test("Enter sends the box, Shift and Enter makes a new line, and a word being composed is left alone", LIMIT, async (t) => {
  const page = await visit(t);
  let sent = 0, stopped = 0;
  const q = page.get("q");
  q.id = "q";
  q.form = { requestSubmit: () => sent++ };
  const press = async (more) => { await page.fire("keydown", q, { key: "Enter", preventDefault: () => stopped++, ...more }); };
  for (const [more, sends] of [[{}, 1], [{ shiftKey: true }, 1], [{ isComposing: true }, 1], [{}, 2], [{ key: "a" }, 2]]) {
    await press(more);
    assert.equal(sent, sends, JSON.stringify(more));
  }
  assert.equal(stopped, 2, "a sent Enter writes no line break");
});

test("the box grows with a long text or a line break, to five lines at most, and shrinks again", LIMIT, async (t) => {
  const page = await visit(t);
  const q = page.get("q");
  q.id = "q";
  q.tagName = "TEXTAREA";
  Object.defineProperty(q, "scrollHeight", { get: () => (q.style.height ? NaN : 36 + 24 * Math.max(1, q.value.split("\n").length, Math.ceil(q.value.length / 30))), configurable: true });
  Object.defineProperty(q, "clientHeight", { get: () => 60, configurable: true });
  for (const [text, height] of [["Karl-Marx-Allee 90", ""], [ONE_LINE, "156px"], ["Kaltmiete: 700 €\nZimmer: 2", "84px"], ["a\nb\nc", "108px"], ["", ""]]) {
    q.value = text;
    await page.fire("input", q);
    assert.equal(q.style.height, height, text.slice(0, 40));
  }
});

// ---- the judge's step 4: a card with "no figure" names the next step ----
const house = (street, number) => ({ id: "a1", label: street + " " + number + ", 10999 Kreuzberg", at: [392000, 5818000], lonLat: [13.4, 52.5], district: "Kreuzberg", borough: "Friedrichshain-Kreuzberg", area: "1" });
function added(text) {
  const state = addText(createState(), text);
  const flat = state.flats.find((f) => f.id === "added-1");
  return flat.query ? found(state, "added-1", [house("Oranienstraße", 25)]) : state;
}
const panelOf = (state, id) => element(flatView(openPanel(open(state, "added-1"), id)), /<div class="pan"/); // it stands among the tiles (BH-084)

test("the Monthly cost card of a flat added by address has one button that asks for this flat's listing", LIMIT, () => {
  for (const address of ["Oranienstraße 25", "Karl-Marx-Allee 90", "Leipziger Straße 47, 10117"]) {
    const card = panelOf(added(address), "money");
    assert.match(card, /No figure: it needs a warm rent/, address);
    assert.deepEqual([...card.matchAll(/<button class="big a" data-action="([\w-]+)"[^>]*>([^<]*)</g)].map((m) => [m[1], m[2]]), [["add-listing", "Add the listing text"]], address);
  }
});

test("a listing without the figures for a month leads to the place where they are corrected", LIMIT, () => {
  for (const listing of ["Oranienstraße 25, 10999 Berlin\nZimmer: 2\nEtage: 3. OG", "Oranienstraße 25\nKaltmiete: 700 €\nZimmer: 2", "Oranienstraße 25\nWohnfläche: 58 m²\nZimmer: 2\nBalkon"]) {
    const card = panelOf(added(listing), "money");
    assert.match(card, /data-action="offer" data-id="genuine">Correct the listing's figures</, listing);
    assert.doesNotMatch(card, /add-listing/, listing);
  }
  const full = panelOf(added("Oranienstraße 25\nWarmmiete: 900 €\nZimmer: 2"), "money");
  assert.doesNotMatch(full, /class="big/, "with a figure there is nothing to do");
});

test("a listing without an address says so on each city card and offers to add it again with one", LIMIT, () => {
  const state = added("Schöne Wohnung\nKaltmiete: 700 €\nWohnfläche: 58 m²\nZimmer: 2");
  for (const id of ["night", "sun", "work", "food", "kids", "safety", "green"]) {
    const card = panelOf(state, id);
    assert.match(card, /This flat has no address, so the city cannot be asked\./, id);
    assert.match(card, /data-action="add-flat">Add it again with its address</, id);
  }
  assert.doesNotMatch(panelOf(added("Oranienstraße 25"), "night"), /add-flat/, "a flat with its house has no such button");
});

test("the button on that card opens the box for this flat, and the pasted listing fills this flat", LIMIT, async (t) => {
  const page = await visit(t);
  const flat = await page.add(KARL);
  await page.press("panel", "money");
  assert.match(page.html(), /data-action="add-listing"/);
  await page.press("add-listing");
  assert.equal(page.get("q").placeholder, "Paste the listing text of this flat");
  await page.type("Kaltmiete: 900 €\nWohnfläche: 60 m²\nZimmer: 2");
  assert.equal(page.own().length, 1);
  assert.equal(page.own()[0].id, flat.id);
  assert.match(page.own()[0].text, /Kaltmiete: 900/);
});

// ---- the two buttons of one choice ----
const asked = (cards, sending = null) => ({ ...createState(), at: "list", all: { id: 1, fact: "pets", fixed: true, cards, notes: [], sending, flight: null, declined: [], shut: false } });
const LINDENHOF = { domain: "lindenhof.example", name: "Lindenhof Homes", sentence: "Flats WS-101, WS-102: Are pets allowed?", refs: ["WS-101", "WS-102"] };
const WEBER = { domain: "weber.example", name: "Weber", sentence: "Flats WS-103: Are pets allowed?", refs: ["WS-103"] };

test("with one card, Do not send stands right beside the button that sends", LIMIT, () => {
  for (const card of [LINDENHOF, WEBER, { ...LINDENHOF, refs: ["WS-101"] }]) {
    const html = allView(asked([card]));
    assert.match(html, /data-action="all-send">Ask (?:one flat|all \w+)<\/button>\s*<button class="big q" data-action="all-decline" data-id="[\w.]+">Do not send<\/button>/, card.name);
    assert.equal(html.match(/all-decline/g).length, 1, card.name);
  }
});

test("with two companies each card keeps its own Do not send, and a sent card has none", LIMIT, () => {
  assert.equal(allView(asked([LINDENHOF, WEBER])).match(/<button class="pill" data-action="all-decline"/g).length, 2);
  assert.doesNotMatch(allView(asked([LINDENHOF], [LINDENHOF.domain])), /all-decline|all-send/);
});

test("after the one Do not send under the list, the panel is shown from its top, where it says that nothing was sent", LIMIT, async (t) => {
  const page = await visit(t);
  await page.press("list");
  await page.press("all", "pets");
  assert.match(page.html(), /data-action="all-send"/);
  const shown = [];
  page.get("pages").querySelector = (selector) => (selector === "#asked" ? { scrollIntoView: (how) => shown.push(how) } : null);
  await page.press("all-decline", "lindenhof.example");
  assert.match(page.shown(), /Nothing was sent\./);
  assert.deepEqual(shown.at(-1), { block: "start" });
});

// ---- a heading that only takes the keyboard for a screen reader shows no box ----
test("a heading with tabindex -1 has no focus box, and real controls keep theirs", LIMIT, () => {
  assert.match(BLOCK, /\[tabindex="-1"\]\[tabindex\]:is\(header,div,p,h1,h2,h3,h4,b\)\{outline:none\}/);
  assert.match(CSS, /:focus-visible\{outline:3px solid var\(--link\)/);
  assert.doesNotMatch(BLOCK, /(?:^|[\s,}])(?:button|summary|a)(?:[.:#\[][^\s{,]*)?\{[^}]*outline:(?:none|0)/);
});

// ---- the city error: once, where it belongs ----
const times = (page) => (words(page.html() + " " + page.start()).split("reach the city's register").length - 1) + (page.pill().includes("reach the city") && page.lit() ? 1 : 0);
/** The pill is on the screen only while it has the class "on". */
function lit(page) {
  const on = new Set(), isle = page.get("isle");
  isle.classList = { add: (c) => on.add(c), remove: (c) => on.delete(c), toggle() {}, contains: (c) => on.has(c) };
  page.lit = () => on.has("on");
  return page;
}

// BH-016
test("a new address that cannot be looked up is said once, with its name, on a flat and on All flats", LIMIT, async (t) => {
  for (const [from, address] of [["flat", LEIPZIGER], ["flat", "Oranienstraße 25"], ["list", "Frankfurter Allee 172"]]) {
    const city = { down: () => false };
    const page = lit(await visit(t, undefined, { city }));
    await page.add(KARL);
    if (from === "list") await page.press("list");
    city.down = (url) => url.includes("adressen_berlin");
    await page.type(address);
    await until(() => page.own().length === 1 && times(page) > 0, "the refusal of " + address);
    await soon();
    assert.equal(times(page), 1, from + " " + address + ": " + page.pill() + " | " + page.shown());
    assert.ok(page.pill().startsWith(address + ": "), "it names its own address, not the open flat: " + page.pill());
  }
});

// BH-016
test("on the start screen it is said once, by the box", LIMIT, async (t) => {
  const page = lit(await visit(t, undefined, { city: { down: (url) => url.includes("adressen_berlin") } }));
  await page.type(KARL);
  await until(() => times(page) > 0, "the refusal");
  await soon();
  assert.equal(times(page), 1);
  assert.ok(words(page.start()).includes(OFFLINE));
});

// BH-016
test("a listing whose house cannot be looked up says it once, under its own flat", LIMIT, async (t) => {
  const page = lit(await visit(t, undefined, { city: { down: (url) => url.includes("adressen_berlin") } }));
  await seeing(() => page.type("Oranienstraße 25, 10999 Berlin\nKaltmiete: 700 €\nWohnfläche: 58 m²\nZimmer: 2"));
  await until(() => page.own()[0]?.offline, "the flat is marked");
  await soon();
  assert.equal(times(page), 1, page.pill() + " | " + page.shown());
});
