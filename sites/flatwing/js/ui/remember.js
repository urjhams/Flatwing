// "Remember and continue": what comes back after a reload, the questions that are still open and how they are asked again,
// old figures, and forgetting. The storage itself is ../keep.js, the words are views/keep.js. Nothing here calls a model.
import { answerOf, climb, isClear, NEEDS_CONNECTION } from "../ladder.js";
import * as keep from "../keep.js";
import { isRentFact, RENT_TITLES, rentValue } from "../rent_questions.js";
import { sunOf } from "../sun.js";
import { saidLine } from "../who_said.js";
import { cardNumber, cardSaid, createState, floorOf, fromElsewhere, learned, listed, open, openPanel, placeNow, siteSaid, withQuestions } from "./store.js";
import { fitView } from "./views/fit.js";
import { flatView } from "./views/flat.js";
import { DROPPED, FULL, GONE, NOT_GONE, tooLarge } from "./views/keep.js";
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
  const got = answerOf(flat, fact);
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
      if (ref && !codes.some((c) => c.code === to.code && c.flat === id && c.fact === fact)) codes.push({ flat: id, fact, code: to.code, ref });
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
  // Every question of a code is a part of its own. The code itself is named, and asked, once for a flat.
  const once = codes.filter((c, i) => codes.findIndex((o) => o.code === c.code && o.flat === c.flat) === i);
  if (codes.length && answers?.agent) cards.push({ id: "card", kind: "card", name: answers.name, domain: answers.domain, refs: once.map((c) => c.ref), sentences: once.map((c) => `${c.code}, listing ${c.ref}`), parts: codes });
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

const LABEL = { place: "the location class", ages: "the years of the block's houses", house: "the house", ring: "the houses around it", noise: "Night noise", kitas: "Kitas", school: "Primary school", commute: "To Alex", crime: "Safety", shops: "Groceries", parks: "Park", heat: "the heating" };
const valueOf = (figure) => (figure?.area ? figure.area.value : figure?.value) ?? null;
const FAILED = /could not be read|did not answer in time/;
/** The city's roads could not be read, so nobody knows what the night figure's walls are worth (D-018). */
const roadless = (figure) => [figure?.value?.street, figure?.value?.yard].some((wall) => wall?.calculated === null);
/** The source of this figure answered, also with "nothing here". The stops near the house are part of the way to Alex (berlin.js, commute). */
export const isAnsweredBy = (key, figure) => Boolean(figure) && (figure.area ? [figure.area, figure.berlin] : [figure]).every((one) => one && !(one.value === null && FAILED.test(one.reason))) && (key !== "commute" || Boolean(figure.places?.stops)) && (key !== "noise" || !roadless(figure));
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

/** A flat of the storage as the page holds it, or null when it cannot be put together or its screens cannot be drawn. */
function drawn(state, { born, changed, ...kept }) {
  try {
    const flat = { ...withQuestions(kept), back: true };
    return stands({ ...state, flats: [...state.flats.filter((f) => f.id !== flat.id), flat] }, flat.id) ? flat : null;
  } catch {
    return null;
  }
}

/** The state with the flats of an earlier visit: on the flat that was open, else on All flats. */
export function restored(state, entry) {
  const base = { ...state, wants: { ...state.wants, ...entry.wants }, next: entry.next, put: entry.put, plans: entry.plans, back: true };
  const flats = [];
  for (const kept of entry.flats) {
    const flat = drawn({ ...base, flats: [...state.flats, ...flats] }, kept);
    if (flat) flats.push(flat);
  }
  if (!flats.length) return { ...state, wants: base.wants, next: entry.next };
  return open({ ...base, flats: [...state.flats, ...flats] }, flats.some((f) => f.id === entry.at) ? entry.at : "list");
}

