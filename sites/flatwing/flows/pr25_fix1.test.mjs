// The first fix round of pull request 25: a month is added only from what a listing says clearly about its heating.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerActions } from "../agents/site-actions.js";
import { connect } from "../agents/page_link.js";
import { heatingIn, span, sumOf, UNCLEAR } from "../js/cost.js";
import { readInput } from "../js/read_input.js";
import { addText, correct, createState, open, setWeight, unclearMonth } from "../js/ui/store.js";
import { answerTo, askedOf } from "../js/ui/views/answers.js";
import { cityPanel, cityView } from "../js/ui/views/city.js";
import { flatView } from "../js/ui/views/flat.js";
import { listView } from "../js/ui/views/list.js";

const LIMIT = { timeout: 8_000 };
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const PLACE = "Karl-Marx-Allee 90, 10243 Berlin\nWohnfläche: 60 m²\n";
const pasted = (lines) => addText(createState(), PLACE + lines);
const month = (lines) => {
  const state = pasted(lines), flat = state.flats.at(-1);
  return { state, flat, value: flat.facts.monthly_eur?.value, panel: words(cityPanel(flat, "money")), tile: words(cityView(flat, null, null, null).split('data-id="money"')[1].split("</button>")[0]) };
};
async function comparison(t, state) {
  const actions = new Map(), given = [];
  registerActions({ register: (a) => actions.set(a.name, a) });
  connect({ get: () => state, update: (next) => (state = next), figures: (list) => given.push(...list) });
  t.after(() => connect(null));
  const out = await actions.get("get_comparison").execute({});
  return { out, row: out.ranking.find((r) => r.id === "added-1"), given: given.filter((g) => g.name === "monthly cost") };
}

// ---- 1. when heating counts as included ----
const PHRASES = [
  // clearly inside the service charges
  ["Nebenkosten: 200 € inkl. Heizkosten", "inside"],
  ["Nebenkosten inkl. Heizung: 200 €", "inside"],
  ["Nebenkosten 200 € (inklusive Wasser und Heizung)", "unclear"], // fix round 2: no exact shape
  ["Nebenkosten inkl. Heizkosten, zzgl. Strom", "unclear"], // fix round 2: no exact shape
  ["Kaltmiete 700 € zzgl. Nebenkosten 200 € inkl. Heizkosten", "unclear"], // fix round 2: no exact shape
  ["Heizkosten sind in den Nebenkosten enthalten", "unclear"], // fix round 2: no exact shape
  ["In den Nebenkosten sind Wasser, Müll und Heizkosten enthalten", "unclear"], // fix round 2: no exact shape
  ["Heizkosten in Nebenkosten enthalten: Ja", "unclear"], // fix round 2: no exact shape
  ["Die Nebenkosten enthalten die Heizkosten", "unclear"], // fix round 2: no exact shape
  ["Nebenkosten (warm): 200 €", "inside"],
  ["Warme Nebenkosten: 200 €", "inside"],
  ["Nebenkosten: 200 €\ninkl. Heizkosten", "unclear"], // fix round 2: no exact shape
  ["Nebenkosten: 200 €. Heizung inklusive.", "unclear"], // fix round 2: no exact shape
  ["Service charges: €200 including heating", "inside"],
  ["Heating is included in the service charges", "unclear"], // fix round 2: no exact shape
  ["The service charges include heating", "unclear"], // fix round 2: no exact shape
  ["Utilities incl. water and heating costs", "unclear"], // fix round 2: no exact shape
  ["Nebenkosten: 200 €, davon Heizkosten 80 €", "inside"],
  ["Nebenkosten: 200 € (davon 80 € Heizkosten)", "inside"],
  // clearly not
  ["Nebenkosten: 120 € nicht inkl. Heizkosten", "apart"],
  ["Nebenkosten: 120 € (nicht inklusive Heizung)", "apart"],
  ["Heizkosten nicht in den Nebenkosten enthalten", "apart"],
  ["Heizkosten sind nicht in den Nebenkosten enthalten", "apart"],
  ["In den Nebenkosten nicht enthalten: Heizkosten", "apart"],
  ["In den Nebenkosten sind die Heizkosten nicht enthalten", "apart"],
  ["Die Nebenkosten enthalten keine Heizkosten", "unclear"], // fix round 2: no exact shape
  ["Die Nebenkosten enthalten die Heizkosten nicht", "unclear"], // fix round 2: no exact shape
  ["Heizkosten in Nebenkosten enthalten: Nein", "unclear"], // fix round 2: no exact shape
  ["Nebenkosten: 120 € zzgl. Heizkosten", "apart"],
  ["Nebenkosten: 120 € exkl. Heizung", "apart"],
  ["Nebenkosten ohne Heizkosten: 120 €", "apart"],
  ["Nebenkosten inkl. Wasser, zzgl. Heizkosten", "apart"],
  ["Nebenkosten: 120 €, Heizkosten extra", "apart"],
  ["Nebenkosten: 120 €, Heizung kommt hinzu", "apart"],
  ["Heizkosten werden separat abgerechnet", "apart"],
  ["Service charges: €120 not including heating", "apart"],
  ["Service charges: €120, excl. heating", "apart"],
  ["Service charges: €120 plus heating", "apart"],
  ["Heating is not included in the service charges", "unclear"], // fix round 2: no exact shape
  ["The service charges do not include heating", "unclear"], // fix round 2: no exact shape
  ["Service charges: €120, heating costs extra", "apart"],
  // it says nothing about it, or speaks of something else
  ["Nebenkosten: 120 €\nHeizkosten: 90 €", undefined],
  ["Nebenkosten: 120 € inkl. Wasser, Heizkosten: 90 €", "unclear"], // fix round 2: "inkl." stands before the heating
  ["Warmmiete inkl. Heizkosten: 910 €", undefined],
  ["Heizung: Zentralheizung\nAltbau mit Heizung", undefined],
  // it may be, or the text contradicts itself
  ["Nebenkosten: 120 € ggf. inkl. Heizkosten", "unclear"],
  ["Nebenkosten: 120 €, teilweise inkl. Heizkosten", "unclear"],
  ["Nebenkosten inkl. Heizkosten?", "unclear"],
  ["Nebenkosten: 120 € nicht ohne Heizkosten", "unclear"],
  ["Nebenkosten: 120 € inkl. Heizkosten\nzzgl. Heizkosten", "unclear"],
  ["Service charges: €120 including heating\nHeating is not included", "unclear"],
  ["Service charges possibly including heating", "unclear"],
];

