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

// Another number than one, or a second thing asked: in doubt.
const DOUBT = /\d|\b(two|three|four|five|six|several|many|both|second|another|more|zwei|drei|vier|fünf|sechs|mehrere|viele|beide|zweite\w*|weitere\w*|mehr|and|or|also|plus|und|oder|auch|außerdem|sowie)\b/i;
const WH = /\b(how|what|when|which|who|whom|whose|where|why|tell|explain|describe|wie|wieso|weshalb|was|wann|welche\w*|wer|wem|wen|wo|woher|wohin|warum|wieviel|sag\w*|erklär\w*|erzähl\w*)\b/i;
const YES_NO = /^(is|are|am|do|does|did|can|could|may|might|will|would|shall|should|has|have|ist|sind|darf|dürfen|kann|können|wird|werden|hat|haben|gibt|funktioniert|läuft|geht|bekomme|bekommen|unterschreibt|unterschreiben)(?![\p{L}\p{N}])/iu;
// Everyday words a yes/no question may hold. None of them asks how, what or when, says a number over one or turns the sense round.
export const COMMON = new Set("i we you they he she it my our me us the a an one is are am do does did can could may might will would shall should has in at with for of there here this that flat apartment house building please hello hi lindenhof owner landlord ich wir sie er es man mein meine meinen meiner unser unsere der die das den dem ein eine einen einer ist sind darf dürfen kann können wird werden hat gibt im mit für bei hier da diese dieser wohnung haus bitte hallo vermieter".split(" "));
const clauses = (text) => text.split(/[,.;:!?]+/).map((one) => one.trim()).filter(Boolean);
const tokens = (text) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const covers = (rule, question) => Boolean(rule.about?.length) && rule.about.every((one) => one.test(question)) && !rule.not?.test(question);

/**
 * The model's pick, held against the question: { rule, word }. `rule` is missing when the pick is the fallback, does not
 * fit the question, or the question is in doubt (another number, two questions, a second rule's topic). `word` is true
 * when the rule's answer word may stand before it: a yes/no question of everyday words and the rule's own words only.
 * ponytail: lists of words, so an unusual wording loses the answer word or goes to a person; it never gains one.
 */
function held(rule, rules, question, reply = "") {
  const all = `${question} ${reply}`, parts = clauses(question);
  if (!rule || rule.fallback || !covers(rule, question) || DOUBT.test(all)) return {};
  if (rules.some((other) => other !== rule && covers(other, question))) return {};
  if (parts.filter((part) => YES_NO.test(part) || WH.test(part)).length > 1) return {};
  return { rule, word: YES_NO.test(parts.at(-1)) && tokens(all).every((one) => COMMON.has(one) || rule.words?.includes(one)) };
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