// ---- several tabs ----
// The rule is in the head of ../keep.js. marks: of each flat of his own by its id here, { born, changed, flat, plan, here }:
// what the entry knows it by, the time of its last change, how it was then, and whether it is still on this page.
const newMark = () => `b${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** Compares the page with the marks and brings them up to date: the marks of the flats that were removed here, of those Undo brought back, and of those that changed. */
export function noteChanges(marks, state, now = Date.now()) {
  const removed = new Set(), returned = new Set(), changed = new Set(), kept = new Map(state.flats.filter(keep.isKept).map((f) => [f.id, f]));
  for (const [id, flat] of kept) {
    const plan = state.plans?.[id], mark = marks.get(id);
    if (!mark) marks.set(id, { born: newMark(), changed: now, flat, plan, here: true });
    else {
      if (!mark.here) returned.add(mark.born);
      if (!mark.here || mark.plan !== plan || !keep.isSame(mark.flat, flat)) {
        mark.changed = Math.max(now, mark.changed + 1);
        changed.add(mark.born);
      }
      Object.assign(mark, { flat, plan, here: true });
    }
  }
  for (const [id, mark] of marks) {
    if (!mark.here || kept.has(id)) continue;
    removed.add(mark.born);
    Object.assign(mark, { flat: null, plan: undefined, here: false });
  }
  return { removed, returned, changed };
}

const NOTHING = { removed: new Set(), returned: new Set(), changed: new Set() };
/** What only this tab knows of a flat: that it is still looked up. */
const underWay = (flat) => Object.fromEntries(["asking", "looking", "matches", "back"].filter((name) => name in flat).map((name) => [name, flat[name]]));
const waitingKey = ({ flat, fact, to }) => `${flat} ${fact} ${to.kind} ${to.code ?? ""}`;

/**
 * The state with what the device entry has newer. The same state when it has nothing.
 * news: what noteChanges() found just now. base: the wishes as this tab last shared them, or null to leave the wishes alone.
 */
export function joined(state, entry, marks, news = NOTHING, base = null) {
  const ids = new Map([...marks].map(([id, mark]) => [mark.born, id])), here = new Map(state.flats.map((f) => [f.id, f]));
  const flats = new Map(), plans = { ...state.plans }, local = new Map();
  let { next } = state;
  for (const { id: there, ...kept } of entry.flats) {
    if (news.removed.has(kept.born)) continue;
    let id = ids.get(kept.born);
    const mark = marks.get(id), mine = mark?.here ? here.get(id) : undefined;
    if (news.changed.has(kept.born)) mark.changed = Math.max(mark.changed, kept.changed + 1); // changed at this moment, so it is the newer one
    // Two tabs both begin to count at 1: a flat that is new here gets a number that is free here.
    if (!id) id = Number(there.slice(6)) >= next ? there : `added-${next}`;
    if (!mine || mark.changed < kept.changed) {
      const { [id]: _, ...others } = plans, plan = entry.plans[there];
      const same = mine?.address?.id === kept.address?.id, city = same && mine?.city ? { ...mine.city, ...kept.city } : kept.city;
      const read = kept.read ?? (same ? mine?.read : undefined);
      const flat = drawn({ ...state, plans: plan ? { ...others, [id]: plan } : others }, { ...kept, id, ...(city && { city }), ...(read && { read }) });
      if (!flat) continue;
      flats.set(id, { ...flat, ...(mine && underWay(mine)) });
      delete plans[id];
      if (plan) plans[id] = plan;
      marks.set(id, { born: kept.born, changed: kept.changed, flat: flats.get(id), plan, here: true });
      next = Math.max(next, Number(id.slice(6)) + 1);
    }
    local.set(there, id);
  }
  const lost = entry.gone.filter((one) => !news.returned.has(one)).map((one) => ids.get(one)).filter((id) => marks.get(id)?.here && !flats.has(id)), gone = new Set(lost);
  for (const id of gone) {
    Object.assign(marks.get(id), { flat: null, plan: undefined, here: false });
    delete plans[id];
  }
  const wants = base ? Object.fromEntries(Object.entries(entry.wants).filter(([key, weight]) => state.wants[key] === base[key] && state.wants[key] !== weight)) : {};
  const put = new Map((state.put ?? []).filter((one) => !gone.has(one.flat)).map((one) => [waitingKey(one), one]));
  let asked = put.size !== (state.put ?? []).length;
  for (const { flat, ...one } of entry.put) {
    const there = { flat: local.get(flat), ...one }, mine = put.get(waitingKey(there));
    if (!there.flat || mine?.date >= there.date) continue;
    put.set(waitingKey(there), there);
    asked = true;
  }
  if (!flats.size && !gone.size && !asked && !Object.keys(wants).length) return state;
  const open = state.flats.find((f) => gone.has(state.at) && f.id === state.at);
  const after = fromElsewhere({ ...state, next, plans, put: [...put.values()] }, { flats, gone, wants });
  return open ? { ...after, notice: `${open.name} was removed in another tab.` } : after;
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
  let known = null; // the device entry as this tab last read or wrote it
  let gone = []; // the marks of the removed flats in it
  let shared = createState().wants; // the wishes in it
  const marks = new Map(), without = new Set(); // without: the flats whose figures had no room, each said once
  const over = new Set(); // "flats", "put": of which more are held than an entry takes, each said once
  let forgot = null; // the time of the last "Forget everything" that this tab knows of (../keep.js)
  let wiping = false; // this tab missed one and is about to empty itself: until then nothing is written
  const knows = (at) => keep.noteForgotten((forgot = at));
  const missed = () => { const at = keep.forgottenAt(); return at !== null && at !== forgot; };
  const partsOf = ({ flats, wants, at, plans, put, next, keep: how }) => [flats, wants, at, plans, put, next, how.since, how.later];
  /** Marks the flats that came out of an entry, as they stand on the page now. */
  const markAll = (state, entry) => { for (const { id, born, changed } of entry.flats) { const flat = state.flats.find((f) => f.id === id); if (flat) marks.set(id, { born, changed, flat, plan: state.plans?.[id], here: true }); } };
  const afresh = () => { last = known = null; gone = []; shared = createState().wants; marks.clear(); without.clear(); over.clear(); };
  const keeps = (state, more) => ({ ...state, keep: { ...state.keep, ...more } });
  const checks = (more) => { const state = page.get(); page.update({ ...state, check: { ...state.check, ...more } }); };

  /** Before the first picture: the state with what an earlier visit kept. */
  function start(state) {
    const old = keep.clearForgotten();
    forgot = keep.forgottenAt();
    const { can, entry, tab } = keep.load();
    if (entry) last = []; // something is kept: with nothing left to keep it is taken away
    const own = { can, since: entry?.remember ?? null, later: entry?.later ?? false };
    if (entry?.flats.length) state = { ...state, flats: keep.withSamples(state.flats) };
    if (!entry) return { ...state, keep: own, ...(old && { notice: GONE }) };
    const first = tab ?? entry; // flats of this tab from before the yes in another one join the device's
    let next = { ...restored(state, first), keep: own, ...(old && { notice: GONE }) };
    markAll(next, first);
    if (tab) next = joined(next, entry, marks, NOTHING, shared);
    if (entry.remember) {
      known = keep.look();
      ({ gone, wants: shared } = { gone: entry.gone, wants: next.wants });
    }
    return next;
  }

  /** At every change of the state. The state comes back, with a note where the browser keeps nothing. */
  function save(state) {
    const { keep: how, flats, at } = state;
    if (!how) return state;
    // Emptied a moment later: the change that is being drawn would otherwise be put back over the emptied page.
    if (!wiping && missed()) { wiping = true; queueMicrotask(forgotten); }
    if (wiping) return state;
    const own = flats.some((f) => !f.sample && f.id !== state.waiting);
    // Beside flats of his own, which the tab keeps, what was answered about a sample is kept with them.
    keep.saveSamples(own ? flats : [], createState().flats);
    if (!how.can) {
      // Said once: on the screen where the first flat of his own opened, until he leaves it.
      if (how.told || !own || at === null) return state;
      if (how.saidAt === undefined) return keeps(state, { saidAt: at });
      return how.saidAt === at ? state : keeps(state, { told: true });
    }
    if (last && partsOf(state).every((part, i) => part === last[i])) return state;
    const news = noteChanges(marks, state);
    let device = null, kept = false;
    try {
      device = keep.look();
      if (device !== known) {
        const entry = keep.read(device);
        if (entry?.remember) {
          state = adopted(joined(state, entry, marks, news, shared), entry);
          gone = entry.gone;
        } else if (how.since && known !== null) state = dropped(state);
      }
      known = device;
      const { since, later } = state.keep, onDevice = Boolean(since);
      const changed = Object.entries(createState().wants).some(([key, weight]) => state.wants[key] !== weight);
      const wanted = changed || since || later || state.flats.some((f) => !f.sample && f.id !== state.waiting);
      if (!wanted && !last) return state; // nothing was ever kept, so nothing is taken away
      if (onDevice) gone = [...new Set([...gone.filter((one) => !news.returned.has(one)), ...news.removed])];
      const left = [], full = [], entry = wanted ? keep.write(state, { remember: since, later, today: today(), marks, gone: onDevice ? gone : [], left, full }) : null;
      kept = keep.save(entry, onDevice);
      if (kept && onDevice) [known, shared] = [entry, state.wants];
      const unsaid = left.filter((id) => !without.has(id));
      for (const id of unsaid) without.add(id);
      const more = full.filter((what) => !over.has(what));
      for (const what of more) over.add(what);
      const notes = [...(unsaid.length ? [tooLarge(unsaid.map((id) => state.flats.find((f) => f.id === id).name))] : []), ...more.map((what) => FULL[what])];
      if (kept && notes.length) state = { ...state, notice: [state.notice, ...notes].filter(Boolean).join(" ") };
    } catch (error) {
      console.error("The flats could not be kept", error); // the page goes on, and says that it keeps nothing
      keep.save(null);
    }
    last = partsOf(state);
    return kept ? state : save(keeps(state, { can: false, since: null, old: Boolean(state.keep.since && device !== null) }));
  }

  /** The yes that another tab was given holds for this one too. */
  const adopted = (state, { remember }) => (state.keep.since === remember ? state : keeps(state, { since: remember, later: false }));
  /** The device entry is not there any more, and nobody pressed "Forget everything": from here on this tab keeps its flats for itself. */
  const dropped = (state) => { gone = []; return { ...keeps(state, { since: null, later: true }), notice: DROPPED }; };

  /** Another tab wrote the device entry. A tab nobody looks at takes over its wishes too. */
  function follow(text) {
    const entry = keep.read(text), before = page.get();
    if (!entry?.remember) return;
    const all = Boolean(globalThis.document?.hidden) && !page.busy();
    const after = adopted(joined(before, entry, marks, NOTHING, all ? shared : null), entry);
    if (all) [known, gone, shared] = [text, entry.gone, after.wants];
    // What the entry lacks is written into it. Otherwise nothing is, or two tabs would answer each other for ever.
    const there = new Map(entry.flats.map((f) => [f.born, f.changed]));
    // A full entry lacks flats for good: each tab keeps its own newest, and writes them at its next change.
    const lacks = !before.keep.since || [...marks.values()].some((mark) => mark.here && !(there.get(mark.born) >= mark.changed) && (there.has(mark.born) || there.size < keep.MOST_FLATS));
    last = lacks ? [] : partsOf(after);
    if (after !== before || lacks) page.update(after === before ? { ...after } : after);
  }

  /** "Forget everything" was pressed in another tab: this one has nothing left either. */
  async function forgotten() {
    const houses = page.houses(); // begun first, so that no answer that is on its way is kept after it
    keep.clear(undefined, ["sessionStorage"]);
    knows(keep.forgottenAt());
    afresh();
    wiping = false;
    page.wipe(GONE);
    if (!(await houses) && page.get().notice === GONE) page.update({ ...page.get(), notice: NOT_GONE });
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
      const replies = new Map(); // one call for each code of a flat, and every question of it reads that
      return Promise.all(card.parts.map(async ({ flat, fact, code, ref }) => {
        const key = `${flat} ${code}`, first = !replies.has(key);
        if (first) replies.set(key, inTime(page.card({ code, ref })).catch(() => null));
        const reply = await replies.get(key), name = flats.get(flat).name;
        return { flat, fact, to: { kind: "card", code }, silent: !reply, unheard: `${name}: the card ${code} did not answer.`, none: `${name}: the card ${code} has no answer to this yet.`, take: (state) => (reply && first ? cardSaid(state, flat, reply, today()).state : state) };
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
      // A site says it in its own words. Of the cards each one that did not answer is named, unless none of them did.
      const mute = answers.filter((a) => a.silent), site = mute.find((a) => typeof a.silent === "string")?.silent;
      const unheard = site ? [site] : mute.length && mute.length === answers.length ? ["The answers site did not answer. Nothing changed."] : mute.map((a) => a.unheard);
      const none = [...new Set([...unheard, ...answers.filter((a) => !a.silent && open.has(`${a.flat} ${a.fact}`)).map((a) => a.none)])];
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
    const answer = new Map(read), part = (key) => (key === "noise" && roadless(answer.get(key)) ? "the roads for the night noise" : LABEL[key] ?? key);
    const had = (key) => valueOf(now.city?.[key]) !== null, named = (keys) => keys.map(part).join(", ");
    const failed = read.filter(([key, figure]) => !isAnsweredBy(key, figure)).map(([key]) => key);
    const stays = failed.filter(had), never = failed.filter((key) => !had(key));
    // A source that answered and has nothing here now is no failure: the old figure stays, and the reading has its day.
    const empty = read.filter(([key, figure]) => had(key) && !failed.includes(key) && valueOf(figure) === null).map(([key]) => key);
    const fresh = Object.fromEntries(read.filter(([key, figure]) => figure && !stays.includes(key) && !empty.includes(key)));
    const after = learned(state, id, fresh, false, failed.length ? undefined : today()), next = after.flats.find((f) => f.id === id);
    const place = listed(after).length > 1 ? placeNow(state, after, id) : "";
    const rent = rentCheckAgain(state, after, id), moved = whatMoved(now, next).filter((line) => line !== SAME || !rent.length).map((line) => (line === SAME && empty.length ? "Read again today." : line));
    const lines = [...(stays.length ? [`Could not be read again: ${named(stays)}. The old figures stay.`] : []), ...(never.length ? [`Could not be read: ${named(never)}.`] : []),
      ...(empty.length ? [`The city has nothing here now: ${named(empty)}. The old figures stay.`] : []),
      ...(stays.length && Object.keys(fresh).length === 0 ? [] : [...moved, ...rent]), ...(place && !place.includes("did not") ? [place] : [])];
    page.update({ ...after, reread: { flat: id, lines } });
  }

  async function forget() {
    const gone = await page.houses(); // first, so that no answer that is on its way is kept after it
    keep.forgetAll();
    knows(keep.forgottenAt());
    afresh();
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
    /** The page is shown, also again out of the back/forward cache, where no storage event reached it. */
    shown: () => (!wiping && missed() ? forgotten() : undefined),
    /** A press on one of the buttons of views/keep.js. False for any other. */
    press: (action, id) => Object.hasOwn(does, action) && (does[action](id), true),
    /** Another tab of this page, or the browser, changed the storage. key null: all of it was emptied. */
    elsewhere({ key, newValue }) {
      // Any event can be the first that shows the forgetting. One that comes after this tab has emptied itself for that
      // time is left alone: what is there now is newer.
      const signal = key === keep.FORGET && newValue && newValue !== forgot;
      if (!wiping && (signal || missed())) return forgotten();
      if (key === keep.FORGET) return;
      if ((key !== null && key !== keep.DEVICE) || !page.get().keep?.can) return;
      // What stands there now counts: an event can come after this tab has written something newer.
      let text;
      try {
        text = keep.look();
      } catch {
        return; // blocked since: the next save says so
      }
      if (text === known) return;
      if (text !== null) return follow(text);
      if (!page.get().keep.since) return;
      last = [];
      page.update({ ...page.get() }); // save() sees that the entry is gone
    },
  };
}
