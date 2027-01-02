// The fault of 2 January 2027: "How is the cold rent worked out?" got "Yes. Spree Heat says ... gas heating".
// Here the stand-in model is hostile: it picks every rule for every question. Code alone lets no wrong answer through.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { HOUSE_RULES } from "../house-rules.js";
import { answerQuestion, COMMON } from "../owner-answer.js";
import { buildingStatus } from "../../spree-heat/heat-data.js";
import { ownerAnswerView } from "../../flatwing/js/ui/views/owner_answer.js";

const { ready, free } = JSON.parse(readFileSync(new URL("./fixtures/owner_expected.json", import.meta.url), "utf8"));
const FALLBACK = HOUSE_RULES.find((rule) => rule.fallback).text;
const WORDS = ["yes", "yes if", "no"];
const ask = async (question, pick, reply) => {
  const given = await answerQuestion({ ref: "WS-101", question, reply }, { model: async () => ({ rule: pick, questions: ["Yes."] }), askSpreeHeat: async (args) => buildingStatus(args) });
  return { rule: given.rule, answer: given.answer, statement: given.statement, question: given.question };
};
const person = (given) => given.answer === "a person must answer" && given.rule === FALLBACK && !given.statement;

test("the list holds every ready question of Flatwing, and ten free ones", () => {
  const source = readFileSync(new URL("../../flatwing/js/tasks/questions.js", import.meta.url), "utf8");
  assert.deepEqual(ready.map((one) => one.question).sort(), [...source.matchAll(/"([^"\n]+\?)"/g)].map((found) => found[1]).sort());
  assert.equal(free.length, 10);
});

test("whatever rule the model picks, each question gets its own rule or a person, never another rule or a wrong word", async () => {
  for (const { question, rule, answer } of [...ready, ...free]) {
    for (const { text } of HOUSE_RULES) {
      const given = await ask(question, text);
      if (text === rule) {
        assert.deepEqual([given.rule, given.answer], [rule, answer], question);
        assert.equal(given.question, undefined, "words of the model that are no question are not shown");
      } else assert.ok(person(given), `${question} / ${text}: ${JSON.stringify(given)}`);
    }
  }
});

test("the first ready question gets the cold rent's rule and no yes, and the heating rule is not believed", async () => {
  const question = "How is the cold rent worked out?";
  const rent = HOUSE_RULES.find((rule) => /cold rent/.test(rule.text)), heating = HOUSE_RULES.find((rule) => rule.onward);
  assert.ok(person(await ask(question, heating.text)));
  assert.deepEqual(await ask(question, rent.text), { rule: rent.text, answer: undefined, statement: undefined, question: undefined });
  assert.doesNotMatch(rent.text, /\d|€/, "the rule names no amount");
  for (const none of ["Is the cold rent fair?", "What is the Kaltmiete?", "How high is the warm rent?", "Was kostet die Warmmiete?", "Does the hot water work?", "Is the heating in the cold rent?", "What are the heating costs?"]) {
    assert.ok(person(await ask(none, heating.text)), none);
  }
});

test("a how, what, when, which, who, where or why question never gets yes or no, in English or German", async () => {
  const starts = ["How", "What", "When", "Which", "Who", "Where", "Why", "Tell me", "Wie", "Was", "Wann", "Welche", "Wer", "Wo", "Warum"];
  const fits = ["is a dog allowed", "is a cat allowed", "is smoking allowed in the stairwell", "do I get the Wohnungsgeberbestätigung", "does the heating work", "is the cold rent worked out"];
  for (const start of starts) {
    assert.ok(!COMMON.has(start.toLowerCase()), start);
    for (const rule of HOUSE_RULES) {
      assert.ok(!rule.words?.includes(start.toLowerCase()), start);
      for (const rest of fits) for (const question of [`${start} ${rest}?`, `${start}, ${rest}?`, `${rest[0].toUpperCase()}${rest.slice(1)}, ${start.toLowerCase()}?`]) {
        assert.ok(!WORDS.includes((await ask(question, rule.text)).answer), `${question} / ${rule.text}`);
      }
    }
  }
});

test("a yes/no question against the rule's sense, with another number or with a second thing gets no wrong word", async () => {
  const none = [
    "Is smoking forbidden in the stairwell?", "Is smoking in the stairwell not allowed?", "Ist Rauchen im Treppenhaus verboten?", "Smoking in the stairwell is fine, isn't it?",
    "Is the heating broken?", "Isn't the heating working?", "Ist die Heizung kaputt?", "Is a dog not allowed?", "Does a cat cost extra?", "Is one cat too many?",
    "Can I bring two cats?", "Darf ich zwei Katzen halten?", "Are 3 dogs allowed?", "Is a second cat allowed?", "Are cats allowed?", "Sind Hunde erlaubt?",
    "Is a dog allowed and is there a lift?", "Is a dog allowed, is there a lift?", "Is a cat or a dog allowed?", "May I smoke on the balcony?", "Is smoking allowed?",
    "Will the owner refuse to sign the Wohnungsgeberbestätigung?", "Do I get the Wohnungsgeberbestätigung before I move in?",
  ];
  for (const question of none) for (const { text } of HOUSE_RULES) {
    assert.ok(!WORDS.includes((await ask(question, text)).answer), `${question} / ${text}`);
  }
  for (const question of ["Can I bring two cats?", "Is a cat or a dog allowed?", "Is a dog allowed, is there a lift?", "May I smoke on the balcony?", "Are 3 dogs allowed?"]) {
    for (const { text } of HOUSE_RULES) assert.ok(person(await ask(question, text)), question);
  }
  // The reply counts too: it can change what was asked.
  const dog = HOUSE_RULES.find((rule) => /dog/.test(rule.text)).text;
  assert.equal((await ask("Is a dog allowed?", dog)).answer, "yes if");
  assert.equal((await ask("Is a dog allowed?", dog, "It is small.")).answer, undefined);
  assert.ok(person(await ask("Is a dog allowed?", dog, "I have two.")));
});

test("a rule without the words of its topic is never used", async () => {
  const rules = [{ text: "Everything is allowed.", answer: "yes" }, HOUSE_RULES.find((rule) => rule.fallback)];
  const given = await answerQuestion({ ref: "WS-101", question: "Is a dog allowed?" }, { model: async () => ({ rule: rules[0].text }), rules });
  assert.deepEqual([given.answer, given.rule], ["a person must answer", FALLBACK]);
});

test("the page shows an answer without a word as the rule's sentence alone", async () => {
  const given = await answerQuestion({ ref: "WS-101", question: "How is the cold rent worked out?" }, { model: async () => ({ rule: HOUSE_RULES.find((rule) => /cold rent/.test(rule.text)).text }) });
  const shown = ownerAnswerView(given);
  assert.ok(shown.includes("We set the cold rent of a flat from its size and its condition."));
  assert.doesNotMatch(shown, /<b>|Yes|No\b|undefined/);
  assert.match(ownerAnswerView({ ...given, answer: "no" }), /<b>No\.<\/b>/);
});
