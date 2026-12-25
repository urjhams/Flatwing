// "Remember and continue": what comes back after a reload, the questions that are still open and how they are asked again,
// old figures, and forgetting. The storage itself is ../keep.js, the words are views/keep.js. Nothing here calls a model.
import { climb, isClear, NEEDS_CONNECTION } from "../ladder.js";
import * as keep from "../keep.js";
import { isRentFact, RENT_TITLES, rentValue } from "../rent_questions.js";
import { sunOf } from "../sun.js";
import { saidLine } from "../who_said.js";
import { cardNumber, cardSaid, createState, floorOf, learned, listed, open, openPanel, placeNow, siteSaid, withQuestions } from "./store.js";
import { fitView } from "./views/fit.js";
import { flatView } from "./views/flat.js";
import { GONE, NOT_GONE } from "./views/keep.js";
import { listView } from "./views/list.js";
import { QUESTIONS } from "./views/owner.js";

export const DAYS = 30; // figures older than this are offered to be read again
const LATE = 10_000, REFS = 8; // ms for one answer; flat numbers per call (check_unit, docs/agent/CONTRACTS.md)
const today = () => new Date().toISOString().slice(0, 10);

// ---- questions that wait ----
/** Notes to whom a question was put. to: { kind: "site", name, domain }, { kind: "card", code } or { kind: "message" }. Samples are not kept, so theirs are not noted. */
export function putTo(state, flatIds, fact, to, date = today()) {
  const own = flatIds.filter((id) => state.flats.some((f) => f.id === id && !f.sample));
  if (!own.length || !/^[a-z\d_]+$/.test(fact)) return state; // a question in his own words has no button to go on with
  const same = (one) => own.includes(one.flat) && one.fact === fact && one.to.kind === to.kind && one.to.code === to.code;
  return { ...state, put: [...(state.put ?? []).filter((one) => !same(one)), ...own.map((flat) => ({ flat, fact, to, date }))] };
}

/** An answer is there. A quote that nobody could read as one leaves the question open. */
function isAnswered(flat, fact) {
  const got = flat.got?.[fact];
  if (flat.company?.knows === false) return true;
  if (got && isRentFact(fact)) return rentValue(fact, got.value) !== null;
  return Boolean(got && (got.quote === undefined || ["site", "card", "trial"].includes(got.source) || isClear(got.value)));
}
/** The questions that were put to somebody and have no answer yet. */
export const stillOpen = (state) => (state.put ?? []).filter((one) => { const flat = state.flats.find((f) => f.id === one.flat); return flat && !isAnswered(flat, one.fact); });
/** The page can ask again by itself: a site or an answer card. A message was sent by the visitor. */
export const checkable = ({ to }) => to.kind !== "message";
const titleOf = (fact) => QUESTIONS.find(([id]) => id === fact)?.[1] ?? (isRentFact(fact) ? RENT_TITLES[fact][0] : null) ?? (fact === "floor" ? "Which floor?" : fact.replaceAll("_", " "));
export const wayOf = titleOf;

/** One consent card for each site: { id, kind, name, domain, refs, sentences, parts }. Nothing is sent. lines: the directory. */
export async function cardsFor(state, lines) {
  const sites = new Map(), codes = [];
  for (const { flat: id, fact, to } of stillOpen(state).filter(checkable)) {
    const flat = state.flats.find((f) => f.id === id);
    if (to.kind === "card") {
      const ref = cardNumber(flat);
      if (ref && !codes.some((c) => c.code === to.code && c.flat === id)) codes.push({ flat: id, fact, code: to.code, ref });
      continue;
    }
    // The ladder says whom to ask, from the listing and the directory as they are now, never from the storage.
    const { consent } = await climb(flat, fact, { owners: lines, listing: flat.text });
    if (!consent) continue;
    const all = sites.get(consent.domain) ?? [];
    sites.set(consent.domain, all);
    let card = all.find((c) => c.refs.includes(flat.ref)) ?? all.at(-1);
    if (!card || (!card.refs.includes(flat.ref) && card.refs.length === REFS)) all.push(card = { id: all.length ? `${consent.domain} ${all.length}` : consent.domain, kind: "site", name: lines.find((l) => l.domain === consent.domain).name, domain: consent.domain, refs: [], asks: {}, parts: [] });
    if (!card.refs.includes(flat.ref)) card.refs.push(flat.ref);
    (card.asks[flat.ref] ??= []).push(consent.sentence.slice(consent.sentence.indexOf(": ") + 2));
    card.parts.push({ flat: id, fact });
  }
  const cards = [...sites.values()].flat().map(({ asks, ...card }) => ({ ...card, sentences: Object.entries(asks).map(([ref, all]) => `Flat ${ref}: ${all.join(" ")}`) }));
  const answers = lines.find((l) => l.kind === "answers");
  if (codes.length && answers?.agent) cards.push({ id: "card", kind: "card", name: answers.name, domain: answers.domain, refs: codes.map((c) => c.ref), sentences: codes.map((c) => `${c.code}, listing ${c.ref}`), parts: codes });
  return cards;
}

