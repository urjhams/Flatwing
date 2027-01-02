// F3 on the page (BH-285): a claim that differs, with lane check's evidence, to the owner's agent after a yes.
import { cleaned, NOT_SENT, waited } from "./ask_owner.js";
import { ownerOf } from "./owner_line.js";

/** A claim lane check can make evidence of and that may go to the owner (BH-285). */
export const clearable = (claim) => claim.result === "differs" && claim.source !== "your wish" && claim.place !== "about you" && claim.kind !== "rent";
/** The question itself, where nobody's agent can be asked (BH-321). */
export const clearUpQuestion = ({ quote, data }) => `The listing says "${quote}". ${data} Which is right?`;

/** Where flat.cleared holds a claim: its quote, with its kind where another fact of the listing has the same quote. */
export const keyOf = (flat, { quote, kind }) => ((flat.claims ?? []).some((c) => c.quote === quote && c.kind !== kind) ? `${kind}: ${quote}` : quote);

/** The state with what came of it in flat.cleared[keyOf(claim)], or flat.silent. consent(card), ask(sends), evidenceFor(claim), whichFits(claim, answer). */
export async function clearUp(state, flatId, quote, { kind, consent, ask, evidenceFor, whichFits, clean, waitMs, signal }) {
  const flat = state.flats.find((f) => f.id === flatId);
  const claim = flat?.claims?.find((c) => c.quote === quote && (!kind || c.kind === kind));
  const line = ownerOf(flat);
  const evidence = claim && line ? evidenceFor(claim) : null;
  const words = evidence && cleaned(evidence.quote, clean);
  if (!words) return state;
  const sends = { ref: flat.ref, claim: { ...evidence, quote: words } };
  const on = (more) => ({ ...state, flats: state.flats.map((f) => (f.id === flatId ? { ...f, ...more(f) } : f)) });
  const done = (value) => on((f) => ({ cleared: { ...f.cleared, [keyOf(f, claim)]: value } }));
  if (!(await consent({ to: { name: line.name, domain: line.domain }, sends }))) return done({ sentence: NOT_SENT });
  const answer = await waited(line, () => ask(sends), waitMs, signal);
  if (answer?.stopped) return state;
  if (answer?.silent) return on((f) => ({ silent: { by: answer.by, sentence: answer.sentence }, sentWords: [...(f.sentWords ?? []), clearUpQuestion(evidence)] }));
  return done(answer?.known === false ? { known: false, by: line.name }
    : answer?.statement ? { statement: answer.statement, by: answer.by ?? line.name, as_of: answer.as_of, fits: whichFits(claim, answer) }
    : { sentence: `${line.name} did not answer.` });
}
