// The third fix round of pull request 25: no line that the page misreads can make a month too low.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerActions } from "../agents/site-actions.js";
import { connect } from "../agents/page_link.js";
import { leastOf, notUsed, possible, sumOf, UNSORTED } from "../js/cost.js";
import { amount, collect, figuresOn, forCosts, forRents, headOf, warmAfterCosts } from "../js/cost_lines.js";
import { costsIn, readInput } from "../js/read_input.js";
import { addText, correct, createState, rawFields, setWeight, unclearMonth } from "../js/ui/store.js";
import { answerTo, askedOf } from "../js/ui/views/answers.js";
import { cityPanel, cityView } from "../js/ui/views/city.js";

const LIMIT = { timeout: 8_000 };
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const PLACE = "Karl-Marx-Allee 90, 10243 Berlin\nWohnfläche: 60 m²\n";
const read = (lines) => { const { rent, service, heat, warm } = readInput(PLACE + lines).flat; return { rent, service, heat, warm }; };
const month = (lines) => {
  const state = addText(createState(), PLACE + lines), flat = state.flats.at(-1);
  return { state, flat, value: flat.facts.monthly_eur?.value, range: unclearMonth(flat)?.range, panel: words(cityPanel(flat, "money")), tile: words(cityView(flat, null, null, null).split('data-id="money"')[1].split("</button>")[0]) };
};
/** The page's actions beside a state that can be changed, and the figures that the assistant's card gets. */
function agent(t) {
  const actions = new Map(), page = { state: undefined, given: [] };
  registerActions({ register: (a) => actions.set(a.name, a) });
  connect({ get: () => page.state, update: (next) => (page.state = next), figures: (list) => (page.given = list) });
  t.after(() => connect(null));
  page.row = async (state) => { page.state = state; return (await actions.get("get_comparison").execute({})).ranking.find((r) => r.id === "added-1"); };
  return page;
}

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

// ---- 2 and 5. a warm rent that cannot be one, and the older ways to a month ----
test("a warm rent below the cold rent is not used, and the panel says so", LIMIT, () => {
  const out = month("Kaltmiete: 700 €\nWarmmiete: 250 €");
  assert.equal(out.value, undefined);
  assert.match(out.panel, /The listing's warm rent \(250 €\) is lower than its cold rent: not used\./);
  const parts = month("Kaltmiete: 700 €\nNebenkosten: 120 €\nHeizkosten: 80 €\nWarmmiete: 250 €");
  assert.equal(parts.value, 900);
  assert.match(parts.panel, /900 € a month, all in.*\(250 €\) is lower than its cold rent: not used\./);
});

test("a warm rent below the cold rent and the costs is not used either, also where heating is in the service charges", LIMIT, () => {
  const exact = month("Kaltmiete: 700 €\nNebenkosten inkl. Heizkosten: 200 €\nWarmmiete: 850 €");
  assert.equal(exact.value, 900);
  assert.match(exact.panel, /The listing's warm rent \(850 €\) is lower than its cold rent and the costs it names: not used\./);
  assert.equal(month("Kaltmiete: 700 €\nNebenkosten: 200 €\nWarmmiete: 850 €").value, undefined);
  assert.equal(month("Kaltmiete: 700 €\nNebenkosten: 200 €\nWarmmiete: 900 €").value, 900);
  assert.equal(notUsed({ rent: 700 }), "");
  assert.equal(notUsed({ refused: 100 }), "The listing's warm rent (100 €) is lower than the costs it names: not used.");
});

test("the estimate with averages is not shown where the listing's own costs are higher", LIMIT, () => {
  assert.ok(month("Kaltmiete: 700 €\nNebenkosten: 120 €\nFernwärme").value > 820);
  assert.equal(month("Kaltmiete: 700 €\nNebenkosten: 400 €\nFernwärme").value, undefined);
  assert.equal(leastOf({ rent: 700, service: 400 }, "Kaltmiete: 700 €\nNebenkosten: 400 €"), 1100);
  assert.deepEqual([possible(1099, { rent: 700, service: 400 }, "Nebenkosten: 400 €"), possible(1100, { rent: 700, service: 400 }, "Nebenkosten: 400 €")], [false, true]);
});

test("a corrected cold rent moves the warm rent, and never leaves a month below it", LIMIT, () => {
  const { state, flat } = month("Kaltmiete: 700 €\nWarmmiete: 900 €");
  const at = (next) => next.flats.find((f) => f.id === flat.id);
  const moved = at(correct(state, flat.id, "rent", "750"));
  assert.equal(moved.facts.monthly_eur.value, 950);
  assert.equal(rawFields(moved).warm, 950);
  const asked = month("690 €\nWohnung"), warm = correct(asked.state, asked.flat.id, "warm", "690");
  assert.equal(at(warm).facts.monthly_eur.value, 690);
  assert.equal(at(correct(warm, asked.flat.id, "rent", "800")).facts.monthly_eur, undefined);
});

// ---- 3. every figure counts ----
test("costs that the page cannot sort give no sum: the parts as read, one sentence, and a range up to all of them", LIMIT, () => {
  for (const [lines, range] of [
    ["Nebenkosten (kalt): 150 €\nNebenkosten (warm): 90 €", [850, 940]],
    ["Nebenkosten: 150 €\nHeizkosten: 90 €\nWarmwasser: 30 €", [850, 970]],
    ["Nebenkosten ab 150 €\nHeizkosten: 90 €", [850, 940]],
    ["Heizung: 80 €\nHeizkosten: 90 €", [790, 870]],
    ["Nebenkosten: 150 €, Stellplatz 50 €", [850, 900]],
    ["Nebenkosten kalt 150 €, warm 90 €", [850, 940]],
  ]) {
    const out = month(`Kaltmiete: 700 €\n${lines}`);
    assert.equal(out.value, undefined, lines);
    assert.deepEqual(out.range, range, lines);
    assert.ok(out.panel.includes(UNSORTED) && out.panel.includes("Cold rent: 700 €."), out.panel);
  }
  assert.equal(UNSORTED, "The listing does not say clearly what a month costs in all.");
  assert.match(month("Kaltmiete: 700 €\nNebenkosten (kalt): 150 €\nNebenkosten (warm): 90 €").panel, /Service charges \(cold\): 150 €\. Service charges \(warm\): 90 €\./);
});

test("two cold rents give no single sum", LIMIT, () => {
  assert.deepEqual(sumOf({ rent: 700, service: 120, heat: 80 }, "Kaltmiete: 700 €\nKaltmiete: 800 €\nNebenkosten: 120 €\nHeizkosten: 80 €").range, [820, 1000]);
});

test("a figure that the page repeats in the same words counts once", LIMIT, () => {
  assert.equal(month("700 € Kaltmiete\n120 € NK\nKaltmiete: 700 €\nNebenkosten: 120 €\nHeizkosten: 80 €").value, 900);
  assert.deepEqual(month("Kaltmiete: 700 €\nNebenkosten (kalt): 90 €\nNebenkosten (warm): 90 €").range, [790, 880]);
});
