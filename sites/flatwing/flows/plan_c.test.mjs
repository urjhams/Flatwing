// Plan part C of 2026-12-25: the rent check on the page, as the agent rent_checker, and as a read for other sites.
//   js/rent_agent.js            what is known about a flat, every sentence, what an answer changed, the guard of the figures
//   js/rent_questions.js        the three questions only the owner can answer, and how a reply is read
//   js/ui/rent_desk.js          the visitor's own word, GUTHMANN's asking rents after the consent card, the dialogs
//   js/ui/views/rent.js         the tile, the panel and the result card
//   agents/rent-actions.js      rent_check, rent_ask, rent_asking_rents, rent_note
//   agents/rent_facts.js        rent_check on the bridge
// The page is the real one. The document, the city, the company, GUTHMANN and the model are stand-ins: no network. Every
// figure of GUTHMANN here is invented (tests/fixtures/rent/asking_rents_invented.json).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { bake } from "../../../scripts/bake_mietspiegel.mjs";
import { checkUnits } from "../../lindenhof/unit-data.js";
import { RENT_FACTS } from "../agents/rent_facts.js";
import { registerActions as registerShared } from "../bridge/bridge-actions.js";
import { MIETSPIEGEL } from "../data/baked/mietspiegel2026.js";
import { addressOf, directory } from "../js/directory.js";
import { climb } from "../js/ladder.js";
import { write_message } from "../js/message.js";
import { clean } from "../js/peer.js";
import * as agent from "../js/rent_agent.js";
import { isBuiltYear, isRentFact, RENT_ASK, rentReply, rentValue } from "../js/rent_questions.js";
import { blockAges } from "../js/rent_sources.js";
import { read_reply } from "../js/reply.js";
import { AssistantMount } from "../js/ui/assistant.js";
import { nearCard, rentDetails } from "../js/ui/rent_desk.js";
import { addText, cardSaid, checkFlat, createState, found, learned, onRents, open, openPanel, routeOf, siteSaid, undo } from "../js/ui/store.js";
import { USED_UP } from "../js/ui/views/answers.js";
import { fitView } from "../js/ui/views/fit.js";
import { flatView } from "../js/ui/views/flat.js";
import { rentBack, rentCard, rentNews, rentPanel, rentTile } from "../js/ui/views/rent.js";
import { withServer } from "../scripts/measure_calls.mjs";
import { loadKit, playCase, unfitKit } from "../tests/conversations/harness.mjs";
import { CATALOG, DIRECTORY, MANIFEST } from "./peer_stand_in.mjs";

const LIMIT = { timeout: 8000 };
const needsKit = { skip: unfitKit() ?? false, timeout: 25_000 };
const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const places = json("../tests/fixtures/rent/wohnlage.json").answers, blocks = json("../tests/fixtures/rent/built.json").answers;
const invented = json("../tests/fixtures/rent/asking_rents_invented.json");
const words = (html) => html.replace(/&nbsp;/g, " ").replace(/<[^>]*>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/\s+/g, " ").replace(/ ([.,:;)])/g, "$1").replace(/\( /g, "(").trim();
const EM_DASH = String.fromCharCode(8212);

// ---- a flat at Karl-Marx-Allee 90: middle location, former east, the year known only for the block ----
const HOUSE = { id: "k90", label: "Karl-Marx-Allee 90, 10243 Friedrichshain", district: "Friedrichshain", area: "02400624", at: [394150, 5819680], lonLat: [13.44, 52.52] };
const PLACE = { value: { wohnlage: "mittel", part: "Ost" }, source: "Wohnlagen nach Adressen zum Berliner Mietspiegel 2026", date: "2026" };
const COUNTS = [[null, 1900, 3], [1901, 1910, 6], [1941, 1950, 2], [1951, 1960, 16], [1971, 1980, 2], [1981, 1990, 4]].map(([from, to, houses]) => ({ from, to, houses }));
const AGES = { value: blockAges(COUNTS), source: "Gebäudealter der Wohngebäude", date: "2015-12-31" };
const listing = (rent = 700, size = 60, more = "") => `2 Zimmer in Friedrichshain\nKarl-Marx-Allee 90, 10243 Berlin\nKaltmiete: ${rent} €\nWohnfläche: ${size} m²\n${more}`;
/** The page's state with that flat open. */
function at90(text = listing(), city = { place: PLACE, ages: AGES }) {
  let state = addText(createState(), text);
  state = learned(found(state, "added-1", [HOUSE]), "added-1", city, false);
  return open(state, "added-1");
}
const flatOf = (state, id = "added-1") => state.flats.find((f) => f.id === id);
const answered = (flat, got) => ({ ...flat, got: { ...flat.got, ...Object.fromEntries(Object.entries(got).map(([fact, value]) => [fact, { value, source: "message", by: "the owner, by message", date: "2026-12-25", label: "by message, not checked" }])) } });
const panelOf = (state) => rentPanel({ ...state, panel: "rent" }, flatOf(state, state.at));

// ---- 1. the panel, without a model ----
test("the year missing: the widest range over the rows that could apply, with the reason, each figure with row and page", LIMIT, () => {
  const state = at90(), said = words(panelOf(state));
  assert.match(said, /^Is the rent in the official range\? The asked rent can be inside the official range, or up to 302 € a month above its top\. What is still unknown decides\./);
  assert.match(said, /The year built is not known: the city knows it only for the whole block, as of 2015\. Of 33 houses there, 16 were built from 1951 to 1960\./);
  assert.match(said, /Low 318 € 5\.30 € per m², row 105, page 17 Middle 353 to 509 € 5\.89 € per m², row 105, page 17 8\.49 € per m², row 70, page 16 High 755 € 12\.59 € per m², row 70, page 16/);
  assert.match(said, /It is 191 to 347 € above the middle\./);
  assert.match(said, /What the 10 percent rule would allow Low 350 € .* Middle 389 to 560 € .* High 831 €/);
  assert.match(said, /inside that, or up to 350 € above it\. Every value inside the range can be the comparison rent/);
  assert.match(said, /This page: our own calculation from the official table, Berliner Mietspiegel 2026, data of 1 September 2025\. In force since 28 May 2026/);
  assert.match(said, /A reason to ask, never legal advice or a verdict\.$/);
  assert.match(words(rentTile(flatOf(state), "rent")), /^up to 302 € above Rent, official range$/);
  assert.match(rentTile(flatOf(state), "rent"), /aria-pressed="true"/);
});

test("the year known: one row, and the one distance to its top and its middle", LIMIT, () => {
  const state = at90(), flat = answered(flatOf(state), { built: 1955 }), said = words(rentPanel({ ...state, panel: "rent" }, flat));
  assert.match(said, /The asked rent is 145 € a month above the top of the official range\./);
  assert.match(said, /Low 354 € [^L]*row 85, page 17 Middle 425 € [^H]*High 555 €/);
  assert.match(said, /It is 275 € above the middle\./);
  assert.match(said, /The asked rent is 89 to 311 € above that\./);
  assert.doesNotMatch(said, /not known/);
  assert.match(said, /Year built: 1955 An owner: by message, not checked, 25 Dec 2026/);
  assert.equal(agent.rentState(flat), "145 € above");
});

test("every flat with a size and a cold rent has the tile and the panel, the samples too, in words that never accuse", LIMIT, () => {
  const states = { kreuzberg: "up to 504 € above", karlshorst: "needs the year built", marzahn: "inside the range" };
  for (const [id, tile] of Object.entries(states)) {
    const state = open(createState(), id);
    assert.equal(agent.rentState(flatOf(state, id)), tile);
    const html = flatView(openPanel(state, "rent"));
    assert.match(html, /<b>Is the rent in the official range\?<\/b>/, id);
    assert.doesNotMatch(words(panelOf(state)), /illegal|too high|partner/i, id);
    assert.doesNotMatch(html, new RegExp(EM_DASH), id);
    assert.doesNotMatch(rentTile(flatOf(state, id)), /class="[^"]*\bbad\b/, "no colour of alarm");
  }
  assert.equal(rentPanel(open(createState(), "marzahn"), createState().flats[2]), "", "another panel is open, or none");
});