/** The rent check, set by dom.js (rentLines in rent_desk.js): (before, after, flatId) -> lines that say what changed in it. */
export const again = { rentCheck: null };

const rentCheckAgain = (...states) => (typeof again.rentCheck === "function" ? again.rentCheck(...states) : []);
/** An answer in words, with its question where the answer alone does not say it. */
export function saidOf(fact, value) {
  if (isRentFact(fact)) return `${titleOf(fact)}${titleOf(fact).endsWith("?") ? "" : ":"} ${RENT_TITLES[fact][1][value] ?? value}`;
  return QUESTIONS.find(([id]) => id === fact)?.[3][value] ?? `${titleOf(fact)} “${value}”`;
}

/** What is new about one flat between two states, one line for each change. */
export function whatIsNew(before, after, flatId) {
  const [was, now] = [before, after].map((state) => state.flats.find((f) => f.id === flatId)), lines = [];
  for (const [fact, got] of Object.entries(now.got ?? {})) {
    const old = was.got?.[fact];
    if (old && old.value === got.value && old.source === got.source && old.by === got.by) continue;
    lines.push(`${now.name}: ${saidOf(fact, got.value)}. ${saidLine(got)}.`);
  }
  if (now.company?.knows === false && was.company?.knows !== false) lines.push(`${now.name}: Not ours. ${now.company.name} does not know this flat.`);
  if (now.otherListing && !was.otherListing) lines.push(`${now.name}: This code belongs to another listing. The text may be copied.`);
  if (!lines.length) return lines;
  lines.push(...rentCheckAgain(before, after, flatId));
  const place = listed(after).length > 1 ? placeNow(before, after, flatId) : "";
  return place && !place.includes("did not") ? [...lines, `${now.name}: ${place}`] : lines;
}

// ---- figures that are old ----
export const isOld = (flat, now = Date.now()) => Boolean(flat.address && flat.read && !flat.asking) && Math.floor((now - Date.parse(flat.read)) / 86_400_000) > DAYS;
/** The page was closed while this flat was still looked up. */
export const unread = (flat) => !flat.sample && !flat.looking && !flat.asking && !flat.read && flat.back === true && Boolean(flat.address || flat.query);

const LABEL = { house: "the house", ring: "the houses around it", noise: "Night noise", kitas: "Kitas", school: "Primary school", commute: "To Alex", crime: "Safety", shops: "Groceries", parks: "Park", heat: "the heating" };
const valueOf = (figure) => (figure?.area ? figure.area.value : figure?.value) ?? null;
/** The figures of the tiles, in their words: [name, figure]. */
function figuresOf(flat) {
  const { noise, commute, shops, kitas, school, parks, house } = flat.city ?? {}, sun = sunOf(flat, floorOf(flat))?.value, { facts } = flat;
  const rate = (fact) => facts[fact]?.value;
  return new Map([
    ["Night noise, street side", noise?.value?.street?.db, " dB"], ["Night noise, yard side", noise?.value?.yard?.db, " dB"], ["Sun on 21 March, street side", sun?.street, " h"], ["Sun on 21 March, yard side", sun?.yard, " h"],
    ["To Alex", commute?.value?.minutes, " min"], ["Groceries", shops?.value?.[0]?.metres, " m"], ["Kitas within 500 m", kitas?.value, ""], ["Primary school", school?.value?.metres, " m"], ["Park", parks?.value?.[0]?.metres, " m"],
    ["Street robbery per 100,000 residents", rate("street_robbery"), ""], ["Break-ins per 100,000 residents", rate("break_ins"), ""], ["Bike theft per 100,000 residents", rate("bike_theft"), ""], ["Floors of the house", house?.value?.floors, ""],
  ].map(([name, value, unit]) => [name, value == null ? "no figure" : `${value}${unit}`]));
}
const SAME = "Read again today. Nothing changed.";
/** What a new reading changed, one line for each figure. */
export function whatMoved(before, after) {
  const was = figuresOf(before), lines = [...figuresOf(after)].filter(([name, now]) => was.get(name) !== now).map(([name, now]) => `${name}: ${now}, before ${was.get(name)}.`);
  return lines.length ? lines : [SAME];
}

