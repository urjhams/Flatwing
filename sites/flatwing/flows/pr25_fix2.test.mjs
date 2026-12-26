// The second fix round of pull request 25: no phrase the page does not know can make a month too low.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerActions } from "../agents/site-actions.js";
import { connect } from "../agents/page_link.js";
import { heatingIn, sumOf, UNCLEAR } from "../js/cost.js";
import { addText, createState, setWeight } from "../js/ui/store.js";
import { answerTo, askedOf } from "../js/ui/views/answers.js";
import { cityPanel, cityView } from "../js/ui/views/city.js";

const LIMIT = { timeout: 8_000 };
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const PLACE = "Karl-Marx-Allee 90, 10243 Berlin\nWohnfläche: 60 m²\n";
const month = (lines) => {
  const state = addText(createState(), PLACE + lines), flat = state.flats.at(-1);
  return { state, flat, value: flat.facts.monthly_eur?.value, panel: words(cityPanel(flat, "money")), tile: words(cityView(flat, null, null, null).split('data-id="money"')[1].split("</button>")[0]) };
};

for (const phrase of ["inkl. aller Kosten bis auf Heizung", "inkl. Heizkosten: nein"]) {
  test(`700 €, 150 € "${phrase}" and 90 € are 940 € in the tile, the panel, the page's answer, the assistant's figures and get_comparison`, LIMIT, async (t) => {
    let { state, value, tile, panel } = month(`Kaltmiete: 700 €\nNebenkosten: 150 € ${phrase}\nHeizkosten: 90 €`);
    assert.equal(value, 940);
    assert.match(tile, /940 €/);
    assert.match(panel, /940 € a month, all in/);
    assert.doesNotMatch(panel, /already in the service charges|with heating/);
    const wished = setWeight(state, "cost", 1);
    assert.match(words(answerTo(wished, askedOf(wished, "Which flat is the cheapest?")).html), /940 € a month, all in/);
    const actions = new Map(), given = [];
    registerActions({ register: (a) => actions.set(a.name, a) });
    connect({ get: () => state, update: (next) => (state = next), figures: (list) => given.push(...list) });
    t.after(() => connect(null));
    const row = (await actions.get("get_comparison").execute({})).ranking.find((r) => r.id === "added-1");
    assert.equal(row["monthly cost"], 940);
    assert.equal(given.find((g) => g.name === "monthly cost" && g.flat === row.name).value, "940 € a month, all in");
  });
}

// ---- the invariant ----
// The only clauses that may leave a heating figure out of the sum: a label of the charges and a shape, nothing else.
const CHARGES = ["Nebenkosten", "Betriebskosten", "NK", "Service charges"];
const HEATS = ["Heizkosten", "Heizung", "heating"];
const SHAPES = [
  ...CHARGES.flatMap((c) => HEATS.flatMap((h) => [`${c} inkl. ${h}`, `${c} inklusive ${h}`, `${c} incl. ${h}`, `${c} including ${h}`, `${c} davon ${h}`, `${c} of which ${h}`])),
  ...CHARGES.flatMap((c) => [`warme ${c}`, `${c} warm`]),
  ...HEATS.flatMap((h) => [`davon ${h}`, `of which ${h}`, ...CHARGES.map((c) => `${h} in den ${c} enthalten`)]),
];
const bare = (text) => text.toLowerCase().replace(/\d+ €/g, " ").replace(/[():,.]/g, " ").replace(/\s+/g, " ").trim();
const EXACT = new Set(SHAPES.map(bare));

const INCLUDE = ["inkl.", "inklusive", "including", "incl.", "enthalten", "davon", "of which", "warm", "warme", "in den", "mit", "included"];
const EXCLUDE = ["zzgl.", "exkl.", "ohne", "nicht inkl.", "nicht enthalten", "plus", "extra", "separat", "kommt hinzu", "bis auf", "excluding", "not including", "without", "nicht", "not"];
const HEDGES = ["aller", "alle", "teilweise", "ggf.", "außer", "ausser", "nein", "no", "kein", "except", "but", "?", "nur", "evtl.", "all"];
const FILLERS = ["Wasser", "Müll", "und", "and", "sind", "die", "the", "Kosten", "Strom", "ja", "✗", ":", ",", "(", ")"];

