// What Lindenhof's agent answers when Flatwing asks for a visitor (contract "Owner agent's answer").
// A model reads and words; code decides: the answer word comes from the house rule, the heating from Spree Heat.
// The model's pick is held against the question first: in any doubt a person must answer.
// It touches no page, so a test calls it directly.
import { HOUSE_RULES } from "./house-rules.js";
import { UNITS } from "./unit-data.js";

const BY = "Lindenhof Homes";
const PERSON = "a person must answer";
const today = () => new Date().toISOString().slice(0, 10);
/** Words of a visitor or of a model: a text of bounded length, or nothing. */
const words = (value, most = 500) => (typeof value === "string" && value.trim() ? value.trim().slice(0, most) : undefined);
const firstSentence = (text) => words(text)?.split(/(?<=[.!?])\s+(?=\p{Lu})/u)[0];

// Another number than one: in doubt.
const MANY = "two|three|four|five|six|several|many|both|second|another|more|pair|couple|few|dozen|some|zwei|drei|vier|fünf|sechs|mehrere|viele|beide|zweite\\w*|weitere\\w*|mehr|paar|dutzend|einige";
// In the question every figure and every second thing asked is in doubt.
const DOUBT = new RegExp(`\\d|\\b(${MANY}|and|or|also|plus|und|oder|auch|außerdem|sowie)\\b`, "i");
// The reply answers Lindenhof's own question back ("What breed and size?"), so a weight or an age is no other number.
const REPLY_DOUBT = new RegExp(`\\b(${MANY})\\b|\\d+(?![\\d.,]*\\s*(kg|kilo\\w*|cm|lbs?|pounds?|years?|months?|weeks?|jahre?n?|monate?n?|wochen?)\\b)`, "i");
const WH = /\b(how|what|when|which|who|whom|whose|where|why|tell|explain|describe|wie|wieso|weshalb|was|wann|welche\w*|wer|wem|wen|wo|woher|wohin|warum|wieviel|sag\w*|erklär\w*|erzähl\w*)\b/i;
const YES_NO = /^(is|are|am|do|does|did|can|could|may|might|will|would|shall|should|has|have|ist|sind|darf|dürfen|kann|können|wird|werden|hat|haben|gibt|funktioniert|läuft|geht|bekomme|bekommen|unterschreibt|unterschreiben)(?![\p{L}\p{N}])/iu;
// Everyday words every question may hold. None names a thing, another person, a place, a number or a "not".
export const COMMON = new Set("i we you it my me the a an is are am do does can could may might will would shall should in at of for to about this that flat apartment please hello hi ich wir es man mir mein meine meinen der die das den dem ein eine einen ist sind darf dürfen kann können wird werden im bei für über diese dieser wohnung bitte hallo".split(" "));
const POLITE = ["please", "hello", "hi", "bitte", "hallo"];
const clauses = (text) => text.split(/[,.;:!?]+/).map((one) => one.trim()).filter(Boolean);
const tokens = (text) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const covers = (rule, question) => Boolean(rule.about?.length) && rule.about.every((one) => one.test(question)) && !rule.not?.test(question);

/**
 * The model's pick, held against the question: { rule, word }. `rule` is missing when the pick is the fallback, does not
 * fit the question, or the question is in doubt: another number, two questions, a second rule's topic, or one word that
 * is neither an everyday word, a question word nor a word of the rule. `word` is true when the rule's answer word may
 * stand before it: the question is one of the rule's own yes/no questions, word for word.
 * ponytail: lists of words and whole questions, so an unusual wording loses the answer word or goes to a person; it
 * never gains one. More wordings: add them to the rule's `asks` in house-rules.js.
 */
function held(rule, rules, question, reply = "") {
  const all = `${question} ${reply}`, parts = clauses(question), said = tokens(question);
  if (!rule || rule.fallback || !covers(rule, question) || DOUBT.test(question) || REPLY_DOUBT.test(reply)) return {};
  if (rules.some((other) => other !== rule && covers(other, all))) return {};
  if (parts.filter((part) => YES_NO.test(part) || WH.test(part)).length > 1) return {};
  if (!said.every((one) => COMMON.has(one) || rule.words?.includes(one) || WH.test(one))) return {};
  return { rule, word: Boolean(rule.asks?.test(said.filter((one) => !POLITE.includes(one)).join(" "))) };
}

