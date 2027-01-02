// D-015: a flat that has only an address has no owner and no listing to ask about. An owner question says that there is
// no data, adds what holds in general where something does, and offers one next step: add the listing text. A listing
// pasted while such a flat is open is attached to it. A flat with a listing and the samples behave as before.
import test from "node:test";
import assert from "node:assert/strict";
import { addText, checkFlat, createState, fieldsOf, found, open, openAsk, openPanel, undo } from "../js/ui/store.js";
import { fitView } from "../js/ui/views/fit.js";
import { flatView } from "../js/ui/views/flat.js";
import { registerActions } from "../agents/site-actions.js";
import { connect } from "../agents/page_link.js";
import { allView } from "../js/ui/views/all.js";
import { test as waiting } from "../../../scripts/waiting.mjs";
import { atViewing, noMessage } from "./viewing.mjs";

const LIMIT = { timeout: 5000 };
/** The prepared message and its tool go (BH-274): what is asked of a message holds only while there is one. */
const MESSAGES = (() => { const names = new Set(); registerActions({ register: (a) => names.add(a.name) }); return names.has("write_message"); })();
const LABEL = "Oranienstraße 25, 10999 Kreuzberg";
const MATCH = { id: "a1", label: LABEL, district: "Kreuzberg", area: "020101", at: [392000, 5818000] };
const NEXT = "Add the listing text";

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
/** A state with one flat added by its address only, found and open. */
const addressFlat = () => found(addText(createState(), "Oranienstraße 25, 10999 Berlin"), "added-1", [MATCH]);
/** The panel a view shows, without what stands around it. */
const panel = (html) => (/<div class="pan">[\s\S]*?(?=<p class="say"|<h3|<details|$)/.exec(html)?.[0] ?? "").replace(/<button class="lnk" data-action="undo">Undo<\/button>/, "");
const asked = (fact, state = addressFlat()) => panel(flatView(openAsk(state, { fact })));
/** Nothing of the message, the code, the answer card or the reply. */
const offersNothing = (html) => {
  assert.doesNotMatch(html, /Copy the message|data-action="(copy|code|adno|read|send)"|answer card|<textarea|<input|<a /);
  assert.ok(!html.includes(String.fromCharCode(8212)), "no em dash");
};

const PETS = [
  "Pets allowed?",
  "I have no data on this for this flat. There is only an address, so there is no owner to ask yet.",
  "In general, not about this flat",
  "Small animals such as hamsters need no permission. A cat or a dog usually needs the owner's consent. A standard contract cannot rule out every cat and dog.",
  "A public source: General tenancy law in Germany: Federal Court of Justice, VIII ZR 340/06 (2007) and VIII ZR 168/12 (2013).",
  "Only the owner can confirm it.",
  NEXT,
  "I look for a line about pets, then help you ask.",
].join(" ");
const OFFER = [
  "Really on offer?",
  "I can't tell. The city knows the house, but not whether a flat in it is free. There is no listing to check yet.",
  "In general, not about this flat",
  "See the flat and meet the owner before you pay anything or send a copy of your ID.",
  "Only the owner can confirm it.",
  NEXT,
  "I compare it with the house, then help you ask.",
].join(" ");
const SIDE = [
  "Bedroom side",
  "I have no data on this for this flat. The city knows the walls of the house, not the rooms behind them.",
  "In general, not about this flat",
  "A room away from the street is often quieter at night. The first tile below shows the night noise at the walls.",
  "The owner or a floor plan can confirm it.",
  NEXT,
  "I look for a line about the bedroom, then help you ask.",
].join(" ");

test("pets and the bedroom of an address-only flat answer in three parts and offer no message", LIMIT, () => {
  for (const [fact, says] of [["pets", PETS], ["side", SIDE]]) {
    const html = asked(fact);
    assert.equal(words(html), says);
    assert.match(html, /<div class="general">/);
    assert.match(html, /data-action="shut"/);
    offersNothing(html);
  }
});

test("Really on offer? of an address-only flat answers in the same three parts", LIMIT, () => {
  const state = addressFlat();
  for (const html of [panel(fitView(openPanel(state, "offer"))), asked("genuine", state)]) {
    assert.equal(words(html), OFFER);
    offersNothing(html);
  }
});

test("the other owner questions of an address-only flat have the first sentence and the button", LIMIT, () => {
  for (const [fact, title] of [["viewings", "See it"], ["heating", "Heating works?"], ["floor", "Which floor?"]]) {
    const html = asked(fact);
    assert.equal(words(html), `${title} I have no data on this for this flat. ${NEXT}`);
    offersNothing(html);
  }
});

test("an address-only flat that got an answer shows the answer", LIMIT, () => {
  const state = addressFlat();
  const answered = { ...state, flats: state.flats.map((f) => (f.id === "added-1" ? { ...f, got: { pets: { value: "yes", by: "the owner, by message", date: "2026-12-25" } } } : f)) };
  assert.match(words(asked("pets", answered)), /Pets: yes/);
  assert.doesNotMatch(words(asked("pets", answered)), /I have no data/);
});

