// Checkpoint 3, the rent answer "Is this rent normal?" (BH-288, BH-315) and the claims' actions on the start page (BH-280).
// Invented flats and stand-ins: no model, no network.
import assert from "node:assert/strict";
import { test } from "node:test";
import { addText, createState, found, learned, open } from "../js/ui/store.js";
import { blockAges } from "../js/rent_sources.js";
import { rentOf } from "../js/rent_agent.js";
import { action, soon, visit, words } from "./bh_26_page.mjs";

const { rentMarks } = await import("../js/tasks/rent_marks.js?real");
const { rentMarksView } = await import("../js/ui/views/rent_marks.js");
const { claimsView } = await import("../js/ui/views/claims.js");
const { flatView } = await import("../js/ui/views/flat.js");

const HOUSE = { id: "k90", label: "Karl-Marx-Allee 90, 10243 Friedrichshain", district: "Friedrichshain", area: "02400624", at: [394150, 5819680], lonLat: [13.44, 52.52] };
const PLACE = { value: { wohnlage: "mittel", part: "Ost" }, source: "Wohnlagen nach Adressen zum Berliner Mietspiegel 2026", date: "2026" };
const AGES = { value: blockAges([[1951, 1960, 16], [1971, 1980, 2]].map(([from, to, houses]) => ({ from, to, houses }))), source: "Gebäudealter der Wohngebäude", date: "2015-12-31" };
const at90 = (more) => open(learned(found(addText(createState(), `2 Zimmer in Friedrichshain\nKarl-Marx-Allee 90, 10243 Berlin\nKaltmiete: 2500 €\nWohnfläche: 60 m²\n${more}`), "added-1", [HOUSE]), "added-1", { place: PLACE, ages: AGES }, false), "added-1");
const flatIn = (state) => state.flats.find((f) => f.id === state.at);
const OFFICIAL = { name: "official range", known: true, from: 415, to: 839, source: "Berliner Mietspiegel 2026", date: "2025-09-01", position: "above" };
const UNKNOWN = { name: "GUTHMANN asking rents", known: false, why: "GUTHMANN was not asked." };
const MARKS = { bar: { eur_month: 1080 }, marks: [OFFICIAL, UNKNOWN] };

test("while the year is open the rent answer says 'depends on the year built', as the tile and the panel do", () => {
  const check = rentOf(flatIn(at90("Baujahr: 1912"))).check;
  assert.equal(check.distance.position, "depends");
  const result = rentMarks(check, null), said = words(rentMarksView(result));
  assert.equal(result.marks[0].position, "depends");
  assert.ok(said.includes("depends on the year built"), said);
  assert.doesNotMatch(said, /above the official range/);
});

test("the range and the verdict are two statements, and the bar is drawn", () => {
  const html = rentMarksView(MARKS), said = words(html).replace(/\s+/g, " ");
  assert.ok(said.includes("Official range: 415 € to 839 €"), said);
  assert.ok(said.includes("1,080 € asked, above the official range"), said);
  assert.doesNotMatch(said, /839 € above/);
  assert.match(html, /class="rentbar"/);
  assert.doesNotMatch(rentMarksView({ bar: { eur_month: null }, marks: [UNKNOWN] }), /data-bar|0 €/);
});

test("a house after 2024 answers with the one sentence of the rent verdict, never with 0 €", () => {
  const state = at90("Baujahr: 2027"), flat = flatIn(state);
  const said = words(flatView({ ...state, marks: { flat: flat.id, result: null } }));
  assert.equal(said.split("Built 2027. The official rent table does not cover it.").length > 2, true, "the headline and the answer");
  assert.doesNotMatch(said, /(?<![\d,])0 € a month asked|could not be worked out/);
});

test("'Is this rent normal?' stands once for a flat, at the cold rent, and its answer once", () => {
  const claims = ["Warmmiete: 1.400 €", "Kaltmiete: 1.080 €", "Nebenkosten: 200 €", "Heizkosten: 120 €"].map((quote) => ({ quote, kind: "rent", place: "flat", result: "ask" }));
  const html = claimsView({ ...flatIn(at90("")), claims }, undefined, rentMarksView(MARKS));
  assert.equal(action(html, "rent-normal").length, 1);
  assert.equal(html.match(/data-bar/g).length, 1);
  assert.match(html, /Kaltmiete: 1\.080 €<\/q>(?:(?!<\/li>).)*data-action="rent-normal"/s);
});

const RENT = { quote: "Kaltmiete: 1.080 €", kind: "rent", place: "flat" }, HEAT = { quote: "Gas-Etagenheizung", kind: "heating", place: "building" };
const lanes = () => ({
  readListing: async (text, options) => { for (const claim of [RENT, HEAT]) options.onClaim?.(claim); return { claims: [RENT, HEAT], by: "model" }; },
  checkClaims: async (claims) => claims.map((claim) => ({ ...claim, result: "differs", source: "an invented source", date: null })),
  evidence: (c) => ({ quote: c.quote, kind: c.kind, data: "The city's register has district heating for this building.", source: c.source, date: c.date }),
  rentMarks: () => MARKS,
});
const searched = async (t) => {
  const page = await visit(t, { lanes: lanes() });
  await page.press("samples");
  await page.search();
  assert.equal(action(page.shown(), "see-flat").length, 1, "the start page, before See this flat");
  return page;
};

test("on the start page after Search, 'Is this rent normal?' opens the flat and answers there", async (t) => {
  const page = await searched(t);
  await page.click("rent-normal");
  await soon();
  assert.match(page.byId("pages").innerHTML, /data-bar/);
});

test("on the start page after Search, 'Clear this up' opens the flat and shows its consent card", async (t) => {
  const page = await searched(t);
  await page.click("clear-up");
  await soon();
  assert.ok(action(page.byId("pages").innerHTML, "consent-yes").length, "the card shows on the flat's page");
});
