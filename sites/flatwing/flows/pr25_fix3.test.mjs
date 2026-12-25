// The third fix round of pull request 25: no line that the page misreads can make a month too low.
import { test } from "node:test";
import assert from "node:assert/strict";
import { amount, collect, figuresOn, forCosts, forRents, headOf, warmAfterCosts } from "../js/cost_lines.js";
import { costsIn, readInput } from "../js/read_input.js";
import { addText, createState } from "../js/ui/store.js";

const LIMIT = { timeout: 8_000 };
const PLACE = "Karl-Marx-Allee 90, 10243 Berlin\nWohnfläche: 60 m²\n";
const read = (lines) => { const { rent, service, heat, warm } = readInput(PLACE + lines).flat; return { rent, service, heat, warm }; };
const month = (lines) => ({ value: addText(createState(), PLACE + lines).flats.at(-1).facts.monthly_eur?.value });

// ---- 1. what is a rent and what is a cost ----
test("on a line about a cost, warm and kalt describe the cost and are never a rent", LIMIT, () => {
  for (const [line, want] of [
    ["Nebenkosten warm 250 €", { service: 250 }], ["Nebenkosten (warm): 90 €", { service: 90 }], ["Nebenkosten: 250 € warm", { service: 250 }],
    ["250 € Nebenkosten warm", { service: 250 }], ["250 € warme Nebenkosten", { service: 250 }], ["NK kalt: 150 €", { service: 150 }], ["Nebenkosten (kalt)\n150 €", { service: 150 }],
    ["Nebenkosten (warm)\n150 €", { service: 150 }], ["Betriebskosten mtl. ca. 150 € kalt", { service: 150 }], ["Nebenkosten zur Kaltmiete: 150 €", { service: 150 }],
    ["Service charges (cold): €150", {}], ["Utilities 150 € warm", {}], ["Service charges 150 € cold", { service: 150 }],
  ]) {
    const got = read(line);
    assert.equal(got.rent, undefined, line);
    assert.equal(got.warm, undefined, line);
    if (want.service) assert.equal(got.service, want.service, line);
    assert.equal(month(line).value, undefined, line);
  }
});

test("the plain words for a cost are read with their figure", LIMIT, () => {
  for (const [line, field, value] of [
    ["Heiz- und Warmwasserkosten: 80 €", "heat", 80], ["Heizung: 80 €", "heat", 80], ["Heizung ca. 80 € mtl.", "heat", 80], ["80 € Heizung", "heat", 80], ["Heating: €80", "heat", 80],
    ["Umlagen: 120 €", "service", 120], ["BK: 120 €", "service", 120], ["Nebenkosten: 120 €/Monat", "service", 120], ["Nebenkosten: 120,- €", "service", 120], ["Utilities: €120", "service", 120],
  ]) assert.equal(read(line)[field], value, line);
});

test("a warm rent is read from a rent's own label", LIMIT, () => {
  for (const label of ["Warmmiete", "Gesamtmiete", "Bruttomiete", "Bruttowarmmiete", "Miete warm", "Miete (warm)", "Miete inkl. Nebenkosten", "Warm rent", "Total rent", "Rent including utilities"]) {
    const got = read(`Kaltmiete: 700 €\n${label}: 900 €`);
    assert.deepEqual([got.rent, got.warm, got.service], [700, 900, undefined], label);
  }
  assert.equal(read("Kaltmiete: 700 €\nNK 120 €, warm 900 €").warm, 900);
  assert.equal(read("Heizung: Fernwärme, 900 € warm").warm, 900);
});

test("what stands beside a cost word but is none: a deposit, a price per area, new heating", LIMIT, () => {
  assert.deepEqual(costsIn("Kaltmiete: 700 €\nNebenkosten 120 €, Kaution 2.100 €\nBetriebskosten: 2 €/m²\nNeue Heizung für 5.000 € eingebaut").costs.map((c) => c.value), [120]);
});

test("the words of a line are cut to their own figures", LIMIT, () => {
  const cut = (line) => figuresOn(line).map((f) => [f.value, f.head]);
  assert.deepEqual(cut("700 € kalt zzgl. 120 € NK und 80 € Heizkosten"), [[700, "bare"], [120, "cost"], [80, "cost"]]);
  assert.deepEqual(cut("Kaltmiete 700 € Nebenkosten 120 € Kaution 2.100 €"), [[700, "cold"], [120, "cost"], [2100, "none"]]);
  assert.deepEqual([amount("1.200,50 €"), amount("€1,200.50"), amount("150,- €")], [1200.5, 1200.5, 150]);
  assert.deepEqual(["Nebenkosten zur Miete", "Heizung", "warm inkl. NK", "Miete inkl. NK", "Balkon"].map(headOf), ["cost", "weak", "bare", "plain", undefined]);
  assert.deepEqual(forRents("Nebenkosten warm 90 €"), ["Nebenkosten ~ 90 €"]);
  assert.equal(forCosts("Miete inkl. Nebenkosten: 850 €"), "Miete inkl. ~: 850 €");
  assert.equal(warmAfterCosts(["NK 120 €, warm 900 €"], 700), 900);
  assert.equal(warmAfterCosts(["NK kalt 120 €, warm 90 €"], 700), undefined);
  assert.deepEqual(collect(["Nebenkosten: 120 €", "Kaltmiete"], { rent: 700 }, () => "700 €").colds, [700]);
});
