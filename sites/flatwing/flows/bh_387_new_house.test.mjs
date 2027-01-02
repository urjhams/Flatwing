// The lane "real print" (Quân's additions 2 and 3 of 1 January 2027), the flat's page: a house the city does not know
// yet, and the three kinds of new houses. Three invented flats, no network, no browser.
//   kind 1  ready 2015 to 2024 and in the city's register
//   kind 2  ready 2025 or later, or not in the register (the loft of Gartenstraße 9 A, built 2027)
//   kind 3  a project with a street and no house number, still being built
// A test without an id in its name holds today and has to go on holding.
import assert from "node:assert/strict";
import { test } from "../../../scripts/waiting.mjs";
import { blockAges } from "../js/rent_sources.js";
import * as store from "../js/ui/store.js";
import { flatView, NO_ADDRESS_FOUND } from "../js/ui/views/flat.js";
import { buttons, words } from "./bh_26_page.mjs";

const { addText, checkFlat, createState, found, learned, open } = store;
const listing = (title, address, ...more) => [title, address, "Kaltmiete: 1.489 €", "Nebenkosten: 250 €", "Wohnfläche: 60 m²", "Zimmer: 2", ...more].join("\n");
// The dates are far away on purpose: "not ready yet" is told by today's date.
const KIND_1 = listing("2 Zimmer am Gleisdreieck", "Am Lokdepot 7, 10965 Berlin", "Etage: 2 von 6", "Baujahr: 2019");
const KIND_2 = listing("Erstbezug: Loft im Neubau", "Gartenstraße 9 A, 10115 Berlin", "Etage: 4 von 5", "Baujahr: 2031", "Bezugsfrei ab: 01.09.2031");
const KIND_3 = listing("Neubauprojekt Beispielhof", "Quartiersweg, 10829 Berlin", "Neubau, Fertigstellung 2031", "Bezugsfrei ab: 01.10.2031");
const OLD = listing("Altbau mit Dielen", "Gartenstraße 9 A, 10115 Berlin", "Baujahr: 1962");

const LOKDEPOT = { id: "l7", label: "Am Lokdepot 7, 10965 Kreuzberg", district: "Kreuzberg", area: "02010101", at: [390500, 5817800], lonLat: [13.37, 52.49] };
const NEXT_DOOR = { id: "g9", label: "Gartenstraße 9, 10115 Mitte", district: "Mitte", area: "01100101", at: [390000, 5821000], lonLat: [13.39, 52.53] };
const AGES = { value: blockAges([{ from: 1961, to: 1970, houses: 20 }]), source: "Gebäudealter der Wohngebäude", date: "2015-12-31" };
const KITAS = { value: 4, source: "Kitas in Berlin", date: "2026-11-01" };

const only = (state) => ({ ...state, flats: state.flats.filter((f) => f.id === "added-1") });
const flatOf = (state) => state.flats.find((f) => f.id === "added-1");
const page = (state) => words(flatView(state));
const headline = (state) => words(/<h2>([^]*?)<\/h2>/.exec(flatView(state))?.[1] ?? "");
const pressed = (state, text) => buttons(flatView(state)).filter((b) => b.text === text);
/** The loft, looked up: the register has no 9 A, and number 9 stands next door. */
const unknown = (text = KIND_2) => only(found(addText(createState(), text), "added-1", [], { nextDoor: NEXT_DOOR }));

const NOT_YET = "The city does not have number 9 A yet. The listing says built 2031.";
const USE = "Use number 9 next door for the street";

test("BH-387 a house the city does not know yet opens with the listing's facts and says so, without the false sentence", () => {
  const state = unknown();
  assert.equal(state.at, "added-1", "the flat opens");
  const text = page(state);
  assert.ok(text.includes(NOT_YET), text.slice(0, 300));
  assert.ok(!text.includes(NO_ADDRESS_FOUND), "the address was found in the listing: only the city lacks the house");
  assert.ok(!text.includes("The city's register does not know this address"), "no verdict on the listing");
  assert.ok(text.includes("60 m²") && text.includes("4th floor"), "the facts of the listing");
  assert.equal(pressed(state, USE).length, 1, "one button");
  assert.notEqual(checkFlat(flatOf(state))?.level, "hard", "a missing house is never a red sign for a new building");
});

