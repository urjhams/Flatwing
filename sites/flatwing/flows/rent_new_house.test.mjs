// Order of 1 January 2027, addition 3, part F: the rent of a house built 2015 to 2024. The city's ages of the block are as of
// a date in the data: for a house the listing dates later, the block says nothing. For a house of 2014 or later the rent cap
// probably does not apply. Invented flats, no network, no browser.
import assert from "node:assert/strict";
import { test } from "node:test";
import { factsOf, pageData } from "../agents/site-actions.js";
import { registerRentActions } from "../agents/rent-actions.js";
import { connect } from "../agents/page_link.js";
import * as agent from "../js/rent_agent.js";
import { checkClaims } from "../js/listing/check/check_claims.js";
import { claimData } from "../js/ui/claim_data.js";
import { claimsView, toAsk } from "../js/ui/views/claims.js";
import { blockAges } from "../js/rent_sources.js";
import { betweenLines, flatLines } from "../js/ui/answer_first.js";
import { addText, createState, found, learned, open, openQuestions, ranking } from "../js/ui/store.js";
import { answerTo, askedOf, fair } from "../js/ui/views/answers.js";
import { flatView } from "../js/ui/views/flat.js";
import { listView } from "../js/ui/views/list.js";
import { rentCard, rentPanel, rentTile } from "../js/ui/views/rent.js";

const HOUSE = { id: "k90", label: "Karl-Marx-Allee 90, 10243 Friedrichshain", district: "Friedrichshain", area: "02400624", at: [394150, 5819680], lonLat: [13.44, 52.52] };
const PLACE = { value: { wohnlage: "mittel", part: "Ost" }, source: "Wohnlagen nach Adressen zum Berliner Mietspiegel 2026", date: "2026" };
const agesOf = (spans, date = "2015-12-31") => ({ value: blockAges(spans.map(([from, to, houses]) => ({ from, to, houses }))), source: "Gebäudealter der Wohngebäude", date });
const SPANS = [[1961, 1970, 20], [1971, 1980, 2]];
const SIXTIES = agesOf(SPANS);
const NEW = agesOf([[2014, 2015, 5]]);
const NONE = { value: null, source: "x", reason: "no answer" };

/** One added flat alone on the page. 1,489 € for 60 m² is 47 € above the top of the range for a house of 2021. */
function at(more, ages = SIXTIES) {
  const text = `2 Zimmer in Friedrichshain\nKarl-Marx-Allee 90, 10243 Berlin\nKaltmiete: 1489 €\nWohnfläche: 60 m²\n${more}`;
  const state = open(learned(found(addText(createState(), text), "added-1", [HOUSE]), "added-1", { place: PLACE, ages }, false), "added-1");
  return { ...state, flats: state.flats.filter((f) => f.id === "added-1"), panel: "rent" };
}
const flatIn = (state) => state.flats.find((f) => f.id === state.at);
const owner = (state, value) => ({ ...state, flats: state.flats.map((f) => ({ ...f, got: { ...f.got, built: { value, source: "visitor", by: "you", date: "2027-01-01" } } })) });
const words = (html) => html.replace(/&nbsp;/g, " ").replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const headline = (state) => words(/<h2>([^]*?)<\/h2>/.exec(flatView(state))[1]);
const tile = (state) => words(/<b>([^]*?)<\/b>/.exec(rentTile(flatIn(state)))[1]);
/** The panel's words after its title. */
const panel = (state) => words(rentPanel(state, flatIn(state))).replace(/^.*?Is the rent in the official range\? /, "");
const card = (state) => words(rentCard(flatIn(state)));

const NEW_HOUSE = "For a new house the rent cap probably does not apply.";
const COUNTED = /counted with 2021, the year in the listing, not checked/i;
const NOT_KNOWN = /year (?:this house was )?built is not known|needs the year/i;
const TABLE = /10 percent rule would allow|asked rent is [\d,]+(?: to [\d,]+)? € above that/i;
const CERTAIN = /(?:rent is|^) ?(?:[\d,]+ to )?[\d,]+ € (?:a month )?above/i;
/** Every figure that is said to be above the range, with an "up to" or a span before it. */
const aboves = (text) => [...text.matchAll(/((?:up to |[\d,]+ € to |[\d,]+ to )?[\d,]+ €)(?: a month)? above(?! the middle)/gi)].map((m) => m[1]);

