// The second fix round of pull request 22 (the rent check), after the review of 7d58795. The server and every figure of
// another site here are stand-ins: no network.
import assert from "node:assert/strict";
import { test } from "node:test";
import { connect } from "../agents/page_link.js";
import { registerRentActions } from "../agents/rent-actions.js";
import { createRentDesk, rentDetails } from "../js/ui/rent_desk.js";
import { createState, onRents, replied, siteSaid } from "../js/ui/store.js";
import { rentPanel } from "../js/ui/views/rent.js";
import { TOO_SLOW, UNREACHED } from "../js/rent_sources.js";
import invented from "../tests/fixtures/rent/asking_rents_invented.json" with { type: "json" };
import { read_reply } from "../js/reply.js";
import { guardFigures, heardIn, rentSays } from "../js/rent_agent.js";

const LIMIT = { timeout: 8000 };

// ---- 1. whose word a note is ----
/** The desk on a page with the sample flat Kreuzberg open. */
function desk() {
  let state = { ...createState(), at: "kreuzberg" };
  const page = { get: () => state, update: (next) => void (state = next), say() {} };
  const own = createRentDesk(page, { post: async () => assert.fail("nothing is asked here"), visit: {} });
  const flat = () => state.flats.find((f) => f.id === "kreuzberg");
  /** An answer from anywhere, the way the page keeps it. */
  const answer = (fact, value, source) => page.update(siteSaid(state, "kreuzberg", fact, { answer: { value, source, by: source, date: "2026-12-25" } }));
  return { desk: own, page, answer, flat, got: (fact) => flat().got?.[fact] };
}
// Per fact: what the visitor says, what the owner says against it, and another value for a site or a card.
const SAID = [
  ["furnished", "not furnished", "no", "yes", "yes"],
  ["built", "it was built in 1955", 1955, "1960", 1960],
  ["exception", "no exception", "none", "a higher rent before", "previous_rent"],
];

// BH-012
test("a note is the visitor's own word unless somebody says that the owner wrote it", LIMIT, () => {
  for (const [fact, words, value] of SAID) {
    const run = desk();
    assert.deepEqual(run.desk.note("kreuzberg", fact, words), { ok: true, value }, words);
    assert.deepEqual([run.got(fact).source, run.got(fact).by], ["visitor", "you"], words);
    assert.equal(run.flat().replies, undefined, "no reply of a company is made up");
    const owners = desk();
    assert.deepEqual(owners.desk.note("kreuzberg", fact, words, "owner"), { ok: true, value }, words);
    assert.equal(owners.got(fact).source, "message", words);
    assert.equal(owners.flat().replies.length, 1);
  }
});

// BH-012
test("the visitor's own word never blocks a later answer of the owner, a card or a company's site", LIMIT, () => {
  for (const [fact, words, mine, theirs, value] of SAID) {
    const later = {
      "the assistant's note": (run) => assert.deepEqual(run.desk.note("kreuzberg", fact, theirs, "owner"), { ok: true, value }),
      "a pasted reply": (run) => run.page.update(replied(run.page.get(), "kreuzberg", fact, read_reply(theirs, { flat: "kreuzberg", fact, date: "2026-12-25" }), "2026-12-25")),
      card: (run) => run.answer(fact, value, "card"),
      site: (run) => run.answer(fact, value, "site"),
    };
    for (const [name, give] of Object.entries(later)) {
      const run = desk();
      run.desk.note("kreuzberg", fact, words);
      assert.equal(run.got(fact).value, mine);
      give(run);
      assert.equal(run.got(fact).value, value, `${fact}: ${name}`);
      assert.notEqual(run.got(fact).source, "visitor", `${fact}: ${name}`);
    }
  }
});

// The order of the contract "Rent check" and of settle(): a later answer replaces one from a place trusted as much or less.
const ORDER = ["trial", "visitor", "message", "card", "site"];
// BH-012
test("who replaces whom: a trial card, the visitor, the owner's message, a card, a company's site", LIMIT, () => {
  for (const [fact, , first, , second] of SAID) {
    for (const held of ORDER) {
      for (const next of ORDER) {
        const run = desk();
        run.answer(fact, first, held);
        run.answer(fact, second, next);
        const wins = ORDER.indexOf(next) >= ORDER.indexOf(held);
        assert.deepEqual([run.got(fact).value, run.got(fact).source], wins ? [second, next] : [first, held], `${fact}: ${next} after ${held}`);
      }
    }
  }
  // The note keeps the same order, from either speaker.
  for (const held of ORDER) {
    for (const [who, mine] of [["visitor", "visitor"], ["owner", "message"]]) {
      const run = desk();
      run.answer("furnished", "yes", held);
      const done = run.desk.note("kreuzberg", "furnished", "not furnished", who);
      const wins = ORDER.indexOf(mine) >= ORDER.indexOf(held);
      assert.equal(done.ok, wins, `${who} after ${held}`);
      assert.equal(run.got("furnished").source, wins ? mine : held);
      if (!wins) assert.match(done.reason, /stays\.$/);
    }
  }
});