// ---- after a reload ----
const PANELS = [null, "night", "sun", "rooms", "work", "food", "kids", "safety", "green", "money", "rent"];
/** Every screen of this flat can be drawn. What passed the shapes of keep.js and still cannot is left out. */
function stands(state, id) {
  try {
    const at = open(state, id);
    for (const panel of PANELS) flatView(openPanel(at, panel));
    fitView(openPanel(at, "offer"));
    listView(open(state, "list"));
    return true;
  } catch {
    return false;
  }
}

/** The state with the flats of an earlier visit: on the flat that was open, else on All flats. */
export function restored(state, entry) {
  const base = { ...state, wants: { ...state.wants, ...entry.wants }, next: entry.next, put: entry.put, plans: entry.plans, back: true };
  const flats = [];
  for (const kept of entry.flats) {
    const of = (flat) => ({ ...base, flats: [...state.flats, ...flats, flat] });
    let flat = null;
    try {
      flat = { ...withQuestions(kept), back: true };
    } catch {
      // It cannot be put together, so it is left out.
    }
    if (flat && stands(of(flat), flat.id)) flats.push(flat);
  }
  if (!flats.length) return { ...state, wants: base.wants, next: entry.next };
  return open({ ...base, flats: [...state.flats, ...flats] }, flats.some((f) => f.id === entry.at) ? entry.at : "list");
}

/** The answer, or a failure after 10 seconds. */
function inTime(promise) {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("no answer in time")), LATE); })]).finally(() => clearTimeout(timer));
}

/**
 * The page's part of it. What js/ui/dom.js gives:
 *   get(), update(state)   the page's state
 *   say(text), offline()   the pill, and whether there is no network
 *   lines()                the directory. ask(request), card(request): js/ui/partners.js
 *   busy(on)               one request at a time: read without an argument, set with one
 *   resting(selector)      at a press: gives what brings its answer to the first line
 *   round()                counts up at Start over, so that an answer from before it is dropped
 *   facts(address)         the city's figures, a promise for each
 *   reply(flatId, fact)    opens the place where a reply is pasted
 *   houses()               takes the kept houses away; false when the browser did not do it
 *   wipe(notice)           back to the start screen with nothing left
 */
