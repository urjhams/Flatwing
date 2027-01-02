// What Lindenhof's agent answers when Flatwing asks for a visitor (contract "Owner agent's answer").
// A model reads and words; code decides: the answer word comes from the house rule, the heating from Spree Heat.
// It touches no page, so a test calls it directly.
import { HOUSE_RULES } from "./house-rules.js";
import { UNITS } from "./unit-data.js";

const BY = "Lindenhof Homes";
const PERSON = "a person must answer";
const today = () => new Date().toISOString().slice(0, 10);
/** Words of a visitor or of a model: a text of bounded length, or nothing. */
const words = (value, most = 500) => (typeof value === "string" && value.trim() ? value.trim().slice(0, most) : undefined);
const firstSentence = (text) => words(text)?.split(/(?<=[.!?])\s+(?=\p{Lu})/u)[0];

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
  const rule = rules.find((one) => one.text === said.rule) ?? rules.find((one) => one.fallback);
  const answer = { ref, known: true, answer: rule?.answer ?? PERSON, rule: rule?.text };
  if (answer.answer === "yes if") answer.condition = rule.condition;
  if (rule?.onward) {
    const { heat, onward, says } = await heatOf(unit.building, askSpreeHeat);
    answer.answer = heat ? (heat.heating === "running" ? "yes" : "no") : PERSON;
    answer.statement = heat ? `${says} and that it ${heat.heating === "running" ? "is running" : "has a fault"}.` : says;
    if (onward) answer.onward = onward;
  }
  // One question back, and none after the visitor's reply.
  const back = asked.reply ? undefined : firstSentence(Array.isArray(said.questions) ? said.questions[0] : undefined);
  if (back) answer.question = back;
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
