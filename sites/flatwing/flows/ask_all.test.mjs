// Slice PG-10: one question for all flats (references 12_ask_all and 13_answers), in the running page.
//
//   the box            on the list screen: <input id="all"> for the visitor's words and a button with
//                      data-action="all" that asks them. The fixed questions the page offers are buttons with
//                      data-action="all" data-id="pets", "side", "floor", "viewings" or "genuine".
//   consent card       one per partner, with its own "Do not send". One button, "Ask all three", agrees to every
//                      card shown. One call per partner.
//   a flat by message  the German message on the list screen, or behind a button "... message ..." with
//                      data-id="<the flat>".
//
// The document, the server of the list of owners and the partner are stand-ins: no browser and no network.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { directory } from "../js/directory.js";
import { partners } from "../js/ui/partners.js";
import { write_message } from "../js/message.js";
import { takeAllPlans } from "./plans_taken.mjs";

takeAllPlans(); // these tests are about flats whose bedroom question is open

const OWNERS = JSON.parse(readFileSync(new URL("../data/owners.json", import.meta.url), "utf8"));
// A second company for the test only: the Marzahn sample names Frau Weber.
const TWO = [...OWNERS, { name: "Frau Weber", domain: "weber.example", source: "demo company", date: "2026-12-23", agent: true, demo: true }];
const SITE = "from the company's own site";
const AGREE = /^ask all three$/i;
const DECLINE = /^do not send$/i;
const CAT = "Can I bring my cat?";
const asked = (question) => ({ domain: "lindenhof.example", refs: ["WS-101", "WS-102"], sentence: `Flats WS-101, WS-102: ${question}` });
const PETS = asked("Are pets allowed?");

