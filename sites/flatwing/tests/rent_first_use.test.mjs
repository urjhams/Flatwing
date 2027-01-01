// Order of 27 December 2026, lane A10-firstuse: "Year built 2014 or later: the rent check must show the first-use
// exception (§ 556f BGB) in the verdict, not only in a folded row. The page does not know the date of the first letting,
// so it says 'probably does not apply'." The city, the listing and every answer here are stand-ins: no network.
//
// The data this asks for: check.first_use = { year, says, paragraph, link } on a check of rentCheck and of rentOf, also
// on one that has no range ("not for this flat"). "says" is the one sentence of the verdict. year is given where one year
// is known. Without a year from 2014 on there is no first_use.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { test as waitingTest } from "../../../scripts/waiting.mjs";
import { connect } from "../agents/page_link.js";
import { registerRentActions } from "../agents/rent-actions.js";
import { RENT_FACTS } from "../agents/rent_facts.js";
import { rentCheck } from "../js/rent.js";
import { listedBuilt, noResult, rentOf, rentSays, rentState, rentWords } from "../js/rent_agent.js";
import { blockAges } from "../js/rent_sources.js";
import { addText, createState, found, learned, open } from "../js/ui/store.js";
import { rentCard, rentPanel } from "../js/ui/views/rent.js";

const LIMIT = { timeout: 8000 };
const EM_DASH = String.fromCharCode(8212);
const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const table = json("../data/baked/mietspiegel2026.json");

// Karl-Marx-Allee 90: middle location, former east, and the houses of its block, the newest of 1990.
const HOUSE = { id: "k90", label: "Karl-Marx-Allee 90, 10243 Friedrichshain", district: "Friedrichshain", area: "02400624", at: [394150, 5819680], lonLat: [13.44, 52.52] };
const PLACE = { value: { wohnlage: "mittel", part: "Ost" }, source: "Wohnlagen nach Adressen zum Berliner Mietspiegel 2026", date: "2026" };
const agesOf = (spans) => ({ value: blockAges(spans.map(([from, to, houses]) => ({ from, to, houses }))), source: "Gebäudealter der Wohngebäude", date: "2015-12-31" });
const OLD = agesOf([[null, 1900, 3], [1901, 1910, 6], [1941, 1950, 2], [1951, 1960, 16], [1971, 1980, 2], [1981, 1990, 4]]);
const NEW = agesOf([[2014, 2015, 5]]);
const NONE = { value: null, source: "x", reason: "no answer" };
/** A flat of 900 € for 60 m² there, whose listing also says `more`. */
function at90(more = "", ages = OLD) {
  const text = `2 Zimmer in Friedrichshain\nKarl-Marx-Allee 90, 10243 Berlin\nKaltmiete: 900 €\nWohnfläche: 60 m²\n${more}`;
  return { ...open(learned(found(addText(createState(), text), "added-1", [HOUSE]), "added-1", { place: PLACE, ages }, false), "added-1"), panel: "rent" };
}
const flatIn = (state) => state.flats.find((f) => f.id === state.at);
const flat = (more, ages) => flatIn(at90(more, ages));
const said = (one, value, source = "visitor") => ({ ...one, got: { ...one.got, built: { value, source, by: "you", date: "2026-12-25" } } });

