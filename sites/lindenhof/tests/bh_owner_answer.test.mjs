// BH-200 to BH-204 and BH-208: Lindenhof answers a question from its own house rules. The model is a stand-in.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "../../../scripts/waiting.mjs";

const { cases } = JSON.parse(readFileSync(new URL("./fixtures/owner_answer.json", import.meta.url), "utf8"));
const ANSWERS = ["yes", "yes if", "no", "a person must answer"];
const DOG = "I have a dog, do they accept it?";
const NOW = Date.parse("2026-12-31T12:00:00Z");

const owner = () => import("../owner-answer.js");
const houseRules = () => import("../house-rules.js");
/** A stand-in for the model: it returns these fixed words and keeps what it got. */
const standIn = (words) => {
  const model = async (input) => { model.calls.push(input); return structuredClone(words); };
  model.calls = [];
  return model;
};
/** Invented rules, one for each answer, each with a question that it answers. */
const RULES = [
  { text: "You may paint the walls.", answer: "yes", about: [/paint/i], words: ["paint", "walls"], asks: /^may i paint the walls$/, ask: "May I paint the walls?" },
  { text: "A dog is allowed if you ask us first.", answer: "yes if", condition: "if you ask us first", about: [/dog/i], words: ["have", "dog", "accept", "they"], asks: /^i have a dog do they accept it$/, ask: DOG },
  { text: "No smoking in the stairwell.", answer: "no", about: [/smok/i], words: ["smoke", "stairwell"], asks: /^may i smoke in the stairwell$/, ask: "May I smoke in the stairwell?" },
  { text: "A person of our team answers every other question.", answer: "a person must answer", fallback: true, ask: DOG },
];

test("BH-200 Lindenhof's agent answers the dog question from its own house rules", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: NOW });
  const { answerQuestion } = await owner();
  const { HOUSE_RULES } = await houseRules();
  const rule = HOUSE_RULES.find((one) => /\bdog\b/i.test(one.text));
  assert.ok(rule, "a house rule speaks of a dog");
  const given = await answerQuestion({ ref: "WS-101", question: DOG }, { model: standIn({ rule: rule.text }) });
  assert.equal(given.ref, "WS-101");
  assert.equal(given.known, true);
  assert.ok(ANSWERS.includes(given.answer), given.answer);
  assert.equal(given.rule, rule.text, "the rule, letter for letter");
  assert.equal(given.by, "Lindenhof Homes");
  assert.equal(given.as_of, "2026-12-31");
});

test("BH-201 code takes the answer from the rule, not from the model's words", async () => {
  const { answerQuestion } = await owner();
  const picked = (rule, words = {}) => answerQuestion({ ref: "WS-101", question: rule.ask }, { model: standIn({ rule: rule.text, ...words }), rules: RULES });
  assert.equal((await picked(RULES[2], { answer: "yes", words: "yes" })).answer, "no");
  for (const rule of RULES) {
    const given = await picked(rule, { condition: "made up by the model" });
    assert.equal(given.answer, rule.answer);
    assert.equal(given.rule, rule.text);
    assert.equal(given.condition, rule.answer === "yes if" ? rule.condition : undefined);
  }
});

test("BH-202 with no rule, a person must answer", async () => {
  const { answerQuestion } = await owner();
  const { HOUSE_RULES } = await houseRules();
  const fallback = HOUSE_RULES.find((one) => one.fallback);
  assert.ok(fallback, "a house rule says who answers when no other rule covers the question");
  for (const words of [{ rule: null }, { rule: "Every dog is welcome, always.", answer: "yes" }]) {
    const given = await answerQuestion({ ref: "WS-101", question: "May I keep bees?" }, { model: standIn(words) });
    assert.equal(given.answer, "a person must answer");
    assert.equal(given.rule, fallback.text);
  }
});

test("BH-203 Lindenhof asks one question back, and none after the reply", async () => {
  const { answerQuestion } = await owner();
  const questions = ["How big is your dog?", "How old is your dog?"];
  const model = standIn({ rule: RULES[1].text, questions });
  const first = await answerQuestion({ ref: "WS-101", question: DOG }, { model, rules: RULES });
  assert.equal(first.question, questions[0]);
  const second = await answerQuestion({ ref: "WS-101", question: DOG, reply: "It is small." }, { model, rules: RULES });
  assert.equal(second.question, undefined);
});

test("BH-204 Lindenhof does not know WS-102, and the model is not asked", async () => {
  const { answerQuestion } = await owner();
  const model = standIn({ rule: RULES[0].text });
  assert.deepEqual(await answerQuestion({ ref: "WS-102", question: DOG }, { model, rules: RULES }), cases.unknown);
  assert.equal(model.calls.length, 0);
});

