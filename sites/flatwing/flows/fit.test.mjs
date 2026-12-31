// Slice PG-05: "Really on offer?" (reference 17_does_it_fit), the result of checkListing (js/fit.js) as a panel.
//
//   fitView(state)   js/ui/views/fit.js, the panel (class "pan") for the listing of the flat in state.at
//   Rows and classes as in the prototype: a sign is a row in the element with the class "fit", "no" (red) for
//   a hard sign and "hm" (amber) for a soft one; the warning not to pay has the class "stop".
//   A question of checkListing has the buttons "Yes" and "No", a hard sign the button "That is not what it
//   says"; the data-id of each is the id of the question or sign.
//   A field read from the listing is <input data-field="rent|size|rooms|floor" value="...">, next to the line
//   it came from. dom.js takes its "change" event.
//   store.js: dismiss(state, flatId, id), confirm(state, flatId, id), correct(state, flatId, field, value)
//   flat.city.house  { value: { floors }, source, date } and flat.city.rent { value: { nearby, index }, source, date },
//                    contract "City figure". Every figure in these stand-ins is a sample made up for this test.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as store from "../js/ui/store.js";
import { fitView } from "../js/ui/views/fit.js";
import { flatView } from "../js/ui/views/flat.js";
import { checkListing } from "../js/fit.js";
import { monthly } from "../js/flats.js";
import { addText, seeing } from "./see_flat.mjs";

const EM_DASH = String.fromCharCode(8212);
const HARD = "Don't pay and don't send your ID";
const SOFT = "Cheap can be real. See it first.";
const NONE = "Nothing contradicts the city. That is a good sign, not a promise.";
const NOT_YET = "Not compared with the city yet.";

const PAY = "Bitte überweisen Sie vor der Besichtigung eine Kaution von 500 €, dann ist der Termin für Sie reserviert.";
const MAYBE = "The deposit is paid first, the viewing is after that.";
const listing = ({ rent = 690, floor = 5, more = "" } = {}) => ["3 Zimmer in Karlshorst", "10318 Berlin, Karlshorst", "Kaltmiete: " + rent + " €", "Wohnfläche: 72 m²", "Zimmer: 3", "Etage: " + floor + ". OG", "Fernwärme", more].join("\n");
const PAGE = readFileSync(new URL("../tests/fixtures/pages/a_howoge.txt", import.meta.url), "utf8");