const PROBABLY = /(?:rent brake|rent cap|10 percent rule)\b[^.]*\bprobably does not apply/i;
/** The one sentence: what probably holds, its source, and why it is only probably. */
function isVerdict(sentence, about) {
  assert.equal(typeof sentence, "string", about);
  assert.match(sentence, PROBABLY, about);
  assert.match(sentence, /§ 556f/, about);
  assert.match(sentence, /does not know the date of the first letting/i, about);
  assert.ok(!sentence.includes(EM_DASH), about);
}
/** The data of a check, and its year where one year is known. */
function carries(check, year, about) {
  const got = check.first_use;
  assert.ok(got, `${about}: the check carries no first_use`);
  isVerdict(got.says, about);
  assert.match(got.paragraph, /^§ 556f\b.*BGB$/, about);
  assert.equal(got.link, "https://www.gesetze-im-internet.de/bgb/__556f.html", about);
  if (year !== undefined) assert.equal(got.year, year, about);
}
/** Said once, among the first three sentences: it is part of the verdict, not one remark at the end. */
function saidInVerdict(sentences, about) {
  const at = sentences.flatMap((s, i) => (/probably does not apply/i.test(s) ? [i] : []));
  assert.equal(at.length, 1, `${about}: not said once in: ${sentences.join(" | ")}`);
  assert.ok(at[0] <= 2, `${about}: it stands as sentence ${at[0] + 1}`);
  isVerdict(sentences[at[0]], about);
}
const plain = (html) => html.replace(/&nbsp;/g, " ").replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ");
/** What is read without opening a fold. */
const unfolded = (html) => plain(html.replace(/<details[^]*?<\/details>/g, " "));

const CHECK = { cold_rent: 900, area: 60, wohnlage: "mittel", part: "Ost" };

// ---- "Year built 2014 or later: ... show the first-use exception (§ 556f BGB) in the verdict" ----
// BH-057
test("the engine: a year built of 2014 or later carries the first-use exception", LIMIT, () => {
  for (const built of [2014, 2015, 2018, 2024]) carries(rentCheck({ ...CHECK, built }, table), built, String(built));
  for (const built of [{ from: 2016, to: 2019 }, [{ from: 2014, to: 2015 }, { from: 2016, to: 2019 }]]) carries(rentCheck({ ...CHECK, built }, table), undefined, JSON.stringify(built));
});

// BH-057
test("the engine: a flat too new for the table still carries it, beside no range", LIMIT, () => {
  for (const built of [2025, 2026]) {
    const check = rentCheck({ ...CHECK, built }, table);
    assert.deepEqual([check.ok, check.range], [false, undefined]);
    carries(check, built, String(built));
  }
});

// BH-057
test("as today, the engine: before 2014, or with no certain year, there is no first-use exception", LIMIT, () => {
  for (const built of [1912, 1955, 2010, 2013, null, { from: 2011, to: 2020 }, [{ from: 1951, to: 1960 }, { from: 2014, to: 2015 }]]) {
    const check = rentCheck({ ...CHECK, built }, table);
    assert.equal(check.ok, true, JSON.stringify(built));
    assert.equal(check.first_use, undefined, JSON.stringify(built));
    assert.ok(!check.ten_percent.exceptions.includes("first_use"), JSON.stringify(built));
  }
  const named = rentCheck({ ...CHECK, built: 1955, exceptions: ["first_use"] }, table);
  assert.equal(named.first_use, undefined, "an exception that was named is no year");
  assert.deepEqual(named.ten_percent.exceptions, ["first_use"]);
  assert.deepEqual(rentCheck({ ...CHECK, built: 2018 }, table).ten_percent.exceptions, ["first_use"]);
});

// ---- the listed year, also beside older block data of the city ----
const LISTED = [["Baujahr: 2014", 2014], ["Baujahr 2016", 2016], ["Bj. 2019", 2019], ["Year built: 2015", 2015], ["Das Haus wurde 2020 erbaut.", 2020]];

// BH-057, BH-058
test("a listing's year of 2014 or later beside older block data carries it, in the verdict", LIMIT, () => {
  for (const [more, year] of LISTED) {
    const one = flat(more);
    assert.equal(listedBuilt(one)?.year, year, more);
    carries(rentOf(one).check, year, more);
    saidInVerdict(rentSays(one), more);
  }
});

// BH-057
test("then the 10 percent figure is said to be without that exception", LIMIT, () => {
  for (const [more] of LISTED) {
    const named = rentWords(flat(more)).named.find((n) => n.id === "first_use");
    assert.ok(named?.off, `${more}: the exception is not named`);
    assert.match(named.words, PROBABLY, more);
    assert.match(rentSays(flat(more)).join(" "), /Without that exception: The 10 percent rule would allow/, more);
  }
});