test("what can change this: every exception with its official link, the four the owner must tell unasked marked, the help and the last line", LIMIT, () => {
  const html = panelOf(at90());
  assert.equal(html.match(/<strong class="must">/g).length, 4);
  for (const link of ["__556f.html", "__556e.html", "__549.html", "leitlinie-moeblierungszuschlaege"]) assert.ok(html.includes(link), link);
  assert.match(html, /mietpreispruefstelle-1535292\.php[^>]*>Mietpreisprüfstelle<\/a>/);
  for (const { says, page } of agent.NOT_FOR_LIST) assert.ok(words(html).includes(`${says} Brochure, page ${page}`), says);
  assert.equal(agent.NOT_FOR_LIST.length, 3);
});

test("a flat the table is not for shows only why, and no figure", LIMIT, () => {
  const state = at90(listing(1200, 60, "Baujahr: 2025"), { place: PLACE, ages: { value: null, source: "x", reason: "no answer" } }), said = words(panelOf(state));
  assert.match(said, /The table is not for this flat, so there is no result\. The table is not for flats that were ready to move into from 1 January 2025 on\./);
  assert.doesNotMatch(said, /What the 10 percent rule would allow|per m²|Official range/);
  assert.equal(agent.rentState(flatOf(state)), "not for this flat");
  assert.match(agent.rentSays(flatOf(state))[0], /^The table is not for this flat/);
});

test("without a size or a cold rent the panel says what is missing and offers the listing text", LIMIT, () => {
  let state = learned(found(addText(createState(), "Karl-Marx-Allee 90"), "added-1", [HOUSE]), "added-1", { place: PLACE, ages: AGES }, false);
  assert.match(panelOf(state), /The size and the cold rent of this flat are not known[^]*data-action="add-listing">Add the listing text/);
  assert.equal(agent.rentState(flatOf(state)), "needs the size and the cold rent");
  assert.deepEqual(agent.rentMissing(flatOf(state)).map((m) => [m.what, m.who[0]]), [["size", "the listing"], ["cold rent", "the listing"]]);
  state = at90("2 Zimmer\nKarl-Marx-Allee 90, 10243 Berlin\nWohnfläche: 60 m²");
  assert.match(panelOf(state), /data-field="rent"/);
  assert.doesNotMatch(panelOf(state), /data-field="size"/);
});

test("while the city is asked the check waits, and a city without an answer leaves a wider range with its reason", LIMIT, () => {
  const state = at90(listing(), {}), waiting = { ...flatOf(state), asking: true };
  assert.equal(agent.rentState(waiting), "looking it up");
  assert.match(rentTile(waiting), /class="tile wide wait"/);
  const none = { value: null, source: "x", reason: "no answer" }, flat = { ...flatOf(state), city: { place: none, ages: none } };
  const said = agent.rentSays(flat).join(" ");
  assert.match(said, /The year built is not known, and the city has no years for this block\./);
  assert.match(said, /The location class of this address is not known/);
  assert.match(agent.rentSays(flat)[0], /anywhere from 47 € a month below the bottom of the official range to 318 € above its top/);
  assert.deepEqual(agent.rentMissing(flat).map((m) => m.what), ["year built", "part of the city", "location class"]);
});

test("the listing's own year counts, one from another offer or a span does not", LIMIT, () => {
  assert.equal(agent.listedYear("Baujahr: 1912\nKaltmiete 700 €"), 1912);
  assert.equal(agent.listedYear("Baujahr 1955"), 1955);
  for (const text of ["Baujahr 1912 bis 1914", "Baujahr 1912/13", "Baujahr 1955\nBaujahr 1960", "Baujahr 1200", "Baujahr 3000", "", undefined]) assert.equal(agent.listedYear(text), undefined, String(text));
  const flat = flatOf(at90(listing(700, 60, "Baujahr: 1955")));
  assert.equal(agent.rentInput(flat).built, 1955);
  assert.equal(agent.rentState(flat), "145 € above");
  assert.equal(agent.rentInput(answered(flat, { built: 1970 })).built, 1970, "a person's answer goes before the listing");
});

test("the note on east and west stands where a row of 1973 to 1990 applies, the one on 1991 to 2001 where that row does", LIMIT, () => {
  const state = at90(), said = (built) => words(rentPanel({ ...state, panel: "rent" }, answered(flatOf(state), { built })));
  assert.match(said(1980), /Wendewohnungen\)\. West-Staaken counts as east\. East and west follow the districts as they were on 31 December 2000/);
  assert.doesNotMatch(said(1955), /Wendewohnungen/);
  assert.match(said(1995), /The rows for 1991 to 2001 are without flats/);
  assert.doesNotMatch(said(1995), /West-Staaken/);
});

test("the band of the range is drawn to scale, with the asked rent on it", LIMIT, () => {
  const html = panelOf(at90());
  assert.match(html, /aria-label="Official range 318&nbsp;€ to 755&nbsp;€, asked 700&nbsp;€"/);
  const left = (tag) => Number(new RegExp(`<${tag} style="left:([\\d.]+)%`).exec(html)[1]);
  assert.ok(left("i") < left("s") && left("s") < left("u") && left("u") < 100);
});