/** At least 2,000 clauses, the same ones on every run. Half start from a shape and get words put in; half are built freely, in both orders. */
function clauses() {
  let seed = 25;
  const next = (n) => (seed = (seed * 48271) % 2147483647) % n;
  const pick = (list) => list[next(list.length)];
  const any = () => pick([INCLUDE, EXCLUDE, HEDGES, FILLERS])[next(12)];
  const out = [...SHAPES];
  while (out.length < 1500) {
    const parts = pick(SHAPES).split(" ");
    for (let n = 1 + next(2); n > 0; n--) parts.splice(next(parts.length + 1), 0, any());
    parts.splice(next(parts.length + 1), 0, "120 €");
    out.push(parts.join(" "));
  }
  while (out.length < 3000) {
    const c = pick(CHARGES), h = pick(HEATS), join = pick([...INCLUDE, ...EXCLUDE]);
    const parts = next(2) ? [c, "120 €", join, h] : [h, join, c, "120 €"];
    for (let n = next(3); n > 0; n--) parts.splice(next(parts.length + 1), 0, any());
    out.push(parts.join(" "));
  }
  return out;
}

test("over thousands of clauses, no single sum drops the 90 € of heating unless the clause is exactly a shape that says 'included'", LIMIT, () => {
  const all = clauses(), PARTS = { rent: 700, service: 120, heat: 90 };
  assert.ok(all.length >= 2000);
  let dropped = 0;
  for (const clause of all) {
    for (const text of [`${clause}\nHeizkosten: 90 €`, `Heizkosten: 90 €\n${clause}`]) {
      const sum = sumOf(PARTS, text);
      if (sum.total === undefined) assert.deepEqual(sum.range, [820, 910], text);
      else if (sum.total < 910) {
        assert.ok(EXACT.has(bare(clause)), `heating dropped on: ${JSON.stringify(text)}`);
        dropped++;
      }
    }
  }
  assert.ok(dropped >= 100, `only ${dropped} sums without the heating: the shapes are not tried`);
});

test("every shape that says 'included' is one sum without the heating figure", LIMIT, () => {
  for (const shape of SHAPES) {
    const lead = /^(?:davon|of which)/.test(shape) ? "Nebenkosten: 120 €\n" : "";
    assert.equal(heatingIn(`${lead}${shape}: 120 €`), "inside", shape);
  }
});

// ---- what stands around a shape ----
test("a shape is not taken where another line takes it back, or where it is said of something else", LIMIT, () => {
  for (const text of [
    "Nebenkosten inkl. Heizkosten:\nnein",
    "Nebenkosten inkl. Heizkosten\n120 €\nAußer Gas",
    "Warmmiete: 910 €\ndavon Heizkosten 90 €",
    "davon Heizkosten 90 €",
    "warme Nebenkosten: 120 €\nHeizung kommt hinzu",
    "Nebenkosten und Heizkosten: 200 €",
  ]) assert.equal(heatingIn(text), "unclear", text);
});

test("the excluding shapes add the heating figure, and a negated one does not", LIMIT, () => {
  for (const phrase of ["zzgl.", "zuzüglich", "exkl.", "exklusive", "ohne", "nicht inkl.", "nicht inklusive", "plus", "bis auf", "excluding", "not including", "without"]) {
    assert.equal(heatingIn(`Nebenkosten: 120 € ${phrase} Heizkosten`), "apart", phrase);
  }
  for (const phrase of ["nicht enthalten", "extra", "separat", "kommt hinzu"]) assert.equal(heatingIn(`Nebenkosten: 120 €, Heizkosten ${phrase}`), "apart", phrase);
  assert.equal(heatingIn("Nebenkosten: 120 € inkl. Heizkosten: nein"), "apart");
  for (const text of ["Nebenkosten nicht ohne Heizkosten", "Service charges not without heating", "Nebenkosten ggf. zzgl. Heizkosten"]) assert.equal(heatingIn(text), "unclear", text);
});

test("an unclear month says so beside the listing's own warm rent, which stays the listing's", LIMIT, () => {
  const { value, panel } = month("Kaltmiete: 700 €\nNebenkosten: 150 € inkl. Heizkosten und Warmwasser\nHeizkosten: 90 €\nWarmmiete: 999 €");
  assert.equal(value, 999);
  assert.ok(panel.includes(`${UNCLEAR} Its cold rent, service charges and heating add up to 850 to 940 €.`), panel);
});