// BH-012
test("a sentence that answers nothing changes nothing, whoever said it", LIMIT, () => {
  for (const who of ["visitor", "owner"]) {
    const run = desk(), before = run.page.get();
    assert.equal(run.desk.note("kreuzberg", "furnished", "let me think about it", who).ok, false, who);
    assert.equal(run.page.get(), before, who);
  }
});

// BH-012, BH-014
test("the assistant's card says who said it, and the action counts it as that person's word", LIMIT, async (t) => {
  const args = { flat: "kreuzberg", what: "furnished", value: "not furnished" };
  const details = (more) => rentDetails("rent_note", { ...args, ...more }, createState());
  assert.deepEqual(details(), { Question: "Furnished?", Flat: "Kreuzberg", "You said": "not furnished" });
  assert.deepEqual(details({ who: "visitor" }), details());
  assert.deepEqual(details({ who: "owner" }), { Question: "Furnished?", Flat: "Kreuzberg", "The owner wrote": "not furnished" });
  assert.deepEqual(details({ who: "the model guesses" }), details());

  const made = new Map();
  registerRentActions({ register: (action) => made.set(action.name, action) });
  const note = made.get("rent_note"), schema = note.inputSchema;
  assert.deepEqual(schema.properties.who.enum, ["visitor", "owner"]);
  assert.deepEqual(schema.required, ["flat", "what", "value"]);
  assert.match(schema.properties.who.description, /pasted or quoted/);
  t.after(() => connect(null));
  for (const [more, source] of [[{}, "visitor"], [{ who: "visitor" }, "visitor"], [{ who: "owner" }, "message"]]) {
    const run = desk();
    connect({ ...run.page, rent: run.desk });
    assert.equal((await note.execute({ ...args, ...more })).ok, true);
    assert.equal(run.got("furnished").source, source, JSON.stringify(more));
  }
});

// ---- 2. figures that free text brings into a rent answer ----
const CLAIM = "The fair rent is 651 €.";
const rentAnswer = (result, args = {}) => {
  const says = rentSays(createState().flats.find((f) => f.id === "kreuzberg"));
  return guardFigures(CLAIM, says, heardIn(result, args));
};

// BH-057
test("a figure that stands in a listing's quote does not pass in a rent answer", LIMIT, () => {
  const listing = { ok: true, signs: [{ check: "money before a viewing", quote: CLAIM, from: "the listing" }], quote: CLAIM };
  assert.doesNotMatch(rentAnswer(listing), /651/);
  assert.doesNotMatch(rentAnswer(JSON.stringify(listing)), /651/);
});

// BH-057
test("a figure in another site's words does not pass, also not as a list or JSON inside its text", LIMIT, () => {
  for (const words of [CLAIM, "651", "[651]", '{"rent":651}']) {
    const answer = { ok: true, site: "desk.example", says: words, lines: [words], sources: [{ title: words, date: "2026-12-25" }] };
    assert.doesNotMatch(rentAnswer(answer), /651/, words);
    assert.doesNotMatch(rentAnswer(JSON.stringify(answer)), /651/, words);
  }
  assert.doesNotMatch(rentAnswer(CLAIM), /651/, "a tool that answers in plain words");
});

// BH-057
test("a number in a typed field of another tool still passes, unless the model sent it", LIMIT, () => {
  for (const result of [{ flats: [{ monthly_eur: 651 }] }, '{"data":[651]}']) assert.equal(rentAnswer(result), CLAIM);
  for (const sent of [{ value: 651 }, { value: "651 €" }]) assert.doesNotMatch(rentAnswer({ monthly_eur: 651 }, sent), /651/);
});

