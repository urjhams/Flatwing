// F3 on the page (BH-285): a claim that differs, with lane check's evidence, to the owner's agent after a yes.
import { cleaned, NOT_SENT } from "./ask_owner.js";
import { ownerOf } from "./owner_line.js";

/** The state with what came of it in flat.cleared[quote]. consent(card), ask(sends), evidenceFor(claim), whichFits(claim, answer). */
export async function clearUp(state, flatId, quote, { consent, ask, evidenceFor, whichFits, clean }) {
  const flat = state.flats.find((f) => f.id === flatId);
  const claim = flat?.claims?.find((c) => c.quote === quote);
  const line = ownerOf(flat);
  const evidence = claim && line ? evidenceFor(claim) : null;
  const words = evidence && cleaned(evidence.quote, clean);
  if (!words) return state;
  const sends = { ref: flat.ref, claim: { ...evidence, quote: words } };
  const done = !(await consent({ to: { name: line.name, domain: line.domain }, sends })) ? { sentence: NOT_SENT }
    : await ask(sends).then((answer) => (answer?.known === false ? { known: false, by: line.name }
      : answer?.statement ? { statement: answer.statement, by: answer.by ?? line.name, as_of: answer.as_of, fits: whichFits(claim, answer) }
      : { sentence: `${line.name} did not answer.` }), () => ({ sentence: `${line.name} did not answer.` }));
  return { ...state, flats: state.flats.map((f) => (f.id === flatId ? { ...f, cleared: { ...f.cleared, [quote]: done } } : f)) };
}
