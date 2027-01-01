// F2: the visitor's own words to the owner's agent, and only after his yes (BH-284). consent(card) -> Promise<boolean>.
import { clean as cleanText, hasContact } from "../listing/read/clean.js";
import { ownerOf } from "./owner_line.js";

export const NOT_SENT = "Nothing was sent.";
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

async function send(flat, words, { consent, ask, clean }) {
  const line = ownerOf(flat);
  const sends = { domain: line?.domain, ref: flat.ref };
  for (const [key, text] of Object.entries(words)) sends[key] = cleaned(text, clean);
  if (!line) return { sent: false, sentence: "Nothing was sent: this owner has no agent." };
  if (Object.values(sends).includes(null)) return { sent: false, sentence: HELD };
  if (!(await consent({ to: { name: line.name, domain: line.domain }, sends }))) return { sent: false, sentence: NOT_SENT };
  return ask(sends);
}

export const askOwner = (flat, question, deps) => send(flat, { question }, deps);
/** The answer to a question back: a call and a card of its own. */
export const replyOwner = (flat, question, reply, deps) => send(flat, { question, reply }, deps);
