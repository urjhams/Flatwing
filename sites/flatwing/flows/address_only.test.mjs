// D-015: a flat that has only an address has no owner and no listing to ask about. An owner question says that there is
// no data, adds what holds in general where something does, and offers one next step: add the listing text. A listing
// pasted while such a flat is open is attached to it. A flat with a listing and the samples behave as before.
import test from "node:test";
import assert from "node:assert/strict";
import { addText, createState, found, open, openAsk, openPanel } from "../js/ui/store.js";
import { fitView } from "../js/ui/views/fit.js";
import { flatView } from "../js/ui/views/flat.js";

const LIMIT = { timeout: 5000 };
const LABEL = "Oranienstraße 25, 10999 Kreuzberg";
const MATCH = { id: "a1", label: LABEL, district: "Kreuzberg", area: "020101", at: [392000, 5818000] };
const HINT = "Solid buttons show. Dashed ones need the owner. Add the listing text and I can help you ask.";
const NEXT = "Add the listing text";

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
/** A state with one flat added by its address only, found and open. */
const addressFlat = () => found(addText(createState(), "Oranienstraße 25, 10999 Berlin"), "added-1", [MATCH]);
/** The panel a view shows, without what stands around it. */
const panel = (html) => (/<div class="pan">[\s\S]*?(?=<h3|<details|$)/.exec(html)?.[0] ?? "").replace(/<button class="lnk" data-action="undo">Undo<\/button>/, "");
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
  "General tenancy law in Germany: Federal Court of Justice, VIII ZR 340/06 (2007) and VIII ZR 168/12 (2013).",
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

test("the owner tiles of an address-only flat say needs the listing, and the hint says why", LIMIT, () => {
  const html = flatView(addressFlat());
  const tiles = [...html.matchAll(/<button class="tile q[^>]*>[\s\S]*?<\/button>/g)].map(([tile]) => words(tile)).filter((t) => !/looking|Add plan/.test(t));
  assert.equal(tiles.filter((t) => t.endsWith("needs the listing")).length, 5);
  assert.ok(!words(html).includes("by message"));
  assert.ok(words(html).includes(HINT));
});

test("a sample and a pasted listing keep their tiles, their hint and their message", LIMIT, () => {
  const pasted = addText(createState(), "Wohnung in der Turmstraße 21, 10559 Berlin\nKaltmiete: 700 €\n60 m²");
  for (const state of [open(createState(), "marzahn"), pasted]) {
    const html = flatView(state);
    assert.ok(!words(html).includes("needs the listing"));
    assert.ok(words(html).includes("write the message for you"));
    assert.match(asked("pets", state), /Copy the message/);
  }
});
