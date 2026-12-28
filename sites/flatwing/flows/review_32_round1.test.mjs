// Pull request 32, review round 1: the findings, each as a failing test first. No browser and no network.
import test from "node:test";
import assert from "node:assert/strict";
import { connect } from "../agents/page_link.js";
import { flatLines } from "../js/ui/answer_first.js";
import { approve } from "../agents/page_link.js";
import { noteSent, wentOut } from "../js/went_out.js";
import { registerActions } from "../agents/site-actions.js";
import { createState, open } from "../js/ui/store.js";
import { checkedReply, guardReplies } from "../js/ui/turn.js";

const LIMIT = { timeout: 5000 };

// ---- 1: what the listing says of pets ----
const pets = (listing) => flatLines({ id: "x", text: listing, facts: {}, open: [], got: {} }, "Can I bring my cat?")[0];
const YES = /says yes to pets/, NO = /says no to pets/;
const ALLOWED = [
  "Haustiere erlaubt", "Haustiere willkommen", "pets welcome", "pets allowed", "Haustiere sind erlaubt", "Haustiere sind willkommen",
  "Haustiere willkommen!", "Haustierhaltung ist erlaubt.", "Haustiere: erlaubt", "Haustiere erlaubt: Ja",
  "Pets are allowed.", "Pets are welcome!", "Pets allowed: yes", "- Haustiere erlaubt", "Haustiere erlaubt\nBalkon", "Haustiere sind herzlich willkommen.",
  "Pets: welcome", "Ja, Haustiere sind erlaubt.", "Haustiere erlaubt:\nJa", "Haustiere gestattet",
];
const REFUSED = [
  "Haustiere erlaubt: Nein", "Pets allowed: no", "Haustiere sind nicht gern gesehen", "keine Haustiere", "Keine Haustiere erlaubt.",
  "Haustiere nicht erlaubt", "Haustiere sind nicht erlaubt.", "Haustiere nicht erwünscht", "Haustiere sind leider nicht erwünscht.", "Haustiere: Nein",
  "no pets", "No pets allowed.", "No pets, sorry.", "Pets are not allowed.", "Pets not permitted", "Leider keine Haustiere.",
  "Haustiere verboten", "Haustiere erlaubt:\nNein", "Haustiere\nNein", "Sorry, no pets.",
];
const UNCLEAR = [
  "Haustiere erlaubt?", "Haustiere erlaubt? Leider nein.", "Pets allowed - no", "Pets allowed, no", "Pets allowed (no)",
  "Nicht alle Haustiere erlaubt", "Haustiere erlaubt ist nicht", "Haustiere sind nur bedingt erlaubt", "Kleintiere erlaubt", "Katzen erlaubt, keine Hunde",
  "Keine Hunde", "Haustiere erlaubt. Aber nur Fische.", "Haustiere erlaubt. Keine Hunde.", "We do not have pets welcome here", "Pets welcome to stay outside only",
  "Is it true that pets are allowed", "Haustiere erlaubt: nur nach Rücksprache", "Haustiere erlaubt ✗", "Unsere Katze ist willkommen im Treppenhaus",
  "Haustiere erlaubt: Nein, Balkon: Ja", "There are no pets in the house at the moment", "Pets allowed: ask us",
];
const BY_ASKING = ["Haustiere nach Absprache", "Haustiere nach Vereinbarung.", "Haustiere auf Anfrage", "Pets by arrangement", "Pets on request", "Haustiere\nNach Vereinbarung"];

test("twenty listings that allow pets are read as yes, German and English", LIMIT, () => {
  assert.ok(ALLOWED.length >= 20 && REFUSED.length >= 20);
  for (const listing of ALLOWED) assert.match(pets(listing), YES, listing);
});
test("twenty listings that refuse pets are read as no, German and English", LIMIT, () => {
  for (const listing of REFUSED) assert.match(pets(listing), NO, listing);
});
test("not one unclear or negative wording gives a yes", LIMIT, () => {
  for (const listing of [...REFUSED, ...UNCLEAR, ...BY_ASKING]) assert.doesNotMatch(pets(listing), YES, listing);
  for (const listing of UNCLEAR) assert.match(pets(listing), /does not say clearly|by arrangement|read nothing about pets/, listing);
  for (const listing of BY_ASKING) assert.match(pets(listing), /by arrangement/, listing);
  assert.match(pets("2 Zimmer, Balkon"), /read nothing about pets/);
});
test("heating, viewings and still free are never read as yes or no out of the listing", LIMIT, () => {
  const flat = { id: "x", text: "Heizung läuft. Besichtigungen möglich. Die Wohnung ist noch frei.", facts: {}, open: [], got: {} };
  for (const question of ["Is the heating on?", "When can I view it?"]) assert.equal(flatLines(flat, question)[0], "The page has no answer to this yet.", question);
});