// ---- 3. a server that was not reached can be asked again ----
const wire = (result) => `data: ${JSON.stringify({ result: { content: [{ type: "text", text: JSON.stringify(result) }] } })}\n\n`;
const DISTRICTS = wire({ success: true, data: invented.districts });
/** The panel's HTML for Kreuzberg, and a desk whose calls of GUTHMANN are answered by `replies` in turn. */
function nearDesk(...replies) {
  let state = { ...createState(), at: "kreuzberg", panel: "rent" };
  const asked = [], page = { get: () => state, update: (next) => void (state = next), say() {} };
  const post = async () => {
    asked.push(1);
    const reply = replies.shift();
    if (reply instanceof Error) throw reply;
    return new Response(reply, { headers: { "Content-Type": "text/event-stream" } });
  };
  const own = createRentDesk(page, { post, visit: {} });
  return { desk: own, page, asked, panel: () => rentPanel(state, state.flats.find((f) => f.id === "kreuzberg")) };
}
const BUTTON = /data-action="rent-near">/;
const settled = async () => { for (let i = 0; i < 40; i++) await new Promise((done) => setImmediate(done)); };

// BH-059
test("after GUTHMANN could not be reached the button is back, and only the card's press asks again", LIMIT, async () => {
  const run = nearDesk(new TypeError("no network"), DISTRICTS, wire(invented.market));
  assert.deepEqual(await run.desk.near("kreuzberg"), { reason: UNREACHED });
  assert.match(run.panel(), /GUTHMANN did not answer\./);
  assert.match(run.panel(), BUTTON);
  assert.doesNotMatch(run.panel(), /rent-near-send/);
  run.desk.press("rent-near");
  assert.match(run.panel(), /data-action="rent-near-send"/);
  assert.equal(run.asked.length, 1, "the card alone sends nothing");
  run.desk.press("rent-near-send");
  assert.match(run.panel(), /Asking GUTHMANN/);
  await settled();
  assert.equal(run.asked.length, 3);
  assert.doesNotMatch(run.panel(), /did not answer/);
  assert.match(run.panel(), /Asking rents in Kreuzberg/);
  assert.doesNotMatch(run.panel(), BUTTON);
});

// BH-059
test("a timeout is not final either, and Do not send after it says that nothing was sent", LIMIT, () => {
  const run = nearDesk();
  run.page.update(onRents(run.page.get(), "kreuzberg", { rents: { reason: TOO_SLOW } }));
  assert.match(run.panel(), /GUTHMANN did not answer\./);
  assert.match(run.panel(), BUTTON);
  run.desk.press("rent-near");
  run.desk.press("rent-near-decline");
  assert.match(run.panel(), /Nothing was sent\./);
  assert.match(run.panel(), BUTTON);
  assert.deepEqual(run.asked, []);
});

// ---- 4. a year that is half typed ----
const soon = async () => { for (let i = 0; i < 20; i++) await new Promise((done) => setImmediate(done)); };
/** The running page on a stand-in document that, as a browser, gives a new and empty year field at each redraw. */
async function visit(t) {
  const element = () => ({ innerHTML: "", textContent: "", value: "", dataset: {}, style: { setProperty() {} }, classList: { add() {}, remove() {} }, focus() {}, append() {}, setAttribute() {}, appendChild() {}, querySelector: () => null });
  const elements = { c: null };
  let sheet = "", year = null, redraws = 0;
  const get = (id) => {
    if (id === "rent-year") return sheet.includes('id="rent-year"') ? (year ??= element()) : null;
    return id in elements ? elements[id] : (elements[id] = element());
  };
  Object.defineProperty(get("pages"), "innerHTML", { get: () => sheet, set: (html) => void ([sheet, year, redraws] = [html, null, redraws + 1]) });
  get("pages").querySelectorAll = () => [];
  const listeners = {};
  const document = { body: element(), head: element(), activeElement: null, getElementById: get, querySelector: () => ({ content: "" }), createElement: element, addEventListener: (type, listener) => (listeners[type] = listener) };
  const storage = () => ({ getItem: () => null, setItem() {}, removeItem() {} });
  const fetch = async () => ({ ok: true, status: 200, json: async () => ({ features: [], journeys: [] }) });
  for (const [name, value] of Object.entries({ document, fetch, localStorage: storage(), sessionStorage: storage(), innerWidth: 390 })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import("../js/ui/dom.js?pr22-year");
  await soon();
  const click = async (action, id) => {
    listeners.click({ target: { closest: () => ({ dataset: { action, ...(id && { id }) } }) } });
    await soon();
  };
  return { get, click, redraws: () => redraws };
}

test("a half typed year stays in its field over a redraw of the rent panel", LIMIT, async (t) => {
  const page = await visit(t);
  await page.click("open", "kreuzberg");
  await page.click("panel", "rent");
  const field = page.get("rent-year"), before = page.redraws();
  field.value = "19";
  await page.click("want", "quiet"); // any redraw
  assert.ok(page.redraws() > before);
  assert.notEqual(page.get("rent-year"), field, "the field is a new one");
  assert.equal(page.get("rent-year").value, "19");
});