// BH-057
test("the listing's year carries it too where the city has no years for the block, or only new ones", LIMIT, () => {
  for (const ages of [NONE, NEW]) {
    for (const [more, year] of [["Baujahr: 2014", 2014], ["Baujahr: 2018", 2018]]) {
      carries(rentOf(flat(more, ages)).check, year, more);
      saidInVerdict(rentSays(flat(more, ages)), more);
    }
  }
});

// BH-057, BH-058
test("a listed year from after the table's end, with and without a range, carries it", LIMIT, () => {
  for (const [more, year] of [["Baujahr: 2025", 2025], ["Baujahr: 2026", 2026]]) {
    // Quân, 1 January 2027: the table does not cover a house ready after 2024, so there is no check, no range and no 10 percent line.
    for (const one of [flat(more), flat(more, NONE)]) {
      const state = rentOf(one);
      assert.equal(state.kind, "late", more);
      assert.equal(state.check, undefined, more);
      assert.equal(noResult(one, state), `Built ${year}. The official rent table does not cover it.`, more);
      assert.equal(rentSays(one)[0], noResult(one, state), more);
      assert.doesNotMatch(rentSays(one).join(" "), /10 percent|€/, more);
    }
  }
});

// BH-012, BH-058
test("a person's year of 2014 or later carries it, whoever said it, also over an older listed year", LIMIT, () => {
  for (const source of ["visitor", "message", "site", "card", "trial"]) {
    const one = said(flat("Baujahr: 1955"), 2016, source);
    carries(rentOf(one).check, 2016, source);
    saidInVerdict(rentSays(one), source);
  }
  carries(rentOf(said(flat(), 2014)).check, 2014, "no year in the listing");
  const late = said(flat(), 2025);
  assert.equal(rentOf(late).kind, "out");
  carries(rentOf(late).check, 2025, "2025 by the visitor");
  saidInVerdict(rentSays(late), "2025 by the visitor");
});

// BH-057
test("the city's year of 2014 or later carries it, with no year in the listing", LIMIT, () => {
  carries(rentOf(flat("", NEW)).check, undefined, "a block of 2014 and 2015");
  saidInVerdict(rentSays(flat("", NEW)), "a block of 2014 and 2015");
});

// ---- "not only in a folded row": what the page and others get today ----
// BH-057
test("the panel and the assistant's card show it without opening a fold, with its paragraph", LIMIT, () => {
  for (const more of ["Baujahr: 2014", "Baujahr: 2020"]) {
    const state = at90(more);
    for (const html of [rentPanel(state, flatIn(state)), rentCard(flatIn(state))]) {
      assert.match(unfolded(html), PROBABLY, more);
      assert.match(unfolded(html), /does not know the date of the first letting/i, more);
      assert.match(unfolded(html), /§ 556f/, more);
    }
    assert.match(plain(rentPanel(state, flatIn(state))), /What the 10 percent rule would allow, without that exception/, more);
  }
});

// BH-058
test("a flat that is only too new for the table shows it on the panel and on the card", LIMIT, () => {
  for (const html of [rentPanel({ panel: "rent" }, said(flat(), 2026)), rentCard(said(flat(), 2026))]) {
    assert.match(unfolded(html), /The table is not for this flat/);
    assert.match(unfolded(html), PROBABLY);
  }
  // Quân, 1 January 2027: a listed year after 2024 gets the one sentence, and no 10 percent line.
  for (const html of [rentPanel({ panel: "rent" }, flat("Baujahr: 2025", NONE)), rentCard(flat("Baujahr: 2025", NONE))]) {
    assert.match(unfolded(html), /Built 2025\. The official rent table does not cover it\./);
    assert.doesNotMatch(unfolded(html), /10 percent/);
  }
});