/** Every text of the page and for others that can carry a rent verdict, by its place. */
function everyText(t, state) {
  const flat = flatIn(state), made = new Map();
  registerRentActions({ register: (action) => made.set(action.name, action) });
  connect({ get: () => state });
  t.after(() => connect(null));
  const Q = ["Is the rent fair?", "Which rent is the fairest?", "Which flat is overpriced?", "Which flat should I take?"];
  return [
    ["headline", headline(state)], ["the flat's page", words(flatView(state))], ["tile", tile(state)], ["panel", panel(state)], ["card", card(state)],
    ["all flats and ranking", words(listView({ ...state, at: null, panel: null }))], ["ranking data", JSON.stringify([ranking(state), openQuestions(state)])],
    ["answers over all flats", JSON.stringify([fair(state), ...Q.map((q) => { const asked = askedOf(state, q); return asked ? answerTo(state, asked) : ""; })])],
    ["answer lines", Q.flatMap((q) => [...flatLines(flat, q), ...betweenLines(state, q)]).join(" ")],
    ["verdict", JSON.stringify([agent.rentSays(flat), agent.rentState(flat), agent.rentVerdict(flat).words, agent.rentMissing(flat)])],
    ["agents/site-actions", [...factsOf(flat), pageData(state, true, Q[0]), pageData({ ...state, at: null }, true, Q[1])].join(" ")],
    ["agents/rent-actions", JSON.stringify(made.get("rent_check").execute({ flat: "added-1" }))],
  ];
}

// ---- what the listing says, and the panel ----
const claimed = (state) => {
  const flat = flatIn(state), quote = "Kaltmiete: 1489 €";
  const [claim] = checkClaims([{ quote, kind: "rent", place: "flat" }], claimData(state, flat));
  return { claim, said: words(claimsView({ ...flat, claims: [claim] })) };
};

test("part F: what the listing says takes its rent words from the verdict: a new house never differs from the range", () => {
  for (const year of [2014, 2021]) {
    const { claim, said } = claimed(at(`Baujahr: ${year}`, year > 2015 ? SIXTIES : NONE));
    assert.equal(claim.result, "ask", String(year));
    assert.match(said, /€ above the official range\. For a new house the rent cap probably does not apply\./, String(year));
    assert.equal(toAsk({ claims: [claim] }), null, "nothing to clear up");
  }
  assert.match(claimed(at("Baujahr: 2027")).said, /Built 2027\. The official rent table does not cover it\./);
  assert.equal(claimed(at("Baujahr: 2013", NONE)).claim.result, "differs", "a house of 2013: as today");
});

test("part F: for a house of 2014 or later the panel does not say the 10 percent rule", () => {
  for (const year of [2014, 2021]) assert.doesNotMatch(panel(at(`Baujahr: ${year}`)), /at most 10 percent above/, String(year));
  assert.match(panel(at("Baujahr: 2013", NONE)), /at most 10 percent above/);
});

// ---- 1. the listing's year is later than the city's data ----
test("part F 1: a house listed 2021 in a block of the 1960s is counted with 2021 alone: 47 €, no span", () => {
  for (const ages of [SIXTIES, NEW]) {
    const state = at("Baujahr: 2021", ages), flat = flatIn(state);
    assert.equal(agent.rentInput(flat).built, 2021);
    assert.deepEqual(agent.rentOf(flat).check.distance.over_high, { from: 47, to: 47 });
    assert.equal(tile(state), "47 € above");
    for (const text of [panel(state), card(state), agent.rentSays(flat).join(" ")]) assert.match(text, COUNTED);
  }
});

test("part F 1: the date of the city's ages comes from the data: a listed year that is not later leaves both", () => {
  const state = at("Baujahr: 2019", agesOf(SPANS, "2020-12-31"));
  const { built } = agent.rentInput(flatIn(state));
  assert.ok(Array.isArray(built) && built.some((s) => s.from === 1961) && built.some((s) => s.from === 2019), JSON.stringify(built));
  assert.equal(agent.rentInput(flatIn(at("Baujahr: 2016"))).built, 2016, "one year after the data of 2015");
});

