// Pull request 32, review round 2: tests for what no test held. No product code changed. No browser and no network.
import test from "node:test";
import assert from "node:assert/strict";
import { connect } from "../agents/page_link.js";
import { registerActions } from "../agents/site-actions.js";
import { addText, createState, open } from "../js/ui/store.js";
import { topicsOf } from "../js/ui/answer_first.js";
import { checkedReply, guardReplies } from "../js/ui/turn.js";
import { wentOut } from "../js/went_out.js";

const LIMIT = { timeout: 8000 };
const actions = new Map();
registerActions({ register: (action) => actions.set(action.name, action) });
const run = (name, args) => actions.get(name).execute(args);

const all = () => open(createState(), "list");
const said = (state, question, reply, turn) => (connect({ get: () => state }), checkedReply(reply, question, state, turn));
// Order of 27 December (D-037): where the page replaces the model's pick of a flat with a hard sign, the answer has the
// shape of any answer: the warning, "No, ..." and the page's reasons, every line under the page's mark.
const REPLACED = /^This page: (?:Not compared: |Karlshorst: do not pay yet: )[^\n]*\n(?:This page: Not compared: [^\n]*\n)*This page: No, /;
const own = (text) => text.split("\n").filter((l) => l.startsWith("This page: ")).join("\n");

// ---- 1: the real actions say what left the page ----
/** One guarded turn on a running page: `act` runs the real actions, then the model says `claim`. */
async function turnOf(running, act, claim) {
  connect({ get: all, ...running });
  const engine = { _makeCtx: (args) => args, runTurn: async () => (await act(), { text: claim }) };
  guardReplies(engine);
  return (await engine.runTurn("Please do it.")).text;
}
// Fixer round 3 of this pull request changed the design: a claim of an action always gives way to one line of the page, made
// from the record of what really left the page in this visit (js/went_out.js). The record is written where the call is
// made (js/ui/partners.js); flows/review_32_round3.test.mjs holds that, and what the line says after a sent card. Here: the
// real actions that only write a message to copy put nothing into the record, so the page says that nothing was sent.
const COPY = "This page: no question was sent to an owner, a company or another site in this visit. A message shown here is for you to copy and send.";
for (const [name, act] of [
  ["ask_owner without a card", () => run("ask_owner", { flat: "kreuzberg", fact: "pets" })],
  ["ask_all without a card", () => run("ask_all", { fact: "pets" })],
  ["write_message", () => run("write_message", { flat: "kreuzberg", question: "pets" })],
]) {
  test(`with only a message to copy (${name}), the claim gives way to the line that nothing was sent`, LIMIT, async () => {
    wentOut.length = 0;
    assert.equal(await turnOf({}, act, "I have sent the message."), COPY);
    assert.deepEqual(wentOut, []);
  });
}
// ---- 2: every reading of pets, through the page's line ----
/** Kreuzberg open, with this listing text or this answer. */
function kreuzberg({ text, got } = {}) {
  const state = open(createState(), "kreuzberg");
  return { ...state, flats: state.flats.map((f) => (f.id === "kreuzberg" ? { ...f, ...(text && { text }), ...(got && { got: { ...f.got, pets: got } }) } : f)) };
}
const petsLine = (flat) => own(said(kreuzberg(flat), "Can I bring my cat?", "It depends.")).split("\n")[0];
const owner = (value) => ({ value, source: "message", by: "the owner, by message", label: "An owner: by message", date: "2026-12-26" });
const site = (value) => ({ value, source: "site", by: "Lindenhof Homes", label: "from the company's own site", date: "2026-12-26" });

