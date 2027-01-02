// Order of 1 January 2027, addition 2, part A: a false accusation. The rent table is for flats ready by the end of 2024.
// For a later house there is no verdict and no range anywhere, and while the year is open nothing is "above" for certain.
// rentVerdict(flat) in js/rent_agent.js is the one function headline, tile and panel take the verdict from (new). No network.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as agent from "../js/rent_agent.js";
import { blockAges } from "../js/rent_sources.js";
import { betweenLines, flatLines } from "../js/ui/answer_first.js";
import { addText, createState, found, learned, open } from "../js/ui/store.js";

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

const flat = (more, ages) => flatIn(at90(more, ages));
/** All that the assistant and other sites get to say about the flat. */
const said = (state) => {
  const one = flatIn(state);
  return [...agent.rentSays(one), agent.rentState(one), ...flatLines(one, "Is the rent fair?"), ...betweenLines(state, "Which rent is the fairest?")];
};

test("one function gives a later house its one sentence, and no figure", () => {
  for (const ages of [AGES, NONE]) {
    const verdict = JSON.stringify(agent.rentVerdict(flat("Baujahr: 2027", ages)));
    assert.ok(verdict.includes(LATE), verdict);
    assert.doesNotMatch(verdict, /€/);
  }
  assert.ok(JSON.stringify(agent.rentVerdict(flat("Baujahr: 2025"))).includes("Built 2025. The official rent table does not cover it."));
});

test("a later house: the assistant, the answers over all flats and the listing check have no verdict and no range", () => {
  for (const ages of [AGES, NONE]) {
    const state = at90("Baujahr: 2027", ages), lines = said(state);
    for (const line of lines) assert.doesNotMatch(line, VERDICT);
    assert.ok(lines.some((line) => line.includes(LATE)), lines.join(" | "));
    assert.equal(agent.rentWords(flatIn(state)), null, "no words of a range for the card, the answers and the headline");
    assert.equal(agent.officialRent(flatIn(state)), undefined);
  }
});

test("a listed year that differs from the city's block: nothing is above for certain while the year is open", () => {
  const state = at90("Baujahr: 1995");
  assert.deepEqual(agent.listedBuilt(flatIn(state)), { year: 1995, apart: true, late: false });
  for (const line of [...said(state), JSON.stringify(agent.rentVerdict?.(flatIn(state)) ?? "")]) assert.doesNotMatch(line, CERTAIN);
});

// Checkpoint 3: a year still to come, and a new building that names only the date it is ready.
test("a house of a year still to come, or ready 2025 or later by its date, has no verdict and no range", () => {
  const cases = [["Baujahr: 2029\nBezugsfrei ab: 01.06.2029", 2029], ["Erstbezug 2027", 2027], ["Fertigstellung: 2028", 2028], ["Neubau\nBezugsfrei ab: 01.03.2026", 2026]];
  for (const [more, year] of cases) {
    const state = at90(more), one = flatIn(state), verdict = JSON.stringify(agent.rentVerdict(one));
    assert.ok(verdict.includes(`Built ${year}. The official rent table does not cover it.`), `${more}: ${verdict}`);
    assert.doesNotMatch(verdict, /€/);
    for (const line of said(state)) assert.doesNotMatch(line, VERDICT);
    assert.equal(agent.officialRent(one), undefined);
  }
});

test("a year built goes before a date, and a day to move into an old house is no year built", () => {
  assert.equal(agent.listedBuilt(flat("Baujahr: 1955\nErstbezug 2027")).late, false);
  assert.equal(agent.listedBuilt(flat("Bezugsfrei ab: 01.03.2027")), null);
  assert.equal(agent.listedBuilt(flat("Erstbezug nach Sanierung 2027")), null);
  assert.equal(agent.listedBuilt(flat("Fertigstellung: 2023")), null);
});
