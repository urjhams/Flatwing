// A rent that its own label calls "with service charges" is no warm rent. With a heating figure beside it the page
// cannot know whether that figure is in it, so it shows both sums and never one. Found by the lead's own probe ("850 € a
// month, all in" beside "Heizkosten: 90 €"), and corrected after the review of 5b3a21e (one sum of 940 € was wrong where
// the listing says the heating is inside).
import { test } from "node:test";
import assert from "node:assert/strict";
import { grossOnly, GROSS_UNCLEAR } from "../js/cost.js";
import { addText, createState, rawFields, unclearMonth } from "../js/ui/store.js";
import { cityPanel, cityView } from "../js/ui/views/city.js";

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const PLACE = "Karl-Marx-Allee 90, 10243 Berlin\nWohnfläche: 60 m²\n";
const month = (lines) => {
  const flat = addText(createState(), PLACE + lines).flats.at(-1);
  return { flat, value: flat.facts.monthly_eur?.value, range: unclearMonth(flat)?.range, panel: words(cityPanel(flat, "money")), tile: words(cityView(flat, null, null, null).split('data-id="money"')[1].split("</button>")[0]) };
};

test("rent with service charges and a heating figure beside it: both sums, never one, and not called a warm rent", () => {
  for (const lines of [
    "Miete inkl. NK: 850 €\nHeizkosten: 90 €",
    "Kaltmiete: 700 €\nMiete inkl. NK: 850 €\nHeizkosten: 90 €",
    "Miete inklusive Nebenkosten: 850 €\nHeizkosten: 90 €",
    "Heizkosten: 90 €\nMiete einschl. Betriebskosten: 850,00 EUR",
    "850 € Miete inkl. NK\nHeizung: 90 €",
    // the listing says the heating is inside: 850 € is right, and it is the low end
    "Miete inkl. NK: 850 €\nHeizkosten (90 €) sind darin enthalten.",
  ]) {
    const got = month(lines);
    assert.equal(got.value, undefined, lines);
    assert.deepEqual(got.range, [850, 940], lines);
    assert.match(got.panel, /850 to 940 € a month/, lines);
    assert.match(got.panel, /Rent with service charges: 850 €\. Heating: 90 €\./, lines);
    assert.ok(got.panel.includes(GROSS_UNCLEAR), lines);
    assert.doesNotMatch(got.panel, /all in|warm rent/i, lines);
    assert.match(got.tile, /850 to 940 €/, lines);
    assert.equal(rawFields(got.flat).gross, 850, lines);
    assert.equal(rawFields(got.flat).warm, undefined, lines);
  }
});

test("without a heating figure, or where the label itself names heating or warm, the figure stays what the listing calls it", () => {
  for (const [lines, value] of [
    ["Miete inkl. NK: 850 €", 850],
    ["Miete inkl. NK und Heizung: 850 €\nHeizkosten: 90 €", 850],
    ["Warmmiete: 850 €\nHeizkosten: 90 €", 850],
    ["Gesamtmiete: 850 €\nHeizkosten: 90 €", 850],
  ]) {
    const got = month(lines);
    assert.equal(got.value, value, lines);
    assert.equal(rawFields(got.flat).gross, undefined, lines);
    assert.doesNotMatch(got.panel, /Rent with service charges/, lines);
  }
});

test("the label decides: only a line that says rent with service charges, and whose figure is the one that was read", () => {
  assert.equal(grossOnly("Miete inkl. NK: 850 €", 850), true);
  assert.equal(grossOnly("Miete inkl. Nebenkosten 1.050,00 €", 1050), true);
  assert.equal(grossOnly("Rent incl. service charges: €850", 850), true);
  assert.equal(grossOnly("Miete inkl. NK: 850 €", 900), false);
  assert.equal(grossOnly("Miete inkl. NK und Heizkosten: 850 €", 850), false);
  assert.equal(grossOnly("Warmmiete inkl. NK: 850 €", 850), false);
  assert.equal(grossOnly("Nebenkosten: 850 €", 850), false);
  assert.equal(grossOnly("Miete inkl. NK: 850 €", undefined), false);
});

test("the two sums always hold the rent alone and the rent with its heating", () => {
  for (let rent = 400; rent <= 1600; rent += 150) for (const heat of [40, 90, 140]) {
    const got = month(`Miete inkl. NK: ${rent} €\nHeizkosten: ${heat} €`);
    assert.equal(got.value, undefined, `${rent} + ${heat}`);
    assert.deepEqual(got.range, [rent, rent + heat], `${rent} + ${heat}`);
  }
});
