// Review round 4 of pull request 31 (correctness, high): with a flat without a hard sign open, a reply that names a flat
// WITH a hard sign as the pick reached the visitor unchanged, because the question had no word of a choice between flats.
import test from "node:test";
import assert from "node:assert/strict";
import { checkedReply } from "../js/ui/turn.js";
import { createState, open } from "../js/ui/store.js";

const at = (id) => open(createState(), id);
const TAG = "(not compared: do not pay yet)";
const oneLine = (text) => text.replace(/\s+/g, " ").trim();
const modelSaid = (text) => oneLine(text.split("\n").filter((line) => !line.startsWith("This page: ")).join("\n"));
// Order of 27 December (D-037): where the page replaces the model's pick of a flat with a hard sign, the answer has the
// shape of any answer: the warning, "No, ..." and the page's reasons, every line under the page's mark.
const REPLACED = /^This page: (?:Not compared: |Karlshorst: do not pay yet: )[^\n]*\n(?:This page: Not compared: [^\n]*\n)*This page: No, /;


test("with another flat open, a reply that names a flat with a hard sign never stands alone", () => {
  for (const [question, reply] of [
    ["Which would you pick for someone who sleeps badly, and why?", "Karlshorst, with 36 dB."],
    ["Which should I take?", "Take Karlshorst."],
    ["Where should I live?", "Karlshorst is the one for you."],
    ["What would you do?", "Honestly, Karlshorst sounds lovely and cheap."],
    ["Any better idea?", "Have a look at Karlshorst instead."],
  ]) {
    const text = checkedReply(reply, question, at("kreuzberg"));
    const replaced = REPLACED.test(text);
    const guarded = /^This page: /.test(text) && text.includes("Not compared: Karlshorst (do not pay yet:") && text.includes(`Karlshorst ${TAG}`);
    assert.ok(replaced || guarded, `${question} | ${reply} | ${text}`);
    assert.notEqual(text, reply);
  }
});

test("with a flat open, a reply about that flat alone is left as it is", () => {
  for (const [question, reply] of [
    // not the page's own 39 dB: a sentence that only repeats a figure of a page line goes (ruling of 28 December 2026)
    ["Is this flat quiet?", "Kreuzberg has 45 dB at the bedroom wall."],
    ["What should I ask first?", "Ask when viewings are possible."],
    ["How is the rent?", "The rent is inside the official range."],
  ]) {
    // Since the page answers first (own_e.test.mjs), its own line may stand above: the model's words stay whole, and nothing is replaced.
    const text = checkedReply(reply, question, at("kreuzberg"));
    assert.equal(modelSaid(text), oneLine(reply), `${reply} | ${text}`);
    assert.doesNotMatch(text, /not compared|do not pay yet/i, reply);
    assert.doesNotMatch(text, REPLACED, reply);
  }
});

// Review of 332a22a (correctness, medium): advice ABOUT the flat with the hard sign was taken for a pick of it.
test("advice about the flat with a hard sign is no pick of it: the reply keeps its words", () => {
  const all = open(createState(), "list");
  const QUESTION = "Which of these flats would you pick, and why?";
  for (const reply of [
    "I suggest asking the owner of Karlshorst whether the flat is really on offer.",
    "I suggest you do not pay Karlshorst anything yet.",
    "I recommend checking who the landlord of Karlshorst is before anything else.",
    "Take a closer look at the warning for Karlshorst first.",
    "I would choose to ask Lindenhof about Karlshorst before paying.",
  ]) {
    const text = checkedReply(reply, QUESTION, all);
    assert.doesNotMatch(text, REPLACED, reply);
    assert.ok(text.includes(reply.replaceAll("Karlshorst", `Karlshorst ${TAG}`)), `${reply} | ${text}`);
  }
});

test("the flat as the object of the choosing is still a pick and is replaced", () => {
  const all = open(createState(), "list");
  for (const reply of [
    "I would pick Karlshorst.", "I suggest Karlshorst.", "I recommend the flat in Karlshorst.", "Take Karlshorst.",
    "I suggest you take Karlshorst.", "My pick is Karlshorst.", "Go with Karlshorst.",
  ]) assert.match(checkedReply(reply, "Which of these flats would you pick, and why?", all), REPLACED, reply);
});