// ---- 2. the three questions of the owner ----
test("a reply is read as the year, as yes or no, or as one of the named exceptions; anything else is not taken", LIMIT, () => {
  const year = new Date().getFullYear();
  const read = (fact, text) => read_reply(text, { flat: "f", fact, date: "2026-12-25" }).settle?.value;
  for (const text of ["Baujahr 1955", "built in 1955", "1955", "Das Haus wurde 1955 gebaut.", "It was built in 1955", "Baujahr: 1955"]) assert.equal(read("built", text), 1955, text);
  for (const text of ["1849", String(year + 1), "Baujahr 1955 oder 1960", "vor 1955", "nicht 1955", "Rufen Sie mich an", "55"]) assert.equal(read("built", text), undefined, text);
  assert.deepEqual([read("built", "1850"), read("built", String(year))], [1850, year]);
  for (const text of ["1", "ja", "Yes", "möbliert", "Die Wohnung ist möbliert."]) assert.equal(read("furnished", text), "yes", text);
  for (const text of ["2", "nein", "unmöbliert", "nicht möbliert", "not furnished"]) assert.equal(read("furnished", text), "no", text);
  assert.equal(read("furnished", "teilweise möbliert"), undefined);
  assert.deepEqual(["1", "nein", "keine Ausnahme", "2", "3", "4", "5", "höhere Vormiete"].map((text) => read("exception", text)), ["none", "none", "none", "first_use", "full_modernisation", "previous_rent", "modernised", "previous_rent"]);
  assert.equal(read("exception", "vielleicht"), undefined);
  assert.equal(rentReply("baujahr 1955", "built"), 1955);
});

test("the message asks for one of a fixed set of answers and holds no address", LIMIT, () => {
  for (const fact of Object.keys(RENT_ASK)) {
    const { german, meaning } = write_message({ ref: "WS-103" }, fact);
    assert.match(german, /^Guten Tag, ich habe eine Frage zur Wohnung WS-103: .+\? Bitte antworten Sie so: .+\. Viele Grüße$/);
    assert.doesNotMatch(german + meaning, /https?:|www\./);
  }
  assert.match(write_message({}, "exception").german, /1 = nein, 2 = erste Nutzung nach dem 1\. Oktober 2014, 3 = .+, 4 = höhere Vormiete, 5 = /);
});

// BH-009
test("a company's site is asked for the year after the consent card, and only an answer of the contract is taken", LIMIT, async () => {
  const owners = json("../data/directory.json").map((line) => ({ ...line, agent: true })), flat = createState().flats[0];
  const go = (unit, fact = "built") => climb(flat, fact, { owners, listing: flat.text, consent: true, ask: async () => [{ ref: "WS-101", known: true, as_of: "2026-12-22", ...unit }] });
  assert.deepEqual((await climb(flat, "built", { owners, listing: flat.text })).consent, { domain: "lindenhof.example", sentence: "Flat WS-101: In which year was the house built?" });
  assert.equal((await go(checkUnits({ refs: ["WS-101"] }).units[0])).answer.value, 1895, "the demo landlord knows the year");
  for (const built of ["1895", 1700, 1895.5, null, { year: 1895 }]) assert.equal((await go({ built })).answer, null, JSON.stringify(built));
  assert.equal((await go({ furnished: "no" }, "furnished")).answer.value, "no");
  assert.equal((await go({ exception: "modernised" }, "exception")).answer.value, "modernised");
  assert.equal((await go({ exception: "constructor" }, "exception")).answer, null);
  assert.deepEqual([rentValue("built", 1955), rentValue("furnished", "maybe"), isRentFact("pets"), isRentFact("built"), isBuiltYear(1955.5)], [1955, null, false, true, false]);
});

test("the years of a block's houses in both ages of the page: the sample file and the city's answer are the same shape", LIMIT, () => {
  assert.deepEqual([AGES.value.houses, AGES.value.predominant.houses, AGES.value.built.length], [33, 16, 6]);
  assert.equal(agent.cityOf(createState().flats[0]).ages.value.houses, 50);
  assert.deepEqual(agent.cityOf({}), {});
});

// ---- 3. what an answer changed ----
test("an answer says in one line what it changed, Undo takes it back, and what the city sends is no answer", LIMIT, () => {
  const state = at90(), flat = flatOf(state);
  assert.equal(agent.rentChange(flat, answered(flat, { built: 1955 })), "The year built is now known: 1955. The range is now 354 to 555 € a month; the asked rent is 145 € above its top.");
  const known = answered(flat, { built: 1955 });
  assert.match(agent.rentChange(known, answered(flat, { built: 1960 })), /^The year built changed from 1955 to 1960\. The range stays 354 to 555 € a month;/);
  assert.match(agent.rentChange(known, answered(known, { furnished: "yes" })), /^The flat is furnished\. The range stays/);
  assert.match(agent.rentChange(known, answered(known, { exception: "none" })), /^No exception was named \(by message, not checked\)\./);
  assert.match(agent.rentChange(known, answered(known, { exception: "first_use" })), /^An exception was named\. The rule does not apply to a flat that was first used/);
  assert.match(agent.rentChange(known, { ...known, rent: 500 }), /^The cold rent changed from 700 to 500 €\..*the asked rent is inside it\.$/);
  assert.match(agent.rentChange(known, answered(flat, { built: 2025 })), /^The year built changed from 1955 to 2025\. The table is not for this flat/);
  assert.equal(agent.rentChange({ ...flat, city: {} }, flat), "", "the city's figures came");
  assert.equal(agent.rentChange(flat, flat), "");
  assert.equal(rentNews(flat), "");
  assert.match(rentNews({ rent_news: "a < b" }), /a &#60; b<\/p><button class="lnk" data-action="undo">Undo/);
  assert.match(rentBack(flat, "built"), /data-id="rent">Back to the rent check/);
  assert.equal(rentBack(flat, "pets"), "");
});

test("a named exception is said with its paragraph, and the 10 percent figures are then without it", LIMIT, () => {
  const state = at90(), flat = answered(flatOf(state), { built: 1955, exception: "full_modernisation", furnished: "yes" });
  const said = words(rentPanel({ ...state, panel: "rent" }, flat));
  assert.match(said, /This exception was named: The rule does not apply to the first letting after a comprehensive modernisation[^§]*§ 556f Satz 2 BGB/);
  assert.match(said, /What the 10 percent rule would allow, without that exception/);
  assert.match(said, /The rule applies to furnished flats too, and a surcharge/);
  assert.match(agent.rentSays(flat).join(" "), /Without that exception: The 10 percent rule would allow/);
  assert.match(agent.rentSays(answered(flatOf(state), { built: 2016 })).join(" "), /The year built points to an exception, so ask: /);
});

// BH-029
test("an answer card can hold the three answers too, and a value outside the contract is left out", LIMIT, () => {
  const state = open(createState(), "marzahn");
  const { state: next } = cardSaid(state, "marzahn", { known: true, answers: { built: 1985, furnished: "no", exception: "nonsense" }, as_of: "2026-12-24" }, "2026-12-25");
  assert.deepEqual([flatOf(next, "marzahn").got.built.value, flatOf(next, "marzahn").got.furnished.value, flatOf(next, "marzahn").got.exception], [1985, "no", undefined]);
  const site = siteSaid(state, "marzahn", "built", { answer: { value: 1986, source: "site", by: "A company", date: "2026-12-22", unit: true } });
  assert.match(cardSaid(site, "marzahn", { known: true, answers: { built: 1985 }, as_of: "2026-12-24" }, "2026-12-25").said, /The card says: 1985\. A company's site said “1986” on 22 Dec 2026, and that stands\./);
});

// ---- 8. BH-036 for added addresses ----
// BH-036
test("an honest cheap flat of an added address: a soft sign that it is still inside the official range, no red, no warning not to pay", LIMIT, () => {
  const state = at90(listing(325)), check = checkFlat(flatOf(state));
  assert.equal(check.level, "soft");
  assert.deepEqual(check.signs.map((s) => [s.check, s.kind, s.says, s.source, s.date]), [["rent_official", "soft", "The rent is low. It is still inside the official range. See the flat first.", "Berliner Mietspiegel 2026", "2025-09-01"]]);
  assert.match(check.signs[0].quote, /Kaltmiete: 325 €/);
  const html = words(fitView(openPanel(state, "offer")));
  assert.doesNotMatch(html, /Don't pay|rent is not compared/);
  assert.match(html, /The rent is compared with the official range of the Berliner Mietspiegel 2026/);
  assert.match(checkFlat(flatOf(at90(listing(300)))).signs[0].says, /It is under the official range\./);
});

// BH-036
test("a usual rent gets no sign and counts as compared; without the location class the page still says that it is not compared", LIMIT, () => {
  const check = checkFlat(flatOf(at90(listing(500))));
  assert.deepEqual([check.level, check.compared], ["none", ["rent"]]);
  const state = at90(listing(325), {});
  assert.equal(agent.officialRent(flatOf(state)), undefined);
  assert.deepEqual(checkFlat(flatOf(state)).signs, []);
  assert.match(fitView(openPanel(state, "offer")), /The rent is not compared/);
  assert.equal(agent.officialRent(createState().flats[0]), undefined, "a sample keeps its own two figures");
});

// ---- 9. the header of the table ----
test("the table's header holds its footnotes, the deduction and the source of the date in force, and the page's module is the same table", LIMIT, () => {
  const table = json("../data/baked/mietspiegel2026.json");
  assert.deepEqual(MIETSPIEGEL, table);
  const { rows, read, ...header } = table, { rows: _, read: __, ...made } = bake(rows, rows, read);
  assert.deepEqual(header, made);
  assert.deepEqual(table.footnotes.map((f) => [f.mark, f.built_from, f.part]), [["*", 1973, "Ost"], ["**", 1991, null]]);
  assert.deepEqual([table.deduction.eur_m2, table.deduction.page, table.deduction.qualified], [0.33, 19, false]);
  assert.match(table.in_force_source, /^https:\/\/www\.berlin\.de\/sen\/stadt\/presse\/.+1674998\.php$/);
});

// ---- the running page ----
// The company is asked for real: js/ui/partners.js, the line of the directory and js/peer.js. Only the kit's bridge client is a stand-in.
const BRIDGE = `data:text/javascript,
export const sameOriginAsset = (base, path) => new URL(path, base + "/").href;
export class ActionBridgeClient {
  constructor(url, brand) { return globalThis.__kit(url, brand); }
}`;
const LANDLORD = new URL(addressOf(DIRECTORY.find((line) => line.kind === "landlord"))).origin; // the line's address on this machine: there is no location here
let visits = 0;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.endsWith("runtime/action-transport.js")) return { url: BRIDGE, shortCircuit: true };
    if (specifier.endsWith("runtime/index.js")) return { url: "data:text/javascript,export const boot = (...args) => globalThis.__boot(...args);", shortCircuit: true };
    const found = next(specifier, context);
    return specifier.endsWith("/assistant.js") && context.parentURL?.includes("?planc") ? { ...found, url: `${found.url}?planc=${visits}` } : found;
  },
});
const soon = async () => { for (let i = 0; i < 40; i++) await new Promise((done) => setImmediate(done)); };