test("BH-387 number 9 next door lends the street, and never the house", () => {
  assert.equal(typeof store.useNextDoor, "function", "store.js exports useNextDoor(state, flatId)");
  const state = learned(store.useNextDoor(unknown(), "added-1"), "added-1", { kitas: KITAS, ages: AGES }, false);
  const flat = flatOf(state), text = page(state);
  assert.equal(flat.nextDoor?.label, NEXT_DOOR.label);
  assert.equal(flat.address, undefined, "the house of number 9 is not this flat's house: no 3D house, floors, sun, rent or noise from it");
  assert.equal(pressed(state, USE).length, 0, "the button was used");
  assert.ok(text.includes("from number 9 next door"), "what comes from there says so");
  assert.ok(text.includes("new house, not in the city's model yet"), "the place on the map");
  assert.ok(text.includes(NOT_YET));
  assert.doesNotMatch(headline(state), /above the official range|floors?\b.*\bregister/i, "no rent verdict and no floor warning from the neighbour");
  assert.doesNotMatch(text, /€ (?:a month )?above/, "no rent figure at all for a house after 2024");
});

test("BH-391 a project with a street and no house number opens at street level and says so", () => {
  const state = only(addText(createState(), KIND_3));
  assert.equal(state.at, "added-1");
  const text = page(state);
  assert.ok(text.includes("This project has no house number yet"), text.slice(0, 300));
  assert.ok(!text.includes(NO_ADDRESS_FOUND), "the street was read");
  assert.ok(!text.includes("so the house cannot be shown yet"), "the old sentence");
  assert.ok(text.includes("Quartiersweg"), "the street it is shown at");
  assert.notEqual(checkFlat(flatOf(state))?.level, "hard");
});

test('BH-392 a date in the future says "Not ready yet: <date>", and is never a sign against the flat', () => {
  for (const [kind, state, date] of [["kind 2", unknown(), "1 Sep 2031"], ["kind 3", only(addText(createState(), KIND_3)), "1 Oct 2031"]]) {
    assert.ok(page(state).includes("Not ready yet: " + date), kind + ": " + page(state).slice(0, 200));
    const check = checkFlat(flatOf(state));
    assert.notEqual(check?.level, "hard", kind);
    assert.doesNotMatch(JSON.stringify(check?.signs ?? []), /ready|Bezugsfrei|Fertigstellung|Erstbezug|Neubau/i, kind + ": the date is no sign by itself");
  }
  const past = only(open(learned(found(addText(createState(), KIND_1 + "\nBezugsfrei ab: 01.03.2020"), "added-1", [LOKDEPOT]), "added-1", { ages: AGES }, false), "added-1"));
  assert.ok(!page(past).includes("Not ready yet"), "a date that has passed");
});

test("BH-392 an old year on a house the register lacks is a question, not a verdict", () => {
  const state = only(found(addText(createState(), OLD), "added-1", [], { nextDoor: NEXT_DOOR }));
  const text = page(state);
  assert.ok(!text.includes("Check the street and the number."), "the old verdict");
  assert.ok(!text.includes("The listing says built 1962."), "that sentence is for a new building");
  const asked = flatView(state).match(/[^.?!>]*\b9 A\b[^.?!<]*[.?!]/g) ?? [];
  assert.ok(asked.some((sentence) => sentence.trim().endsWith("?")), "a question about number 9 A: " + asked.join(" | "));
  assert.notEqual(checkFlat(flatOf(state))?.level, "hard");
});

// BH-390
test('real print: a house of 2019 in the register works as any house, and "No figure" is no warning and no headline', () => {
  const state = only(open(learned(found(addText(createState(), KIND_1), "added-1", [LOKDEPOT]), "added-1", { ages: AGES, kitas: KITAS }, false), "added-1"));
  assert.equal(flatOf(state).address.label, LOKDEPOT.label);
  assert.doesNotMatch(headline(state), /no figure/i);
  assert.doesNotMatch(flatView(state), /class="[^"]*\b(?:warn|amber|red)\b[^"]*"[^>]*>[^<]*No figure/i);
  assert.ok(!page(state).includes("Not ready yet"));
});

test("BH-390 old city data says its date: the ages of the block are of 31 Dec 2015", () => {
  const state = { ...only(open(learned(found(addText(createState(), KIND_1), "added-1", [LOKDEPOT]), "added-1", { ages: AGES }, false), "added-1")), panel: "rent" };
  assert.ok(page(state).includes("31 Dec 2015"), "beside what the block's ages say");
});