test("the owner tiles of an address-only flat say needs the listing", LIMIT, () => {
  const html = flatView(addressFlat());
  const tiles = [...html.matchAll(/<button class="tile q[^>]*>[\s\S]*?<\/button>/g)].map(([tile]) => words(tile)).filter((t) => !/looking|Add plan/.test(t));
  assert.equal(tiles.filter((t) => t.endsWith("needs the listing")).length, 5);
  assert.ok(!words(html).includes("by message"));
});

waiting("a sample and a pasted listing keep their tiles, and their question stands to check at the viewing, with no message (BH-010)", LIMIT, () => {
  const pasted = addText(createState(), "Wohnung in der Turmstraße 21, 10559 Berlin\nKaltmiete: 700 €\n60 m²");
  for (const state of [open(createState(), "marzahn"), pasted]) {
    const html = flatView(state);
    assert.ok(!words(html).includes("needs the listing"));
    assert.ok(!words(html).includes("write the message for you"));
    atViewing(asked("pets", state), /pets|cat|dog/i);
  }
});

/** The page's state after one question for all flats. */
const forAll = (state, fact) => ({ ...open(state, "list"), all: { id: 1, fact, fixed: true, cards: [], notes: [], sending: null, flight: null, declined: [], shut: false } });

// BH-026
waiting("Ask all flats names an address-only flat as needs the listing and writes no message for it (BH-026)", LIMIT, () => {
  const state = open(addressFlat(), "samples"); // D-014: other flats are listed beside it once the samples are shown
  const html = allView(forAll(state, "pets"));
  const lane = words(/<section class="lane[^>]*data-flat="added-1"[\s\S]*?<\/section>/.exec(html)[0]);
  assert.match(lane, /needs the listing/);
  assert.doesNotMatch(lane, /message|you send it/i);
  assert.doesNotMatch(html, /Message for Oranienstraße 25|data-action="all-copy" data-id="added-1"/);
  noMessage(html);
  atViewing(flatView(open(state, "marzahn")), /pets|cat|dog/i);
});

/** The page's agent actions on a state. */
function agent(t, start) {
  let state = start;
  const shown = [];
  connect({ get: () => state, update: (next) => (state = next), askOne: (...args) => shown.push(args), askEvery: (...args) => shown.push(args) });
  t.after(() => connect(null));
  const actions = {};
  registerActions({ register: (action) => (actions[action.name] = action.execute) });
  return { actions, shown, state: () => state };
}

test("the agent's owner question on an address-only flat says there is no listing and no owner, and sends nothing", LIMIT, async (t) => {
  const before = open(addressFlat(), "samples"); // D-014: other flats are listed beside it once the samples are shown
  const page = agent(t, before);
  const reply = await page.actions.ask_owner({ flat: "added-1", fact: "pets" });
  assert.equal(reply.ok, true);
  assert.equal(reply.sent, "Nothing was sent. Oranienstraße 25 has only an address: there is no listing and no owner to ask yet.");
  assert.deepEqual([reply.answers, reply.messages ?? []], [[], []]);
  assert.deepEqual(page.shown, [["added-1", "pets"]], "the page shows the same panel");
  assert.equal(page.state(), before);

  const all = await page.actions.ask_all({ fact: "pets" });
  assert.ok(!(all.messages ?? []).some((m) => m.flat === "added-1"));
  if (MESSAGES) assert.ok(all.messages.length, "the other flats keep theirs");
  assert.match(all.sent, /Oranienstraße 25 has only an address/);

  const sample = await page.actions.ask_owner({ flat: "marzahn", fact: "pets" });
  assert.doesNotMatch(sample.sent, /only an address/);
  if (MESSAGES) assert.equal(sample.messages.length + sample.answers.length > 0, true);
});

const FIGURES = "Kaltmiete: 700 €\n60 m²\n3. OG\nAnbieter: Frau Weber, privat\nHaustiere sind erlaubt.";
const paste = (state, text) => addText(state, text, { attach: state.at });
const added = (state) => state.flats.filter((f) => !f.sample);

waiting("a pasted listing that names no address is attached to the open address-only flat (BH-010)", LIMIT, () => {
  const before = addressFlat();
  const state = paste(before, FIGURES);
  assert.equal(added(state).length, 1);
  const [flat] = added(state);
  assert.deepEqual([state.at, flat.id, flat.name, flat.address.label, state.next], ["added-1", "added-1", "Oranienstraße 25", LABEL, before.next]);
  assert.deepEqual([flat.text, flat.rent, flat.size, fieldsOf(flat).floor], [FIGURES, 700, 60, 3]);
  assert.ok(checkFlat(flat), "it is checked like any listing");
  const html = flatView(state);
  assert.ok(!words(html).includes("needs the listing"));
  // BH-326: no line under a question names a person. A private owner has no agent, and the section says so.
  assert.doesNotMatch(words(html), /Frau Weber/);
  assert.match(words(html), /This owner has no agent yet\./);
  assert.match(asked("pets", state), /Haustiere sind erlaubt/);
  noMessage(asked("pets", state));
  atViewing(flatView(state), /./);
  assert.match(words(fitView(openPanel(state, "offer"))), /Ask the owner[\s\S]*Read from the listing/);
  assert.equal(added(undo(state))[0].text, undefined, "Undo takes the listing off again");
});

test("a pasted listing that names the same address is attached too", LIMIT, () => {
  for (const address of ["Oranienstr. 25, 10999 Berlin", "Oranienstraße 25\n10999 Berlin", "10999 Berlin Kreuzberg"]) {
    const state = paste(addressFlat(), `Schöne Wohnung\n${address}\nWarmmiete: 900 €`);
    assert.equal(added(state).length, 1, address);
    assert.equal(added(state)[0].facts.monthly_eur.value, 900, address);
  }
});

test("a pasted listing with another address becomes a new flat", LIMIT, () => {
  for (const address of ["Leipziger Straße 47, 10117 Berlin", "Oranienstraße 26, 10999 Berlin", "Leipziger Straße\n10117 Berlin", "10117 Berlin"]) {
    const state = paste(addressFlat(), `Schöne Wohnung\n${address}\nWarmmiete: 900 €`);
    assert.equal(added(state).length, 2, address);
    assert.equal(added(state)[0].text, undefined, address);
  }
});

test("a listing is attached to no sample and to no flat that has one already", LIMIT, () => {
  const sample = paste(open(createState(), "marzahn"), FIGURES);
  assert.equal(added(sample).length, 1);
  assert.equal(sample.flats.find((f) => f.id === "marzahn").text, createState().flats.find((f) => f.id === "marzahn").text);
  const twice = paste(paste(addressFlat(), FIGURES), "Kaltmiete: 800 €\n70 m²");
  assert.deepEqual(added(twice).map((f) => f.rent), [700, 800]);
});

// ---- the running page ----
const HOUSE = { geometry: { type: "Point", coordinates: [392000, 5818000] }, properties: { adressid: "a1", str_name: "Oranienstraße", hnr: 25, plz: "10999", ort_name: "Kreuzberg", plr_nr: "02010100" } };
const soon = async () => {
  for (let i = 0; i < 30; i++) await new Promise((done) => setImmediate(done));
};
let visits = 0;
/** The real js/ui/dom.js on a stand-in page, with the address-only flat added and open. */
async function visit(t) {
  const element = () => ({ innerHTML: "", textContent: "", value: "", placeholder: "", focused: 0, classList: { add() {}, remove() {}, toggle() {} }, focus() { this.focused++; } });
  const elements = { land: element(), pages: element(), isle: element(), q: element(), go: element() };
  const listeners = {}, meta = { content: "" };
  const document = { body: { className: "night land" }, getElementById: (id) => elements[id], querySelector: () => meta, addEventListener: (type, listener) => (listeners[type] = listener) };
  const fetch = async () => ({ ok: true, status: 200, json: async () => ({ features: [HOUSE] }) });
  for (const [name, value] of Object.entries({ document, fetch })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import(`../js/ui/dom.js?address_only=${++visits}`);
  const submit = async (text) => {
    elements.q.value = text;
    await listeners.submit({ target: {}, preventDefault() {} });
    await soon();
  };
  const press = async (action, id) => {
    listeners.click({ target: { closest: (selector) => (selector === "[data-action]" ? { dataset: { action, id } } : null) } });
    await soon();
  };
  await submit("Oranienstraße 25, 10999 Berlin");
  assert.match(words(elements.pages.innerHTML), /needs the listing/, "premise: the flat is open");
  return { ...elements, submit, press, shown: () => words(panel(elements.pages.innerHTML)) };
}

test("a question typed into the box, and the arrow with an empty box, open the same answer", LIMIT, async (t) => {
  const page = await visit(t);
  await page.submit("Can I bring my cat?");
  assert.equal(page.shown(), PETS);
  assert.equal(page.q.value, "", "the box is free again");
  await page.press("shut");
  await page.submit("");
  assert.equal(page.shown(), PETS);
  await page.submit("Is it still available?");
  assert.equal(page.shown(), OFFER);
  await page.press("open", "added-1");
  await page.press("ask", "side");
  assert.equal(page.shown(), SIDE);
});

waiting("Add the listing text puts the cursor into the box, and the listing pasted there fills this flat (BH-010)", LIMIT, async (t) => {
  const page = await visit(t);
  assert.equal(page.q.placeholder, "Can I bring my cat?");
  await page.press("ask", "pets");
  await page.press("add-listing");
  assert.equal(page.q.focused > 0, true);
  assert.equal(page.q.placeholder, "Paste the listing text of this flat");
  await page.press("open", "marzahn");
  assert.equal(page.q.placeholder, "Can I bring my cat?", "another flat, the usual words");
  await page.press("open", "added-1");
  await page.press("ask", "pets");
  await page.press("add-listing");
  await page.submit(FIGURES);
  assert.equal(page.q.value, "");
  assert.equal(page.q.placeholder, "Can I bring my cat?");
  assert.match(words(page.pages.innerHTML), /60 m²/);
  assert.doesNotMatch(words(page.pages.innerHTML), /needs the listing/);
  await page.press("ask", "pets");
  atViewing(page.pages.innerHTML, /pets|cat|dog/i);
});