class El {
  constructor(id = "") {
    Object.assign(this, { id, children: [], parent: null, dataset: {}, style: { setProperty() {} }, innerHTML: "", textContent: "", value: "", className: "", hidden: false, open: false });
    this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
  }
  append(...nodes) { for (const node of nodes) { node.parent = this; this.children.push(node); } }
  appendChild(node) { this.append(node); }
  replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
  contains(node) { return node === this || Boolean(node?.parent && this.contains(node.parent)); }
  closest(selector) { return selector === `#${this.id}` ? this : this.parent?.closest(selector) ?? null; }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  get firstElementChild() { return this.children[0] ?? null; }
  addEventListener() {}
  setAttribute() {}
  remove() {}
  focus() {}
  scrollIntoView() {}
}
const feature = (coordinates) => ({ geometry: { type: "Point", coordinates }, properties: { adressid: "k90", str_name: "Karl-Marx-Allee", hnr: 90, plz: "10243", ort_name: "Friedrichshain", plr_nr: "02400624" } });
const events = (inner) => `event: message\ndata: ${JSON.stringify({ jsonrpc: "2.0", id: 1, result: { content: [{ type: "text", text: JSON.stringify(inner) }] } })}\n\n`;
const DISTRICTS = [...invented.districts, { ortsteil_id: "9903", ortsteil_name: "Friedrichshain" }];
const marketOf = (id) => ({ ...invented.market, data: invented.market.data.map((row) => ({ ...row, ortsteil_id: id })) });

