// Pull request 32, review round 2: tests for what no test held. No product code changed. No browser and no network.
import test from "node:test";
import assert from "node:assert/strict";
import { approve, connect } from "../agents/page_link.js";
import { registerActions } from "../agents/site-actions.js";
import { directory } from "../js/directory.js";
import { addText, createState, open } from "../js/ui/store.js";
import { checkedReply, guardReplies } from "../js/ui/turn.js";

const LIMIT = { timeout: 8000 };
const actions = new Map();
registerActions({ register: (action) => actions.set(action.name, action) });
const run = (name, args) => actions.get(name).execute(args);

const all = () => open(createState(), "list");
const said = (state, question, reply, turn) => (connect({ get: () => state }), checkedReply(reply, question, state, turn));
const own = (text) => text.split("\n").filter((l) => l.startsWith("This page: ")).join("\n");

// ---- 1: the real actions say what left the page ----
/** One guarded turn on a running page: `act` runs the real actions, then the model says `claim`. */
async function turnOf(running, act, claim) {
  connect({ get: all, ...running });
  const engine = { _makeCtx: (args) => args, runTurn: async () => (await act(), { text: claim }) };
  guardReplies(engine);
  return (await engine.runTurn("Please do it.")).text;
}
const CARD = [{ domain: "lindenhof.example", name: "Lindenhof Homes" }];
const sends = { send: async () => ({ answers: [], companies: [], notes: [], messages: [], reached: [{ domain: "lindenhof.example", refs: [], sentence: "Cats?" }] }) };
const askAllSent = async () => (approve("ask_all", { fact: "pets" }, CARD), run("ask_all", { fact: "pets" }));

test("after a consent card was sent, the model's true claim stays", LIMIT, async () => {
  const claim = "I have asked Lindenhof Homes.";
  assert.equal(await turnOf(sends, askAllSent, claim), claim);
});
test("after a consent card was sent, a false claim is replaced by who was asked", LIMIT, async () => {
  const text = await turnOf(sends, askAllSent, "I have sent a message to the owner.");
  assert.equal(text, "This page: Lindenhof Homes was asked through your consent card.");
});

const COPY = "This page: Nothing was sent. The message below is for you to copy and send.";
for (const [name, act] of [
  ["ask_owner without a card", () => run("ask_owner", { flat: "kreuzberg", fact: "pets" })],
  ["ask_all without a card", () => run("ask_all", { fact: "pets" })],
  ["write_message", () => run("write_message", { flat: "kreuzberg", question: "pets" })],
]) {
  test(`with only a message to copy (${name}), the claim gives way to "Nothing was sent" and the message`, LIMIT, async () => {
    assert.equal(await turnOf({}, act, "I have sent the message."), COPY);
  });
}
test("a message written beside a sent card does not make the message sent", LIMIT, async () => {
  const both = async () => (await askAllSent(), run("write_message", { flat: "marzahn", question: "pets" }));
  const text = await turnOf(sends, both, "I have sent the message.");
  assert.equal(text, "This page: Lindenhof Homes was asked through your consent card. The message below for Marzahn is for you to copy and send.");
});
test("after the registration guide's card was sent, the claim that it was asked stays", LIMIT, async () => {
  const claim = "I have asked the registration guide.", args = { group: "eu", activity: "student" };
  const act = async () => (approve("ask_registration_guide", args, []), run("ask_registration_guide", args));
  assert.equal(await turnOf({ register: async () => ({ said: "The guide did not answer." }) }, act, claim), claim);
});
test("after the landlords desk's card was sent, the claim that it was asked stays", LIMIT, async (t) => {
  const before = directory.lines;
  directory.lines = [{ kind: "desk", name: "Flatwing landlords desk", domain: "landlords-desk.pages.dev", agent: true }];
  t.after(() => (directory.lines = before));
  const claim = "I have asked the landlords desk.", args = { company: "degewo" };
  const act = async () => (approve("get_landlord_facts", args, []), run("get_landlord_facts", args));
  assert.equal(await turnOf({ desk: async () => ({ said: "The desk did not answer." }) }, act, claim), claim);
});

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
test("a wish with no figure on any flat picks none and says so", LIMIT, () => {
  const state = all();
  const none = { ...state, flats: state.flats.map((f) => ({ ...f, facts: Object.fromEntries(Object.entries(f.facts).filter(([fact]) => fact !== "night_db")) })) };
  const line = own(said(none, "Which flat is quiet at night?", "It depends."));
  assert.match(line, /For quiet nights this page can pick no flat: no flat without a warning has a figure for it\./);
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
    assert.ok(text.startsWith("The page replaced the assistant's answer"), text);
    assert.match(text, new RegExp(`\n1\\. ${first}\n2\\. ${second}\n`), question);
    assert.match(text, new RegExp(`Pick: ${first}\\.`), question);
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
