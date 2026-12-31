// Slice PG-04: the list screen (reference 11_list), the deciding question, what matters, the ranking
// and the win state.
//
//   listView(state)  js/ui/views/list.js, the inside of #pages for the list of all flats
//   The box on top is the element with the class "note", a row of the ranking is a button with the
//   class "flat" and a demand is a button with aria-pressed, as in the prototype. The running page
//   reaches the list with the tab "All flats".
import test from "node:test";
import assert from "node:assert/strict";
import { createState, found, setWeight, answer, ranking } from "../js/ui/store.js";
import { listView } from "../js/ui/views/list.js";
import { DEMANDS, questions } from "../js/decide.js";
import { takeAllPlans } from "./plans_taken.mjs";
import { addText } from "./see_flat.mjs";

takeAllPlans(); // these tests are about flats whose bedroom question is open

const EM_DASH = String.fromCharCode(8212);
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const buttons = (html) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map(([, attrs, inside]) => ({ attrs, text: words(inside), label: attrs.match(/aria-label="([^"]*)"/)?.[1] || "" }));
const attr = (b, name) => b.attrs.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`))?.[1];
const has = (b, name) => (attr(b, "class") || "").split(/\s+/).includes(name);
const rows = (html) => buttons(html).filter((b) => has(b, "flat"));
const demand = (html, key) => buttons(html).find((b) => b.text === DEMANDS[key].label);
const nameOf = (state, id) => state.flats.find((f) => f.id === id).name;

/** The element with the class "note", with everything inside it, or "". */
function noteOf(html) {
  const start = /<(div|section|aside)\b[^>]*\bclass="(?:[^"]*\s)?note(?:\s[^"]*)?"[^>]*>/.exec(html);
  if (!start) return "";
  let depth = 0;
  for (const m of html.slice(start.index).matchAll(new RegExp(`<(/?)${start[1]}\\b[^>]*>`, "g"))) {
    depth += m[1] ? -1 : 1;
    if (!depth) return html.slice(start.index, start.index + m.index + m[0].length);
  }
  return "";
}

/** Marzahn is first, and its manager and its heat supplier have said yes. Nothing else can move it. */
const won = () => answer(createState(), "marzahn", { genuine: "yes", side: "yard", heating: "yes" }, "test");

test("the deciding question is on top, before what matters and the ranking", () => {
  const state = createState();
  assert.equal(questions(state.flats, state.wants)[0].flat, "marzahn", "premise");
  const html = listView(state);
  const note = noteOf(html);
  assert.match(words(note), /Is Marzahn really on offer\?/);
  assert.match(words(note), /first place/, "it says why this question");

  // At 390 by 844 it is seen without scrolling: only the tabs stand above it.
  assert.equal(words(html.slice(0, html.indexOf(note)).replace(/<nav\b[\s\S]*?<\/nav>/g, "")), "");
  const text = words(html);
  assert.ok(text.indexOf("really on offer?") < text.indexOf("What matters to you?"));
  assert.ok(html.indexOf("What matters to you?") < html.indexOf(rows(html)[0].attrs), "then the ranking");

  const act = buttons(note).find((b) => attr(b, "data-id") === "marzahn");
  assert.ok(act, "one press leads to the flat it asks about");
  assert.equal(attr(act, "data-action"), "open");
  assert.equal(buttons(html).filter((b) => has(b, "big")).length, 1, "one main action");
  assert.ok(!html.includes(EM_DASH), "no em dash");
});

test("when only the heating can still change the first place, the question is about the heating", () => {
  const state = answer(createState(), "marzahn", { genuine: "yes", side: "yard" }, "test");
  assert.deepEqual(questions(state.flats, state.wants)[0].asks, ["heating"], "premise");
  const note = words(noteOf(listView(state)));
  assert.match(note, /Is the house in Marzahn heated\?/);
  assert.doesNotMatch(note, /Go and see it/);
});

test("what matters: every demand is a button that shows whether it counts", () => {
  const state = createState();
  const html = listView(state);
  for (const [key, weight] of Object.entries(state.wants)) {
    const button = demand(html, key);
    assert.ok(button, DEMANDS[key].label);
    assert.equal(attr(button, "aria-pressed"), String(weight > 0), DEMANDS[key].label);
  }
  assert.equal(attr(demand(listView(setWeight(state, "bike", 1)), "bike"), "aria-pressed"), "true");
});

test("the ranking lists every flat in order, with its month and a way to open it", () => {
  for (const state of [createState(), setWeight(createState(), "cost", 0)]) {
    const list = rows(listView(state));
    assert.deepEqual(list.map((b) => attr(b, "data-id")), ranking(state).map((r) => r.id));
    list.forEach((b, i) => {
      const flat = state.flats.find((f) => f.id === attr(b, "data-id"));
      assert.equal(attr(b, "data-action"), "open");
      // changed by the plan of 2026-12-25, part A (D-017): the red flat has no place number
      assert.ok(b.text.startsWith(flat.id === "karlshorst" ? "- " : `${i + 1} `), `place ${i + 1}: ${b.text}`);
      assert.ok(b.text.includes(flat.name), b.text);
      assert.ok(b.text.includes(`${flat.facts.monthly_eur.value.toLocaleString("en-US")} €`), b.text);
      assert.match(b.text, /a month/);
    });
  }
});

test("a flat that is ruled out stands last, without a place", () => {
  const state = answer(createState(), "marzahn", { genuine: "no" }, "test");
  const last = rows(listView(state)).at(-1);
  assert.equal(attr(last, "data-id"), "marzahn");
  assert.ok(has(last, "out"));
  assert.doesNotMatch(last.text, /^\d/);
});

test("an added flat without figures is in the ranking and nothing is made up", () => {
  const asked = addText(createState(), "Turmstr. 21, 10559 Berlin");
  const state = found(asked, asked.flats.at(-1).id, [{ id: "a1", label: "Turmstraße 21, 10559 Mitte" }]);
  const list = rows(listView(state));
  assert.equal(list.length, 1); // D-014: the samples left the list
  const added = list.find((b) => b.text.includes("Turmstr. 21"));
  assert.ok(added);
  assert.doesNotMatch(added.text, /€|undefined|NaN/);
});

// BH-025
test("when no open question can change the first place: Go and see it, with what to check there", () => {
  const state = won();
  assert.deepEqual(questions(state.flats, state.wants), [], "premise");
  const html = listView(state);
  const note = noteOf(html);
  assert.match(words(note), /Go and see it/);
  assert.ok(words(note).includes(nameOf(state, ranking(state)[0].id)), "it names the flat");
  assert.doesNotMatch(words(html), /really on offer\?|heated\?/);

  const check = [...note.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map((m) => words(m[1]));
  assert.ok(check.length >= 1 && check.every(Boolean), "a list of what to check there");
  assert.match(check.join(" "), /money|pay/i, "an answer is no proof: see it before money goes anywhere");
  assert.ok(!html.includes(EM_DASH), "no em dash");
});

// BH-025
test("what nobody has answered about the first flat is checked there", () => {
  let state = setWeight(setWeight(createState(), "quiet", 0), "sun", 0);
  const first = ranking(state)[0].id;
  state = answer(state, first, { genuine: "yes", heating: "yes" }, "test");
  assert.deepEqual(questions(state.flats, state.wants), [], "premise");
  assert.equal(ranking(state)[0].id, first, "premise");
  const note = noteOf(listView(state));
  assert.match(words(note), /Go and see it/);
  assert.match([...note.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map((m) => words(m[1])).join(" "), /bedroom/i);
});

// BH-025
test("with every flat ruled out there is nothing to go and see", () => {
  const state = ["kreuzberg", "karlshorst", "marzahn"].reduce((s, id) => answer(s, id, { genuine: "no" }, "test"), createState());
  assert.doesNotMatch(words(listView(state)), /Go and see it/);
});

const soon = () => new Promise((done) => setImmediate(done));

/** The running page (js/ui/dom.js) on a stand-in document. Only the samples are used: no city is asked. */
async function visit(t) {
  const element = () => ({ innerHTML: "", textContent: "", value: "", classList: { add() {}, remove() {} }, focus() {} });
  const elements = { land: element(), pages: element(), isle: element(), q: element(), go: element() };
  const meta = { content: "" };
  const listeners = {};
  const document = {
    body: { className: "night land" },
    getElementById: (id) => elements[id],
    querySelector: () => meta,
    addEventListener: (type, listener) => (listeners[type] = listener),
  };
  const before = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", { value: document, configurable: true, writable: true });
  t.after(() => (before ? Object.defineProperty(globalThis, "document", before) : delete globalThis.document));
  await import("../js/ui/dom.js?list");
  return {
    ...elements,
    body: document.body,
    async press(match) {
      // The samples' own buttons stand last, for when the start page has no tiles.
      const all = buttons(elements.land.innerHTML + elements.pages.innerHTML + '<button data-action="open" data-id="kreuzberg"></button><button data-action="open" data-id="karlshorst"></button><button data-action="open" data-id="marzahn"></button>');
      const hit = all.find((b) => match.test(`${b.attrs} ${b.text}`));
      assert.ok(hit, `a button ${match} is on the page`);
      const dataset = { action: attr(hit, "data-action"), id: attr(hit, "data-id") };
      listeners.click({ target: { closest: () => ({ dataset }) } });
      await soon();
    },
  };
}

// BH-022
test("in the running page: the tab leads to all flats, and a new ranking is shown and announced", async (t) => {
  const page = await visit(t);
  await page.press(/data-id="kreuzberg"/);
  await page.press(/aria-label="All flats"/);
  assert.match(page.pages.innerHTML, /What matters to you\?/);
  assert.match(page.body.className, /\bwork\b/);
  const tab = () => buttons(page.pages.innerHTML).find((b) => b.label === "All flats");
  assert.equal(attr(tab(), "aria-current"), "true");
  const first = () => attr(rows(page.pages.innerHTML)[0], "data-id");
  assert.equal(first(), "marzahn");

  await page.press(/Low monthly cost/);
  assert.equal(attr(demand(page.pages.innerHTML, "cost"), "aria-pressed"), "false");
  assert.equal(first(), "kreuzberg");
  assert.match(page.isle.textContent, /Kreuzberg/, "the new first place is said in the live region");

  await page.press(/Low monthly cost/);
  assert.equal(attr(demand(page.pages.innerHTML, "cost"), "aria-pressed"), "true");
  assert.equal(first(), "marzahn");
  assert.match(page.isle.textContent, /Marzahn/);

  await page.press(/data-id="karlshorst"/);
  assert.match(page.pages.innerHTML, /aria-current="true"><i>[^<]*<\/i><span>Karlshorst<\/span><\/button>/);
  assert.equal(attr(tab(), "aria-current"), "false", "the flat page has the tab too");
});