/** Open the page. `near` answers GUTHMANN instead of the stand-in; `unit` is what the company says; `status` is the relay's. */
async function visit(t, { near, unit = { built: 1895 }, status = 0 } = {}) {
  visits++;
  const made = {}, listeners = {}, asked = [], partner = [], fetched = [], sent = [], copied = [];
  const get = (id) => (made[id] ??= new El(id));
  get("ai-said").append(get("ai-answer"));
  const engine = { history: [], byokKey: "", publisherFundedLLM: true, trace: new EventTarget(), actions: { catalog: () => [] }, onActionConfirm: async () => false, onConsent: async () => "decline" };
  get("ns-send").click = () => {
    sent.push(get("ns-input").value);
    if (status) engine.trace.dispatchEvent(new CustomEvent("event", { detail: { kind: "model_call", phase: "end", httpStatus: status, error: "Used up." } }));
  };
  const document = {
    URL: "https://flatwing.example/index.html", baseURI: "https://flatwing.example/", body: new El(), head: new El(), activeElement: null, getElementById: get,
    querySelector: (selector) => (/^#[\w-]+$/.test(selector) ? get(selector.slice(1)) : selector.startsWith("#ns-msgs") ? null : new El()),
    querySelectorAll: () => [], createElement: () => new El(), addEventListener: (type, listener) => (listeners[type] ??= []).push(listener),
  };
  const store = (map) => ({ getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) });
  const fetch = async (url, options) => {
    const address = decodeURIComponent(String(url));
    if (address.startsWith("https://mcp.guthmann.estate/")) {
      const body = JSON.parse(options.body);
      asked.push(body);
      const reply = near ? await near(body) : events(body.params.name === "berlin_districts" ? { success: true, data: DISTRICTS } : marketOf(body.params.arguments.ortsteil_id));
      return typeof reply === "string" ? new Response(reply, { headers: { "Content-Type": "text/event-stream" } }) : reply;
    }
    if (address === `${LANDLORD}/agent-manifest.json`) return Response.json(MANIFEST);
    fetched.push(address);
    const body = address.endsWith("directory.json") ? json("../data/directory.json") : address.includes("wohnlagenadr2026") ? places["Karl-Marx-Allee 90, 10243 Friedrichshain"]
      : address.includes("ua_gebaeudealter") ? blocks["Karl-Marx-Allee 90"] : address.includes("adressen_berlin:") ? { features: [feature([394150, 5819680])] } : { features: [] };
    return { ok: true, status: 200, json: async () => body };
  };
  const kit = (url, brand) => ({
    async connect() {}, dispose() {},
    async request(what, call) {
      if (what === "catalog") return CATALOG;
      partner.push({ site: new URL(url).origin, brand, read: call.name, refs: call.args.refs, sent: Object.keys(call.args) });
      return { units: call.args.refs.map((ref) => ({ ref, known: true, as_of: "2026-12-22", ...unit })) };
    },
  });
  const globals = { __kit: kit, document, fetch, __boot: async () => ({ engine }), sessionStorage: store(new Map()), localStorage: store(new Map()), navigator: { clipboard: { writeText: async (text) => void copied.push(text), readText: async () => "" } } };
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  directory.lines = null;
  t.after(() => (directory.lines = null));
  await import(`../js/ui/dom.js?planc=${visits}`);
  const link = await import("../agents/page_link.js"), mount = (await import(`../js/ui/assistant.js?planc=${visits}`)).AssistantMount;
  await soon();
  const fire = async (type, target) => { for (const listener of listeners[type] ?? []) listener({ type, target, key: "Enter", preventDefault() {} }); await soon(); };
  const actions = new Map();
  (await import("../agents/site-actions.js")).registerActions({ register: (a) => actions.set(a.name, a) });
  const page = {
    asked, partner, fetched, sent, copied, get, fire, engine, actions, link, mount, state: () => link.page.get(), html: () => get("pages").innerHTML, said: () => words(get("pages").innerHTML), told: () => get("isle").textContent,
    async submit(text, form = "ask-bar") {
      get({ "ask-bar": "q", "add-more": "add-text" }[form]).value = text;
      if (form === "ask-bar") await fire("input", get("q"));
      await fire("submit", get(form));
    },
    press: (action, id) => fire("click", { closest: () => Object.assign(new El(), { dataset: { action, id } }) }),
    async add(text = listing()) {
      await page.press("open", "marzahn");
      await page.press("add-flat");
      await page.submit(text, "add-more");
      await page.press("panel", "rent");
    },
  };
  return page;
}

// BH-009, BH-018
test("the whole loop: a missing year, the button, the consent card, the company's answer, the new result, the sentence, Undo", LIMIT, async (t) => {
  const page = await visit(t);
  await page.press("open", "kreuzberg");
  await page.press("panel", "rent");
  assert.match(page.said(), /241 to 504 € a month above the top of the official range/);
  assert.match(page.html(), /data-action="ask" data-id="built">Ask the owner for the year built/);
  await page.press("ask", "built");
  assert.match(page.said(), /Ask Lindenhof Homes\? Flat WS-101: In which year was the house built\?/);
  assert.deepEqual(page.partner, [], "nothing leaves before Send it");
  await page.press("send");
  assert.deepEqual(page.partner.map((r) => r.refs), [["WS-101"]]);
  assert.deepEqual([page.partner[0].site, page.partner[0].read, page.partner[0].sent], [LANDLORD, "check_unit", ["refs"]], "the site of the directory's line, through js/peer.js");
  const LINE = "The year built is now known: 1895. The range is now 449 to 839 € a month; the asked rent is 241 € above its top.";
  assert.ok(page.said().includes(`1895 Another site: from the company's own site, Lindenhof Homes (demo company), 22 Dec 2026 ${LINE} Undo`), page.said());
  await page.press("panel", "rent");
  assert.ok(page.said().includes(LINE));
  assert.match(page.said(), /Low 449 € [^M]*row 9, page 15 Middle 609 €/);
  await page.press("undo");
  assert.ok(!page.said().includes(LINE));
  assert.match(page.said(), /241 to 504 € a month above/);
  assert.deepEqual(page.asked, []);
});

// BH-011, BH-018
test("the same loop through the German message and a pasted reply, on an added address", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add();
  assert.match(page.said(), /up to 302 € a month above its top/);
  assert.ok(page.fetched.some((u) => u.includes("wohnlagenadr2026")) && page.fetched.some((u) => u.includes("ua_gebaeudealter")));
  await page.press("ask", "built");
  assert.match(page.said(), /In welchem Jahr wurde das Haus gebaut\? Bitte antworten Sie so: nur die Jahreszahl/);
  await page.press("copy");
  assert.match(page.copied[0], /nur die Jahreszahl/);
  page.get("reply").value = "Baujahr 1955";
  await page.press("read");
  await page.press("heard", "yes");
  const LINE = "The year built is now known: 1955. The range is now 354 to 555 € a month; the asked rent is 145 € above its top.";
  assert.ok(page.said().includes(LINE), page.said());
  await page.press("panel", "rent");
  assert.ok(page.said().includes(`${LINE} Undo`));
  await page.press("undo");
  assert.match(page.said(), /up to 302 € a month above its top/);
});

test("the visitor's own word counts as his own, a wrong year is not taken, and the owner's answer stays", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add();
  for (const wrong of ["", "1849", "abcd", "9999"]) {
    page.get("rent-year").value = wrong;
    await page.press("rent-year");
    assert.match(page.told(), /That is not a year from 1850 to this year, so nothing changed\./, wrong);
    assert.equal(flatOf(page.state()).got?.built, undefined);
  }
  page.get("rent-year").id = "rent-year";
  page.get("rent-year").value = "1955";
  await page.fire("keydown", page.get("rent-year"));
  assert.match(page.said(), /Year built: 1955 You: you said so, /);
  assert.match(page.said(), /The year built is now known: 1955\./);
  await page.press("undo");
  await page.press("ask", "built");
  page.get("reply").value = "1960";
  await page.press("read");
  await page.press("heard", "yes");
  assert.deepEqual(page.link.page.rent.note("added-1", "built", "1970"), { ok: false, reason: "The owner has answered this already, so that answer stays." });
  assert.equal(flatOf(page.state()).got.built.value, 1960);
  assert.equal(page.link.page.rent.note("added-1", "built", "Baujahr 1961", "owner").ok, true, "a newer reply of the owner corrects the first");
  assert.equal(page.link.page.rent.note("added-1", "exception", "first_use").value, "first_use");
  assert.equal(page.link.page.rent.note("nobody", "built", "1955").ok, false);
});

