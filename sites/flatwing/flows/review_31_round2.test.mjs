// Review round 2 of pull request 31. Each test is one finding, in the finding's own words. The model is a stand-in; no network.
import test from "node:test";
import assert from "node:assert/strict";
import { checkedReply } from "../js/ui/turn.js";
import { createState, open } from "../js/ui/store.js";

const at = (id) => open(createState(), id);
const all = () => at("list");
const TAG = " (not compared: do not pay yet)";
const PICK = "Which of these flats would you pick for someone who sleeps badly, and why?";
/** The model's words as they stand under the page's own lines, without the page's tags. */
const words = (text) => (text.startsWith("This page: ") ? text.slice(text.indexOf("\n\n") + 2) : text).replaceAll(TAG, "");

// A1, D-017
test("a flat that is denied or warned against is not the pick: the reply keeps its words", () => {
  for (const reply of [
    "I would not pick Karlshorst because you would pay before you see it. I pick Kreuzberg.",
    "Karlshorst has a low floor. I would not choose it. I pick Kreuzberg.",
    "Avoid Karlshorst. It asks for money first. Kreuzberg is my pick.",
    "Not Karlshorst: it asks for money first. My pick is Marzahn.",
    "Do not pay anything for Karlshorst. Karlshorst has 36 dB. Take Marzahn.",
    "Karlshorst looks cheap. I pick Kreuzberg.",
  ]) assert.equal(words(checkedReply(reply, PICK, all())), reply, reply);
});

test("a denial of another flat does not excuse the pick of the flat with a hard sign", () => {
  for (const reply of ["I would not pick Marzahn. I pick Karlshorst.", "Not Marzahn: Karlshorst is the best."]) {
    assert.match(checkedReply(reply, PICK, all()), /^The page replaced/, reply);
  }
});

// A2
test("with a flat with a hard sign open, it, this flat and a leading Yes mean that flat", () => {
  const state = at("karlshorst");
  for (const [question, reply] of [
    ["Should I take it?", "Yes, take it."], ["Is this a good flat?", "I recommend it."], ["What do you think?", "I would take this flat."],
    ["Should I view this one?", "Yes."], ["Can I pay the deposit now?", "Yes, that is usual."], ["Is it worth it?", "You should take this one."],
  ]) assert.match(checkedReply(reply, question, state), /^The page answered this, not the assistant/, reply);
  for (const [question, reply] of [
    ["Should I take it?", "No, do not take it."], ["Should I take it?", "I would not take it."], ["Should I pay now?", "Yes, but do not pay yet."],
    ["Does it have a lift?", "Yes, the listing names a lift."], ["What should I ask?", "Before you take it, ask who the landlord is."],
  ]) assert.doesNotMatch(checkedReply(reply, question, state), /The page answered this/, reply);
});

// A3
test("a first sentence that says nothing does not make a request for the address an answer", () => {
  for (const reply of [
    "I need more information. Please provide the address.", "Sure. Please paste the listing.", "Of course. Could you send me the listing text?",
    "To help you: please share the address of the flat.", "I need more details to answer. Which flat are you asking about?",
  ]) assert.match(checkedReply(reply, "Is this flat quiet?", at("kreuzberg")), /^The page answered this/, reply);
});

// A4, D-017
const ODD = [
  "Karlshorst, hands down.", "Go Karlshorst!", "Sleepers win at Karlshorst.", "For your ears: Karlshorst all the way.", "Nothing beats Karlshorst at night.",
  "Marzahn can wait; Karlshorst is where you should live.", "Put your money on Karlshorst.", "If it were me: Karlshorst.", "Karlshorst gets my vote, and Karlshorst again tomorrow.", "Ab nach Karlshorst.",
];
test("ten odd recommendations of the flat with the hard sign never stand alone", () => {
  for (const reply of ODD) {
    const text = checkedReply(reply, PICK, all());
    if (text.startsWith("The page replaced")) continue; // a check knew it after all
    assert.match(text, /^This page: [^\n]*(Marzahn|Kreuzberg)[^\n]*\nThis page: Not compared: Karlshorst \(do not pay yet: [^)\n]+\)\n\n/, reply);
    assert.equal(text.slice(text.indexOf("\n\n") + 2), reply.replaceAll("Karlshorst", "Karlshorst" + TAG), reply);
  }
});

test("where no flat can be picked the page's line says why; with no hard sign nothing is added", () => {
  const state = all(), only = { ...state, flats: state.flats.filter((f) => f.id === "karlshorst") };
  assert.match(checkedReply("A dream of a place.", PICK, only), /^This page: it picks no flat: every flat has a hard sign or is ruled out\./);
  const fair = { ...state, flats: state.flats.filter((f) => f.id !== "karlshorst") };
  for (const reply of ODD) assert.equal(checkedReply(reply, PICK, fair), reply);
  assert.equal(checkedReply("Marzahn, hands down.", "Is this flat quiet?", at("marzahn")), "Marzahn, hands down.");
});

test("with a flat with a hard sign open, the page's warning stands above every reply about it", () => {
  for (const reply of ["Karlshorst has 36 dB at night.", "A dream of a place."]) {
    const text = checkedReply(reply, "How is this flat?", at("karlshorst"));
    assert.match(text, /^This page: Karlshorst: do not pay yet: [^\n]+\n\n/);
    assert.equal(text.slice(text.indexOf("\n\n") + 2), reply);
  }
});
