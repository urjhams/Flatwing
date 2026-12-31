// Review of pull request 26, round 1: the findings, each held by a test.
import assert from "node:assert/strict";
import { test } from "node:test";
import { askAll } from "../js/ask_all.js";
import { climb } from "../js/ladder.js";
import { bedroomSide, readInput, sentencesOf } from "../js/read_input.js";
import { registerActions } from "../agents/site-actions.js";
import { approve, connect } from "../agents/page_link.js";
import { LABELS } from "../js/ladder.js";
import { addText, createState, found, learned, open, openAsk, openQuestions, setWall, siteSaid } from "../js/ui/store.js";
import { allView } from "../js/ui/views/all.js";
import { LIMIT } from "./remembered_page.mjs";
import { test as waiting } from "../../../scripts/waiting.mjs";
import { atViewing, noMessage } from "./viewing.mjs";
import { flatView } from "../js/ui/views/flat.js";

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
waiting("ask all counts a flat with the listing's side as not yet answered (BH-026)", LIMIT, async () => {
  const flat = own(partnerFlat("Schlafzimmer zum Hof"));
  const before = await askAll([flat], "side", context(flat));
  assert.deepEqual(before.answers, []);
  assert.deepEqual(before.cards.map((c) => c.refs), [["WS-101"]]);
  const sent = await askAll([flat], "side", context(flat, { consent: before.cards, ask: unit("street") }));
  assert.deepEqual(sent.answers.map((a) => [a.value, a.source]), [["street", "site"]]);
  // A flat that no site can be asked about gets the message: the listing's word is no answer on its row.
  const state = partnerFlat("Schlafzimmer zum Hof");
  const shown = allView({ ...state, all: { id: 1, fact: "side", fixed: true, cards: [], notes: [], sending: [] } });
  noMessage(shown);
  const open_ = openAsk(open(state, "added-1"), { fact: "side" });
  atViewing(flatView(open_), /bedroom|side/i);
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

// ---- 2. a side is read only from a plain statement ----
// BH-012, BH-017
test("a negated part or a question names no bedroom side", LIMIT, () => {
  const yard = [
    "Kein Schlafzimmer zum Hof.", "Schlafzimmer (nicht zum Hof)", "Schlafzimmer leider nicht zum Hof", "Das Schlafzimmer liegt nicht zum Hof",
    "Schlafzimmer zum Hof? Leider nicht.", "Schlafzimmer zum Hof, leider nicht", "Ein Schlafzimmer zum Hof gibt es nicht", "Liegt das Schlafzimmer zum Hof?",
    "Ob das Schlafzimmer zum Hof liegt, bitte erfragen", "Schlafzimmer zum Hof, bitte erfragen",
    "Is the bedroom facing the yard?", "The bedroom does not face the yard", "The bedroom doesn't face the courtyard", "The bedroom faces the yard? No.",
    "There is no bedroom to the yard", "The bedroom is not on the courtyard", "Ask whether the bedroom faces the yard", "Bedroom to the yard, unfortunately not",
  ];
  const street = [
    "Kein Schlafzimmer zur Straße.", "Schlafzimmer (nicht zur Straße)", "Schlafzimmer leider nicht zur Straße", "Das Schlafzimmer liegt nicht zur Straße",
    "Schlafzimmer zur Straße? Nein.", "Schlafzimmer zur Straße, nein", "Ein Schlafzimmer zur Straße gibt es nicht", "Liegt das Schlafzimmer zur Straße?",
    "Ob das Schlafzimmer zur Straße liegt, bitte erfragen", "Geht das Schlafzimmer zur Straße? Bitte erfragen.",
    "Is the bedroom facing the street?", "The bedroom does not face the street", "The bedroom isn't on the street", "There is no bedroom to the street",
    "The bedroom is not to the street", "I do not know if the bedroom faces the street", "Bedroom to the street, not so", "Never a bedroom to the street",
  ];
  for (const said of [...yard, ...street]) assert.equal(bedroomSide(said), undefined, said);
});

test("a plain statement is still read, also beside a negation or a question about something else", LIMIT, () => {
  for (const [said, side] of [
    ["Schlafzimmer zum Hof", "yard"], ["Schlafzimmer zum Hof, keine Haustiere", "yard"], ["Fragen? Schlafzimmer zum Hof. Nicht rauchen.", "yard"],
    ["Schlafzimmer zum Hof, nicht zur Straße", "yard"], ["Schlafzimmer zum Hof, Wohnzimmer zur Straße", "yard"], ["The bedroom faces the courtyard. No pets.", "yard"],
    ["Schlafzimmer zur Straße, kein Balkon", "street"], ["Bedroom to the street, living room to the yard", "street"],
  ]) assert.equal(bedroomSide(said), side, said);
});

test("both sides named for the bedroom in one sentence give no side", LIMIT, () => {
  for (const said of [
    "Schlafzimmer zum Hof oder zur Straße", "Schlafzimmer zur Straße und zum Hof", "The bedroom faces the yard and the street",
    "Schlafzimmer zum Hof, das zweite zur Straße", "Ein Schlafzimmer zum Hof, eines zur Straße", "Bedroom to the street, the second one to the yard",
  ]) assert.equal(bedroomSide(said), undefined, said);
});

// ---- 3. a company's name is never a street ----
// BH-017
test("a company line gives its street as a choice, never the company's name", LIMIT, () => {
  const FLAT = "Karl-Marx-Allee 90, 10243 Berlin";
  for (const company of [
    "HOWOGE Wohnungsbaugesellschaft mbH, Stefan-Heym-Platz 1, 10367 Berlin",
    "Sample GmbH, Stefan-Heym-Platz 1, 10367 Berlin",
    "Sample eG Stefan-Heym-Platz 1, 10367 Berlin",
  ]) for (const listing of [`${company}\n${FLAT}\n${COSTS}`, `${FLAT}\n${company}\n${COSTS}`]) {
    const { which } = addText(createState(), listing).flats.at(-1);
    assert.deepEqual([...which].sort(), ["Karl-Marx-Allee 90, 10243", "Stefan-Heym-Platz 1, 10367"], listing);
  }
});

// ---- 4. punctuation in a pasted text costs no quadratic time ----
const BUILD = { dots: ".", questions: "?", marks: "!", apostrophes: "A'", initials: "A.", digits: "1", commas: ",", "dots and spaces": ". " };
const bestOf = (read, text) => Math.min(...[0, 1, 2].map(() => { const at = performance.now(); read(text); return performance.now() - at; }));
for (const [name, piece] of Object.entries(BUILD)) {
  test(`a long run of ${name} does not freeze the reader`, LIMIT, () => {
    const make = (n) => piece.repeat(Math.ceil(n / piece.length)).slice(0, n);
    for (const read of [sentencesOf, bedroomSide, readInput]) {
      // The small run first: quadratic code fails here, within seconds, and never gets the long one.
      const small = bestOf(read, make(20_000));
      assert.ok(small < 1000, `${read.name}: 20,000 characters took ${small.toFixed(0)} ms`);
      const large = bestOf(read, make(40_000)), ratio = large / Math.max(small, 5);
      assert.ok(large < 1000 && ratio < 6, `${read.name}: 40,000 characters took ${large.toFixed(0)} ms, ratio ${ratio.toFixed(1)}`);
    }
  });
}

// ---- 5. the visitor's own wall beats the listing's word ----
// BH-012
test("the visitor can say his wall is another than the listing's, and the second press takes it back", LIMIT, () => {
  const state = partnerFlat("Schlafzimmer zum Hof"), flat = own(state);
  const mine = setWall(state, flat.id, "street");
  assert.deepEqual([own(mine).got.side.value, own(mine).got.side.source, own(mine).facts.night_db.value], ["street", "visitor", 62]);
  const back = own(setWall(mine, flat.id, "street"));
  assert.deepEqual([back.got.side.value, back.got.side.source, back.facts.night_db.value], ["yard", "listing", 44]);
});

// ---- 6. who said each answer of the ask action ----
const actions = new Map();
registerActions({ register: (a) => actions.set(a.name, a) });
test("ask_all says who gave an owner's card answer and a company's not ours", LIMIT, async (t) => {
  const state = createState();
  const card = { flat: "kreuzberg", value: "yes", source: "card", by: "answer card", label: LABELS.card, date: "2026-12-26" };
  const notOurs = { flat: "karlshorst", name: "Lindenhof Homes", knows: false, date: "2026-12-26" };
  connect({ get: () => state, update() {}, send: async () => ({ answers: [card], messages: [], companies: [notOurs], notes: [], reached: [] }) });
  t.after(() => connect(null));
  approve("ask_all", { fact: "pets" }, []);
  const out = await actions.get("ask_all").execute({ fact: "pets" }, {});
  assert.match(out.answers[0].who, /^An owner: .*answer card, 26 Dec 2026/);
  assert.deepEqual(out.not_theirs.map((one) => [one.flat, one.company]), [["karlshorst", "Lindenhof Homes"]]);
  assert.match(out.who_said, /not ours.*is an answer/i);
});