const decode = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const words = (html) => decode(html.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
const attr = (attrs, name) => attrs.match(new RegExp("(?:^|\\s)" + name + '="([^"]*)"'))?.[1];
const controls = (html) => [...html.matchAll(/<(button|summary|a)\b([^>]*)>([\s\S]*?)<\/\1>/g)].map(([, , attrs, inside]) => ({ attrs, name: (attr(attrs, "aria-label") || "") + " " + words(inside), text: words(inside) }));
const named = (html, text) => controls(html).filter((c) => c.text === text);
const classed = (html, name) => new RegExp('class="(?:[^"]*\\s)?' + name + '(?:\\s[^"]*)?"').test(html);
const inputs = (html) => Object.fromEntries([...html.matchAll(/<input\b[^>]*>/g)].filter((m) => attr(m[0], "data-field")).map((m) => [attr(m[0], "data-field"), { value: attr(m[0], "value"), at: m.index }]));

const fig = (value, source, date) => ({ value, source, date });
const CITY = ({ floors = 3, nearby = 16.39, index = [6.37, 11.93] } = {}) => ({
  house: fig({ floors }, "Sample building register", "2026-12-22"),
  rent: fig({ nearby, index }, "Sample rents nearby", "2026-11-30"),
});

/** A pasted listing, open, with what the city said about its house (nothing when city is null). */
function pasted(text, city = CITY()) {
  const state = addText(store.createState(), text);
  assert.equal(state.at, "added-1", "premise: the listing is added and open");
  return city ? { ...state, flats: state.flats.map((f) => (f.id === state.at ? { ...f, city } : f)) } : state;
}
const flatIn = (state) => state.flats.find((f) => f.id === "added-1");
function act(name, state, ...args) {
  assert.equal(typeof store[name], "function", "store." + name);
  return store[name](state, "added-1", ...args);
}
function panel(state) {
  const html = fitView(state);
  assert.ok(classed(html, "pan"), "a panel");
  assert.match(words(html), /Really on offer\?/);
  assert.ok(!html.includes(EM_DASH), "no em dash");
  return html;
}
/** Never a verdict on a person, never a percentage. The inputs of these tests hold none of these words. */
const restrained = (html) => assert.doesNotMatch(words(html), /\bfraud|\bfake|\bsafe\b|\bverified\b|%/i);

test("a clear demand: the headline, the line it stands in and Don't pay", () => {
  const html = panel(pasted(listing({ floor: 1, more: PAY }), CITY({ nearby: 9 })));
  const text = words(html);
  assert.ok(text.includes(HARD), text);
  assert.ok(text.includes(PAY), "the line of the listing, as it is written");
  assert.match(text, /The listing you pasted/, "where the line is from");
  assert.ok(classed(html, "no") && classed(html, "stop"), "red, with the warning");
  restrained(html);
});

// BH-034, BH-042
test("a floor that is not there, alone: both numbers, the source with its date, no red", () => {
  const html = panel(pasted(listing(), CITY({ nearby: 9 })));
  const text = words(html);
  assert.ok(text.includes(SOFT), text);
  assert.match(text, /floor 5\b/);
  assert.match(text, /3 floors/);
  assert.match(text, /Floors are sometimes added\. Ask when\./);
  assert.match(text, /Etage: 5\. OG/, "the line of the listing");
  assert.match(text, /building|ALKIS/i);
  assert.match(text, /2026-12-22|22 December 2026/, "the date of the figure");
  assert.ok(classed(html, "hm"), "amber");
  assert.ok(!classed(html, "no") && !classed(html, "stop") && !text.includes(HARD), "no red");
  restrained(html);
});

// BH-042
test("a floor that is not there beside a demand for money turns red", () => {
  const state = pasted(listing({ more: PAY }), CITY({ nearby: 9 }));
  const html = panel(state);
  const reds = [...html.matchAll(/<div class="no">([\s\S]*?)<\/div>/g)].map((m) => words(m[1])).join(" ");
  assert.match(reds, /3 floors/, "the floor is one of the red rows");
  assert.ok(reds.includes(PAY));
});

// BH-036
test("an honest cheap flat: a soft sign with source and date, and no red", () => {
  const html = panel(pasted(listing({ rent: 450, floor: 2 }), CITY({ floors: 20, nearby: 11.58, index: [5.2, 6.36] })));
  const text = words(html);
  assert.ok(text.includes(SOFT), text);
  assert.match(text, /still inside the rent index/);
  assert.match(text, /Kaltmiete: 450 €/);
  assert.match(text, /2026-11-30|30 November 2026/);
  assert.ok(classed(html, "hm"));
  assert.ok(!classed(html, "no") && !classed(html, "stop"), "no red");
  assert.doesNotMatch(text, /Don't pay/);
  restrained(html);
});

// BH-043
test("an honest page that warns about money and messengers gets no sign at all", () => {
  const html = panel(pasted(PAGE, null));
  const text = words(html);
  assert.ok(text.includes(NOT_YET), text);
  assert.ok(!classed(html, "no") && !classed(html, "hm") && !classed(html, "stop"), "no sign");
  assert.equal(named(html, "Yes").length + named(html, "That is not what it says").length, 0, "and no question");
  assert.doesNotMatch(text, /Don't pay|Cheap can be real/);
});

test("nothing to object to after comparing with the city says so, and no more", () => {
  const text = words(panel(pasted(listing({ rent: 1100, floor: 1 }))));
  assert.ok(text.includes(NONE), text);
  assert.ok(!text.includes(NOT_YET));
});

// BH-040
test("the fields of a whole pasted page, each next to the line it came from", () => {
  const html = panel(pasted(PAGE, null));
  const fields = inputs(html);
  const flatHtml = decode(html).replace(/[ \t]+/g, " ");
  for (const [field, value, line] of [["rent", "1170", "Kaltmiete: 1170,00 €"], ["size", "79", /Fläche: 79,0 m²|79,0 m²79,0/], ["rooms", "3", /Zimmer:? 3/], ["floor", "3", /Etage: 3/]]) {
    assert.ok(fields[field], "a field to correct: " + field);
    assert.equal(fields[field].value, value, field);
    const tag = new RegExp('<input[^>]*data-field="' + field + '"').exec(flatHtml);
    const near = flatHtml.slice(Math.max(0, tag.index - 300), tag.index + 300);
    assert.match(near, new RegExp(line.source ?? line), "the line of " + field + " stands next to it");
  }
  assert.match(words(html), /1170,00 €/);
});

// BH-040
test("a corrected field is shown and kept, the ranking follows, and Undo takes it back", () => {
  const onlyCost = (s) => Object.keys(s.wants).reduce((t, k) => store.setWeight(t, k, k === "cost" ? 1 : 0), s);
  const before = onlyCost(pasted(listing({ rent: 300, floor: 1 }), null));
  assert.equal(store.ranking(before)[0].id, "added-1", "premise: the cheapest is first");

  const after = act("correct", before, "rent", 1500);
  assert.equal(flatIn(after).facts.monthly_eur.value, monthly(1500, 72, "district"));
  assert.equal(store.ranking(after).at(-1).id, "added-1", "now the dearest is last");
  assert.equal(inputs(panel(after)).rent.value, "1500");
  assert.equal(inputs(panel(store.open(store.open(after, "marzahn"), "added-1"))).rent.value, "1500", "kept");
  assert.equal(inputs(panel(store.undo(after))).rent.value, "300");
});

test("a corrected floor takes the floor sign away", () => {
  const state = pasted(listing(), CITY({ nearby: 9 }));
  const html = panel(act("correct", state, "floor", 2));
  assert.doesNotMatch(words(html), /Floors are sometimes added/);
  assert.ok(!classed(html, "hm"));
});

// BH-041
test("That is not what it says: the sign goes, the floor is amber again, and it stays so", () => {
  const state = pasted(listing({ more: PAY }), CITY({ nearby: 9 }));
  const money = checkListing({ text: PAY }).signs[0].id;
  const button = named(panel(state), "That is not what it says").find((b) => attr(b.attrs, "data-id") === money); // the floor, red here too, stands first
  assert.ok(button, "a hard sign can be rejected");

  const after = act("dismiss", state, money);
  const html = panel(after);
  assert.ok(words(html).includes(SOFT));
  assert.ok(!classed(html, "no") && !classed(html, "stop"), "no red is left");
  assert.match(words(html), /3 floors/, "the floor is still shown");
  assert.equal(named(html, "That is not what it says").length, 0);
  assert.ok(!words(panel(store.open(store.open(after, "marzahn"), "added-1"))).includes(HARD), "kept");
  assert.ok(words(panel(store.undo(after))).includes(HARD), "Undo gives the sign back");
});

test("a line that might be a demand is a question with Yes and No next to it", () => {
  const state = pasted(listing({ floor: 1, more: MAYBE }), CITY({ nearby: 9 }));
  const html = panel(state);
  const text = words(html);
  const [ask] = checkListing({ text: MAYBE }).ask;
  assert.ok(text.includes(MAYBE) && text.includes(ask.question), text);
  assert.ok(Math.abs(text.indexOf(MAYBE) - text.indexOf(ask.question)) < 200, "next to its line");
  assert.ok(!text.includes(HARD) && !classed(html, "no") && !classed(html, "stop"), "a question is no sign");
  const [yes] = named(html, "Yes");
  const [no] = named(html, "No");
  assert.ok(yes && no, "both buttons");
  assert.equal(attr(yes.attrs, "data-id"), ask.id);
  assert.equal(attr(no.attrs, "data-id"), ask.id);

  const said = panel(act("confirm", state, ask.id));
  assert.ok(words(said).includes(HARD) && words(said).includes(MAYBE) && classed(said, "no"), "Yes makes it a hard sign");
  assert.equal(named(said, "Yes").length, 0);

  const denied = panel(act("dismiss", state, ask.id));
  assert.ok(!words(denied).includes(ask.question) && !words(denied).includes(HARD), "No removes it");
});

test("text from the listing is data: it cannot put markup into the panel", () => {
  const html = panel(pasted(listing({ floor: 1, more: '<img src=x onerror=alert(1)> ' + PAY })));
  assert.ok(!html.includes("<img"));
});

/** The running page (js/ui/dom.js) on a stand-in document. The city does not answer anything it is asked. */
async function visit(t) {
  const elements = {};
  const element = () => ({ innerHTML: "", textContent: "", value: "", classList: { add() {}, remove() {} }, focus() {} });
  const listeners = {};
  const document = {
    body: { className: "night land" },
    getElementById: (id) => (elements[id] ||= element()),
    querySelector: () => ({ content: "" }),
    addEventListener: (type, listener) => (listeners[type] = listener),
  };
  const fetch = async () => ({ ok: true, status: 200, json: async () => ({ features: [] }) });
  for (const [name, value] of Object.entries({ document, fetch })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import("../js/ui/dom.js?visit=pg05" + Math.random());
  const soon = () => new Promise((done) => setImmediate(done));
  const dataset = (attrs) => Object.fromEntries([...attrs.matchAll(/data-([a-z]+)="([^"]*)"/g)].map(([, k, v]) => [k, decode(v)]));
  const page = {
    shown: () => elements.pages?.innerHTML ?? "",
    async add(text) {
      elements.q ||= element();
      elements.q.value = text;
      await seeing(async () => { await listeners.submit({ preventDefault() {} }); await soon(); });
    },
    async press(match) {
      const hit = controls(page.shown()).find((c) => match.test(c.name));
      assert.ok(hit, "a button " + match + " is on the page");
      listeners.click({ target: { closest: () => ({ dataset: dataset(hit.attrs) }) } });
      await soon();
    },
    async change(field, value) {
      const tag = [...page.shown().matchAll(/<input\b[^>]*>/g)].map((m) => m[0]).find((i) => attr(i, "data-field") === field);
      assert.ok(tag, "a field " + field);
      assert.equal(typeof listeners.change, "function", "the page listens for a corrected field");
      listeners.change({ target: { id: "", value, dataset: dataset(tag), closest: () => null } });
      await soon();
    },
  };
  return page;
}

test("the flat's page has the way to it: Really on offer?", () => {
  assert.ok(controls(flatView(pasted(listing(), null))).some((c) => /Really on offer\?/.test(c.name)), "a button on the flat");
});

test("in the running page: open the panel, answer the question, correct a field", async (t) => {
  const page = await visit(t);
  await page.add(listing({ floor: 1, more: MAYBE }));
  await page.press(/Really on offer\?/);
  assert.ok(words(page.shown()).includes(MAYBE), "the panel is on the page");

  await page.press(/^\s*Yes$/);
  assert.ok(words(page.shown()).includes(HARD));
  await page.press(/That is not what it says/);
  assert.ok(!words(page.shown()).includes(HARD));

  await page.change("rent", "820");
  assert.equal(inputs(page.shown()).rent?.value, "820");
});

test("at the end: how to search the pictures and a sentence elsewhere, and where to report a listing", async (t) => {
  const page = await visit(t);
  await page.add(listing({ floor: 1, more: PAY }));
  await page.press(/Really on offer\?/);
  const all = controls(page.shown());
  const search = all.findIndex((c) => /picture|photo/i.test(c.name));
  const report = all.findIndex((c) => /report/i.test(c.name));
  assert.ok(search >= 0, "a button about the pictures");
  assert.ok(report >= 0, "a button about reporting");

  const open = async (name, match) => {
    const tag = controls(page.shown()).find((c) => name.test(c.name));
    if (/data-/.test(tag.attrs)) await page.press(name);
    for (const m of match) assert.match(words(page.shown()), m);
  };
  await open(/picture|photo/i, [/sentence/i, /search/i]);
  await open(/report/i, [/portal|police/i]);
  restrained(page.shown().replace(PAY, ""));
});
