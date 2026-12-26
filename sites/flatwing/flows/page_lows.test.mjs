// Listings whose lines name a sum that is no cost of a month: a year's heating, and the price of works on the house.
import assert from "node:assert/strict";
import { test } from "node:test";
import { addText, createState } from "../js/ui/store.js";
import { cityOf } from "../js/ui/views/city.js";
import { readInput } from "../js/read_input.js";

const LIMIT = { timeout: 5000 };
const listing = (lines) => `2 Zimmer\nTorstraße 5, 10119 Berlin\nWohnfläche: 60 m²\nKaltmiete: 700 €\nNebenkosten: 150 €\n${lines}`;
const month = (lines) => cityOf(addText(createState(), listing(lines)).flats.find((f) => !f.sample)).money?.value;

test("a year's heating is no cost of a month, wherever the word for the year stands", LIMIT, () => {
  for (const line of ["Heizkosten im Jahr: 960 €", "Heizkosten jährlich: 960 €", "Jährliche Heizkosten: 960 €", "Heizkosten pro Jahr ca. 960 €", "Heating costs per year: 960 €", "Heizkosten: 960 € im Jahr", "Heizkosten: 960 €/Jahr"]) {
    assert.equal(readInput(listing(line)).flat.heat, undefined, line);
    assert.equal(month(line), undefined, `${line}: no sum is made of it`);
    assert.equal(month(`${line}\nWarmmiete: 930 €`), 930, `${line}: the warm rent stands`);
  }
});
test("the year a figure is from makes no yearly figure of it", LIMIT, () => {
  assert.equal(readInput(listing("Heizkosten im Jahr 2024: 80 €")).flat.heat, 80);
  assert.equal(readInput(listing("Heizkosten (Stand Jahr 2024): 80 €")).flat.heat, 80);
});
test("the price of a new heating is no cost of a month", LIMIT, () => {
  for (const line of ["Neue Heizung für 30.000 €", "Heizung neu (30.000 €)", "Einbau einer neuen Heizung: 30.000 €", "Heizung 2023 erneuert, 30.000 €", "New heating for 30,000 €"]) {
    assert.equal(readInput(listing(line)).flat.heat, undefined, line);
    assert.equal(month(`Heizkosten: 80 €\n${line}`), 930, line);
    const alone = month(line);
    assert.ok(alone === undefined || Math.max(...[alone].flat()) < 2000, `${line}: ${alone}`);
  }
});
const BILLED = ["Heizkosten (Abrechnung erfolgt jährlich)", "Heizkosten, Anpassung jährlich", "Heating costs (reconciled annually)", "Heating costs, adjusted annually", "Heizkosten-Vorauszahlung, Abrechnung jährlich"];
test("a warm rent below the listing's own figures is still refused, however its lines are worded", LIMIT, () => {
  assert.notEqual(month("Heizung: 90 € (Einbauküche vorhanden)\nWarmmiete: 860 €"), 860);
  for (const words of [...BILLED, "Heizkosten (jährlich abgerechnet)", "Jährliche Heizkosten-Abrechnung", "Jährliche Heizkostenabrechnung", "Annual heating costs statement"]) {
    assert.notEqual(month(`${words}: 80 €\nWarmmiete: 860 €`), 860, words);
  }
  for (const line of ["Heizung: 1.200 € pro Jahr", "Jährliche Heizung: 1.200 €", "Heizung im Jahr 2024 € 80"]) assert.notEqual(month(`${line}\nWarmmiete: 860 €`), 860, line);
  for (const words of ["Heizkostenabrechnung jährlich", "Heizkostenanpassung jährlich", "Jährliche Heizkostenvorauszahlung", "Jährliche Heizkostenanpassung"]) assert.notEqual(month(`${words}: 80 €\nWarmmiete: 860 €`), 860, words);
  for (const line of ["Nebenkostenabrechnung jährlich: 200 €", "Betriebskostenabrechnung (jährlich): 200 €", "Nebenkostenanpassung jährlich: 200 €", "Nebenkosten (jährlich): 200 € pro Monat"]) {
    const flat = addText(createState(), `2 Zimmer\nTorstraße 5, 10119 Berlin\nKaltmiete: 700 €\n${line}\nWarmmiete: 760 €`).flats.find((f) => !f.sample);
    assert.notEqual(cityOf(flat).money?.value, 760, line);
  }
  for (const words of ["Heizkosten, Abrechnung einmal im Jahr", "Abrechnung der Heizkosten erfolgt jährlich", "Heating costs (billed once a year)", "Heizkosten, statement issued annually"]) assert.notEqual(month(`${words}: 80 €\nWarmmiete: 860 €`), 860, words);
  const charges = addText(createState(), "2 Zimmer\nTorstraße 5, 10119 Berlin\nKaltmiete: 700 €\nNebenkosten (Abrechnung erfolgt jährlich): 200 €\nWarmmiete: 860 €").flats.find((f) => !f.sample);
  assert.notEqual(cityOf(charges).money?.value, 860);
});
test("an honest line about the heating is read as before, whatever else it says", LIMIT, () => {
  for (const line of ["Heizung: 80 €", "Heizung: 80 € (Einbauküche vorhanden)", "Heizung neu: 80 €", "Heating 80 € (neu installiert)", "New building, heating: 80 €", "Modernisierungsumlage Heizung: 80 €",
    "Heizkosten (jährliche Abrechnung): 80 €", "Heizkosten, jährlich abgerechnet: 80 €", "Heating costs (annual settlement): 80 €", "Heating costs, settled yearly: 80 €", ...BILLED.map((words) => `${words}: 80 €`), "Heizkosten: 80 € (jährliche Abrechnung)", "Heizkosten im Jahr 2024: 80 €"]) {
    assert.equal(readInput(listing(line)).flat.heat, 80, line);
    assert.notEqual(month(line), undefined, line);
  }
});
