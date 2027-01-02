// F2: the visitor's own words to the owner's agent, and only after his yes (BH-284). consent(card) -> Promise<boolean>.
import { clean as cleanText, hasContact } from "../listing/read/clean.js";
import { ownerOf } from "./owner_line.js";

export const NOT_SENT = "Nothing was sent.";
export const OWNER_WAIT_MS = 10_000;
const HELD = "Nothing was sent: an email address or a phone number could not be taken out.";

/** The text without contacts, or null when that cannot be promised. */
export function cleaned(text, clean = cleanText) {
  try {
    const out = clean(text).trim();
    return out && !hasContact(out) ? out : null;
  } catch {
    return null;
  }
}

/** The owner's answer, or { silent, by, sentence } when none came in time (BH-322). The time counts from the call. */
export async function waited(line, ask, waitMs = OWNER_WAIT_MS, signal) {
  const by = line.name.split(" ")[0];
  let timer, stop;
  try {
    const late = new Promise((_, reject) => { timer = setTimeout(reject, waitMs, new Error("late")); });
    // "Stop waiting" (BH-358): what comes after it is dropped.
    const stopped = new Promise((done) => signal?.addEventListener("abort", (stop = () => done({ stopped: true }))));
    const answer = await Promise.race([ask(), late, stopped]);
    return signal?.aborted ? { stopped: true } : answer;
  } catch {
    if (signal?.aborted) return { stopped: true };
    return { silent: true, by, sentence: `${by} did not answer.` };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", stop);
  }
}

async function send(flat, words, { consent, ask, clean, waitMs, signal }) {
  const line = ownerOf(flat);
  const sends = { domain: line?.domain, ref: flat.ref };
  for (const [key, text] of Object.entries(words)) sends[key] = cleaned(text, clean);
  if (!line) return { sent: false, sentence: "Nothing was sent: this owner has no agent." };
  if (Object.values(sends).includes(null)) return { sent: false, sentence: HELD };
  if (!(await consent({ to: { name: line.name, domain: line.domain }, sends }))) return { sent: false, sentence: NOT_SENT };
  return waited(line, () => ask(sends), waitMs, signal);
}

export const askOwner = (flat, question, deps) => send(flat, { question }, deps);
/** The answer to a question back: a call and a card of its own. */
export const replyOwner = (flat, question, reply, deps) => send(flat, { question, reply }, deps);