const words = (html) => html.replace(/<\/?q\b[^>]*>/g, '"').replace(/&[lrb]dquo;/g, '"').replace(/<[^>]*>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const buttons = (html) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map(([, attrs, inside]) => ({
  attrs,
  text: words(inside),
  data: Object.fromEntries([...attrs.matchAll(/data-([a-z]+)="([^"]*)"/g)].map(([, k, v]) => [k, v])),
  tile: /class="(?:[^"]*\s)?tile(?:\s[^"]*)?"/.test(attrs),
  row: /class="(?:[^"]*\s)?flat(?:\s[^"]*)?"/.test(attrs),
  dashed: /class="(?:[^"]*\s)?q(?:\s[^"]*)?"/.test(attrs),
}));
const soon = async () => {
  for (let i = 0; i < 20; i++) await new Promise((done) => setImmediate(done));
};

let visits = 0;
/** Open the page on the list screen. `ask` stands in for every partner. */
async function visit(t, { ask = () => [], owners = OWNERS } = {}) {
  const element = () => ({ innerHTML: "", textContent: "", value: "", classList: { add() {}, remove() {}, toggle() {} }, focus() {}, querySelector: () => null });
  const elements = {};
  const get = (id) => (elements[id] ||= element());
  const meta = { content: "" };
  const listeners = {};
  const calls = [];
  const document = { body: { className: "" }, getElementById: get, querySelector: () => meta, addEventListener: (type, listener) => (listeners[type] = listener) };
  const navigator = { clipboard: { writeText: async () => {}, readText: async () => "" } };
  const fetch = async (url) => ({ ok: true, status: 200, json: async () => ({ features: [] }) });
  directory.lines = owners; // the list of this visit
  t.after(() => (directory.lines = null));
  for (const [name, value] of Object.entries({ document, navigator, fetch })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  const real = partners.ask;
  partners.ask = async (request) => {
    calls.push(structuredClone(request));
    return structuredClone(await ask(request));
  };
  t.after(() => (partners.ask = real));
  await import(`../js/ui/dom.js?visit=ask-all-${++visits}`);

  const page = {
    calls,
    html: () => get("pages").innerHTML,
    shown: () => words(get("pages").innerHTML),
    async click(button) {
      listeners.click({ target: { closest: () => ({ dataset: button.data }) } });
      await soon();
    },
    all: (name) => buttons(page.html()).filter((b) => !b.tile && name.test(b.text)),
    async press(name) {
      const [button] = page.all(name);
      assert.ok(button, `a button ${name} on the page: ${page.shown()}`);
      await page.click(button);
    },
    async list() {
      await page.click({ data: { action: "list" } });
    },
    async flat(id) {
      await page.click({ data: { action: "open", id } });
    },
    tile(fact) {
      const hit = buttons(page.html()).find((b) => b.tile && b.data.id === fact);
      assert.ok(hit, `a tile for ${fact}`);
      return hit;
    },
    /** The flats of the list, in their order. */
    order: () => buttons(page.html()).filter((b) => b.row).map((b) => b.data.id),
    async type(text) {
      assert.match(page.html(), /<input\b[^>]*id="all"/, `a box for one question to all flats: ${page.shown()}`);
      const box = Object.assign(get("all"), { id: "all", value: text });
      listeners.input?.({ target: box });
      const go = buttons(page.html()).find((b) => b.data.action === "all" && !b.data.id);
      assert.ok(go, "a button that asks what was typed");
      await page.click(go);
    },
    async offered(fact) {
      const chip = buttons(page.html()).find((b) => b.data.action === "all" && b.data.id === fact);
      assert.ok(chip, `the page offers the question about ${fact}: ${page.shown()}`);
      await page.click(chip);
    },
    /** The German message for a flat is there to read. */
    async message(flat, ref, fact) {
      const { german, meaning } = write_message({ ref }, fact);
      if (!page.shown().includes(german)) {
        const read = buttons(page.html()).find((b) => b.data.id === flat && /message/i.test(b.text));
        assert.ok(read, `the message for ${flat}, or a button that shows it: ${page.shown()}`);
        await page.click(read);
      }
      assert.ok(page.shown().includes(german), `the German message for ${ref}: ${page.shown()}`);
      assert.ok(page.shown().includes(meaning), "and what it means");
    },
  };
  await page.list();
  return page;
}

/** What the visitor reads about what is not sent: the words around "budget". */
function staysHere(page) {
  const shown = page.shown();
  const at = shown.search(/budget/i);
  assert.ok(at >= 0, `what stays here is named: ${shown}`);
  const near = shown.slice(Math.max(0, at - 160), at + 160);
  assert.match(near, /(other|third) flats?/i, "the other flats stay here");
  assert.match(near, /first|best/i, "and which one is first");
}

const unit = (ref, more = {}) => ({ ref, known: true, pets: "yes", bedroom: "yard", as_of: "2026-12-20", ...more });
const lindenhof = () => [unit("WS-101"), unit("WS-102", { bedroom: "street" })];

// BH-026, BH-031
test("one question in the visitor's words: one consent card with the exact request, what stays here, and nothing is sent yet", async (t) => {
  const page = await visit(t, { ask: lindenhof });
  await page.type(CAT);
  assert.ok(page.shown().includes(PETS.sentence), `the exact request: ${page.shown()}`);
  assert.match(page.shown(), /Lindenhof Homes/, "who gets it");
  assert.equal(page.all(AGREE).length, 1, "one card for the one partner");
  assert.equal(page.all(DECLINE).length, 1);
  staysHere(page);
  await page.message("marzahn", "WS-103", "pets");
  assert.equal(page.calls.length, 0, "not a single request before the visitor agreed");
});

// BH-031
test("what leaves holds the flat numbers and the question only, whatever was typed", async (t) => {
  const page = await visit(t, { ask: lindenhof });
  await page.type("Can I bring my cat? My budget is 1,200 € and Kreuzberg is my first choice.");
  await page.press(AGREE);
  assert.deepEqual(page.calls, [PETS]);
});

// BH-026
test("after consent: one call for both flats of the partner, the answers with label and date, a message for the flat without an agent", async (t) => {
  const page = await visit(t, { ask: lindenhof });
  await page.type(CAT);
  await page.press(AGREE);
  assert.deepEqual(page.calls, [PETS]);
  assert.ok(page.shown().includes(SITE), `the answers on the list screen: ${page.shown()}`);
  assert.match(page.shown(), /20 Dec|2026-12-20/, "with their date");
  await page.message("marzahn", "WS-103", "pets");
  for (const id of ["kreuzberg", "karlshorst"]) {
    await page.flat(id);
    const tile = page.tile("pets");
    assert.ok(!tile.dashed, `${id} is answered: ${tile.text}`);
    assert.match(tile.text, /Lindenhof Homes/);
  }
  await page.flat("marzahn");
  assert.ok(page.tile("pets").dashed, "nobody answered for Marzahn");
});

// BH-026
test("the page offers the fixed questions, and each card shows its own sentence", async (t) => {
  const questions = {
    pets: "Are pets allowed?",
    side: "Does the bedroom face the street or the yard?",
    floor: "Which floor is it on?",
    viewings: "When can it be viewed?",
    genuine: "Is it really on offer?",
  };
  for (const [fact, question] of Object.entries(questions)) {
    await t.test(fact, async (t) => {
      const page = await visit(t);
      await page.offered(fact);
      assert.ok(page.shown().includes(asked(question).sentence), `the exact request: ${page.shown()}`);
      assert.equal(page.calls.length, 0);
    });
  }
});

// BH-026, BH-042
test("a flat the company does not know: it is named, and it drops to the last place", async (t) => {
  // changed by the plan of 2026-12-25, part A (D-017): the red Karlshorst already stands last, so the unknown flat is Kreuzberg.
  const page = await visit(t, { ask: () => [{ ref: "WS-101", known: false }, unit("WS-102")] });
  const before = page.order();
  assert.deepEqual(before, ["marzahn", "kreuzberg", "karlshorst"]);
  await page.offered("genuine");
  await page.press(AGREE);
  assert.match(page.shown(), /Lindenhof Homes does not know this flat\./);
  assert.deepEqual(page.order(), ["marzahn", "karlshorst", "kreuzberg"], "the ranking moved");
});

// BH-026
test("two partners, two cards: each is asked once, and the first answers show while the second is still on its way", async (t) => {
  let release;
  const weber = new Promise((done) => (release = done));
  const page = await visit(t, { owners: TWO, ask: ({ domain }) => (domain === "weber.example" ? weber : lindenhof()) });
  await page.offered("side");
  assert.equal(page.all(DECLINE).length, 2, `one card per partner: ${page.shown()}`);
  assert.ok(page.shown().includes("Flat WS-103: Does the bedroom face the street or the yard?"), page.shown());
  assert.equal(page.calls.length, 0);

  await page.press(AGREE);
  assert.ok(page.shown().includes(SITE), `the first answers are shown: ${page.shown()}`);
  assert.deepEqual(page.calls.map((c) => [c.domain, c.refs]), [["lindenhof.example", ["WS-101", "WS-102"]], ["weber.example", ["WS-103"]]]);
  await page.flat("kreuzberg");
  assert.ok(!page.tile("side").dashed, "Kreuzberg is answered while Frau Weber has not answered");
  await page.list();

  release([unit("WS-103")]);
  await soon();
  await page.flat("marzahn");
  assert.ok(!page.tile("side").dashed, "and then Marzahn");
});

// BH-014
test("declining sends nothing and says so", async (t) => {
  const page = await visit(t, { ask: lindenhof });
  await page.type(CAT);
  await page.press(DECLINE);
  assert.equal(page.calls.length, 0);
  assert.match(page.shown(), /Nothing was sent/);
});

// BH-015
test("demands changed while the card was open: nothing is sent and the card shows again", async (t) => {
  const page = await visit(t, { ask: lindenhof });
  await page.type(CAT);
  const [stale] = page.all(AGREE);
  assert.ok(stale, `a consent card: ${page.shown()}`);
  await page.click({ data: { action: "want", id: "bike" } });
  await page.click(stale);
  assert.equal(page.calls.length, 0, "the old card sends nothing");
  assert.match(page.shown(), /changed/i, "the page says why");
  assert.ok(page.shown().includes(PETS.sentence), `the question is shown again: ${page.shown()}`);
  await page.press(AGREE);
  assert.deepEqual(page.calls, [PETS]);
});

// BH-013
test("a partner that stays silent is named within 10 seconds, asked only once, and its flats get the message", async (t) => {
  const page = await visit(t, { ask: () => new Promise(() => {}) });
  await page.type(CAT);
  const [agree] = page.all(AGREE);
  assert.ok(agree, `a consent card: ${page.shown()}`);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  await page.click(agree);
  await page.click(agree); // pressed again while the first one is on its way
  assert.equal(page.calls.length, 1, "one request at a time");
  t.mock.timers.tick(10_000);
  await soon();
  assert.match(page.shown(), /Lindenhof Homes did not answer\. Nothing changed\./);
  await page.message("kreuzberg", "WS-101", "pets");
});

// BH-026
test("a question of the visitor's own goes to no site: every flat gets it as a yes or no message, as plain text", async (t) => {
  const page = await visit(t, { ask: lindenhof });
  const own = "Is there a lift <img src=x>?";
  await page.type(own);
  assert.equal(page.all(AGREE).length, 0, "no site can answer it");
  await page.message("marzahn", "WS-103", own);
  assert.doesNotMatch(page.html(), /<img/i, "the visitor's words stay text");
  assert.equal(page.calls.length, 0);
});
