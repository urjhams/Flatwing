// What the page read in a pasted reply waits here for the visitor's word: state.heard = { flat, fact, reply, value,
// words, date, asking }. Until the yes, or the visitor's own tap, the value counts nowhere.
import { checkReader, readable, readerRequest, valueOf } from "../reply_reader.js";
import { read_reply } from "../reply.js";
import { onCard, replied } from "./store.js";

const WAIT_MS = 30_000;
const today = () => new Date().toISOString().slice(0, 10);

/**
 * Take a reply in. page: { get, update, read(request) }. Its signs and questions are marked at once (BH-035), and a
 * reply with a warning sign is sent to no model. Its answer only waits. Resolves when the reader, if one was asked, is done.
 */
export async function hear(page, flatId, fact, text) {
  const flat = page.get().flats.find((f) => f.id === flatId), date = today();
  const read = read_reply(text, { flat: flatId, fact, date, company: flat.company });
  const sure = read.settle?.value ?? null;
  const heard = { flat: flatId, fact, reply: read.quote, value: sure, words: read.quote, date, asking: sure === null && !read.signs.length && readable(fact) && Boolean(page.read) };
  page.update({ ...replied(page.get(), flatId, fact, { ...read, settle: null }, date), heard });
  if (!heard.asking) return read;
  let answer = null, timer;
  try {
    const late = new Promise((done) => (timer = setTimeout(done, WAIT_MS, null)));
    answer = await Promise.race([page.read(readerRequest(read.quote, fact)), late]);
  } catch {
    // No model: the visitor picks.
  }
  clearTimeout(timer);
  // A tap, a newer reply or "Start over" came first: the late answer is dropped.
  if (page.get().heard === heard) page.update({ ...page.get(), heard: { ...heard, asking: false, ...checkReader(answer, read.quote, fact) } });
  return read;
}

/** The visitor's press: "yes", "no" (the choice is offered), or one of the values. */
export function answerHeard(state, press) {
  const { heard } = state;
  if (!heard) return state;
  if (press === "no") return { ...state, heard: { ...heard, value: null, asking: false } };
  // A time to view and an answer to the visitor's own question are the owner's words themselves.
  const value = press === "yes" ? heard.value : press === "words" ? heard.reply : valueOf(heard.fact, press);
  if (value === null) return state;
  const settle = { flat: heard.flat, fact: heard.fact, value, source: "message", by: "the owner, by message", date: heard.date };
  const next = replied(state, heard.flat, heard.fact, { quote: heard.reply, settle, signs: [], ask: [] }, heard.date);
  const done = { ...next, heard: null };
  return next.card?.flat === heard.flat ? onCard(done, { said: null, heard: "quote" }) : done;
}
