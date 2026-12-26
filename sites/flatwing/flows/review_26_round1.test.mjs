// Review of pull request 26, round 1: the findings, each held by a test.
import assert from "node:assert/strict";
import { test } from "node:test";
import { askAll } from "../js/ask_all.js";
import { climb } from "../js/ladder.js";
import { addText, createState, found, learned, openQuestions, siteSaid } from "../js/ui/store.js";
import { allView } from "../js/ui/views/all.js";
import { LIMIT } from "./remembered_page.mjs";

const OWNERS = [{ name: "Lindenhof Homes", domain: "lindenhof.example", agent: true }];
const HOUSE = { id: "k90", label: "Karl-Marx-Allee 90, 10243 Friedrichshain", district: "Friedrichshain", at: [393000, 5820000], lonLat: [13.44, 52.517] };
const OTHER = { id: "o25", label: "Oranienstraße 25, 10999 Kreuzberg", district: "Kreuzberg", at: [392000, 5818000], lonLat: [13.42, 52.5] };
const noiseOf = (street, yard) => ({ value: { walls: [], street: { db: street, calculated: true }, yard: yard === null ? {} : { db: yard, calculated: true } }, source: "City of Berlin noise map", date: "2022" });
const COSTS = "Kaltmiete: 890 €\nWohnfläche: 58 m²";

/** A flat of a partner whose listing names the bedroom's side, with the city's two walls. */
function partnerFlat(said, noise = noiseOf(62, 44), state = createState()) {
  const listing = `Anbieter: Lindenhof Homes\nWohnung WS-101\nAdresse: Karl-Marx-Allee 90, 10243 Berlin\n${COSTS}\n${said}`;
  const added = addText(state, listing), id = added.flats.at(-1).id;
  return learned(found(added, id, [HOUSE]), id, { noise }, false);
}
const own = (state) => state.flats.find((f) => f.ref === "WS-101");
const unit = (bedroom) => async () => [{ ref: "WS-101", known: true, bedroom, as_of: "2026-12-26" }];
const context = (flat, more) => ({ owners: OWNERS, listings: { [flat.id]: flat.text }, limits: {}, demands: {}, ...more });

// ---- 1. the listing's word answers nobody's question ----
// BH-009
test("a side read from the listing still offers the consent card, and the partner's answer replaces it", LIMIT, async () => {
  for (const [said, listed, theirs, night] of [["Schlafzimmer zum Hof", "yard", "street", 62], ["Schlafzimmer zur Straße", "street", "yard", 44], ["Schlafzimmer zum Hof", "yard", "yard", 44]]) {
    const state = partnerFlat(said), flat = own(state);
    assert.deepEqual([flat.got.side.value, flat.got.side.source], [listed, "listing"]);
    const offered = await climb(flat, "side", { owners: OWNERS, listing: flat.text });
    assert.equal(offered.answer, null);
    assert.equal(offered.consent?.domain, "lindenhof.example");
    const result = await climb(flat, "side", { owners: OWNERS, listing: flat.text, consent: true, ask: unit(theirs) });
    const after = own(siteSaid(state, flat.id, "side", result));
    assert.deepEqual([after.got.side.value, after.got.side.source, after.facts.night_db.value], [theirs, "site", night], said);
    assert.equal((await climb(after, "side", { owners: OWNERS, listing: after.text })).answer.source, "site");
  }
});

test("the listing's figure does not stay where the partner names a wall without a figure", LIMIT, async () => {
  const state = partnerFlat("Schlafzimmer zur Straße", noiseOf(62, null)), flat = own(state);
  assert.equal(flat.facts.night_db.value, 62);
  const result = await climb(flat, "side", { owners: OWNERS, listing: flat.text, consent: true, ask: unit("yard") });
  const after = own(siteSaid(state, flat.id, "side", result));
  assert.equal(after.got.side.value, "yard");
  assert.equal(after.facts.night_db, undefined);
});

// BH-026
test("ask all counts a flat with the listing's side as not yet answered", LIMIT, async () => {
  const flat = own(partnerFlat("Schlafzimmer zum Hof"));
  const before = await askAll([flat], "side", context(flat));
  assert.deepEqual(before.answers, []);
  assert.deepEqual(before.cards.map((c) => c.refs), [["WS-101"]]);
  const sent = await askAll([flat], "side", context(flat, { consent: before.cards, ask: unit("street") }));
  assert.deepEqual(sent.answers.map((a) => [a.value, a.source]), [["street", "site"]]);
  // A flat that no site can be asked about gets the message: the listing's word is no answer on its row.
  const state = partnerFlat("Schlafzimmer zum Hof");
  const shown = allView({ ...state, all: { id: 1, fact: "side", fixed: true, cards: [], notes: [], sending: [] } });
  assert.match(shown, /Message for Karl-Marx-Allee 90/);
  assert.doesNotMatch(shown, /the listing says/i);
});

// BH-012
test("the bedroom side from the listing is still counted as an open question", LIMIT, () => {
  const first = partnerFlat("Schlafzimmer zum Hof");
  const added = addText(first, `Adresse: Oranienstraße 25, 10999 Berlin\n${COSTS}`), id = added.flats.at(-1).id;
  const state = learned(found(added, id, [OTHER]), id, { noise: noiseOf(52, 52) }, false);
  const asked = openQuestions(state).filter((q) => q.asks.includes("side")).map((q) => q.flat);
  assert.deepEqual(asked, [own(state).id]);
});
