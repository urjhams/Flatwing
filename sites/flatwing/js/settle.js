import { isDate } from "./directory.js";
import { isClear, LABELS } from "./ladder.js";

const CLAIM = "That is a claim, not proof.";
// How far an answer is trusted by where it came from. The words of a listing are trusted least,
// and a trial card never takes the place of what somebody else said.
const TRUST = { site: 3, card: 2, message: 1, visitor: 0.7, trial: 0.5, listing: 0 };

/** A number answers a question whose options all set the same one figure (the rent question: monthly_eur). */
function figure(question, value) {
  if (!question || !Number.isFinite(value) || value <= 0) return undefined;
  const [name, ...more] = new Set(question.options.flatMap((o) => Object.keys(o.sets)));
  return !more.length && question.options.every((o) => typeof o.sets[name] === "number") ? { [name]: value } : undefined;
}

/** `unit` marks what a company's check_unit answered about this flat number (ladder.js). */
export function settle(state, { flat: id, fact, value, source, by, date: dated, note, unit }) {
  // A date reaches the page and the assistant, so a text that is no date is none.
  const date = typeof dated === "string" && !isDate(dated) ? undefined : dated;
  // A note comes with what a company says for all its flats (ladder.js). That never says this one is on offer.
  if (fact === "genuine" && note) return state;
  // A reply with no text says nothing, so nothing is kept.
  if (typeof value === "string" && !value.trim()) return state;
  const target = state.flats.find((f) => f.id === id);
  // A question that was already answered is kept, so a later answer can correct the first one.
  const done = target?.closed?.[fact];
  const question = target?.open.find((q) => q.id === fact) ?? done;
  const sets = question?.options.find((o) => o.id === value)?.sets ?? figure(question, value);
  // Some answers cannot move what is held. They are kept apart, as a quote, once each.
  // A settled answer gives way only to a clear one from a place trusted at least as much (BH-012).
  // With no closed question an answer can still stand: a fact with no question, or a yes that is only a claim.
  // It stays against an unclear reply and against a weaker answer. A weaker "no" to a claim still counts.
  const held = target?.got?.[fact];
  if (held) {
    const heldClear = done || (question ? held.quote === undefined : held.unit || isClear(held.value));
    const clear = question ? !!sets : unit || isClear(value);
    const weaker = TRUST[source] < TRUST[held.source];
    if ((heldClear && !clear) || (weaker && (done || !question || !sets || (sets.genuine === true && heldClear)))) {
      const aside = { fact, quote: value, source, by, date, ...(LABELS[source] ? { label: LABELS[source] } : {}), ...(note ? { note } : {}) };
      if (target.apart?.some((a) => JSON.stringify(a) === JSON.stringify(aside))) return state;
      const kept = state.flats.map((flat) => (flat === target ? { ...flat, apart: [...(flat.apart ?? []), aside] } : flat));
      return { ...state, flats: kept, before: state };
    }
  }

  const flats = state.flats.map((flat) => {
    if (flat !== target) return flat;
    // BH-030: only the company's own site can say that a flat is really on offer.
    const claim = sets?.genuine === true && source !== "site";
    const entry = { value, source, by, date, ...(LABELS[source] ? { label: LABELS[source] } : {}), ...(note ? { note } : {}), ...(claim ? { note: CLAIM } : {}), ...(unit ? { unit } : {}), ...(sets ? {} : { quote: value }) };
    const answered = { ...flat, got: { ...flat.got, [fact]: entry } };
    if (!sets || (claim && !done)) return answered;
    const facts = { ...flat.facts };
    if (claim) {
      // A claim that corrects a "no" takes the failed gate away and opens the question again.
      for (const name of Object.keys(sets)) delete facts[name];
      const { [fact]: _, ...closed } = flat.closed;
      return { ...answered, facts, open: [done, ...flat.open], closed };
    }
    // The listing's own figures go: where the answer's side has none, none is left.
    if (held?.source === "listing") for (const name of question.options.flatMap((o) => Object.keys(o.sets))) if (!(name in sets)) delete facts[name];
    for (const [name, v] of Object.entries(sets)) facts[name] = { ...facts[name], value: v, by };
    return { ...answered, facts, open: flat.open.filter((q) => q.id !== fact), closed: { ...flat.closed, [fact]: question } };
  });
  return { ...state, flats, before: state };
}

export const undo = (state) => state.before ?? state;
