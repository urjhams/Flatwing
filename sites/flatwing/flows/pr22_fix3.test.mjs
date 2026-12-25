// The third fix round of pull request 22 (the rent check), after the review of 2e75bf4. The city, the server and every
// figure of another site here are stand-ins: no network.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { connect } from "../agents/page_link.js";
import { registerRentActions } from "../agents/rent-actions.js";
import { RENT_FACTS } from "../agents/rent_facts.js";
import { listedBuilt, listedSays, listedYear, officialRent, rentChange, rentInput, rentSays, rentState } from "../js/rent_agent.js";
import { blockAges } from "../js/rent_sources.js";
import { addText, createState, found, learned, open } from "../js/ui/store.js";
import { rentCard, rentPanel, rentTile } from "../js/ui/views/rent.js";

const LIMIT = { timeout: 8000 };
const plainText = (html) => html.replace(/&nbsp;/g, " ").replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ");

// ---- 1. a year in a listing is the house's year only where the listing says so ----
const NOT_THE_HOUSE = [
  "Kitchen built in 2019", "Einbauküche Baujahr 2020", "Heizung Baujahr 2015", "Bad saniert 2021", "Fenster Baujahr 2018", "Baujahr der Heizung: 2015",
  "Saniert 2019", "Einbauküche, Baujahr 2020", "Gas-Therme (Baujahr 2017)", "Aufzug: Baujahr 2016", "Dach erneuert, Baujahr 2014", "Heizung:\nBaujahr: 2015",
  "Einbauküche\nBaujahr 2020", "Boiler, year built: 2018", "New windows built in 2020", "The roof of the house was built in 2019",
  "The house was renovated in 2019", "The house was built in 1912 and the kitchen in 2019", "Das Haus wurde 2019 modernisiert.", "Das Haus wurde 2019 verkauft.",
  "The extension of the house was built in 2019", "Built in 2019", "Built in wardrobes 2019", "Last refurbished: 2020", "Bathroom, built in 2021", "Lift built in 2015",
  "Heizung Baujahr\n2015", "The house was built in 1912 to 1914", "The house was built in 1912?", "Baujahr des Hauses: 1912/13", "Baujahr ca. 1912",
  "Baujahr: 1912\nThe house was built in 1955.", "Baujahr des Gebäudes: 1912\nBaujahr: 1955",
];
const THE_HOUSE = [
  ["Baujahr: 1912", 1912], ["Baujahr 1955", 1955], ["- Baujahr: 1912.", 1912], ["**Baujahr:** 1912", 1912], ["Baujahr\n1985", 1985], ["Baujahr:\n\n2018", 2018], ["Baujahr:\t2020", 2020],
  ["Year built: 1931", 1931], ["Baujahr des Hauses: 1912", 1912], ["Baujahr des Gebäudes 1968", 1968], ["The house was built in 1912.", 1912],
  ["Bright flat. The building was built in 1931, with a garden.", 1931], ["Das Haus wurde 1912 gebaut.", 1912], ["Das Gebäude wurde im Jahr 1968 errichtet.", 1968],
  ["Baujahr: 1912\nEinbauküche Baujahr 2020\nBad saniert 2021", 1912], ["Neue Heizung 2015. Das Haus wurde 1912 erbaut.", 1912], ["Baujahr: 1912\nThe house was built in 1912.", 1912],
  ["Zentralheizung\nBaujahr: 1912", 1912],
];
// BH-058
test("a year of a kitchen, a heating or a renovation is never the year of the house, and two years are none", LIMIT, () => {
  for (const text of NOT_THE_HOUSE) assert.equal(listedYear(text), undefined, text);
  for (const [text, year] of THE_HOUSE) assert.equal(listedYear(text), year, text);
});

