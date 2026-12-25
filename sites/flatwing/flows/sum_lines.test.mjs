// Lines that name several figures at once, and the short labels NK and HK. Found by the last review of pull request 25
// ("700 € kalt + 230 € NK = 930 € warm" gave 930 € of service charges) and by the lead's own probe of sixteen listings.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readInput } from "../js/read_input.js";
import { figuresOn } from "../js/cost_lines.js";
import { addText, createState, unclearMonth } from "../js/ui/store.js";
import { cityPanel } from "../js/ui/views/city.js";

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const PLACE = "Karl-Marx-Allee 90, 10243 Berlin\nWohnfläche: 60 m²\n";
const month = (lines) => {
  const flat = addText(createState(), PLACE + lines).flats.at(-1);
  return { value: flat.facts.monthly_eur?.value, range: unclearMonth(flat)?.range, read: readInput(PLACE + lines).flat, panel: words(cityPanel(flat, "money")) };
};

test("a label never reaches past the equals sign to the total", () => {
  const { read, value, range, panel } = month("700 € kalt + 230 € NK = 930 € warm");
  assert.deepEqual([read.rent, read.service, read.warm], [700, 230, 930]);
  assert.equal(value, 930);
  assert.equal(range, undefined);
  assert.doesNotMatch(panel, /1,630|1,860|not used/);
});

test("a line that adds its own parts gives the month it names, in every shape tried", () => {
  for (const lines of [
    "700 € kalt + 230 € NK = 930 € warm",
    "Kaltmiete 700 € + NK 230 € = Warmmiete 930 €",
    "Warmmiete 930 € (700 € kalt + 230 € NK)",
    "Kaltmiete 700 € + Nebenkosten 150 € + Heizkosten 80 € = 930 €",
    "Gesamtmiete: 930 € (Kaltmiete 700 € + NK 150 € + HK 80 €)",
    "Kaltmiete: 700 €, NK: 150 €, HK: 80 €, Gesamt: 930 €",
    "700 € + 230 € = 930 € warm",
    "Cold rent 700 € + utilities 230 € = 930 € warm rent",
    "Kaltmiete 700 €, Nebenkosten 150 €, Heizkosten 80 €",
    "Kaltmiete: 700 € = 11,67 €/m²\nNebenkosten: 150 €\nHeizkosten: 80 €",
    "Kaltmiete\n700 €\nNebenkosten\n+ 150 €\nHeizkosten\n+ 80 €\nGesamtmiete\n930 €",
    "Kaltmiete\n700 €\nNebenkosten\n+ 230 €\nHeizkosten\nin Nebenkosten enthalten\nGesamtmiete\n930 €",
  ]) {
    const got = month(lines);
    assert.equal(got.value, 930, lines);
    assert.equal(got.range, undefined, lines);
  }
});

test("a figure after the equals sign is a total, never one more cost", () => {
  const figures = figuresOn("Kaltmiete 700 € + Nebenkosten 150 € + Heizkosten 80 € = 930 €");
  assert.deepEqual(figures.map((f) => [f.value, Boolean(f.total)]), [[700, false], [150, false], [80, false], [930, true]]);
  // label = value is no total, alone on a line or in a list of labelled parts
  assert.deepEqual(figuresOn("Nebenkosten = 400 €").map((f) => Boolean(f.total)), [false]);
  assert.deepEqual(figuresOn("Kaltmiete: 700 €, Nebenkosten = 400 €, Heizkosten = 200 €").map((f) => [f.value, Boolean(f.total)]), [[700, false], [400, false], [200, false]]);
  assert.deepEqual(figuresOn("700 € kalt + 230 € NK = 930 € warm").map((f) => [f.value, Boolean(f.total)]), [[700, false], [230, false], [930, true]]);
  assert.deepEqual(figuresOn("Nebenkosten: 150 €").map((f) => Boolean(f.total)), [false]);
});

test("HK is heating, as NK is the service charges", () => {
  for (const lines of ["Kaltmiete 700 € | NK 150 € | HK 80 €", "Kaltmiete: 700 €\nNK: 150 €\nHK: 80 €", "700 € kalt, 150 € NK, 80 € HK"]) {
    const got = month(lines);
    assert.deepEqual([got.read.rent, got.read.service, got.read.heat], [700, 150, 80], lines);
    assert.equal(got.value, 930, lines);
  }
});