export function createKeeping(page) {
  let last = null; // what was saved: the parts of the state, to see that something changed
  const keeps = (state, more) => ({ ...state, keep: { ...state.keep, ...more } });
  const checks = (more) => { const state = page.get(); page.update({ ...state, check: { ...state.check, ...more } }); };

  /** Before the first picture: the state with what an earlier visit kept. */
  function start(state) {
    const { can, entry } = keep.load();
    if (entry) last = []; // something is kept: with nothing left to keep it is taken away
    const own = { can, since: entry?.remember ?? null, later: entry?.later ?? false };
    return { ...(entry ? restored(state, entry) : state), keep: own };
  }

  /** At every change of the state. The state comes back, with a note where the browser keeps nothing. */
  function save(state) {
    const { keep: how, flats, wants, at, plans, put, next } = state;
    if (!how) return state;
    const own = flats.some((f) => !f.sample && f.id !== state.waiting);
    if (!how.can) {
      // Said once: on the screen where the first flat of his own opened, until he leaves it.
      if (how.told || !own || at === null) return state;
      if (how.saidAt === undefined) return keeps(state, { saidAt: at });
      return how.saidAt === at ? state : keeps(state, { told: true });
    }
    const now = [flats, wants, at, plans, put, next, how.since, how.later];
    if (last && now.every((part, i) => part === last[i])) return state;
    const changed = Object.entries(createState().wants).some(([key, weight]) => wants[key] !== weight);
    const wanted = own || changed || how.since || how.later;
    if (!wanted && !last) return state; // nothing was ever kept, so nothing is taken away
    last = now;
    let kept = false;
    try {
      kept = keep.save(wanted ? keep.write(state, { remember: how.since, later: how.later, today: today() }) : null, Boolean(how.since));
    } catch (error) {
      console.error("The flats could not be kept", error); // the page goes on, and says that it keeps nothing
      keep.save(null);
    }
    return kept ? state : save(keeps(state, { can: false, since: null }));
  }

  async function check() {
    const asked = page.round(), lines = await page.lines();
    if (asked !== page.round()) return;
    const state = page.get(), cards = await cardsFor(state, lines);
    const gone = stillOpen(state).filter((one) => one.to.kind === "site" && !cards.some((c) => c.parts.some((p) => p.flat === one.flat && p.fact === one.fact)));
    const nobody = [...new Set(gone.map((one) => `${one.to.name ?? "A site"} cannot be asked any more. You can still send the owner a message.`))];
    if (asked === page.round()) page.update({ ...open(page.get(), "list"), check: { cards, notes: page.offline() ? [...nobody, NEEDS_CONNECTION] : nobody, sending: null, shut: false } });
  }

  /** What one card's site says about its questions: a function from the state to the state with the answers, and what was not answered. */
  async function heard(card, lines) {
    const flats = new Map(page.get().flats.map((f) => [f.id, f]));
    if (card.kind === "card") {
      return Promise.all(card.parts.map(async ({ flat, fact, code, ref }) => {
        const reply = await inTime(page.card({ code, ref })).catch(() => null);
        return { flat, fact, to: { kind: "card", code }, silent: !reply, none: `${flats.get(flat).name}: the card ${code} has no answer to this yet.`, take: (state) => (reply ? cardSaid(state, flat, reply, today()).state : state) };
      }));
    }
    let reply; // one call, and every question of this site reads it
    const once = () => (reply ??= Promise.resolve().then(() => page.ask({ domain: card.domain, refs: card.refs, sentence: card.sentences.join(" ") })));
    return Promise.all(card.parts.map(async ({ flat, fact }) => {
      const result = await climb(flats.get(flat), fact, { owners: lines, listing: flats.get(flat).text, consent: true, ask: once });
      return { flat, fact, to: { kind: "site", name: card.name, domain: card.domain }, silent: result.noAnswer, none: `${flats.get(flat).name}, ${titleOf(fact)} ${card.name} has no answer to this yet.`, take: (state) => siteSaid(state, flat, fact, result) };
    }));
  }

  /** The visitor's yes to one card. */
  async function send(id) {
    if (page.busy()) return page.say("A question is still on its way.");
    const card = page.get().check?.cards.find((c) => c.id === id);
    if (!card) return;
    if (page.offline()) return checks({ notes: [NEEDS_CONNECTION] });
    const asked = page.round(), rest = page.resting("#check");
    page.busy(true);
    checks({ sending: id, notes: page.get().check.notes.filter((note) => !note.endsWith("Nothing was sent.")) });
    try {
      const lines = await page.lines(), now = await cardsFor(page.get(), lines);
      if (asked !== page.round()) return;
      if (JSON.stringify(now.find((c) => c.id === id)) !== JSON.stringify(card)) { // BH-015: a card that would read differently now was not agreed to
        return checks({ cards: now, sending: null, notes: ["Something changed since you read the card. Nothing was sent."] });
      }
      const answers = await heard(card, lines);
      if (asked !== page.round()) return;
      const before = page.get();
      let after = before;
      for (const { flat, fact, to, silent, take } of answers) if (after.flats.some((f) => f.id === flat)) after = silent ? after : take(putTo(after, [flat], fact, to));
      // The answers of one press are one step that Undo can take back.
      if (after.history.length > before.history.length) after = { ...after, history: after.history.slice(0, before.history.length + 1) };
      const flats = [...new Set(answers.map((a) => a.flat))].filter((flat) => after.flats.some((f) => f.id === flat));
      const news = flats.flatMap((flat) => whatIsNew(before, after, flat));
      const open = new Set(stillOpen(after).map((one) => `${one.flat} ${one.fact}`));
      const silent = answers.find((a) => a.silent)?.silent;
      const none = silent ? [typeof silent === "string" ? silent : "The answers site did not answer. Nothing changed."] : answers.filter((a) => open.has(`${a.flat} ${a.fact}`)).map((a) => a.none);
      page.update({ ...after, check: { ...after.check, cards: after.check.cards.filter((c) => c.id !== id), sending: null, notes: [...after.check.notes, ...news, ...none] } });
      rest();
    } finally {
      page.busy(false);
    }
  }

  /** The city's data of one flat once more. A figure that cannot be read stays as it is, and so does its day. */
  async function reread(id) {
    const flat = page.get().flats.find((f) => f.id === id);
    if (!flat || page.get().reread?.busy) return;
    if (page.offline()) return page.say(NEEDS_CONNECTION);
    if (!flat.address) return page.update({ ...page.get(), flats: page.get().flats.map((f) => (f.id === id ? { ...f, looking: true } : f)) }); // the page looks it up by itself (askTheCity)
    const asked = page.round();
    page.update({ ...page.get(), reread: { flat: id, busy: true } });
    const read = await Promise.all(Object.entries(page.facts(flat.address)).map(async ([key, figure]) => [key, await inTime(figure).catch(() => null)]));
    const state = page.get(), now = state.flats.find((f) => f.id === id);
    if (asked !== page.round()) return;
    if (!now) return page.update({ ...state, reread: null });
    const stays = read.filter(([key, figure]) => !figure || (valueOf(figure) === null && valueOf(now.city?.[key]) !== null)).map(([key]) => key);
    const fresh = Object.fromEntries(read.filter(([key]) => !stays.includes(key)));
    const after = learned(state, id, fresh, false, stays.length ? undefined : today()), next = after.flats.find((f) => f.id === id);
    const place = listed(after).length > 1 ? placeNow(state, after, id) : "";
    const rent = rentCheckAgain(state, after, id), moved = whatMoved(now, next).filter((line) => line !== SAME || !rent.length);
    const lines = [...(stays.length ? [`Could not be read again: ${stays.map((key) => LABEL[key] ?? key).join(", ")}. The old figures stay.`] : []),
      ...(stays.length && Object.keys(fresh).length === 0 ? [] : [...moved, ...rent]), ...(place && !place.includes("did not") ? [place] : [])];
    page.update({ ...after, reread: { flat: id, lines } });
  }

  async function forget() {
    const gone = await page.houses(); // first, so that no answer that is on its way is kept after it
    keep.clear();
    last = null;
    page.wipe(gone ? GONE : NOT_GONE);
  }

  const does = {
    "keep-yes": () => { page.update(keeps(page.get(), { since: today(), later: false })); if (page.get().keep.can) page.say("Your flats are remembered on this device"); },
    "keep-later": () => { page.update(keeps(page.get(), { later: true })); page.say("Kept until you close this tab"); },
    "keep-check": check, "keep-send": send, "keep-again": reread,
    "keep-decline": (id) => checks({ cards: page.get().check.cards.filter((c) => c.id !== id), notes: ["Nothing was sent."] }),
    "keep-shut": () => checks({ shut: true }),
    "keep-reply": (i) => { const one = stillOpen(page.get())[Number(i)]; if (one) return page.reply(one.flat, one.fact); },
    "keep-forget": () => { page.update(keeps(page.get(), { forget: true })); page.show('[data-action="keep-forget-no"]'); },
    "keep-forget-no": () => { page.update(keeps(page.get(), { forget: false })); page.show('[data-action="keep-forget"]'); },
    "keep-forget-yes": forget,
  };
  return {
    start, save,
    /** A press on one of the buttons of views/keep.js. False for any other. */
    press: (action, id) => Object.hasOwn(does, action) && (does[action](id), true),
    /** Another tab of this page wrote to the storage: what it forgot is not written again, and a tab nobody looks at follows it. */
    elsewhere({ key, newValue }) {
      if (key !== null && key !== keep.DEVICE) return;
      if (!page.get().keep?.since) return;
      if (!newValue) return page.wipe(GONE);
      const entry = globalThis.document?.hidden && !page.busy() ? keep.read(newValue) : null;
      if (entry?.remember) page.update({ ...restored(createState(), entry), keep: page.get().keep });
    },
  };
}