// Karl-Marx-Allee 90: middle location, former east, and the houses of its block, the newest of 1990.
const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const HOUSE = { id: "k90", label: "Karl-Marx-Allee 90, 10243 Friedrichshain", district: "Friedrichshain", area: "02400624", at: [394150, 5819680], lonLat: [13.44, 52.52] };
const PLACE = { value: { wohnlage: "mittel", part: "Ost" }, source: "Wohnlagen nach Adressen zum Berliner Mietspiegel 2026", date: "2026" };
const COUNTS = [[null, 1900, 3], [1901, 1910, 6], [1941, 1950, 2], [1951, 1960, 16], [1971, 1980, 2], [1981, 1990, 4]].map(([from, to, houses]) => ({ from, to, houses }));
const AGES = { value: blockAges(COUNTS), source: "Gebäudealter der Wohngebäude", date: "2015-12-31" };
const NO_AGES = { value: null, source: "x", reason: "no answer" };
/** The page's state with a flat of 900 € for 60 m² there, whose listing also says `more`. */
function at90(more = "", ages = AGES) {
  const text = `2 Zimmer in Friedrichshain\nKarl-Marx-Allee 90, 10243 Berlin\nKaltmiete: 900 €\nWohnfläche: 60 m²\n${more}`;
  return { ...open(learned(found(addText(createState(), text), "added-1", [HOUSE]), "added-1", { place: PLACE, ages }, false), "added-1"), panel: "rent" };
}
const flatIn = (state) => state.flats.find((f) => f.id === state.at);
const panelOf = (state) => rentPanel(state, flatIn(state));
const withYear = (flat, value) => ({ ...flat, got: { built: { value, source: "visitor", by: "you", date: "2026-12-25" } } });
/** The rent actions on a page that stands still. */
function actions(t, state) {
  const made = new Map();
  registerRentActions({ register: (action) => made.set(action.name, action) });
  connect({ get: () => state });
  t.after(() => connect(null));
  return (name, args) => made.get(name).execute(args);
}
/** The bridge's rent_check for the same address, with the city's stand-in answers. */
async function fromAnotherSite(t, more) {
  const places = json("../tests/fixtures/rent/wohnlage.json").answers, blocks = json("../tests/fixtures/rent/built.json").answers;
  const properties = { adressid: "k90", str_name: "Karl-Marx-Allee", hnr: 90, plz: "10243", ort_name: "Friedrichshain", plr_nr: "02400624" };
  t.mock.method(globalThis, "fetch", async (url) => {
    const address = decodeURIComponent(String(url));
    const body = address.includes("wohnlagenadr2026") ? places["Karl-Marx-Allee 90, 10243 Friedrichshain"] : address.includes("ua_gebaeudealter") ? blocks["Karl-Marx-Allee 90"]
      : { features: address.includes("adressen_berlin:") ? [{ geometry: { type: "Point", coordinates: HOUSE.at }, properties }] : [] };
    return { ok: true, status: 200, json: async () => body };
  });
  const out = await RENT_FACTS.execute({ address: "Karl-Marx-Allee 90, 10243 Berlin", area: 60, cold_rent: 900, ...more });
  t.mock.restoreAll();
  return out;
}

// BH-058
test("900 € for 60 m² in an old block stays above the range when the listing names the year of its kitchen", LIMIT, async (t) => {
  const bare = at90(), EXCEPTION = /The year built points to an exception/;
  for (const more of ["Kitchen built in 2019", "Einbauküche Baujahr 2020", "Heizung Baujahr 2015", "Baujahr der Heizung: 2015"]) {
    const state = at90(more), panel = panelOf(state);
    assert.equal(panel, panelOf(bare), more);
    assert.match(plainText(panel), /The asked rent is 145 to 502 € a month above the top of the official range\./);
    assert.doesNotMatch(plainText(panel), EXCEPTION);
    assert.match(panel, /id="rent-year"/);
    assert.match(plainText(rentTile(flatIn(state))), /up to 502 € above/);
    const out = await actions(t, state)("rent_check", { flat: "added-1" });
    assert.deepEqual([out.result.stands, out.result.above_top, out.result.settled], ["above", { from: 145, to: 502 }, false]);
    assert.deepEqual(out.missing.map((m) => m.what), ["year built"]);
    assert.match(out.say[0], /^The asked rent is 145 to 502 € a month above the top/);
    assert.doesNotMatch(out.say.join(" "), EXCEPTION);
  }
  const bridge = await fromAnotherSite(t);
  assert.deepEqual([bridge.result.position, bridge.result.over_high, bridge.result.settled], ["above", { from: 145, to: 502 }, false]);
  assert.doesNotMatch(bridge.say.join(" "), EXCEPTION);
  assert.equal(RENT_FACTS.inputSchema.properties.text, undefined, "no words of a listing come in over the bridge");
});