test("heating is in the service charges only on a clear phrase without a negation, in German and English", LIMIT, () => {
  for (const [text, how] of PHRASES) assert.equal(heatingIn(text), how, text);
});

test("what stands under another flat of a portal's page says nothing about this one", LIMIT, () => {
  assert.equal(heatingIn("Nebenkosten: 120 €\nHeizkosten: 90 €\nÄhnliche Objekte\nNebenkosten 200 € inkl. Heizkosten"), undefined);
});

const NOT_IN = ["nicht inkl. Heizkosten", "Heizkosten nicht in den Nebenkosten enthalten", "not including heating", "excl. heating", "zzgl. Heizkosten", "Heizkosten extra", "Heizung kommt hinzu"];
for (const phrase of NOT_IN) {
  test(`700 €, 120 € and 90 € are 910 € beside "${phrase}", behind the charges and on a line of its own`, LIMIT, () => {
    for (const lines of [`Kaltmiete: 700 €\nNebenkosten: 120 € (${phrase})\nHeizkosten: 90 €`, `Kaltmiete: 700 €\nNebenkosten: 120 €\n${phrase}\nHeizkosten: 90 €`, `${phrase}\nHeizkosten: 90 €\nNebenkosten: 120 €\nKaltmiete: 700 €`]) {
      const { value, panel } = month(lines);
      assert.equal(value, 910, lines);
      assert.ok(panel.includes("Service charges: 120 €.") && panel.includes("Heating: 90 €."), panel);
      assert.doesNotMatch(panel, /with heating/);
    }
  });
}