/**
 * Asks Spree Heat with the building code alone. Its answer is another site's data, so only a day, a known kind and
 * "running" or "fault" are taken from it. `heat` is missing when it does not know the building or did not answer.
 */
async function heatOf(building, askSpreeHeat) {
  let got;
  try {
    got = await askSpreeHeat({ building });
  } catch {
    return { says: "Spree Heat did not answer." };
  }
  if (got?.known === false) return { says: `Spree Heat does not know building ${building}.` };
  const fine = got?.known === true && /^\d{4}-\d{2}-\d{2}$/.test(got.as_of) && /^[a-z ]{1,30}$/.test(got.kind) && ["running", "fault"].includes(got.heating);
  if (!fine) return { says: "Spree Heat did not answer." };
  const kind = got.kind.endsWith("heating") ? got.kind : `${got.kind} heating`;
  return { heat: got, onward: { by: "Spree Heat", as_of: got.as_of }, says: `Spree Heat says on ${got.as_of} that building ${building} has ${kind}` };
}

/**
 * F2 and step 1 of F5: an answer to a question. Only `ref`, `question` and `reply` are read from the request, and
 * the model gets the question, the reply and the rules' words, never the flat or anything else about the visitor.
 */
export async function answerQuestion({ ref, question, reply } = {}, { model, rules = HOUSE_RULES, askSpreeHeat } = {}) {
  const unit = UNITS.get(ref);
  if (!unit) return { ref, known: false };
  const asked = { question: words(question) ?? "", rules: rules.map((rule) => rule.text) };
  if (words(reply)) asked.reply = words(reply);
  let said = {};
  try {
    said = (await model(asked)) ?? {};
  } catch {
    // No model: no rule is picked, so a person must answer.
  }
  const { rule, word } = held(rules.find((one) => one.text === said.rule), rules, asked.question, asked.reply);
  if (!rule) return { ref, known: true, answer: PERSON, rule: rules.find((one) => one.fallback)?.text, by: BY, as_of: today() };
  // Without an answer word the rule's sentence is the answer: "How ...?" never gets "Yes." or "No.".
  const answer = { ref, known: true, rule: rule.text };
  if (word && rule.answer) answer.answer = rule.answer;
  if (answer.answer === "yes if") answer.condition = rule.condition;
  if (rule.onward) {
    const { heat, onward, says } = await heatOf(unit.building, askSpreeHeat);
    if (!heat) answer.answer = PERSON;
    else if (word) answer.answer = heat.heating === "running" ? "yes" : "no";
    else delete answer.answer;
    answer.statement = heat ? `${says} and that it ${heat.heating === "running" ? "is running" : "has a fault"}.` : says;
    if (onward) answer.onward = onward;
  }
  // One question back, and none after the visitor's reply.
  const back = asked.reply ? undefined : firstSentence(Array.isArray(said.questions) ? said.questions[0] : undefined);
  if (back?.endsWith("?")) answer.question = back;
  return { ...answer, by: BY, as_of: today() };
}

/**
 * F3: one statement about a claim that was sent with its evidence. For heating Spree Heat is asked and no model;
 * for every other kind the model words one sentence from the evidence and this flat's own data.
 */
export async function answerClaim({ ref, claim } = {}, { model, askSpreeHeat } = {}) {
  const unit = UNITS.get(ref);
  if (!unit) return { ref, known: false };
  const kind = words(claim?.kind, 40) ?? "";
  const answer = { ref, known: true, kind };
  if (kind === "heating") {
    const { heat, onward, says } = await heatOf(unit.building, askSpreeHeat);
    answer.statement = heat ? `${says}.` : says;
    if (onward) answer.onward = onward;
  } else {
    const evidence = Object.fromEntries(["quote", "kind", "data", "source", "date"].map((key) => [key, words(claim?.[key]) ?? null]));
    let said;
    try {
      said = firstSentence((await model({ claim: evidence, flat: { ref, ...unit } }))?.statement);
    } catch {
      // No model: no statement is made up.
    }
    // Nothing about another flat.
    const other = said?.match(/\b[A-Z]{2}-\d+\b/g)?.some((found) => found !== ref && found !== unit.building);
    answer.statement = said && !other ? said : "A person of our team must answer this.";
  }
  return { ...answer, by: BY, as_of: today() };
}