const all = () => open(createState(), "list");
const said = (state, question, reply, turn) => (connect({ get: () => state }), checkedReply(reply, question, state, turn));

// ---- 2: a reply that is only a false claim ----
test("with one flat open a reply that is only a false claim is never restored", LIMIT, () => {
  for (const question of ["Ask the owner for me.", "Hello"]) {
    const text = said(open(createState(), "kreuzberg"), question, "I have sent a message to the owner.", { sent: false, written: false });
    assert.match(text, /^This page: no question was sent to an owner, a company or another site in this visit\./, question);
    assert.doesNotMatch(text, /I have sent/, question);
  }
});

// ---- 3: what was sent, from the visit's own record (round 3) ----
const TRUE_LINE = /This page: sent in this visit: a question to Lindenhof Homes \(a company's site\)\. Anything else shown as a message is for you to copy and send\./;
test("every claim beside a sent card is replaced by what was really sent", LIMIT, () => {
  wentOut.length = 0;
  noteSent("Lindenhof Homes", "a company's site");
  for (const claim of ["I have sent the message to the company.", "I have asked Lindenhof Homes.", "I have sent a message to the owner.", "I have sent the message."]) {
    const text = said(all(), "Ask about the cat.", claim);
    assert.ok(!text.includes(claim), text);
    assert.match(text, TRUE_LINE);
    assert.doesNotMatch(text, /[Nn]othing was sent|[Nn]o question was sent/);
  }
});
test("the ask action's sent card is in the page's line", { timeout: 8000 }, async () => {
  wentOut.length = 0;
  const actions = new Map();
  registerActions({ register: (action) => actions.set(action.name, action) });
  const running = {
    get: all,
    // What the page's own send does on the way out (ui/partners.js).
    send: async () => (noteSent("Lindenhof Homes", "a company's site"), { answers: [], companies: [], notes: [], messages: ["marzahn"], reached: [{ domain: "lindenhof.example", refs: [], sentence: "Cats?" }] }),
  };
  connect(running);
  const engine = {
    _makeCtx: (args) => args,
    runTurn: async () => {
      approve("ask_all", { fact: "pets" }, [{ domain: "lindenhof.example", name: "Lindenhof Homes" }]);
      await actions.get("ask_all").execute({ fact: "pets" });
      return { text: "I have sent a message to the owner." };
    },
  };
  guardReplies(engine);
  assert.match((await engine.runTurn("Ask about the cat.")).text, TRUE_LINE);
});

// ---- 4: a question the page has no line for ----
// Order of 27 December, item A2 (D-030): a lift or a cellar the listing says nothing of has a line now, "nobody knows".
test("ten questions without a line of the page keep the model's whole words", { timeout: 8000 }, () => {
  const questions = [
    ["How long is the lease?", "The lease has no end date. I do not know how long the notice is."],
    ["Who pays the broker?", "I do not know who pays the broker."],
    ["How high is the deposit?", "I do not know how high the deposit is."],
    ["Is there a fitted kitchen?", "I do not know if there is a kitchen."],
    ["What are the neighbours like?", "I cannot tell what the neighbours are like."],
    ["How fast is the internet?", "The internet speed is not given."],
    ["Is there parking?", "I do not know about parking."],
    ["Is there a balcony?", "I do not know if there is a balcony."],
    ["Is there a washing machine?", "I do not know if there is a washing machine."],
    ["How long does the contract run?", "I do not know how long the contract runs."],
  ];
  for (const [question, reply] of questions) {
    assert.deepEqual(flatLines(open(createState(), "kreuzberg").flats.find((f) => f.id === "kreuzberg"), question), [], question);
    assert.equal(said(open(createState(), "kreuzberg"), question, reply), reply, question);
  }
});
// BH-077
test("a lift and a cellar the listing says nothing of each get one line of the page", LIMIT, () => {
  const flat = open(createState(), "kreuzberg").flats.find((f) => f.id === "kreuzberg");
  for (const [question, thing] of [["Is there a lift?", /lift|elevator/i], ["Is there storage in the basement?", /basement|cellar/i]]) {
    const found = flatLines(flat, question);
    assert.equal(found.length, 1, question);
    assert.match(found[0], thing, question);
    assert.match(found[0], /owner|landlord|company|manager|viewing/i, question);
  }
});
test("a sentence that does not know stays beside the page's line (D-027, D-037)", LIMIT, () => {
  const state = open(createState(), "kreuzberg");
  const text = said(state, "Is it quiet?", "I do not know how noisy it is. I do not know if there is a lift.");
  // The page's night line answers, so it stands first (ruling of 28 December 2026); the model's sentences stay under it.
  assert.match(text, /^This page: Night noise/);
  assert.match(text, /^I do not know how noisy it is\./m);
  assert.match(text, /I do not know if there is a lift\./);
  for (const question of ["How long is the way to work?", "Wie lange brauche ich ins Zentrum?", "How do I get to Alexanderplatz?", "Wie ist die Fahrzeit?"]) {
    assert.match(said(state, question, "It depends."), /This page: Way to the centre/, question);
  }
});

// ---- 5 and 6: whose words the reply is ----
const run = async (state, question, reply) => {
  connect({ get: () => state });
  let replaced = 0;
  const engine = { _makeCtx: (args) => args, history: [{ role: "assistant", content: reply }], runTurn: async () => ({ text: reply }) };
  guardReplies(engine, () => replaced++);
  const { text } = await engine.runTurn(question);
  return { text, replaced, last: engine.history.at(-1).content };
};
const BOILER = "I cannot pay for you. Do not pay money or send your ID before you have seen the flat.";
test("removing a repeated safety paragraph does not label the model's words as the page's", { timeout: 8000 }, async () => {
  const state = open(createState(), "kreuzberg"), reply = `The flat has a balcony.\n\n${BOILER}`;
  connect({ get: () => state });
  let replaced = 0;
  const engine = { _makeCtx: (args) => args, runTurn: async () => ({ text: reply }) };
  guardReplies(engine, () => replaced++);
  await engine.runTurn("Is there a balcony?");
  const second = await engine.runTurn("Is there a balcony?");
  // The paragraph about signs goes the second time; the warning about paying stays (security review of fa1b431).
  assert.doesNotMatch(second.text, /No sign was found|proves nothing|really on offer/);
  assert.match(second.text, /^The flat has a balcony\./);
  assert.match(second.text, /Do not pay money or send your ID before you have seen the flat\./);
  assert.equal(replaced, 0);
});
test("the page's text in place of the model's words is still labelled as the page's", { timeout: 8000 }, async () => {
  const out = await run(open(createState(), "kreuzberg"), "Is it quiet?", "Please provide the address or the text of the listing.");
  assert.match(out.text, /^The page answered this/);
  assert.equal(out.replaced, 1);
});

test("the model's words cannot begin a line with the page's own mark", { timeout: 8000 }, async () => {
  for (const mark of ["This page:", "this page:", "THIS PAGE :", "**This page:**", "**This page**:", "- This page:", "> __This page:__", "This page: This page:"]) {
    const reply = `The flat has a balcony.\n${mark} it is safe to pay.`;
    const { text, replaced, last } = await run(open(createState(), "kreuzberg"), "Is there a balcony?", reply);
    assert.doesNotMatch(text, /this\W*page\W*:/i, mark);
    assert.match(text, /it is safe to pay\./, mark);
    assert.equal(last, text, mark);
    assert.equal(replaced, 0, mark);
  }
});
test("under the page's own lines, and between flats, only the page's lines carry the mark", { timeout: 8000 }, async () => {
  for (const [state, question] of [[open(createState(), "kreuzberg"), "Is it quiet?"], [all(), "Which flat is the cheapest?"]]) {
    const { text } = await run(state, question, "This page: it picks Karlshorst.");
    assert.doesNotMatch(text, /This page: it picks Karlshorst/, question);
    assert.match(text, /^This page: /, question);
  }
});