// ---- 4. GUTHMANN ----
const NEAR = { existing: { eur_m2: 20, offers: 987 }, new_building: { eur_m2: 27, offers: 130 }, year: 2026, year_complete: false, data_as_of: "2026-11-30", source: "GUTHMANN®", link: "https://guthmann.estate/" };
test("asking rents in words: the district, the offers, the flat's size, the open year, the source and its day", LIMIT, () => {
  assert.deepEqual(agent.nearSays(NEAR, "Kreuzberg", 72), [
    "Asking rents in Kreuzberg in 2026: about 20 € per m² for existing flats (987 offers), 27 € for new buildings (130 offers).",
    "For 72 m² that is about 1,440 € a month for existing flats, 1,944 € a month for new buildings.",
    "What is asked on the market, not what the law allows.", "The year 2026 is not complete yet.", "Source: GUTHMANN®, data of 30 November 2026.",
  ]);
  assert.deepEqual(agent.nearSays({ reason: "GUTHMANN could not be reached." }, "Kreuzberg", 72), ["GUTHMANN did not answer. The check above does not need it."]);
  assert.doesNotMatch(agent.nearSays({ ...NEAR, new_building: null, year_complete: true }, "Kreuzberg").join(" "), /new buildings|complete|null/);
  assert.deepEqual([agent.districtOf(createState().flats[1]), agent.districtOf(flatOf(at90())), agent.districtOf({})], ["Karlshorst", "Friedrichshain", undefined]);
  assert.deepEqual(onRents({ rents: { a: { card: true } } }, "a", { said: "x" }).rents, { a: { card: true, said: "x" } });
});

// BH-014, BH-031
test("GUTHMANN is asked after one consent card, once for a flat, with the district's id and nothing else", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add();
  assert.match(page.said(), /Compare with asking rents nearby \(GUTHMANN®, a public source\)/);
  await page.press("rent-near");
  assert.match(page.said(), /Ask GUTHMANN, a public source\? Sent: only the district of this flat \(Friedrichshain\)\. Not the address, not the rent\..*Source of what comes back: GUTHMANN®\./);
  assert.equal(page.html().match(/class="big a"/g).length, 1, "one main action at a time");
  await page.press("rent-near-decline");
  assert.match(page.said(), /Nothing was sent\./);
  assert.deepEqual(page.asked, []);
  await page.press("rent-near");
  await page.press("rent-near-send");
  assert.deepEqual(page.asked.map((b) => [b.params.name, b.params.arguments]), [["berlin_districts", {}], ["market_berlin_apartments", { rbs: "ortsteil", ortsteil_id: "9903", recent: 3, fields: "mietangebotspreis_m2,anzahl_mietangebote" }]]);
  assert.doesNotMatch(JSON.stringify(page.asked), /Karl-Marx|700|10243/);
  assert.match(page.said(), /Asking rents in Friedrichshain in 2026: about 11 € per m² for existing flats \(701 offers\), 33 € for new buildings \(41 offers\)\. For 60 m² that is about 660 € a month/);
  assert.match(page.html(), /href="https:&#47;&#47;guthmann\.estate|href="https:\/\/guthmann\.estate\//);
  assert.doesNotMatch(page.html(), /data-action="rent-near"/, "no second request for this flat");
  await page.press("rent-near-send");
  assert.equal(page.asked.length, 2);
  await page.press("open", "kreuzberg");
  await page.press("panel", "rent");
  await page.press("rent-near");
  await page.press("rent-near-send");
  assert.deepEqual(page.asked.slice(2).map((b) => b.params.arguments.ortsteil_id), ["9902"], "the list of districts is asked once a visit");
});

// BH-013
test("GUTHMANN down, slow or refusing: the page says so once, and the check above stays", LIMIT, async (t) => {
  const never = () => new Promise(() => {});
  const DOWN = /GUTHMANN did not answer\. The check above does not need it\./;
  for (const [near, sentence] of [[() => new Response("", { status: 429 }), /GUTHMANN has had too many requests from this connection\. Try again in a minute\. The check above does not need it\./], [() => new Response("", { status: 500 }), DOWN], [() => "nonsense", /GUTHMANN sent an answer that could not be read\. The check above does not need it\./], [() => { throw new TypeError("no network"); }, DOWN], [never, DOWN]]) {
    const slow = near === never;
    if (slow) t.mock.timers.enable({ apis: ["setTimeout"] });
    const page = await visit(t, { near });
    await page.add();
    await page.press("rent-near");
    await page.press("rent-near-send");
    if (slow) {
      assert.match(page.said(), /Asking GUTHMANN, a public source, for asking rents in Friedrichshain, after your yes/);
      t.mock.timers.tick(8_000);
      await soon();
    }
    assert.match(page.said(), sentence);
    assert.match(page.said(), /up to 302 € a month above its top/);
    assert.equal(page.asked.length, 1);
  }
});

// BH-019
test("used up: the tile, the panel, the owner's question, GUTHMANN and a typed question about the rent still work", LIMIT, async (t) => {
  const page = await visit(t, { status: 429 });
  await page.submit("Would any of my flats suit a musician?");
  assert.deepEqual(page.sent, ["Would any of my flats suit a musician?"]);
  await page.submit("Is the rent of Kreuzberg fair?");
  assert.match(page.said(), /Is the rent in the official range\?.*241 to 504 €/);
  await page.press("ask", "built");
  await page.press("send");
  await page.press("panel", "rent");
  assert.match(page.said(), /The year built is now known: 1895\./);
  await page.press("rent-near");
  await page.press("rent-near-send");
  assert.match(page.said(), /Asking rents in Kreuzberg in 2026/);
  assert.ok(!page.said().includes(USED_UP));
  assert.equal(page.sent.length, 1, "no second request to the relay");
});

test("a typed question about the rent is answered by the page, one that needs understanding goes to the assistant", LIMIT, async (t) => {
  const state = open(createState(), "marzahn");
  for (const line of ["check the rent", "Check the rent of Kreuzberg", "Is the rent of Kreuzberg fair?", "is the rent ok?", "rent check", "Is Kreuzberg's rent too high?", "Is the rent in the official range?"]) assert.equal(routeOf(state, line), "page", line);
  for (const line of ["The owner says it was modernised in 2023, does that change the rent check?", "Is the rent of Spandau fair?"]) assert.equal(routeOf(state, line), "assistant", line);
  const page = await visit(t);
  await page.submit("check the rent");
  assert.match(page.get("ai-answer").children[0].innerHTML, /Which flat\? Open it and ask again/);
  assert.deepEqual(page.sent, []);
});

// ---- 5. the agent ----
const run = async (page, name, args) => JSON.parse(JSON.stringify(await page.actions.get(name).execute(args)));
test("rent_check gives the result as data and as sentences of code, with what is missing, who knows it, exceptions and sources", LIMIT, async (t) => {
  const page = await visit(t), out = await run(page, "rent_check", { flat: "kreuzberg" });
  assert.deepEqual(out.say, agent.rentSays(flatOf(page.state(), "kreuzberg")));
  assert.deepEqual(out.result.range, { low: 415, middle: [477, 609], high: 839 });
  assert.deepEqual([out.result.stands, out.result.above_top, out.result.ten_percent_rule.high, out.result.settled], ["above", { from: 241, to: 504 }, 923, false]);
  assert.deepEqual(out.missing, [{ what: "year built", who: ["the listing", "the owner", "the visitor"], why: "The year decides the row of the table, and the city knows it only for the whole block." }]);
  assert.equal(out.exceptions.length, 9);
  assert.match(out.sources[0], /Berliner Mietspiegel 2026, data of 1 September 2025/);
  assert.ok(JSON.stringify(out).length < 5000, "small enough for the free model");
  for (const name of ["rent_check", "rent_ask", "rent_asking_rents", "rent_note"]) assert.equal((await run(page, name, { flat: "nobody", what: "built", value: "1955" })).ok, false, name);
  assert.equal((await run(page, "rent_ask", { flat: "kreuzberg", what: "pets" })).ok, false);
  assert.equal((await run(page, "rent_note", { flat: "kreuzberg", what: "pets", value: "x" })).ok, false);
});