// ---- 2. a year up to 2015 that does not fit the block ----
test("part F 2: a listed year up to 2015 that is not in the block: both stay possible, nothing is above for certain", (t) => {
  for (const year of [1995, 2012, 2015]) {
    const state = at(`Baujahr: ${year}`), { built } = agent.rentInput(flatIn(state));
    assert.ok(Array.isArray(built) && built.some((s) => s.from === 1961) && built.some((s) => s.from === year), JSON.stringify(built));
    assert.equal(agent.rentOf(flatIn(state)).check.distance.over_high.from, 0, String(year));
    assert.doesNotMatch(headline(state), /above the official range/);
    for (const [where, text] of everyText(t, state)) assert.doesNotMatch(text, CERTAIN, `${year}, ${where}`);
  }
});

// ---- 3. a house of 2014 or later ----
const NEW_HOUSES = () => [
  ["listed 2014", at("Baujahr: 2014", NONE)], ["listed 2015", at("Baujahr: 2015")], ["listed 2021", at("Baujahr: 2021")], ["listed 2021, no city years", at("Baujahr: 2021", NONE)],
  ["the visitor's 2021", owner(at(""), 2021)], ["the city's block of 2014 and 2015", at("", NEW)],
];

test("part F 3: for a house of 2014 or later the rent never leads the headline", () => {
  for (const [about, state] of NEW_HOUSES()) assert.doesNotMatch(headline(state), /€|above|official range/i, about);
  // BH-354: the sentence stands in the lines under the headline.
  assert.match(words(/<div class="lead">([^]*?)<\/div>/.exec(flatView(at("Baujahr: 2013", NONE)))[1]), /above the official range/, "a house of 2013: as today");
});

test("part F 3: the panel says first that the rent cap probably does not apply, and shows no table of the 10 percent rule", () => {
  for (const [about, state] of NEW_HOUSES()) {
    assert.ok(panel(state).startsWith(NEW_HOUSE), `${about}: ${panel(state).slice(0, 160)}`);
    assert.doesNotMatch(panel(state), TABLE, about);
    assert.doesNotMatch(card(state), TABLE, about);
    assert.match(card(state), /(?:rent cap|10 percent rule)\b[^.]*\bprobably does not apply/i, about);
    assert.doesNotMatch(agent.rentSays(flatIn(state)).join(" "), TABLE, about);
  }
  const old = panel(at("Baujahr: 2013", NONE));
  assert.ok(!old.includes(NEW_HOUSE), "a house of 2013");
  assert.match(old, /What the 10 percent rule would allow/, "a house of 2013 keeps the table");
});

// ---- 4. and every text ----
test("part F 4: \"the year built is not known\" never stands beside \"the listing says 2021\"", (t) => {
  for (const ages of [SIXTIES, NEW, NONE]) {
    for (const [where, text] of everyText(t, at("Baujahr: 2021", ages))) assert.doesNotMatch(text, NOT_KNOWN, where);
  }
});

test("part F, every text: a house of 2021 is 47 € above or nothing, never a span with the 1960s and never the 10 percent table", (t) => {
  for (const [where, text] of everyText(t, at("Baujahr: 2021"))) {
    assert.deepEqual(aboves(text).filter((said) => said !== "47 €"), [], `${where}: ${text.slice(0, 400)}`);
    assert.doesNotMatch(text, TABLE, where);
  }
});

// BH-353 as Quân corrected it on 1 January 2027: amber only where the rent cap can apply.
test("the rent tile is marked as over only where the rent cap can apply: not for a house of 2014 or later, and a house after 2024 has no figure", () => {
  const mark = (state) => /^<button[^>]*\sdata-over[\s>]/.test(rentTile(flatIn(state)));
  assert.equal(tile(at("Baujahr: 1965")), "965 € above");
  assert.equal(mark(at("Baujahr: 1965")), true, "a house of 1965, above the range in every case");
  assert.equal(tile(at("Baujahr: 2021")), "47 € above");
  assert.equal(mark(at("Baujahr: 2021")), false, "a house of 2021 stays neutral");
  assert.doesNotMatch(tile(at("Baujahr: 2027")), /\d+ €/, "a house of 2027 has no figure");
  assert.equal(mark(at("Baujahr: 2027")), false);
});

test("part F, the answers: a figure above the range of a new house is never said without that the rent cap probably does not apply", () => {
  const state = at("Baujahr: 2021");
  for (const lines of [flatLines(flatIn(state), "Is the rent fair?"), betweenLines(state, "Which rent is the fairest?")]) {
    const said = lines.join(" ");
    assert.match(said, /above/);
    assert.ok(said.replace(/&nbsp;| /g, " ").includes(NEW_HOUSE), said);
  }
});
