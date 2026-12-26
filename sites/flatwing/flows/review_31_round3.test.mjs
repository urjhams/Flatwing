// Review round 3 of pull request 31. Each test is one finding, in the finding's own words. The model is a stand-in; no network.
import test from "node:test";
import assert from "node:assert/strict";
import { pageData } from "../agents/site-actions.js";
import { checkedReply, turnLlm } from "../js/ui/turn.js";
import { connect } from "../agents/page_link.js";
import { createState, listed, open } from "../js/ui/store.js";

const at = (id) => open(createState(), id);
const PICK_LINE = /Name one pick, or why not/;

// 1, D-017
const PLAIN = [
  "What do I need to register?", "What does warm rent mean?", "How does the rent check work?", "What is a Schufa report?", "Hello!",
  "How much deposit is usual?", "Can I keep a cat in Berlin?", "What is the night noise figure?", "Where does the city's data come from?", "How do I write to an owner?",
];
test("a question that chooses nothing, answered without a flat's name, gets no page line", () => {
  for (const state of [at("list"), createState()]) for (const question of PLAIN) {
    const reply = "A short plain answer.";
    assert.equal(checkedReply(reply, question, state), reply, question);
  }
});

test("a question that chooses, or a reply that names a flat, keeps the page's lines", () => {
  for (const question of ["Which would you pick?", "What is best?", "Rank them.", "Kreuzberg or Marzahn?"]) {
    assert.match(checkedReply("A short plain answer.", question, at("list")), /^This page: /, question);
  }
  assert.match(checkedReply("Marzahn is calm.", "Tell me about the nights.", at("list")), /^This page: /);
});

test("the model is told to name one pick only for a question that chooses", { timeout: 8000 }, async (t) => {
  const state = at("list");
  connect({ get: () => state });
  t.after(() => connect(null));
  const sent = async (question) => {
    let got;
    await turnLlm({ chat: async (request) => (got = request) }).chat({ tools: [{ function: { name: "website_get_comparison" } }], messages: [{ role: "user", content: question }] });
    return got.messages[0].content;
  };
  assert.match(await sent("Which would you pick?"), PICK_LINE);
  assert.doesNotMatch(await sent("What do I need to register?"), PICK_LINE);
  assert.match(await sent("What do I need to register?"), /All flats is open/);
  assert.match(pageData(state), PICK_LINE);
  assert.ok(listed(state).length);
});

// 3
test("a cautious sentence about the flat with a hard sign is no recommendation", () => {
  const state = at("karlshorst");
  for (const reply of [
    "You should view it only after the company confirms.", "You can view it, but not before the company has answered.",
    "You could rent it once the company confirms the offer.", "I would take it if the company confirms it is theirs.", "Yes, but only after the owner confirms.",
  ]) assert.doesNotMatch(checkedReply(reply, "Should I view this one?", state), /^The page answered this/, reply);
  for (const reply of ["You should view it.", "Yes, take it.", "Only one thing: you should take it."]) {
    assert.match(checkedReply(reply, "Should I view this one?", state), /^The page answered this/, reply);
  }
});