// BH-058
test("a listing's year that the city's block does not have: the panel says so, and the range is for both", LIMIT, async (t) => {
  const state = at90("Baujahr: 2020"), flat = flatIn(state), panel = panelOf(state), said = plainText(panel);
  const LINE = "About the year built, the listing says 2020 (not checked). The city's data as of 2015 has no house of that year in this block, and a later house is not in it. So the range is for both.";
  assert.deepEqual(listedBuilt(flat), { year: 2020, apart: true, late: false });
  assert.equal(listedSays(flat), LINE);
  assert.ok(said.includes(LINE), said);
  assert.match(said, /Of 33 houses there, 16 were built from 1951 to 1960\./);
  assert.match(said, /The asked rent can be inside the official range, or up to 502 € a month above its top\./);
  assert.doesNotMatch(said, /points to an exception/);
  assert.match(said, /Year built: the listing says 2020 \(not checked\) the listing you pasted/);
  assert.match(said, /Year built: only the block's houses are known/);
  assert.match(panel, /id="rent-year"/);
  assert.equal(rentState(flat), "up to 502 € above");
  assert.ok(plainText(rentCard(flat)).includes(LINE));
  const [low, high] = [panelOf(at90()), panel].map((html) => Number(/High <?[^€]*?([\d,]+) €/.exec(plainText(html))[1].replace(",", "")));
  assert.ok(high > low, "the row of the listing's year is in the range too");
  const out = await actions(t, state)("rent_check", { flat: "added-1" });
  assert.ok(out.say.includes(LINE));
  assert.deepEqual([out.result.stands, out.result.settled], ["depends", false]);
  assert.match(listedSays(flatIn(at90("Baujahr: 1931"))), /says 1931 \(not checked\)\. The city's data as of 2015 has no house of that year in this block\. So the range is for both\.$/);
});

// BH-058
test("a listing's year from after the table's end does not end the check by itself", LIMIT, () => {
  const state = at90("Baujahr: 2025"), said = plainText(panelOf(state));
  assert.match(said, /For the years the city knows, the asked rent is 145 to 502 € a month above the top/);
  assert.equal(rentState(flatIn(state)), "needs the year built", "no figure on the tile");
  assert.equal(officialRent(flatIn(state)), undefined, "and none for the check of the listing");
  assert.match(said, /the listing says 2025 \(not checked\)\. .*The table is not for a house of 2025, so the range is only for the years the city knows\./);
  const alone = at90("Baujahr: 2025", NO_AGES), none = panelOf(alone);
  assert.match(plainText(none), /The table is not for this flat, so there is no result\..*the listing says 2025 \(not checked\)\./);
  assert.match(none, /id="rent-year"/, "and the visitor can still say another year");
  assert.ok(rentSays(flatIn(alone)).includes("About the year built, the listing says 2025 (not checked)."));
  assert.match(plainText(rentCard(flatIn(alone))), /the listing says 2025 \(not checked\)/);
});

// BH-058
test("a listing's year that fits the block counts, is said to be not checked, and never hides the field for the year", LIMIT, () => {
  for (const ages of [AGES, NO_AGES]) {
    const state = at90("Baujahr: 1955", ages), panel = panelOf(state);
    assert.equal(rentInput(flatIn(state)).built, 1955);
    assert.match(plainText(panel), /About the year built, the listing says 1955 \(not checked\)\. /);
    assert.doesNotMatch(plainText(panel), /has no house of that year/);
    assert.match(panel, /id="rent-year"/);
  }
  const own = withYear(flatIn(at90("Baujahr: 2020")), 1955);
  assert.equal(listedBuilt(own), null);
  assert.equal(listedSays(own), "");
  assert.doesNotMatch(plainText(rentPanel({ ...at90(), panel: "rent" }, own)), /the listing says/, "a person's answer goes before the listing");
});

// BH-012, BH-058
test("a year from a listing is never told as a known one, and a person's word for the same year is", LIMIT, () => {
  const listed = flatIn(at90("Baujahr: 1955")), empty = { ...listed, text: "", rent: undefined };
  assert.match(rentChange(empty, listed), /^About the year built, the listing says 1955 \(not checked\)\. The range is now 354 to 555 € a month;/);
  assert.match(rentChange(listed, withYear(listed, 1955)), /^The year built is now known: 1955\. The range stays 354 to 555 €/);
  assert.match(rentChange(listed, withYear(listed, 1960)), /^The year built is now known: 1960\./);
});
