// Lane read, F1: the listing reader (contract "Claim from a listing"). The model reads and words; code here keeps
// only what stands in the listing, and sets no result.
import { clean as cleanText, hasContact } from "./clean.js";
import { KINDS, pageClaims } from "./page_reader.js";

/** The one switch for "the listing's text goes to a model" (BH-264). No other file sets it. */
export const MODEL_READS = true;
/** Milliseconds without a claim before the page's own reader takes over (BH-178, D-110). */
export const MODEL_WAIT_MS = 6000;

const OFF = "The listing is read in your browser.";
const NOT_CLEAN = "The contact details could not be taken out, so nothing was sent and the listing is read in your browser.";
const USED_UP = "The free amount of the AI model is used up, so the listing is read in your browser.";
const NO_ANSWER = "The AI model did not answer, so the listing is read in your browser.";

const oneSpace = (s) => s.replace(/\s+/g, " ").trim();

/**
 * The claims of a listing: a promise of { claims, by: "model" | "page", why? }. `model(text)` is an async iterable of
 * claims and gets the cleaned text only; `onClaim` gets each claim of the model when it arrives. It takes no wish.
 */
export async function readListing(text, { model, onClaim, clean = cleanText, modelReads = MODEL_READS, waitMs = MODEL_WAIT_MS } = {}) {
  const page = (why) => ({ claims: pageClaims(text), by: "page", why });
  if (!modelReads || !model) return page(OFF);
  let cleaned;
  try { cleaned = clean(text); } catch { return page(NOT_CLEAN); }
  if (typeof cleaned !== "string" || hasContact(cleaned)) return page(NOT_CLEAN);

  const listing = oneSpace(text), claims = [];
  const keep = (given) => {
    const { quote, kind } = given ?? {};
    if (typeof quote !== "string" || !oneSpace(quote) || !Object.hasOwn(KINDS, kind) || !listing.includes(oneSpace(quote))) return;
    if (claims.some((c) => c.quote === quote && c.kind === kind)) return;
    const claim = { quote, kind, place: KINDS[kind].includes(given.place) ? given.place : KINDS[kind][0] };
    claims.push(claim);
    onClaim?.(claim);
  };
  const LATE = Symbol("late");
  let timer, answers;
  try {
    answers = model(cleaned)[Symbol.asyncIterator]();
    for (;;) {
      const late = new Promise((done) => { timer = setTimeout(done, waitMs, LATE); });
      const step = await Promise.race([answers.next(), late]);
      clearTimeout(timer);
      if (step === LATE) { answers.return?.()?.catch?.(() => {}); return page(NO_ANSWER); } // not waited for: a late claim is not used
      if (step.done) return { claims, by: "model" };
      keep(step.value);
    }
  } catch (error) {
    clearTimeout(timer);
    return page(error?.httpStatus === 429 ? USED_UP : NO_ANSWER);
  }
}
