// Where the lines of work of 2026-12-25 meet: "Try it as the owner" (plan B, wave 2) and the rent check (plan C).
// A trial card can hold an answer about the rent: it must keep its label there, and tell the truth about what it did.
import test from "node:test";
import assert from "node:assert/strict";
import { connect } from "../agents/page_link.js";
import { registerActions } from "../agents/site-actions.js";
import { rentSays, trialLine } from "../js/rent_agent.js";
import { cardSaid, createState, open, openPanel, siteSaid } from "../js/ui/store.js";
import { rentCard, rentPanel } from "../js/ui/views/rent.js";

const LIMIT = { timeout: 5_000 }, DAY = "2026-12-25", TRIAL = "trial card, not a real owner";
const LINE = `This check uses the answer of a ${TRIAL}.`;
const words = (html) => html.replace(/&nbsp;/g, " ").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const card = (answers, more = { trial: true }) => ({ ref: "WS-103", known: true, answers, as_of: `${DAY}T10:00:00.000Z`, by: "card", ...more });
const start = () => open(createState(), "marzahn");
const marzahn = (state) => state.flats.find((f) => f.id === "marzahn");
const panel = (state) => words(rentPanel(openPanel(state, "rent"), marzahn(state)));

// BH-029, BH-057
test("a trial card with a year built says what it did, and the rent panel, the card and the agent name it as a trial", LIMIT, () => {
  const { state, said, fact } = cardSaid(start(), "marzahn", card({ built: 1985 }), DAY);
  assert.deepEqual([said, fact], ["Marzahn: the house was built in 1985, says a trial card. Its place did not change.", "built"]);
  assert.deepEqual([marzahn(state).got.built.source, marzahn(state).got.built.label], ["trial", TRIAL]);
  assert.ok(panel(state).includes(LINE), panel(state));
  assert.match(panel(state), /Year built: 1985 An owner: trial card, not a real owner, 25 Dec 2026/, "the source stands once");
  assert.ok(words(rentCard(marzahn(state))).includes(LINE));
  assert.ok(rentSays(marzahn(state)).includes(LINE));
});

// BH-029, BH-058
test("the label also stands where the trial's year takes the flat out of the table", LIMIT, () => {
  const { state } = cardSaid(start(), "marzahn", card({ built: 2025 }), DAY);
  assert.match(panel(state), /The table is not for this flat/);
  assert.ok(panel(state).includes(LINE));
  assert.ok(words(rentCard(marzahn(state))).includes(LINE));
  assert.ok(rentSays(marzahn(state)).includes(LINE));
});

// BH-029
test("a trial card tells each answer about the rent in words, beside the four it had", LIMIT, () => {
  const said = (answers) => cardSaid(start(), "marzahn", card(answers), DAY).said;
  assert.match(said({ heat: "no", built: 1985 }), /^Marzahn: the heating does not work, the house was built in 1985, says a trial card\./);
  assert.match(said({ furnished: "yes" }), /^Marzahn: furnished, says a trial card\./);
  assert.match(said({ furnished: "no" }), /^Marzahn: not furnished, says a trial card\./);
  assert.match(said({ exception: "none" }), /^Marzahn: no exception to the rent cap, says a trial card\./);
  assert.match(said({ exception: "previous_rent" }), /^Marzahn: an exception to the rent cap \(the tenant before already paid more\), says a trial card\./);
});

// BH-012
test("no trial line without a trial, and a trial never takes the place of the visitor's own year or a real card", LIMIT, () => {
  const real = cardSaid(start(), "marzahn", card({ built: 1970 }, {}), DAY).state;
  const own = siteSaid(start(), "marzahn", "built", { answer: { value: 1970, source: "visitor", by: "you", date: DAY } });
  for (const before of [real, own]) {
    assert.equal(trialLine(marzahn(before)), "");
    assert.ok(!panel(before).includes("trial card"));
    const after = cardSaid(before, "marzahn", card({ built: 1985 }), DAY);
    assert.equal(marzahn(after.state).got.built.value, 1970);
    assert.equal(after.said, "The trial card changed nothing: an answer that counts more is already here.");
  }
  const tried = cardSaid(start(), "marzahn", card({ built: 1985 }), DAY).state;
  assert.equal(marzahn(siteSaid(tried, "marzahn", "built", { answer: { value: 1970, source: "visitor", by: "you", date: DAY } })).got.built.value, 1970);
  assert.equal(marzahn(cardSaid(own, "marzahn", card({ built: 1960 }, {}), DAY).state).got.built.value, 1960, "an owner's message counts more than the visitor's word");
});

// BH-029
test("get_comparison names a rent answer of a trial card in plain words", LIMIT, async (t) => {
  const { state } = cardSaid(start(), "marzahn", card({ built: 1985 }), DAY), actions = new Map();
  registerActions({ register: (a) => actions.set(a.name, a) });
  connect({ get: () => state, update: () => {} });
  t.after(() => connect(null));
  const { ranking } = await actions.get("get_comparison").execute({});
  assert.deepEqual(ranking.find((r) => r.id === "marzahn")[TRIAL], ["year built"]);
});
