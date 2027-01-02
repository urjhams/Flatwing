// The points an independent check found in part A: a date, a room and a cost, each said only as the listing says it.
import assert from "node:assert/strict";
import { test } from "../../../scripts/waiting.mjs";
import { buildingUntil, readyDate } from "../js/read_input.js";
import { roomKind } from "../js/listing/check/plan_rooms.js";
import { offeredQuestions } from "../js/tasks/questions.js";
import { addText, createState } from "../js/ui/store.js";
import { fileRow } from "../js/ui/rows.js";
import { costParts } from "../js/ui/views/city.js";
import { flatView } from "../js/ui/views/flat.js";
import { money, moneyOf } from "../js/ui/views/panels/money.js";

const HOME = "Gartenstraße 9, 10115 Berlin\nKaltmiete: 700 €\nWohnfläche: 60 m²\n";
const opened = (text) => { const state = addText(createState(), HOME + text); return { state, flat: state.flats.at(-1) }; };
const page = (text) => flatView({ ...opened(text).state, at: opened(text).flat.id });
const readyLine = (text) => /<p class="sub ready">([^<]*)</.exec(page(text))?.[1];
const today = "2027-01-02";

test("the date of a parking space or a viewing is not the flat's", () => {
  assert.equal(readyDate("Stellplatz verfügbar ab 01.05.2027\nBezugsfrei ab: 01.02.2027"), "2027-02-01");
  assert.equal(readyDate("Bezugsfrei ab: sofort\nTiefgarage frei ab 01.05.2027"), undefined);
  assert.equal(readyDate("Besichtigung frei ab 15.01.2027\nBezugsfrei ab 01.03.2027"), "2027-03-01");
  assert.equal(readyDate("Stellplatz:\nverfügbar ab 01.05.2027"), undefined);
  assert.equal(readyDate("Bezugsfrei ab 01.03.2027\nfrei ab 01.05.2027"), undefined);
  assert.equal(readyLine("Stellplatz verfügbar ab 01.05.2027\nBezugsfrei ab: 01.02.2027"), "Free from 1 Feb 2027");
});

test("words of building work count only for the house, and a year built says that it stands", () => {
  for (const text of ["Bezugsfrei ab: 01.02.2027\nDie U-Bahn-Linie vor dem Haus ist im Bau.", "Bezugsfrei ab: 01.02.2027\nGlasfaser wird derzeit gebaut.",
    "Built in 2021\nAvailable from: 01.02.2027\nA school next door is under construction", "Erbaut: 2021\nBezugsfrei ab: 01.02.2027\nFertigstellung: 03/2027",
    "Altbau von 1905\nBezugsfrei ab: 01.02.2027\nErstbezug: 02/2027 nach Sanierung"]) {
    assert.equal(buildingUntil(text, today), undefined, text);
    assert.ok(!offeredQuestions({ text }).length, text);
  }
  for (const text of ["Year built: 2028\nAvailable from: 01.02.2028", "Baujahr: ca. 2028\nBezugsfrei ab: 01.03.2028", "Baujahr (voraussichtlich): 2028\nBezugsfrei ab: 01.03.2028",
    "Baujahr 2026\nFertigstellung: 09/2027", "Bezugsfrei ab: 01.03.2027\nDer Neubau befindet sich noch in der Bauphase.", "Im Bau\nBezugsfrei ab: 01.03.2027"])
    assert.ok(buildingUntil(text, today), text);
  // A completion date of a standing house is no day the flat is free.
  assert.equal(readyLine("Baujahr: 2021\nFertigstellung: 2031"), undefined);
});

test("the kitchen and the service rooms are no rooms", () => {
  for (const name of ["Kochen", "Hauswirtschaftsraum", "HWR", "Utility room", "Laundry", "Ankleide", "Keller", "Cellar", "Store room", "Lager", "Vorraum", "Treppenhaus"])
    assert.notEqual(roomKind(name), "room", name);
  assert.equal(roomKind("Wohnen/Kochen"), "room");
});

test("a PDF of an unfinished house is quoted in its own words", () => {
  const facts = { address: "Gartenstraße 9, 10115 Berlin", ready: "2031-10-01", building: true };
  const row = fileRow(createState(), "a.pdf", { facts }).rows.at(-1);
  assert.match(row.listing, /Bezugsfrei ab: 01\.10\.2031/);
  assert.doesNotMatch(row.listing, /Fertigstellung/);
  assert.match(offeredQuestions({ text: row.listing })[0].why, /"Bezugsfrei ab: 01\.10\.2031"/);
});

test("the listing's service charges never give way to the average, with no warm rent or a refused one", () => {
  const text = "Nebenkosten: 150 €\nFernwärme";
  for (const more of ["", "\nWarmmiete: 800 €"]) {
    const { flat } = opened(text + more);
    assert.deepEqual(costParts(flat).parts, [700, 150, 93], more);
    const words = money(flat, moneyOf(flat)).replace(/<[^>]*>/g, " ");
    assert.match(words, /Service charges: 150 €\./, more);
    assert.doesNotMatch(words, /116|Service charges(?: average|: \d+ €, an average)/, more);
  }
  // Heating may be in the service charges: no average is added on top, and the listing's figures stand.
  const { flat } = opened(text + "\nHeizkosten in Nebenkosten enthalten");
  assert.equal(flat.facts.monthly_eur, undefined);
  assert.match(money(flat, moneyOf(flat)), /Cold rent: 700 €\. Service charges: 150 €\. What heating adds is not known\./);
});

test("beside a warm rent, heating inside the service charges is said to be in them", () => {
  for (const text of ["Kaltmiete: 700 €\nNebenkosten: 150 €\nHeizkosten: 80 € (in den Nebenkosten enthalten)\nWarmmiete: 850 €", "Kaltmiete: 700 €\nNebenkosten: 230 €\ndavon Heizkosten 80 €\nWarmmiete: 930 €"]) {
    const { flat } = opened(text);
    assert.match(money(flat, moneyOf(flat)), /Heating: 80 €, already in the service charges\./, text);
  }
});
