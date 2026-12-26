// What the page read in a pasted reply waits here for the visitor's word, one reading for each flat and question: the
// newest is state.heard = { flat, fact, reply, value, words, date, asking }, the others stand in state.more. The pasted
// words also stay with the flat as flat.unread = [{ fact, words, date, no }], "not read yet", so that a reload keeps them
// (js/keep.js). Until the yes, or the visitor's own tap, the value counts nowhere.
import { checkReader, readable, readerRequest, valueOf } from "../reply_reader.js";
import { read_reply } from "../reply.js";
import { onCard, replied } from "./store.js";

const WAIT_MS = 30_000;
const today = () => new Date().toISOString().slice(0, 10);

const same = (flat, fact) => (one) => one.flat === flat && one.fact === fact;
const inState = (state) => [state.heard, ...(state.more ?? [])].filter(Boolean);

/** The reading that waits for this flat and question, or null. After a reload code reads the kept words again. */
export function waiting(state, flatId, fact) {
  const held = inState(state).find(same(flatId, fact));
  if (held) return held;
  const flat = state.flats.find((f) => f.id === flatId), kept = flat?.unread?.find((r) => r.fact === fact);
  if (!kept) return null;
  const read = read_reply(kept.words, { flat: flatId, fact, date: kept.date, company: flat.company });
  const value = kept.no ? null : (read.settle?.value ?? null);
  const offer = !kept.no && value === null && !read.signs.length && readable(fact);
  return { flat: flatId, fact, reply: kept.words, value, words: read.quote, date: kept.date, asking: false, offer, own: false, restored: true };
}

/** The reading the visitor's press is about: that of the open question, else the newest. */
const pressed = (state) => (state.card && waiting(state, state.card.flat, state.card.fact)) || state.heard;

/** The state with this reading as the newest. One of the same flat and question goes, others wait beside it. */
function put(state, heard) {
  const more = inState(state).filter((one) => !same(heard.flat, heard.fact)(one));
  return { ...state, heard, more };
}

/** The state with next in the place of a reading that still waits; null where it waits no more. */
function swap(state, old, next) {
  if (state.heard === old) return { ...state, heard: next };
  if (!state.more?.includes(old)) return null;
  return { ...state, more: state.more.map((one) => (one === old ? next : one)) };
}

const entryOf = ({ fact, reply, date }) => ({ fact, words: reply, date });

/** The flats with what is kept of this flat's waiting reply to the question: entry, or nothing. No step for Undo. */
function keepUnread(state, flatId, fact, entry) {
  const has = state.flats.find((f) => f.id === flatId)?.unread?.some((r) => r.fact === fact);
  if (!entry && !has) return state;
  return {
    ...state,
    flats: state.flats.map((flat) => {
      if (flat.id !== flatId) return flat;
      const { unread = [], ...rest } = flat, left = [...unread.filter((r) => r.fact !== fact), ...(entry ? [entry] : [])];
      return left.length ? { ...rest, unread: left } : rest;
    }),
  };
}

/** Ask the second reader about the reply that waits, and keep what code can check of its answer. */
async function second(page, heard) {
  let answer = null, timer;
  try {
    const late = new Promise((done) => (timer = setTimeout(done, WAIT_MS, null)));
    answer = await Promise.race([page.read(readerRequest(heard.reply, heard.fact)), late]);
  } catch {
    // No model: the visitor picks.
  }
  clearTimeout(timer);
  // A tap, a newer reply or "Start over" came first: the late answer is dropped.
  const read = { ...heard, asking: false, ...checkReader(answer, heard.reply, heard.fact) };
  const next = swap(page.get(), heard, read);
  if (next) page.update(read.value === null ? next : keepUnread(next, heard.flat, heard.fact, entryOf(heard)));
}

/**
 * Take a reply in. page: { get, update, read(request), keyed }. Its signs and questions are marked at once (BH-035), and a
 * reply with a warning sign is sent to no model. Its answer only waits. Resolves when the reader, if one was asked, is done.
 * ask false: the reply was pasted here, so nothing goes to a model before askReader().
 */
export async function hear(page, flatId, fact, text, { ask = true } = {}) {
  const flat = page.get().flats.find((f) => f.id === flatId), date = today();
  const read = read_reply(text, { flat: flatId, fact, date, company: flat.company });
  const sure = read.settle?.value ?? null;
  const unsure = sure === null && !read.signs.length && readable(fact) && Boolean(page.read);
  // own: whose model the visitor is told about, their key's or the free one.
  const heard = { flat: flatId, fact, reply: read.quote, value: sure, words: read.quote, date, asking: unsure && ask, offer: unsure && !ask, own: Boolean(page.keyed) };
  const before = waiting(page.get(), flatId, fact);
  if (before && before.reply !== read.quote) heard.replaced = true;
  const noted = replied(page.get(), flatId, fact, { ...read, settle: null }, date);
  // Kept with the flat: what the visitor pasted, and what waits for his yes. Else an older one of this question goes.
  page.update(put(keepUnread(noted, flatId, fact, !ask || sure !== null ? entryOf(heard) : undefined), heard));
  if (heard.asking) await second(page, heard);
  return read;
}

/** The visitor's press "Send these words". Where the key changed since, the page only names the model anew. */
export async function askReader(page) {
  const heard = pressed(page.get());
  if (!heard?.offer) return;
  const own = Boolean(page.keyed);
  const next = own === heard.own ? { ...heard, offer: false, asking: true } : { ...heard, own };
  page.update(swap(page.get(), heard, next) ?? put(page.get(), next));
  if (next.asking) await second(page, next);
}

/** The visitor's press: "yes", "no" (the choice is offered), or one of the values. */
export function answerHeard(state, press) {
  const heard = pressed(state);
  if (!heard) return state;
  // "yes" and "no" answer "Right?". The one-tap choices of the same words are "is-yes" and "is-no".
  if (press === "no") {
    const next = { ...heard, value: null, asking: false };
    const kept = keepUnread(state, heard.flat, heard.fact, { fact: heard.fact, words: heard.reply, date: heard.date, no: true });
    return swap(kept, heard, next) ?? put(kept, next);
  }
  // A time to view and an answer to the visitor's own question are the owner's words themselves.
  const value = press === "yes" ? heard.value : press === "words" ? heard.reply : valueOf(heard.fact, press.replace(/^is-/, ""));
  if (value === null) return state;
  const settle = { flat: heard.flat, fact: heard.fact, value, source: "message", by: "the owner, by message", date: heard.date };
  const read = keepUnread(state, heard.flat, heard.fact);
  const next = replied(read, heard.flat, heard.fact, { quote: heard.reply, settle, signs: [], ask: [] }, heard.date);
  const others = inState(state).filter((one) => !same(heard.flat, heard.fact)(one));
  const done = { ...next, heard: null, more: others };
  return next.card?.flat === heard.flat ? onCard(done, { said: null, heard: "quote" }) : done;
}