test("BH-208 Lindenhof says whether it signs the Wohnungsgeberbestätigung", async () => {
  const { answerQuestion } = await owner();
  const { HOUSE_RULES } = await houseRules();
  const rule = HOUSE_RULES.find((one) => one.text === "You get the signed Wohnungsgeberbestätigung on the day you move in.");
  assert.ok(rule, "a house rule speaks of the Wohnungsgeberbestätigung");
  assert.equal(rule.answer, "yes");
  const question = "Will the owner sign the Wohnungsgeberbestätigung?";
  const given = await answerQuestion({ ref: "WS-101", question }, { model: standIn({ rule: rule.text }) });
  // The run has its own day.
  assert.deepEqual(given, { ...cases.signs, as_of: new Date().toISOString().slice(0, 10) });
  // Who the visitor is goes to Ankommen only: the owner's agent neither hands it on nor shows it.
  const private_ = { group: "non_eu", activity: "student", rent_limit: 987, phone: "0170 1234567", email: "max@example.org" };
  const model = standIn({ rule: rule.text });
  const more = await answerQuestion({ ref: "WS-101", question, ...private_ }, { model });
  assert.deepEqual(more, given);
  assert.ok(model.calls.length > 0, "the model was not asked");
  for (const word of Object.values(private_).map(String)) assert.ok(!JSON.stringify([model.calls, more]).includes(word), `handed on: ${word}`);
  assert.deepEqual(await answerQuestion({ ref: "WS-102", question }, { model: standIn({ rule: rule.text }) }), cases.unknown);
});

const HEATING = "Does the heating work?";
/** The house rule that says Spree Heat answers for the heating. */
const onwardRule = async () => {
  const { HOUSE_RULES } = await houseRules();
  const rule = HOUSE_RULES.find((one) => one.onward === true);
  assert.ok(rule, "a house rule is marked onward");
  assert.equal(rule.text, "Spree Heat answers every question about the heating.");
  return rule;
};
/** A stand-in for Spree Heat: it keeps what it got. */
const spree = (give) => {
  const ask = async (input) => { ask.calls.push(input); return give(); };
  ask.calls = [];
  return ask;
};
const heat = (heating) => () => ({ building: "LH-1", known: true, kind: "gas", heating, since: null, by: "Spree Heat", as_of: "2026-12-30" });

test("BH-212 for a question about the heating, Lindenhof asks Spree Heat with the building code alone, and the answer carries onward", async () => {
  const { answerQuestion } = await owner();
  const { HOUSE_RULES } = await houseRules();
  const rule = await onwardRule();
  for (const [heating, answer] of [["running", "yes"], ["fault", "no"]]) {
    const askSpreeHeat = spree(heat(heating));
    const given = await answerQuestion({ ref: "WS-101", question: HEATING }, { model: standIn({ rule: rule.text }), askSpreeHeat });
    assert.deepEqual(askSpreeHeat.calls, [{ building: "LH-1" }]);
    assert.equal(given.answer, answer);
    assert.deepEqual(given.onward, { by: "Spree Heat", as_of: "2026-12-30" });
    assert.match(given.statement, /Spree Heat/);
    assert.match(given.statement, /2026-12-30|30 December 2026/);
    assert.equal(given.rule, rule.text);
    assert.equal(cases.heating_question.rule, rule.text);
  }
  const askSpreeHeat = spree(heat("running"));
  const dog = HOUSE_RULES.find((one) => /\bdog\b/i.test(one.text));
  const given = await answerQuestion({ ref: "WS-101", question: DOG }, { model: standIn({ rule: dog.text }), askSpreeHeat });
  assert.equal(askSpreeHeat.calls.length, 0);
  assert.ok(!("onward" in given), "no onward");
});

test("BH-212 when Spree Heat does not know or does not answer, a person must answer and no kind of heating is named", async () => {
  const { answerQuestion } = await owner();
  const rule = await onwardRule();
  for (const give of [() => ({ building: "LH-1", known: false }), () => { throw new Error("down"); }]) {
    const given = await answerQuestion({ ref: "WS-101", question: HEATING }, { model: standIn({ rule: rule.text }), askSpreeHeat: spree(give) });
    assert.equal(given.answer, "a person must answer");
    assert.match(given.statement, /Spree Heat/);
    assert.doesNotMatch(JSON.stringify(given), /\bgas\b|district heating/i);
  }
  const model = standIn({ rule: rule.text });
  const askSpreeHeat = spree(heat("running"));
  assert.deepEqual(await answerQuestion({ ref: "WS-102", question: HEATING }, { model, askSpreeHeat }), cases.unknown);
  assert.deepEqual([model.calls.length, askSpreeHeat.calls.length], [0, 0]);
});