test("a rent with a cost beside it and no heating figure gives no month below the two together", () => {
  const got = month("Miete: 700 € zzgl. 120 € NK");
  const top = got.value ?? (got.range ? Math.max(...got.range) : undefined);
  assert.ok(top === undefined || top >= 820, String(top));
});

// Security review of pull request 25: four patterns began with an unanchored run of letters, so a pasted line of 5,000
// letters took 15 s to read and one of 20,000 took 195 s. Anchored, 20,000 take well under a second.
test("a long run of letters in a pasted listing does not freeze the reader", { timeout: 20_000 }, () => {
  const runs = (n) => ["a".repeat(n), "Kaltmiete".repeat(Math.ceil(n / 9)).slice(0, n), "äöüß".repeat(Math.ceil(n / 4)).slice(0, n), `${"neben".repeat(Math.ceil(n / 5)).slice(0, n)}kosten`, "kaution".repeat(Math.ceil(n / 7)).slice(0, n), "warmmiete".repeat(Math.ceil(n / 9)).slice(0, n)];
  for (const run of runs(20_000)) {
    const text = `${PLACE}${run} 700 €\nNebenkosten: 120 €\n${run} Heizkosten 90 €\n${run}`;
    const before = performance.now();
    readInput(text);
    const took = performance.now() - before;
    assert.ok(took < 2_000, `${run.slice(0, 12)}…: ${Math.round(took)} ms`);
  }
});

// The review of bc60acb: "label = value" was taken for a total and dropped, so an estimate with averages (908 €) stood below what the listing names.
test("a cost written with an equals sign counts, and no month stands below the listing's own figures", () => {
  for (const [lines, least] of [
    ["Kaltmiete: 700 €, Nebenkosten = 400 €, Heizkosten = 200 €, 60 m², Fernwärme", 1300],
    ["Kaltmiete = 700 €\nNebenkosten = 400 €\nHeizkosten = 200 €\nFernwärme", 1300],
    ["Kaltmiete: 700 €\nNebenkosten = 400 €", 1100],
  ]) {
    const got = month(lines), top = got.value ?? (got.range ? Math.max(...got.range) : undefined);
    assert.ok(top === undefined || top >= least, `${lines}: ${top}`);
    assert.equal(got.read.service, 400, lines);
  }
});

test("behind the rent label the parts may stand figure first", () => {
  const got = month("Kaltmiete 700 € zzgl. 150 € Nebenkosten zzgl. 80 € Heizkosten");
  assert.deepEqual([got.read.rent, got.read.service, got.read.heat], [700, 150, 80]);
  const top = got.value ?? Math.max(...got.range);
  assert.equal(top, 930);
});

// The review of fc3eaaa: beside "Nebenkosten: 230 € (inkl. Heizkosten 80 €)" the listing's own warm rent of 930 € was called
// "lower than its cold rent and the costs it names". Arithmetic cannot tell whether the 80 € are in the 230 €, so the
// range is right; the sentence was not.
test("a warm rent that is the cold rent with the service charges is the low end of the range, and is not called too low", () => {
  for (const lines of [
    "Kaltmiete: 700 €\nNebenkosten: 230 € (inkl. Heizkosten 80 €)\nWarmmiete: 930 €",
    "Kaltmiete: 700 €\nNebenkosten: 230 € (darin Heizkosten 80 €)\nWarmmiete: 930 €",
  ]) {
    const got = month(lines);
    if (got.value !== undefined) { assert.equal(got.value, 930, lines); continue; } // read as an exact include shape: one sum
    assert.deepEqual(got.range, [930, 1010], lines);
    assert.match(got.panel, /The listing's warm rent \(930 €\) is its cold rent with its service charges\. It does not say clearly whether its heating figure \(80 €\) is in them, so both sums stand here\./, lines);
    assert.doesNotMatch(got.panel, /lower than/, lines);
  }
  assert.equal(month("Kaltmiete: 700 €\nNebenkosten: 230 €, davon Heizkosten 80 €\nWarmmiete: 930 €").value, 930);
  assert.equal(month("Kaltmiete: 700 €\nNebenkosten: 150 €\nHeizkosten: 80 €\nWarmmiete: 930 €").value, 930);
});

test("a warm rent below the cold rent with the service charges is still said to be too low", () => {
  const got = month("Kaltmiete: 700 €\nNebenkosten: 150 €\nHeizkosten: 80 €\nWarmmiete: 760 €");
  assert.notEqual(got.value, 760);
  assert.match(got.panel, /is lower than its cold rent and the costs it names: not used\./);
});
