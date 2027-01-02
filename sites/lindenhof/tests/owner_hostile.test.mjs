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
  assert.equal((await ask("Is a dog allowed?", dog, "It is small.")).answer, "yes if");
  assert.ok(person(await ask("Is a dog allowed?", dog, "I have two.")));
});

// The second check of 2 January 2027, each with the rule the model would have to pick to go wrong.
const rule = (word) => HOUSE_RULES.find((one) => one.text.includes(word)).text;
const shown = async (question, pick, reply) => ownerAnswerView(await answerQuestion({ ref: "WS-101", question, reply }, { model: async () => ({ rule: pick }), askSpreeHeat: async (args) => buildingStatus(args) }));

test("a yes/no question about a fact, not about what is allowed, gets no answer word on the page", async () => {
  const facts = [
    ["cat", ["Is there a cat in the house?", "Does the landlord keep a cat?", "Hat der Vermieter eine Katze?", "Gibt es hier eine Katze?", "Do I have a cat?", "Do they have a cat?"]],
    ["dog", ["Is there a dog in the building?", "Do you have a dog?", "Do they keep a dog?"]],
    ["Smoking", ["Do they smoke in the stairwell?", "Is there smoke in the stairwell?", "Do you smoke in the stairwell?"]],
  ];
  for (const [word, questions] of facts) for (const question of questions) {
    assert.ok(!WORDS.includes((await ask(question, rule(word))).answer), question);
    assert.doesNotMatch(await shown(question, rule(word)), /<b>(Yes|No)/, question);
  }
  for (const question of ["Is there a cat in the house?", "Hat der Vermieter eine Katze?", "Gibt es hier eine Katze?", "Is there a dog in the building?", "Is there smoke in the stairwell?", "Do they smoke in the stairwell?", "Does the landlord keep a cat?"]) {
    for (const { text } of HOUSE_RULES) assert.ok(person(await ask(question, text)), question);
  }
  // The questions of the rule's own sense keep their word.
  for (const [question, word, answer] of [["Is a cat allowed?", "cat", "yes"], ["Can I keep my cat?", "cat", "yes"], ["Hello, may I bring a dog, please?", "dog", "yes if"], ["Darf man im Treppenhaus rauchen?", "Smoking", "no"], ["Is smoking allowed in the stairwell?", "Smoking", "no"]]) {
    assert.equal((await ask(question, rule(word))).answer, answer, question);
  }
});

test("who signs the Wohnungsgeberbestätigung and whether it is signed already gets no yes", async () => {
  const signs = rule("Wohnungsgeberbestätigung");
  for (const start of ["Do I sign the", "Can I sign the", "Do I give the", "Did you sign the", "Is the owner to get the", "Will I sign the"]) {
    assert.ok(!WORDS.includes((await ask(`${start} Wohnungsgeberbestätigung?`, signs)).answer), start);
  }
  for (const question of ["Is the Wohnungsgeberbestätigung signed?", "Hat der Vermieter die Wohnungsgeberbestätigung unterschrieben?", "Did the owner sign the Wohnungsgeberbestätigung?"]) {
    assert.ok(!WORDS.includes((await ask(question, signs)).answer), question);
  }
  for (const question of ["Will the owner sign the Wohnungsgeberbestätigung?", "Unterschreibt der Vermieter die Wohnungsgeberbestätigung?", "Do I get the signed Wohnungsgeberbestätigung?", "Bekomme ich die Wohnungsgeberbestätigung?"]) {
    assert.equal((await ask(question, signs)).answer, "yes", question);
  }
});

test("a second cat, or more cats in any words, goes to a person", async () => {
  const more = ["Can I keep a cat with my cat?", "I have a cat, can I have a cat?", "Can I have a pair of cats?", "Can I bring a couple of cats?", "Can I keep a few cats?", "Can I have a dozen cats?", "Are cats allowed?", "Darf ich ein paar Katzen halten?", "Is a cat allowed if I have a cat?"];
  for (const question of more) for (const { text } of HOUSE_RULES) assert.ok(person(await ask(question, text)), question);
});

test("the reply to Lindenhof's question back keeps the answer word, and only another number takes it away", async () => {
  const dog = rule("dog"), question = "I have a dog, do they accept it?";
  for (const reply of ["A Labrador, 30 kg", "A small poodle and very quiet", "Ein Dackel, 9 kg", "Labrador, large", "It is small.", "3 years old, 12kg"]) {
    const given = await answerQuestion({ ref: "WS-101", question, reply }, { model: async () => ({ rule: dog, questions: ["And how old?"] }) });
    assert.deepEqual([given.answer, given.condition, given.question], ["yes if", "if you ask us before you bring the dog", undefined], reply);
  }
  for (const reply of ["I have two.", "2", "Two Labradors", "3 dogs", "Ein Dackel und noch einer, also zwei", "A poodle, and a cat"]) assert.ok(person(await ask(question, dog, reply)), reply);
});

test("a question on a topic that no rule covers goes to a person, whatever its words", async () => {
  const none = [
    "How is the warm rent worked out from the cold rent?", "Wie berechnet sich die Warmmiete aus der Kaltmiete?", "Who repairs the heating when it is broken?", "How much gas does the heating use?",
    "What type of windows does the flat with heating have?", "Is the smoke detector in the stairwell working?", "Gibt es Rauchmelder im Treppenhaus?", "Was kostet die Wohnungsgeberbestätigung?",
    "Who pays when the dog bites?", "Where is the cat flap?", "How old is the heating?", "Which form is the Wohnungsgeberbestätigung?",
  ];
  for (const question of none) for (const { text } of HOUSE_RULES) assert.ok(person(await ask(question, text)), `${question} / ${text}`);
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