// BH-014
test("without the visitor's press the agent's questions only open the page's own card", LIMIT, async (t) => {
  const page = await visit(t);
  const asked = await run(page, "rent_ask", { flat: "kreuzberg", what: "built" });
  assert.match(asked.sent, /^Nothing was sent to anybody\./);
  assert.match(asked.message.german, /In welchem Jahr wurde das Haus gebaut\?/);
  assert.match(page.said(), /Ask Lindenhof Homes\?/);
  const near = await run(page, "rent_asking_rents", { flat: "kreuzberg" });
  assert.equal(near.sent, "Nothing was sent. The page shows the consent card.");
  assert.match(page.said(), /Ask GUTHMANN, a public source\?/);
  assert.deepEqual([page.partner, page.asked], [[], []]);
});

// BH-014
test("after the press on the assistant's card the answer comes back with the new check, for the company and for GUTHMANN", LIMIT, async (t) => {
  const page = await visit(t), opened = [];
  page.mount.openDialog = (content, resolve) => (opened.push(content), resolve(true));
  const agree = (action, args) => page.mount.review([{ action, origin: "https://flatwing.example", effect: "irreversible", arguments: args }]);
  const built = { flat: "kreuzberg", what: "built" };
  assert.equal(await agree("rent_ask", built), true);
  const out = await run(page, "rent_ask", built);
  assert.match(opened[0].title, /^Ask Lindenhof Homes\?$/);
  assert.deepEqual([out.answer.value, out.answer.company, page.partner.length], [1895, "Lindenhof Homes", 1]);
  assert.match(out.say[0], /^The year built is now known: 1895\./);
  const flat = { flat: "kreuzberg" };
  assert.equal(await agree("rent_asking_rents", flat), true);
  assert.deepEqual([opened[1].title, opened[1].details], ["Ask GUTHMANN, a public source?", { "Sent, and nothing else": "the district Kreuzberg" }]);
  assert.match((await run(page, "rent_asking_rents", flat)).say[0], /^Asking rents in Kreuzberg in 2026/);
  assert.equal(page.asked.length, 2);
  await agree("rent_note", { flat: "kreuzberg", what: "furnished", value: "möbliert" });
  assert.deepEqual(opened[2].details, { Question: "Furnished?", Flat: "Kreuzberg", "You said": "möbliert" });
  assert.match((await run(page, "rent_note", { flat: "kreuzberg", what: "furnished", value: "möbliert" })).say[0], /^The flat is furnished\./);
  assert.match((await run(page, "rent_note", { flat: "kreuzberg", what: "built", value: "soon" })).reason, /not a year/);
  const state = createState();
  assert.equal(nearCard(state, "kreuzberg")[0].sentence, "Kreuzberg");
  assert.match(rentDetails("rent_ask", { flat: "x", what: "built" }, state).refusal, /no such flat/);
  assert.match(rentDetails("rent_note", { flat: "kreuzberg", what: "pets" }, state).refusal, /built, furnished or exception/);
});

test("the guard drops every sentence with a figure that code did not write, and the code's own sentences stand instead", LIMIT, () => {
  const says = agent.rentSays(answered(createState().flats[0], { built: 1895 })), instead = says.slice(0, 2).join(" ");
  assert.match(says.join(" "), /449 to 839 €/);
  const guard = (text) => agent.guardFigures(text, says);
  assert.equal(guard("The rent should be about 650 €. Ask the owner."), `${instead} Ask the owner.`, "an invented figure");
  assert.equal(guard("It is about 240 € above."), instead, "a rounded one");
  assert.equal(guard("Together that is 712 €, so ask. The top is 839 €."), `${instead} The top is 839 €.`, "a sum");
  assert.equal(guard("It is six hundred and fifty euros."), instead, "in words");
  assert.equal(guard("It is ６５０ € now."), instead, "in other digits");
  assert.equal(guard("It is approx. 650 € here."), instead);
  assert.equal(guard("- The rent is 241 € above the top.\n- It is 999 € more.\n- And 998 €.\n\nAsk."), `- The rent is 241 € above the top.\n- ${instead}\n\nAsk.`);
  const fine = "The rent is 241 € a month above the top. **839 €** is the top.\n\n1. Ask the owner.";
  assert.equal(guard(fine), fine);
});

test("the guard holds the kit's engine: the answer that is shown and the one that is sent again next time", LIMIT, async () => {
  const engine = { history: [], async runTurn(text) { this.history.push({ role: "user", content: text }, { role: "assistant", content: "It is about 650 €." }); return { text: "It is about 650 €.", turnId: 7 }; } };
  let says = ["The top is 839 €."];
  agent.guardTurns(engine, () => says);
  assert.deepEqual(await engine.runTurn("How much?"), { text: "The top is 839 €.", turnId: 7 });
  assert.equal(engine.history.at(-1).content, "The top is 839 €.");
  says = undefined;
  assert.equal((await engine.runTurn("And now?")).text, "It is about 650 €.", "a turn without the rent check is left alone");
  assert.doesNotThrow(() => agent.guardTurns({}, () => says));
});

test("a model that invents a figure: the visitor reads the code's sentence and the code's own result card", LIMIT, async (t) => {
  const page = await visit(t);
  await page.press("open", "kreuzberg");
  let turn;
  page.engine.runTurn = async () => {
    await run(page, "rent_check", { flat: "kreuzberg" });
    return { text: "A modernisation can matter. The fair rent is about 650 €.", turnId: 1 };
  };
  page.get("ns-send").click = () => (turn = page.engine.runTurn("x"));
  await page.submit("The owner says it was modernised in 2023, does that change the rent check?");
  const { text } = await turn;
  assert.doesNotMatch(text, /650/);
  assert.match(text, /^A modernisation can matter\. The asked rent is 241 to 504 € a month above the top/);
  const { answers } = page.mount, one = answers.running;
  one.host.append(new El());
  answers.finish(one);
  const card = one.host.children.at(-1);
  assert.equal(card.className, "ai-rent");
  assert.match(words(card.innerHTML), /^Rent check of Kreuzberg, worked out by this page The asked rent is 241 to 504 €.*A reason to ask, never legal advice or a verdict\.$/);
});