test("the reviewer's listing has one month everywhere: tile, panel, the page's own answer, the assistant's figures and get_comparison", LIMIT, async (t) => {
  const { state, tile, panel } = month("Kaltmiete: 700 €\nNebenkosten: 120 € (nicht inkl. Heizkosten)\nHeizkosten: 90 €");
  assert.match(tile, /910 €/);
  assert.match(panel, /910 € a month, all in/);
  const wished = setWeight(state, "cost", 1);
  assert.match(words(answerTo(wished, askedOf(wished, "Which flat is the cheapest?")).html), /910 € a month, all in/);
  const { row, given } = await comparison(t, state);
  assert.equal(row["monthly cost"], 910);
  assert.equal(given.find((g) => g.flat === row.name).value, "910 € a month, all in");
});

test("a heating figure beside a clear 'included' is not added, and not dropped either: the panel names it", LIMIT, () => {
  const { value, panel } = month("Kaltmiete: 700 €\nNebenkosten: 200 € inkl. Heizkosten\nHeizkosten: 80 €");
  assert.equal(value, 900);
  assert.match(panel, /Service charges with heating: 200 €\./);
  assert.match(panel, /Heating: 80 €, already in the service charges\./);
});

const UNSURE = "Kaltmiete: 700 €\nNebenkosten: 120 € ggf. inkl. Heizkosten\nHeizkosten: 90 €";
test("where the listing is unclear there is no one sum: the parts, one sentence, and the two sums as a range", LIMIT, async (t) => {
  const { state, flat, value, tile, panel } = month(UNSURE);
  assert.equal(value, undefined);
  assert.match(tile, /820 to 910 €/);
  assert.match(panel, /820 to 910 € a month/);
  for (const part of ["Cold rent: 700 €.", "Service charges: 120 €.", "Heating: 90 €.", UNCLEAR]) assert.ok(panel.includes(part), `${part} | ${panel}`);
  assert.equal(UNCLEAR, "The listing does not say clearly whether heating is in the service charges.");
  assert.match(words(flatView(open(state, flat.id))), /820 to 910 € a month/);
  assert.match(words(listView(open(state, "list"))), /820 to 910 €/);
  const { out, row, given } = await comparison(t, state);
  assert.equal(row["monthly cost"], "820 to 910 €. The listing does not say clearly whether heating is in the service charges.");
  assert.match(given.find((g) => g.flat === row.name).value, /^820 to 910 € a month\. The listing does not say clearly/);
  assert.ok(Object.values(out.sources).length > 0);
});

test("the page's own answer about the cost gives the range too, and compares no sum it does not have", LIMIT, () => {
  const state = pasted(UNSURE);
  assert.match(words(answerTo(state, askedOf(state, "Which flat is the cheapest?")).html), /Karl-Marx-Allee 90 is not compared: 820 to 910 € a month\. The listing does not say clearly/);
});

test("a corrected rent moves both ends of the range, and no single figure comes back", LIMIT, () => {
  const { state, flat } = month(UNSURE);
  const now = correct(state, flat.id, "rent", "750").flats.find((f) => f.id === flat.id);
  assert.equal(now.facts.monthly_eur, undefined);
  assert.deepEqual(unclearMonth(now).range, [870, 960]);
  assert.equal(unclearMonth(createState().flats[0]), undefined);
});

test("unclear and without its own heating figure there is no second sum, so none is made up", LIMIT, () => {
  assert.equal(sumOf({ rent: 700, service: 120 }, "Nebenkosten: 120 € ggf. inkl. Heizkosten"), undefined);
  assert.equal(month("Kaltmiete: 700 €\nNebenkosten: 120 € ggf. inkl. Heizkosten").value, undefined);
});

test("a warm rent that is neither of the two sums is said beside them; one that is, settles it", LIMIT, () => {
  const apart = month(`${UNSURE}\nWarmmiete: 950 €`);
  assert.equal(apart.value, 950);
  assert.match(apart.panel, /950 € a month, all in/);
  assert.match(apart.panel, /The listing does not say clearly whether heating is in the service charges\. Its cold rent, service charges and heating add up to 820 to 910 €\./);
  assert.doesNotMatch(month(`${UNSURE}\nWarmmiete: 910 €`).panel, /add up to|clearly/);
  assert.match(month("Kaltmiete: 700 €\nNebenkosten: 120 € zzgl. Heizkosten\nHeizkosten: 90 €\nWarmmiete: 950 €").panel, /add up to 910 €\./);
});

test("a range is written once with its euro", LIMIT, () => {
  assert.equal(span([1820, 1910.4]), "1,820 to 1,910 €");
});