test("the page's line reads a listing's no and yes each as what it is", LIMIT, () => {
  assert.equal(petsLine({ text: "Keine Haustiere." }), "This page: The listing says no to pets. That is its word, not checked.");
  assert.equal(petsLine({ text: "Haustiere erlaubt." }), "This page: The listing says yes to pets. That is its word, not checked.");
});
test("a listing that allows cats and refuses dogs is neither a yes nor a no", LIMIT, () => {
  for (const text of ["Katzen erlaubt, Hunde nicht.", "Haustiere erlaubt. Keine Hunde."]) {
    assert.equal(petsLine({ text }), "This page: The listing does not say clearly whether pets are allowed. That is a question to ask.", text);
  }
});
test("an owner's answer stands in the page's line, over the listing's word", LIMIT, () => {
  assert.match(petsLine({ text: "Keine Haustiere.", got: owner("yes") }), /^This page: Pets: yes \(An owner: [^)]*26 Dec 2026\)\.$/);
  assert.match(petsLine({ text: "Haustiere erlaubt.", got: owner("no") }), /^This page: Pets: no \(An owner: /);
  assert.match(petsLine({ got: owner("Cat: yes. Dogs: no.") }), /^This page: "Pets allowed\?" has an answer, on its button \(An owner: /);
});
test("a site's answer stands in the page's line with the site's name", LIMIT, () => {
  assert.match(petsLine({ got: site("yes") }), /^This page: Pets: yes \(Another site: [^)]*Lindenhof Homes/);
  assert.match(petsLine({ got: site("no") }), /^This page: Pets: no \(Another site: [^)]*Lindenhof Homes/);
});

// ---- 3: a missing figure, and a choice ----
/** An added flat with this listing, open, its house not yet looked up further. */
function added(listing, change = {}) {
  const state = addText(createState(), listing);
  const flats = state.flats.map((f) => (f.sample ? f : { ...f, looking: false, ...change }));
  return open({ ...state, flats }, flats.find((f) => !f.sample).id);
}
const ADDRESS = "2 Zimmer\nKarl-Marx-Allee 90, 10243 Berlin\n";
test("a way to the centre that is still being asked is called that", LIMIT, () => {
  const state = added(`${ADDRESS}Kaltmiete: 890 €`, { asking: true, city: {} });
  assert.equal(own(said(state, "How long is my commute?", "It depends.")), "This page: Way to the centre: it is still being looked up.");
});
test("a rent check without its figures says what it needs, with the asked rent where there is one", LIMIT, () => {
  const line = (listing) => own(said(added(listing, { city: {} }), "Is the rent okay?", "It depends."));
  assert.match(line(`${ADDRESS}Kaltmiete: 890 €`), /^This page: Rent check: needs [^.]+\. The asked cold rent is 890 €\.$/);
  assert.match(line(`${ADDRESS}Wohnfläche: 58 m²`), /^This page: Rent check: needs [^.]+\.$/);
});
test("a sample's sun in winter or summer is told as 21 March only", LIMIT, () => {
  for (const question of ["Is there sun in winter?", "Is it sunny in summer?"]) {
    const line = own(said(kreuzberg(), question, "It depends."));
    assert.match(line, /^This page: For this sample flat only 21 March is worked out\. Sun on 21 March: /, question);
  }
  assert.doesNotMatch(said(kreuzberg(), "Is there sun in March?", "It depends."), /only 21 March/);
});
test("a wish with no bedroom figure on any flat picks none, and says what the city has for each house", LIMIT, () => {
  const state = all();
  const none = { ...state, flats: state.flats.map((f) => ({ ...f, facts: Object.fromEntries(Object.entries(f.facts).filter(([fact]) => fact !== "night_db")), open: [{ id: "side", options: [{ sets: { night_db: f.name === "Marzahn" ? 37 : 39 } }, { sets: { night_db: f.name === "Marzahn" ? 58 : 60 } }] }] })) };
  const line = own(said(none, "Which flat is quiet at night?", "It depends."));
  // The taste review of 9125cfb: "no flat has a figure for it" was not true where the city has the night figures of the house.
  assert.match(line, /For quiet nights this page can pick no flat yet\.$/m);
  assert.match(line, /^This page: Kreuzberg: 39 or 60 dB at night, the bedroom side is open\.$/m);
  assert.match(line, /^This page: Marzahn: 37 or 58 dB at night, the bedroom side is open\.$/m);
  assert.doesNotMatch(line, /has a figure for it/);
});
test("a question about worries across the flats names only those where no sign was found", LIMIT, () => {
  const line = own(said(all(), "What should I worry about with my flats?", "It depends."));
  assert.match(line, /^This page: No sign was found for Kreuzberg\. That proves nothing\.$/m);
  assert.doesNotMatch(line, /No sign was found for [^.]*Karlshorst/);
});
test("a reply that picks a flat with a hard sign gives way to the ranking by the wish that was asked", LIMIT, () => {
  for (const [question, first, second, line] of [
    ["Which flat has the shortest commute?", "Kreuzberg", "Marzahn", /For a short commute by this page's figures: Kreuzberg 13 min/],
    ["Which flat is quiet at night?", "Marzahn", "Kreuzberg", /For quiet nights by this page's figures: Marzahn 37 dB/],
  ]) {
    const text = said(all(), question, "I would pick Karlshorst.");
    assert.match(text, REPLACED);
    assert.match(text, new RegExp(`This page: No, not Karlshorst: this page's own ranking picks ${first}\\.`), question);
    assert.match(text, new RegExp(`${first} \\d+[^\\n]*${second} \\d+`), `${question}: both in the ranking's order`);
    assert.match(text, line);
  }
});

// ---- 4: the paragraph about signs, once a visit ----
const BOILER = "No sign was found. That proves nothing. I cannot say whether a flat is safe. Is the flat really on offer?\n\nI cannot pay for you. Do not pay money or send your ID before you have seen the flat.";
test("in two guarded turns the paragraph about signs shows once and the warning about paying both times", LIMIT, async () => {
  connect({ get: () => kreuzberg() });
  const reply = `The flat has a balcony.\n\n${BOILER}`;
  const engine = { _makeCtx: (args) => args, runTurn: async () => ({ text: reply }) };
  guardReplies(engine);
  const first = (await engine.runTurn("Is there a balcony?")).text;
  const second = (await engine.runTurn("Is there a lift?")).text;
  assert.equal(first, reply);
  assert.doesNotMatch(second, /No sign was found|proves nothing|whether a flat is safe|really on offer/);
  for (const text of [first, second]) assert.match(text, /Do not pay money or send your ID before you have seen the flat\./);
});

// Found while these tests were written: "quietest" was not read as a question about the night.
test("quieter, quietest, louder and noisiest ask about the night as quiet and loud do", () => {
  for (const question of ["Which flat is the quietest?", "Is Marzahn quieter than Kreuzberg?", "Which one is the loudest?", "Which is the noisiest?", "Is it noisy?", "Is it quiet?"]) {
    assert.ok(topicsOf(question).includes("night"), question);
  }
  assert.equal(topicsOf("How is the sun?").includes("night"), false);
});