test("the card says it too where there is no result, and with GUTHMANN's answer where there is one", LIMIT, () => {
  const flat = flatOf(at90(listing(1200, 60, "Baujahr: 2025"), { place: PLACE, ages: { value: null, source: "x", reason: "no answer" } }));
  assert.match(words(rentCard(flat)), /The table is not for this flat/);
  assert.match(words(rentCard(createState().flats[0], { rents: NEAR })), /Asking rents in Kreuzberg in 2026: about 20 €/);
});

// ---- 6. the MCP server ----
test("GUTHMANN's MCP server stands in an agent of its own, and the free model never gets its tools", LIMIT, async () => {
  const network = json("../flatwing.network.json"), of = (name) => network.tools.find((a) => a.name === name);
  const servers = network.tools.filter((a) => a.tools?.some((tool) => tool.url));
  assert.deepEqual(servers.map((a) => [a.name, a.tools]), [["market_rents", [{ url: "https://mcp.guthmann.estate/mcp", tools: ["market_berlin_apartments", "berlin_districts"] }]]]);
  assert.ok(of("flatwing_guide").tools.includes("rent_checker") && of("rent_checker").tools.includes("market_rents"));
  assert.ok(!of("flatwing_guide").tools.some((tool) => /rent_(?:check$|ask|note)/.test(tool)), "the guide has one line for it");
  assert.doesNotMatch(JSON.stringify(network), /GUTHMANN[^"]*partner/i);
  const before = [AssistantMount.keyed, AssistantMount.defaultConsent];
  let shown = 0;
  try {
    AssistantMount.defaultConsent = async () => (shown++, "allow");
    AssistantMount.keyed = false;
    assert.equal(await AssistantMount.consent({ kind: "mcp", phase: "discover", peerOrigin: "mcp.guthmann.estate" }), "decline");
    assert.equal(shown, 0);
  } finally {
    [AssistantMount.keyed, AssistantMount.defaultConsent] = before;
  }
  const { total, refused } = await withServer({ total: 3149 });
  assert.ok(total > 62_000 && total < 63_000, String(total));
  assert.match(refused, /too long/i);
});

test("the agent's calls on the kit's own runtime: the check, the company's year after the press, and small requests", needsKit, async () => {
  const kit = await loadKit();
  const model = new kit.ScriptedModel([
    { tool: "rent_checker", arguments: { request: "kreuzberg" } }, { tool: "website_rent_check", arguments: { flat: "kreuzberg" } },
    { tool: "website_rent_ask", arguments: { flat: "kreuzberg", what: "built" } }, { text: "Done." }, { text: "Done." },
  ]);
  const out = await playCase({ id: "rent", kind: "other", turns: ["Find out what is missing for the rent of Kreuzberg"], start: { samples: ["kreuzberg"] }, checks: [], confirm: "send", partner: ({ refs }) => refs.map((ref) => ({ ref, known: true, built: 1895, as_of: "2026-12-22" })) }, model, { kit, maxMs: 15_000 });
  assert.equal(out.status, "done", out.error);
  assert.deepEqual(out.calls.map((c) => c.name), ["rent_check", "rent_ask"]);
  assert.equal(out.asked[0].sentence, "Flat WS-101: In which year was the house built?");
  assert.match(out.calls[1].result.say[0], /^The year built is now known: 1895\./);
  assert.ok(Math.max(...out.modelCalls.map((c) => c.total)) < 16_000);
});

// ---- 7. the read for other sites ----
/** Another site asks through the bridge: only what registerShared gives it, as JSON, and cut as our own client cuts a reply. */
async function fromAnotherSite(t, args, { matches = [feature([394150, 5819680])], down } = {}) {
  const asked = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    const address = decodeURIComponent(String(url));
    asked.push(address);
    if (down) throw new Error("down");
    const body = address.includes("wohnlagenadr2026") ? places["Karl-Marx-Allee 90, 10243 Friedrichshain"] : address.includes("ua_gebaeudealter") ? blocks["Karl-Marx-Allee 90"] : { features: address.includes("adressen_berlin:") ? matches : [] };
    return { ok: true, status: 200, json: async () => body };
  });
  const shared = new Map();
  registerShared({ register: (a) => shared.set(a.name, a) });
  const read = shared.get("rent_check");
  assert.deepEqual([read.effect, read.availability, read.callerOrigins], ["read", "bridge", ["*"]]);
  const out = JSON.parse(JSON.stringify(await read.execute(args)));
  t.mock.restoreAll();
  return { out, asked };
}
const QUESTION = { address: "Karl-Marx-Allee 90, 10243 Berlin", area: 60, cold_rent: 700 };

// BH-020
test("another site gets the rent check of an address as data with sources, what is missing and the last line", LIMIT, async (t) => {
  const { out, asked } = await fromAnotherSite(t, QUESTION);
  assert.equal(out.address, "Karl-Marx-Allee 90, 10243 Friedrichshain");
  assert.deepEqual([out.result.range.low, out.result.range.high.eur_month, out.result.over_high], [{ eur_month: 318, eur_m2: 5.3, rows: [105], pages: [17] }, 755, { from: 0, to: 302 }]);
  assert.deepEqual([out.location, out.missing.map((m) => m.what), out.last], [{ wohnlage: "mittel", part: "Ost" }, ["year built"], "A reason to ask, never legal advice or a verdict."]);
  assert.deepEqual([out.sources.table.date, out.sources.location.date, out.sources.block_ages.date], ["2025-09-01", "2026", "2015-12-31"]);
  assert.deepEqual(clean(out), out, "a caller that cuts replies as we do loses nothing");
  assert.ok(asked.every((url) => url.startsWith("https://gdi.berlin.de/")), "only the city is asked");
  const known = (await fromAnotherSite(t, { ...QUESTION, built: 1955 })).out;
  assert.deepEqual([known.result.settled, known.result.over_high, known.missing], [true, { from: 145, to: 145 }, []]);
  const late = (await fromAnotherSite(t, { ...QUESTION, built: 2025 })).out;
  assert.equal(late.result, null);
  assert.match(late.reason, /from 1 January 2025 on/);
});

// BH-020
test("the bridge refuses what address_facts refuses, and figures that are none", LIMIT, async (t) => {
  for (const bad of [{ area: 0 }, { area: "60" }, { cold_rent: -1 }, { cold_rent: undefined }, { built: 1700 }, { built: "1955" }]) {
    const { out, asked } = await fromAnotherSite(t, { ...QUESTION, ...bad });
    assert.deepEqual([out.ok, asked.length], [false, 0], JSON.stringify(bad));
  }
  const reason = async (args, more) => (await fromAnotherSite(t, { ...QUESTION, ...args }, more)).out.reason;
  assert.match(await reason({ address: "" }), /Give a Berlin street/);
  assert.match(await reason({}, { matches: [] }), /no such address/);
  assert.match(await reason({}, { down: true }), /could not be read/);
  const twin = feature([1, 1]);
  assert.match(await reason({}, { matches: [feature([394150, 5819680]), { ...twin, properties: { ...twin.properties, adressid: "b", plz: "12623" } }] }), /more than once/);
  assert.equal(RENT_FACTS.inputSchema.additionalProperties, false);
});
