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

// ---- 4. the reviewer's lines, everywhere ----
for (const [lines, says, value] of [
  ["Kaltmiete: 700 €, Nebenkosten (kalt): 150 €, Nebenkosten (warm): 90 €", "850 to 940 €", `850 to 940 €. ${UNSORTED}`],
  ["Kaltmiete: 700 €, Nebenkosten warm 250 €", "950 €", 950],
  ["Kaltmiete: 700 €\nNebenkosten: 150 €\nHeiz- und Warmwasserkosten: 80 €", "930 €", 930],
  ["Kaltmiete: 700 €\nNebenkosten: 150 €\nHeizung: 80 €", "930 €", 930],
]) {
  test(`"${lines.replaceAll("\n", " / ")}" is ${says} in the tile, the panel, the page's answer, the assistant's figures and get_comparison`, LIMIT, async (t) => {
    const { state, tile, panel } = month(lines), page = agent(t);
    const wished = setWeight(state, "cost", 1), answer = words(answerTo(wished, askedOf(wished, "Which flat is the cheapest?")).html);
    const row = await page.row(state), given = page.given.find((g) => g.name === "monthly cost" && g.flat === row.name).value;
    assert.equal(row["monthly cost"], value);
    for (const text of [tile, panel, answer, given]) assert.ok(text.includes(says), `${says} | ${text}`);
    for (const text of [tile, panel, answer, given]) assert.doesNotMatch(text, /(?<!\d)(?:250|850) €(?! ?\.)(?= a month)/);
  });
}

// ---- the invariant, over whole listings ----
const NOUNS = ["Nebenkosten", "Betriebskosten", "NK", "BK", "Umlagen", "Heizkosten", "Heizung", "Heiz- und Warmwasserkosten", "Warmwasser", "Service charges", "Utilities", "Heating", "Heating costs", "Hot water"];
const WORDS = ["warm", "kalt", "cold", "inkl.", "zzgl.", "ohne", "bis auf", "ca.", "ab", "mtl.", "monatlich", "teilweise", "?", "inkl. Heizkosten", "zzgl. Heizkosten", "ohne Heizung", "bis auf Heizung", "nicht inkl. Heizkosten", "including heating", "excluding heating", "inkl. Wasser", "warm inkl. Wasser", "zur Kaltmiete"];
const COSTS = [
  (n, w, v) => `${n}: ${v} €`, (n, w, v) => `${n} ${v} €`, (n, w, v) => `${v} € ${n}`, (n, w, v) => `${n} ${w} ${v} €`, (n, w, v) => `${n} (${w}): ${v} €`, (n, w, v) => `${n} (${w}) ${v} €`,
  (n, w, v) => `${n} ${w}: ${v} €`, (n, w, v) => `${n}: ${v} € ${w}`, (n, w, v) => `${n}: ${v} € (${w})`, (n, w, v) => `${w} ${n}: ${v} €`, (n, w, v) => `${v} € ${n} ${w}`, (n, w, v) => `${v} € ${n} (${w})`,
  (n, w, v) => `${v} € ${w} ${n}`, (n, w, v) => `${n}: €${v} ${w}`, (n, w, v) => `${n} (${w}): ${v} EUR/Monat`, (n, w, v) => `${n}, ${w}: ${v} €`,
];
const COLDS = [(v) => `Kaltmiete: ${v} €`, (v) => `Nettokaltmiete ${v} €`, (v) => `${v} € Kaltmiete`, (v) => `Cold rent: €${v}`, (v) => `Grundmiete: ${v} EUR`];
const WARMS = [(v) => `Warmmiete: ${v} €`, (v) => `Gesamtmiete ${v} €`, (v) => `Miete (warm): ${v} €`, (v) => `${v} € warm`, (v) => `Warm rent: €${v}`];
// The only wordings that may leave a heating figure out: the test's own list, not the page's.
const INCLUDES = /^(?:(?:nebenkosten|betriebskosten|nk|service charges|utilities) (?:warm|inkl heizkosten|including heating)|warm (?:nebenkosten|betriebskosten|nk|service charges|utilities))$/;
const INSIDE = [(v) => `Nebenkosten warm: ${v} €`, (v) => `NK inkl. Heizkosten ${v} €`, (v) => `Service charges including heating: €${v}`];
const shapeOf = (line) => line.toLowerCase().replace(/€?\d+(?: €| eur\/monat)?/g, " ").replace(/[():,.]/g, " ").replace(/\s+/g, " ").trim();

/** 4,000 listings, the same ones on every run: one cold rent, 0 to 3 cost lines, in some a warm rent, in any order, on lines of their own or on one. */
function* listings() {
  let seed = 2512;
  const next = (n) => (seed = (seed * 48271) % 2147483647) % n, pick = (list) => list[next(list.length)];
  for (let i = 0; i < 4000; i++) {
    const rent = 500 + next(900), costs = Array.from({ length: next(4) }, (_, k) => ({ value: 40 + k * 130 + next(120) }));
    for (const cost of costs) cost.line = pick(COSTS)(pick(NOUNS), pick(WORDS), cost.value);
    if (costs.length === 2 && next(2)) [costs[0].line, costs[1].line] = [pick(INSIDE)(costs[0].value), `Heizkosten: ${costs[1].value} €`];
    const lines = [pick(COLDS)(rent), ...costs.map((c) => c.line), ...(next(3) ? [] : [pick(WARMS)(60 + next(1900))])];
    for (let k = lines.length - 1; k > 0; k--) { const at = next(k + 1); [lines[k], lines[at]] = [lines[at], lines[k]]; }
    yield { rent, costs, text: lines.join(next(3) ? "\n" : ", ") + (next(2) ? "\nFernwärme" : "") };
  }
}
const topOf = (text) => { const m = /(?:[\d,]+ to )?([\d,]+) €/.exec(text); return m ? Number(m[1].replaceAll(",", "")) : undefined; };

test("over thousands of listings no month, no top of a range, is below the cold rent plus every cost figure on a cost line", { timeout: 120_000 }, async (t) => {
  const page = agent(t), wrong = [];
  let sums = 0, ranges = 0, included = 0, count = 0;
  for (const { rent, costs, text } of listings()) {
    count++;
    const { state, value, range, tile, panel } = month(text), row = (await page.row(state))["monthly cost"];
    const inside = costs.length < 3 && costs.find((c) => INCLUDES.test(shapeOf(c.line)));
    const least = rent + (inside ? inside.value : costs.reduce((sum, c) => sum + c.value, 0));
    const shown = [value ?? range?.[1], topOf(tile), topOf(/([\d,]+ to )?[\d,]+ € a month/.exec(panel)?.[0] ?? ""), typeof row === "string" ? topOf(row) : row].filter((v) => v !== undefined);
    if (shown.some((v) => v < least) || new Set(shown).size > 1 || (shown.length && shown.length < 4) || costs.some((c) => c.value === value)) wrong.push({ text, least, shown });
    if (value !== undefined) sums++;
    if (range) ranges++;
    if (value !== undefined && inside && value < rent + costs.reduce((sum, c) => sum + c.value, 0)) included++;
  }
  assert.deepEqual(wrong.slice(0, 12), [], `${wrong.length} of ${count} listings`);
  assert.ok(count >= 3000 && sums >= 700 && ranges >= 700 && included >= 100, `${sums} sums, ${ranges} ranges, ${included} without the heating figure: too few to prove anything`);
});