// ---- 2. a heating word inside the label of the service charges is no heating figure ----
const orders = (lines) => (lines.length < 2 ? [lines] : lines.flatMap((one, i) => orders(lines.filter((_, j) => j !== i)).map((rest) => [one, ...rest])));
const PARTS = { rent: 700, service: 120, heat: 90 };
const LABELS = [
  ["Kaltmiete: 700 €", "Nebenkosten ohne Heizkosten: 120 €", "Heizkosten: 90 €"],
  ["Kaltmiete: 700 €", "Nebenkosten (exkl. Heizkosten): 120 €", "Heizkosten: 90 €"],
  ["Kaltmiete: 700 €", "Nebenkosten zzgl. Heizkosten: 120 €", "Heizkosten 90 €"],
  ["Kaltmiete: 700 €", "Nebenkosten ohne Heizung: 120 €", "Heizkosten: 90 €"],
  ["Kaltmiete: 700 €", "Betriebskosten nicht inkl. Heizkosten: 120 €", "Heizkosten: 90 €"],
  ["Kaltmiete: 700 €", "NK without Heizkosten: 120 €", "Heizkosten: 90 €"],
  ["700 € Kaltmiete", "120 € Nebenkosten ohne Heizkosten", "90 € Heizkosten"],
  ["700 € Kaltmiete", "120 € Nebenkosten (zzgl. Heizkosten)", "90 € Heizkosten"],
  ["Kaltmiete\n700 €", "Nebenkosten ohne Heizkosten\n120 €", "Heizkosten\n90 €"],
  ["Kaltmiete: 700 €", "Nebenkosten: 120 €", "Heizkosten (nicht in den Nebenkosten enthalten): 90 €"],
  ["Kaltmiete: 700 €", "Nebenkosten: 120 €", "Nicht in den Nebenkosten enthalten: Heizkosten 90 €"],
  ["Cold rent: €700", "Service charges excluding heating: €120", "Heating: €90"],
  ["Cold rent: €700", "Service charges (without heating): €120", "Heating costs: €90"],
];
for (const lines of LABELS) {
  test(`"${lines[1].replace("\n", " / ")}" beside "${lines[2].replace("\n", " / ")}": 120 € and 90 €, in every order`, LIMIT, () => {
    for (const order of orders(lines)) {
      const text = order.join("\n"), { rent, service, heat } = readInput(`${PLACE}${text}`).flat;
      assert.deepEqual({ rent, service, heat }, PARTS, text);
      assert.equal(month(text).value, 910, text);
    }
  });
}

test("one line with all the parts is read part by part", LIMIT, () => {
  for (const text of ["700 € kalt, 120 € NK ohne Heizkosten, 90 € Heizkosten", "700 € kalt + 120 € Nebenkosten + 90 € Heizkosten", "120 € Nebenkosten zzgl. Heizkosten 90 €\nKaltmiete: 700 €", "Kaltmiete: 700 €\nNebenkosten 120 € zzgl. Heizkosten 90 €"]) {
    const { rent, service, heat } = readInput(PLACE + text).flat;
    assert.deepEqual({ rent, service, heat }, PARTS, text);
  }
});

test("the figure behind 'Nebenkosten inkl. Heizkosten' is the service charges', and no heating figure beside them", LIMIT, () => {
  const { service, heat } = readInput(`${PLACE}Nebenkosten inkl. Heizkosten: 200 €`).flat;
  assert.deepEqual([service, heat], [200, undefined]);
  const { value, panel } = month("Kaltmiete: 700 €\nNebenkosten inkl. Heizkosten: 200 €");
  assert.equal(value, 900);
  assert.doesNotMatch(panel, /already in the service charges/);
});

test("another cost's figure is never the heating's, and warm service charges are no warm rent", LIMIT, () => {
  assert.equal(readInput(`${PLACE}Nebenkosten: 120 € (zzgl. Heizkosten), Kaltmiete: 700 €`).flat.heat, undefined);
  assert.equal(readInput(`${PLACE}Kaltmiete: 700 €\nNebenkosten (warm): 200 €`).flat.warm, undefined);
  assert.equal(month("Kaltmiete: 700 €\nNebenkosten (warm): 200 €").value, 900);
});