/** The rent actions on a page that stands still. */
function actions(t, state) {
  const made = new Map();
  registerRentActions({ register: (action) => made.set(action.name, action) });
  connect({ get: () => state });
  t.after(() => connect(null));
  return (name, args) => made.get(name).execute(args);
}
/** The bridge's rent_check for the same address, with the city's recorded answers. */
async function fromAnotherSite(t, more) {
  const places = json("./fixtures/rent/wohnlage.json").answers, blocks = json("./fixtures/rent/built.json").answers;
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

// BH-020, BH-057
test("the assistant and another site hear it too", LIMIT, async (t) => {
  const own = await actions(t, at90("Baujahr: 2016"))("rent_check", { flat: "added-1" });
  saidInVerdict(own.say, "rent_check of the page");
  for (const built of [2014, 2025]) saidInVerdict((await fromAnotherSite(t, { built })).say, `the bridge, ${built}`);
});

// ---- "A year before 2014 changes nothing" ----
/** No trace of the exception anywhere in what is said or shown without a fold. */
function untouched(one, about) {
  const state = rentOf(one);
  assert.equal(state.check.first_use, undefined, about);
  const all = [rentSays(one).join(" "), unfolded(rentPanel({ panel: "rent" }, one)), unfolded(rentCard(one))];
  for (const words of all) assert.doesNotMatch(words, /probably does not apply|556f|first (?:used|letting)|without that exception/i, about);
}

// BH-057, BH-058
test("as today: a year before 2014, from the listing, a person or the city, brings nothing new", LIMIT, () => {
  for (const more of ["Baujahr: 2013", "Baujahr 1955", "Bj. 1912", ""]) untouched(flat(more), more);
  untouched(flat("Baujahr: 2013", NONE), "2013, no city years");
  untouched(said(flat("Baujahr: 2016"), 1955), "a person's older year goes before the listing's");
  untouched(said(flat("", NEW), 2013), "a person's older year goes before the city's");
  untouched(createState().flats[0], "a sample");
});

// BH-058
test("as today: a year that is not the house's, or not one year, brings nothing new", LIMIT, () => {
  for (const more of ["Kitchen built in 2019", "Einbauküche Baujahr 2020", "Heizung Baujahr 2015", "Bad saniert 2021", "Built in 2019", "Baujahr 1955\nBaujahr 2016", "Frei ab 2026"]) untouched(flat(more), more);
});

// BH-057
test("as today: an exception that was named keeps its own words", LIMIT, () => {
  const one = said(flat(), 1955);
  const named = { ...one, got: { ...one.got, exception: { value: "first_use", source: "message", by: "the owner, by message", date: "2026-12-25" } } };
  assert.equal(rentOf(named).check.first_use, undefined);
  assert.match(rentWords(named).named[0].words, /^This exception was named: The rule does not apply to a flat that was first used/);
});

// BH-057, BH-058
test("as today: a listed year from 2014 on leaves the tile and the low end of the range as they are", LIMIT, () => {
  const one = flat("Baujahr: 2020"), { range } = rentOf(one).check;
  assert.equal(rentState(one), "up to 502 € above");
  assert.equal(range.low.eur_month, 318);
  assert.equal(rentSays(one).at(-1), "A reason to ask, never legal advice or a verdict.");
});

// BH-330
waitingTest("BH-330 a listed year from 2014 on that the block does not have keeps its note, and the range uses the city's years", LIMIT, () => {
  assert.match(rentSays(flat("Baujahr: 2020")).join(" "), /the listing says 2020 \(not checked\)\..*So the range uses the city's years\./);
  const { check } = rentOf(flat("Baujahr: 2020"));
  assert.equal(check.distance.position, "above");
  assert.deepEqual(check.range, rentOf(flat()).check.range);
});

// The law is certain about such a flat. What is only probable is that this flat is one of them.
// BH-057
test("the verdict says 'probably' of this flat, and states the law of § 556f BGB without it", LIMIT, () => {
  const all = [rentCheck({ ...CHECK, built: 2016 }, table).first_use.says, ...rentSays(flat("Baujahr: 2016"))].filter((s) => /556f/.test(s));
  assert.ok(all.length >= 2, "the sentence is missing");
  for (const sentence of all) {
    assert.match(sentence, /10 percent rule probably does not apply to this flat\b/i);
    assert.match(sentence, /it does not apply to one first used and let after 1 October 2014/);
    assert.doesNotMatch(sentence, /probably does not apply to a flat/i);
    isVerdict(sentence, "this flat");
  }
});
