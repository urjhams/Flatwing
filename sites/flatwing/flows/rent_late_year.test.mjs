// Order of 1 January 2027, addition 2, part A, on the page: headline, Rent tile and rent panel of a house of 2027 say one
// sentence, and take it from one function, rentVerdict(flat) of js/rent_agent.js. No network, no browser.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

// Every import of rent_agent.js gets the module with rentVerdict counted.
globalThis.__verdicts = 0;
registerHooks({
  resolve: (specifier, context, next) => {
    if (!specifier.endsWith("/rent_agent.js")) return next(specifier, context);
    const real = new URL(specifier, context.parentURL).href + "?real";
    const code = `export * from "${real}"; import * as real from "${real}"; export const rentVerdict = (...a) => { globalThis.__verdicts++; return real.rentVerdict(...a); };`;
    return { url: `data:text/javascript,${encodeURIComponent(code)}`, shortCircuit: true };
  },
});
const { blockAges } = await import("../js/rent_sources.js");
const { addText, createState, found, learned, open } = await import("../js/ui/store.js");
const { flatView } = await import("../js/ui/views/flat.js");
const { rentCard, rentPanel, rentTile } = await import("../js/ui/views/rent.js");

const HOUSE = { id: "k90", label: "Karl-Marx-Allee 90, 10243 Friedrichshain", district: "Friedrichshain", area: "02400624", at: [394150, 5819680], lonLat: [13.44, 52.52] };
const PLACE = { value: { wohnlage: "mittel", part: "Ost" }, source: "Wohnlagen nach Adressen zum Berliner Mietspiegel 2026", date: "2026" };
const COUNTS = [[null, 1900, 3], [1901, 1910, 6], [1941, 1950, 2], [1951, 1960, 16], [1971, 1980, 2], [1981, 1990, 4]].map(([from, to, houses]) => ({ from, to, houses }));
const AGES = { value: blockAges(COUNTS), source: "Gebäudealter der Wohngebäude", date: "2015-12-31" };
const NONE = { value: null, source: "x", reason: "no answer" };
/** An invented flat, dear for any year of the block, whose listing says `more`. */
function at90(more, ages = AGES) {
  const text = `2 Zimmer in Friedrichshain\nKarl-Marx-Allee 90, 10243 Berlin\nKaltmiete: 2500 €\nWohnfläche: 60 m²\n${more}`;
  return { ...open(learned(found(addText(createState(), text), "added-1", [HOUSE]), "added-1", { place: PLACE, ages }, false), "added-1"), panel: "rent" };
}
const flatIn = (state) => state.flats.find((f) => f.id === state.at);
const words = (html) => html.replace(/&nbsp;/g, " ").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const LATE = "Built 2027. The official rent table does not cover it.";
// A verdict or a figure of the range. The titles "Rent, official range" and "Is the rent in the official range?" are none.
const VERDICT = /\d € (?:a month )?(?:above|below)|(?:above|below) the (?:top|bottom|official range)|inside the (?:official )?range|official range for this flat is|official range \d|per m²|10 percent rule would allow|For the years the city knows/i;
// "above" said for certain: "up to … above" and "can be … above" are not.
const CERTAIN = /(?:rent is|^) ?(?:[\d,]+ to )?[\d,]+ € (?:a month )?above/i;

const lead = (state) => words(/<div class="lead">([^]*?)<\/div>/.exec(flatView(state))[1]);
const headline = (state) => words(/<h2>([^]*?)<\/h2>/.exec(flatView(state))[1]);
const tile = (state) => words(/<b>([^]*?)<\/b>/.exec(rentTile(flatIn(state)))[1]);
const panel = (state) => words(rentPanel(state, flatIn(state)));
const card = (state) => words(rentCard(flatIn(state)));

test("headline, tile and panel of a house of 2027 hold the one sentence, and no verdict and no range", () => {
  for (const ages of [AGES, NONE]) {
    const state = at90("Baujahr: 2027", ages);
    for (const [where, text] of [["under the headline", lead(state)], ["tile", tile(state)], ["panel", panel(state)], ["card", card(state)]]) {
      assert.ok(text.includes(LATE), `${where}: ${text}`);
      assert.doesNotMatch(text, VERDICT, where);
    }
    assert.doesNotMatch(rentPanel(state, flatIn(state)), /class="rentbar"|<table/, "no band and no table of a range");
    assert.doesNotMatch(words(flatView(state)), VERDICT, "nowhere on the flat's page");
  }
});

test("headline, tile and panel each take the rent verdict from rentVerdict", () => {
  const state = at90("Baujahr: 2027"), closed = { ...state, panel: null };
  for (const [where, draw] of [["headline", () => flatView(closed)], ["tile", () => rentTile(flatIn(state))], ["panel", () => rentPanel(state, flatIn(state))]]) {
    globalThis.__verdicts = 0;
    draw();
    assert.ok(globalThis.__verdicts > 0, `${where} does not call rentVerdict`);
  }
});

test("a listed year that differs from the city's block: no place says above for certain", () => {
  const state = at90("Baujahr: 1995");
  assert.doesNotMatch(headline(state), /above the official range/);
  for (const text of [tile(state), panel(state), card(state)]) assert.doesNotMatch(text, CERTAIN);
  // The 10 percent figure says the same accusation in other words.
  assert.doesNotMatch(panel(state) + card(state), /asked rent is [\d,]+(?: to [\d,]+)? € above that/);
});
