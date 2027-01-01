// What the page keeps on the visitor's device: the one place that reads and writes the browser's storage for it. Without
// his yes it is kept for this tab only (sessionStorage), with it until he forgets it (localStorage). No cookie, nothing
// on a server. The contract is "What the page keeps on the device" in docs/agent/CONTRACTS.md.
//
// What comes out of the storage is data from outside: only what fits the shapes below comes back, field by field. The same
// shapes decide what goes in, so a field that is not named here (a picture, a key, a conversation) is never written.
//
// Several tabs of this page share the one device entry (js/ui/remember.js does it):
// 1. The yes is a fact of the device. A tab without it never writes or removes the device entry. It takes the yes over, and
//    with it the flats, as soon as it sees the entry: at the storage event, or at its next save.
// 2. A tab with the yes reads the entry before it writes, and joins the two flat by flat. A flat has a mark of its own
//    (born) and the time of its last change (changed): the newer change of one flat wins, whole. The city's figures are
//    nobody's change, so a flat keeps those that only one side has. A wish follows the tab that changed it last, and the
//    questions that wait are put together.
// 3. A flat that is removed in one tab is noted in the entry (gone) and stays removed, also where another tab changed it
//    meanwhile: only Undo in the tab that removed it brings it back.
// 4. "Forget everything" is a signal of its own (FORGET), and only it empties the other tabs. It stays on the device as the
//    time of the forgetting, so that a tab that missed the storage event (frozen, or kept in the back/forward cache) sees at
//    load, at pageshow and before it saves that what it holds is older, and empties itself. A later yes starts anew. When
//    the entry is missing without it, somebody took it away in the browser: the tab keeps what it shows until it is closed,
//    and says so.
import { DEMANDS } from "./decide.js";
import { isDate } from "./directory.js";
import { LABELS } from "./ladder.js";
import { isRentFact, rentValue } from "./rent_questions.js";
import { blockAges } from "./rent_sources.js";

export const VERSION = 1;
/** What this file writes: one entry, in one of the two storages. */
export const TAB = "flatwing-tab", DEVICE = "flatwing-device";
/**
 * The time of the last "Forget everything", in milliseconds, and nothing else. It stays on the device: the other tabs hear
 * it as a storage event, and one that did not reads it later.
 */
export const FORGET = "flatwing-forget";
/** The time of the last forgetting that this tab knows of. For the tab. */
const SEEN = "flatwing-forget-seen";
/** The day on which the relay said that its free amount is used up. For the tab. */
const SPENT = "flatwing-free-used-up";
// Everything this site writes begins like this: the page's own entries, and the kit's, among them the visitor's AI key
// (nsweb-) and the links to partner networks (nsdeploy-).
const OURS = ["flatwing-", "nsweb-", "nsdeploy-"];
/** What an entry holds at most. write() writes no more than read() takes: beyond it the newest are kept. */
export const MOST_FLATS = 60, MOST_PUT = 500;
const MOST_GONE = 500, MOST_CHARACTERS = 4_500_000; // a browser gives a site about 5 million

// ---- the shapes ----
// A shape is a function: the clean value, or undefined for what does not fit.
const CONTROL = /(?![\n\t])[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu;

// ---- keys ----
// Nothing that looks like a key is written, also inside a text that was pasted. The open tab keeps the text as typed.
const LEFT_OUT = "[left out: looks like a key]";
// The keys of every provider the assistant's key form knows (the kit's runtime/ui.js: Otari, Gemini, Groq, OpenRouter,
// OpenAI, Anthropic), of other common services, and what follows "Bearer".
const KNOWN = /(?<![A-Za-z\d])(?:sk-|tk-|otk_|AIza|AQ\.|gsk_|xai-|hf_|pplx-|r8_|ghp_|github_pat_)[\w.-]{12,}|(?<=\b[Bb]earer\s{1,4})[\w.~+/=-]{16,}/g;
// A list of beginnings will always miss one. So also: 32 or more characters in one run, with letters and digits, that no
// listing or reply needs. A web address is stepped over as a whole (the first group).
const RUNS = /((?:https?:\/\/|www\.)[^\s<>"]+|(?<![\w.@-])(?:[a-z\d-]+\.)+[a-z]{2,}\/[^\s<>"]*)|[\w.-]+/gi;
const IBAN = /^[A-Z]{2}\d{2}[A-Z\d]{11,30}$/;
/** A part of a longer name that is a word or a number: "Balkon", "2026", "75m2", "3OG", "gesamt2022". */
const WORD = /^(?:[A-Za-z]*|[A-Z]?[a-z]+\d{1,4}|[A-Z]+\d{1,4}|[A-Za-z]{1,3}\d+|\d+(?:[A-Za-z]{1,3}\d?)?)$/;
/** The match without the dots and dashes of the sentence around it, replaced; they stay. */
const leftOut = (run) => {
  let end = run.length;
  while (run[end - 1] === "." || run[end - 1] === "-") end--;
  return LEFT_OUT + run.slice(end);
};
const isKeyLike = (run) => {
  const bare = leftOut(run).slice(LEFT_OUT.length), core = run.slice(0, run.length - bare.length);
  return core.length >= 32 && /\d/.test(core) && /[A-Za-z]/.test(core) && !IBAN.test(core) && !core.split(/[-_.]/).every((part) => WORD.test(part));
};
export const noKeys = (v) => v.replace(KNOWN, leftOut).replace(RUNS, (run, address) => (!address && isKeyLike(run) ? leftOut(run) : run));

// ---- text ----
/** Invisible characters go, as the check of the listing takes them out (fit.js): the word stays whole. Other control characters become a space. */
const visible = (v) => v.replace(/\p{Cf}/gu, "").replace(CONTROL, " ");
const cleanText = (v) => visible(v).replace(/[<>]/g, "");
/** Text that the page's own code, a source or an answer wrote. No tag can stand in it. */
const text = (most) => (v) => (typeof v === "string" && v.length <= most ? noKeys(cleanText(v)).slice(0, most) : undefined);
/** A number of the address register, which is not cut however long it is. */
const ident = (v) => (typeof v === "string" && v.length <= 120 ? cleanText(v) : undefined);
/** A listing or a reply as it was pasted, which the page escapes wherever it shows it. It may hold a "<". */
const pasted = (v) => (typeof v === "string" && v.length <= 200_000 ? noKeys(visible(v)).slice(0, 5000) : undefined);
/** The last look at everything that is written, also at what has no shape of its own. */
const withoutKeys = (name, v) => (name.search(KNOWN) >= 0 ? undefined : typeof v === "string" ? v.replace(KNOWN, leftOut) : v);
const like = (pattern) => (v) => (typeof v === "string" && pattern.test(v) && noKeys(v) === v ? v : undefined);
const number = (v) => (Number.isFinite(v) && Math.abs(v) < 1e9 ? v : undefined);
const whole = (v) => (Number.isInteger(v) && v >= 0 && v < 1e6 ? v : undefined);
const flag = (v) => (typeof v === "boolean" ? v : undefined);
/** A time in milliseconds. */
const time = (v) => (Number.isInteger(v) && v >= 0 && v < 1e14 ? v : undefined);
const day = (v) => (isDate(v) ? v : undefined);
const oneOf = (...all) => (v) => (all.includes(v) ? v : undefined);
const either = (...shapes) => (v) => shapes.reduce((got, shape) => (got === undefined ? shape(v) : got), undefined);
const orNull = (shape) => (v) => (v === null ? null : shape(v));
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
/** Every item fits, or none is taken. */
const list = (shape, most) => (v) => {
  if (!Array.isArray(v) || v.length > most) return undefined;
  const all = v.map((one) => shape(one));
  return all.includes(undefined) ? undefined : all;
};
const row = (...shapes) => (v) => {
  if (!Array.isArray(v) || v.length !== shapes.length) return undefined;
  const all = shapes.map((shape, i) => shape(v[i]));
  return all.includes(undefined) ? undefined : all;
};
/** Fields with a name of ours. One that does not fit is left out, and without one of the needed the whole does not fit. */
const fields = (needed, more = {}) => (v) => {
  if (!isObject(v)) return undefined;
  const out = {};
  for (const [name, shape] of Object.entries({ ...needed, ...more })) {
    const got = Object.hasOwn(v, name) ? shape(v[name]) : undefined;
    if (got !== undefined) out[name] = got;
    else if (Object.hasOwn(needed, name)) return undefined;
  }
  return out;
};
/** Fields whose names are data, such as a year or a fact. */
const table = (names, shape, most = 40) => (v) => {
  if (!isObject(v) || Object.keys(v).length > most) return undefined;
  const good = Object.entries(v).filter(([name]) => names.test(name) && !(name in Object.prototype));
  return Object.fromEntries(good.map(([name, one]) => [name, shape(one)]).filter(([, one]) => one !== undefined));
};
const NAME = /^[a-z][a-z\d_]{0,29}$/i;
/** A small value of a figure that has no shape of its own here yet. */
const small = (depth) => (v) => either(orNull(number), flag, text(400), ...(depth ? [list(small(depth - 1), 60), table(NAME, small(depth - 1))] : []))(v);

/** A city figure (docs/agent/CONTRACTS.md, "City figure"). */
const figure = (value, more = {}) => fields({ value: orNull(value), source: text(400) }, { date: orNull(text(40)), reason: text(400), why: text(20), mapped: flag, ...more });
const metres = { name: text(200), metres: number };
const wall = orNull(fields({ db: number, calculated: orNull(flag) }, {
  points: whole, road: orNull(fields({ metres: number }, { name: orNull(text(200)) })), faces: oneOf("N", "NE", "E", "SE", "S", "SW", "W", "NW"),
}));
const place = row(text(200), number, number);
const rates = table(/^[^<>]{1,60}$/, orNull(number));
const police = figure(fields({ years: table(/^\d{4}$/, rates) }, { name: text(200), rank: fields({ of: whole, higher: rates }) }));
/** The years of a block's houses (js/rent_sources.js): only the counts are read back, and code works out the rest of them anew. */
const year = (v) => (whole(v) >= 1000 && v <= 2100 ? v : undefined);
const counted = list(fields({ from: orNull(year), to: year, houses: whole }), 40);
function ages(v) {
  const counts = counted(v?.counts);
  return counts?.length && counts.every(({ from, to, houses }) => houses > 0 && (from === null || from <= to)) ? blockAges(counts) : undefined;
}
const CITY = {
  place: figure(fields({ wohnlage: oneOf("einfach", "mittel", "gut"), part: oneOf("West", "Ost") })),
  ages: figure(ages),
  noise: figure(fields({ quiet: number, loud: number }, { street: wall, yard: wall, points: whole, next: number }), { places: list(row(number, number, number, oneOf("street", "yard", "end")), 2000) }),
  kitas: figure(whole, { places: list(row(text(200), number, number, either(number, text(40))), 300) }),
  school: figure(fields(metres), { places: place }),
  commute: figure(fields({ minutes: number, lines: list(text(40), 20) }), { places: fields({}, {
    legs: list(row(text(40), like(/^#[\da-f]{3,6}$/i), list(row(text(200), number, number, number), 100)), 20),
    stops: figure(list(fields({ ...metres, lines: list(row(text(40), text(40)), 60) }), 20), { places: list(place, 20) }),
  }) }),
  shops: figure(list(fields(metres), 20), { places: list(place, 20) }),
  parks: figure(list(fields(metres), 20), { places: list(place, 20) }),
  crime: fields({ area: police, berlin: police }),
  heat: figure(small(1)),
  hints: list(fields({ text: like(/^[^<>]{1,300}$/), why: text(400), source: text(400) }, { date: orNull(text(40)) }), 20),
};

// ---- the houses, packed ----
// A ring of corners as whole millimetres, each counted from the one before, as js/world/near.js packs them: it comes back
// exactly as the register gave it.
const mm = (v) => Math.round(v * 1000);
const pack = (ring, [east, north]) => {
  let x = mm(east), y = mm(north);
  return ring.flatMap(([e, n]) => {
    const step = [mm(e) - x, mm(n) - y];
    [x, y] = [mm(e), mm(n)];
    return step;
  });
};
/** The ring again. Not one with fewer than three corners or without an area. */
function unpack(steps, [east, north]) {
  if (!Array.isArray(steps) || steps.length < 6 || steps.length > 8000 || steps.length % 2 || !steps.every((v) => Number.isInteger(v) && Math.abs(v) < 1e7)) return undefined;
  const ring = [];
  for (let i = 0, x = mm(east), y = mm(north); i < steps.length; i += 2) {
    x += steps[i];
    y += steps[i + 1];
    ring.push([x / 1000, y / 1000]);
  }
  const [[ox, oy]] = ring;
  const twice = ring.reduce((sum, [ax, ay], i) => {
    const [bx, by] = ring[(i + 1) % ring.length];
    return sum + (ax - ox) * (by - oy) - (bx - ox) * (ay - oy);
  }, 0);
  return Math.abs(twice) > 0.1 ? ring : undefined;
}
const packHouse = (centre) => ({ outline, floors, holes = [] }) => [floors, pack(outline, centre), ...holes.map((ring) => pack(ring, centre))];
const unpackHouse = (centre) => (v) => {
  if (!Array.isArray(v) || !(whole(v[0]) > 0) || v[0] > 200) return undefined;
  const [outline, ...holes] = v.slice(1).map((ring) => unpack(ring, centre));
  return !outline || holes.includes(undefined) ? undefined : { outline, floors: v[0], ...(holes.length && { holes }) };
};
const houses = (centre) => list(unpackHouse(centre), 5000);

function packGround({ ground, floors, outline, around }) {
  const centre = ground?.centre ?? outline[0][0];
  return { centre, ...(floors && { floors }), outline: outline.map((ring) => pack(ring, centre)), around: around.map(packHouse(centre)), ...(ground && { ground: packHouse(centre)(ground), street: ground.street }) };
}
function unpackGround(v) {
  const centre = isObject(v) ? row(number, number)(v.centre) : undefined;
  const got = centre && fields({ outline: list((ring) => unpack(ring, centre), 50), around: houses(centre) }, { floors: whole, ground: unpackHouse(centre), street: row(number, number) })(v);
  if (!got) return undefined;
  const { ground, street, ...rest } = got;
  return { ...rest, ground: ground && street ? { centre, ...ground, around: rest.around, street } : null };
}
const packed = new WeakMap(); // the register's answer is large and does not change: it is packed once
/** What cannot be packed is not kept. */
function packOnce(one, value) {
  if (packed.has(one)) return packed.get(one);
  let whole;
  try {
    whole = { ...one, ...value(one) };
  } catch {
    // Not in the shape that near.js gives.
  }
  packed.set(one, whole);
  return whole;
}
const packedHouse = (house) => packOnce(house, ({ value }) => ({ value: value && packGround(value) }));
const packedRing = (ring) => packOnce(ring, ({ value }) => {
  const at = value?.[0]?.outline[0] ?? [0, 0];
  return { at, value: value && value.map(packHouse(at)) };
});

/** The figures of one address. One that does not fit is left out, and the others stay. */
function cityOf(v) {
  if (!isObject(v)) return undefined;
  const out = {};
  for (const [name, one] of Object.entries(v).slice(0, 30)) {
    if (!NAME.test(name) || name in Object.prototype) continue;
    const shape = name === "house" ? figure(unpackGround)
      : name === "ring" ? figure(houses(row(number, number)(one?.at) ?? [0, 0]))
        : Object.hasOwn(CITY, name) ? CITY[name] : figure(small(4));
    const got = shape(one);
    if (got !== undefined) out[name] = got;
  }
  return out;
}

// ---- a flat, a floor plan, a question ----
const FLAT = /^added-\d{1,6}$/, born = like(/^[\w-]{1,40}$/), FACT = /^[a-z][a-z\d_]{0,29}$/;
const source = like(/^[a-z_]{1,20}$/);
const said = { by: text(200), date: day, label: text(120), note: text(600), quote: either(number, text(600)), unit: flag };
const answers = table(FACT, fields({ value: either(number, text(600)), source }, said));
/** What was answered. The rent check counts with its three, so each has to be one of the answers the contract allows. */
function gotOf(v) {
  const got = answers(v);
  return got && Object.fromEntries(Object.entries(got).filter(([fact, one]) => !isRentFact(fact) || rentValue(fact, one.value) !== null));
}
const QUESTION_IDS = list(like(FACT), 20), LINES = list(pasted, 100);
const FACTS = table(FACT, fields({}, { value: either(number, flag), source: text(400), date: orNull(text(40)), by: text(200) }));
const APART = list(fields({ fact: like(FACT), quote: either(number, text(600)), source }, said), 100);
const REPLIES = list(fields({ words: pasted, clear: flag }, { fact: like(FACT), date: day }), 100);
// A pasted reply that still waits for the visitor's yes ("not read yet", js/ui/heard.js). no: he said no to what was read.
const UNREAD = list(fields({ fact: like(FACT), words: pasted }, { date: day, no: flag }), 20);
const COMPANY = fields({ name: text(200), knows: flag }, { onList: flag, date: day });
// A field the visitor emptied is undefined in the tab. JSON would drop it and the figure of the text would be back: it is written as null.
const FIX = table(NAME, small(1));
const fix = (v) => FIX(isObject(v) ? Object.fromEntries(Object.entries(v).map(([name, one]) => [name, one ?? null])) : v);
const emptied = (flat) => (flat.fix ? { ...flat, fix: Object.fromEntries(Object.entries(flat.fix).map(([name, one]) => [name, one ?? undefined])) } : flat);

const flatShape = fields({
  id: like(FLAT), name: text(200), open: QUESTION_IDS, facts: FACTS,
}, {
  closed: QUESTION_IDS, text: pasted, rent: number, size: number, ref: like(/^[\w-]{1,30}$/), adNumber: like(/^[\w-]{1,30}$/), numberTyped: flag,
  query: text(200), coords: row(number, number), rough: flag, district: text(80), side: oneOf("street", "yard"), read: day,
  address: fields({ id: ident, label: text(200), at: row(number, number), lonLat: row(number, number) }, { district: text(80), borough: text(80), area: text(20) }),
  fix, got: gotOf,
  apart: APART, replies: REPLIES, unread: UNREAD, company: COMPANY, otherListing: day,
  dismissed: LINES, confirmed: LINES, city: cityOf, born, changed: time,
  // A house the city does not have, the neighbour that lends its street, a project, and two files that differ.
  unbuilt: flag, project: text(200), two: list(text(200), 8),
  door: fields({ id: ident, label: text(200), at: row(number, number), lonLat: row(number, number) }, { district: text(80), borough: text(80), area: text(20) }),
  nextDoor: fields({ id: ident, label: text(200), at: row(number, number), lonLat: row(number, number) }, { district: text(80), borough: text(80), area: text(20) }),
});
const box = row(number, number, number, number), sides = oneOf("left", "right", "top", "bottom");
const room = fields({ id: whole, m2: number, at: row(number, number), floor: list(box, 4000), sides: list(sides, 4) }, { name: orNull(text(60)) });
// Only the measured rooms, as numbers. The picture is no field here.
const planShape = fields({
  w: number, d: number, walls: list(box, 4000), rooms: list(room, 60),
  open: list(fields({ r: box, axis: number, kind: oneOf("door", "window"), side: orNull(sides), rooms: list(whole, 10) }), 500),
}, { size: number, scale: oneOf("bar", "size"), turn: number, px: table(NAME, number), street: sides, sleep: whole, gone: list(room, 60) });
const putShape = fields({
  flat: like(FLAT), fact: like(FACT), date: day,
  to: fields({ kind: oneOf("site", "card", "message") }, { name: text(120), domain: like(/^[a-z\d.-]{1,120}$/), code: like(/^FW-[A-Z\d]{4}$/) }),
});
/** The items that fit. The others are left out. */
const good = (shape, most) => (v) => (Array.isArray(v) ? v.slice(0, most).map((one) => shape(one)).filter((one) => one !== undefined) : []);

// ---- what was answered about a sample ----
// A sample is code, so it is in neither entry. What somebody answered about one stays with it while the tab is open.
const SAMPLES = "flatwing-samples";
const sampleShape = fields({
  id: like(/^[a-z]{1,30}$/), open: QUESTION_IDS, facts: FACTS,
}, {
  closed: QUESTION_IDS, got: gotOf, apart: APART, replies: REPLIES, unread: UNREAD, company: COMPANY, otherListing: day, dismissed: LINES, confirmed: LINES,
});
const answeredOf = ({ id, open, closed, facts, got, apart, replies, unread, company, otherListing, dismissed, confirmed }) =>
  JSON.stringify(sampleShape({ id, open: open.map((q) => q.id), closed: Object.keys(closed ?? {}), facts, got, apart, replies, unread, company, otherListing, dismissed, confirmed }));

/** At every change: what was answered about the samples, against the samples as the page begins with them. */
export function saveSamples(flats, fresh) {
  const begun = new Map(fresh.map((f) => [f.id, answeredOf(f)]));
  const changed = flats.filter((f) => f.sample && answeredOf(f) !== begun.get(f.id)).map(answeredOf);
  try {
    if (changed.length) globalThis.sessionStorage.setItem(SAMPLES, `[${changed.join(",")}]`);
    else globalThis.sessionStorage.removeItem(SAMPLES);
  } catch {
    // A browser that keeps nothing: the answers last as long as the page does.
  }
}

/** The flats of a page that is loaded again, its samples with what was answered about them in this tab. */
export function withSamples(flats, now = Date.now()) {
  let kept = [];
  try {
    kept = good(sampleShape, 3)(JSON.parse(globalThis.sessionStorage.getItem(SAMPLES) ?? "[]"));
  } catch {
    // Not ours, or blocked.
  }
  return flats.map((flat) => {
    const one = flat.sample && kept.find((k) => k.id === flat.id);
    if (!one) return flat;
    // Only the names of the questions are kept. The questions are the sample's own.
    const asked = new Map([...flat.open, ...Object.values(flat.closed ?? {})].map((q) => [q.id, q]));
    const known = (ids) => ids.filter((id) => asked.has(id));
    const { open, closed = [], facts, ...rest } = withoutOver(one, now);
    return { ...flat, ...rest, facts: { ...flat.facts, ...facts }, open: known(open).map((id) => asked.get(id)), ...(closed.length && { closed: Object.fromEntries(known(closed).map((id) => [id, asked.get(id)])) }) };
  });
}

// ---- a trial card ----
const ONE_DAY = 86_400_000;
/** A trial card ("Try it as the owner") lives for a day. Where only a day is known its answer goes with that day (UTC). */
const isOver = ({ source, date }, now) => source === "trial" && !(Date.parse(date) <= now + 300_000 && now < Date.parse(date) + ONE_DAY);
/** The flat without what a trial card said once its day is over: the answers, what they set, and the questions are open again. */
function withoutOver(flat, now) {
  const { got = {}, apart, closed = [] } = flat, held = apart?.filter((one) => !isOver(one, now));
  const next = apart && held.length < apart.length ? { ...flat, apart: held } : flat;
  if (!Object.values(got).some((one) => isOver(one, now))) return next;
  // Two trial cards on one flat go together: what one set cannot be told from what the other did.
  const gone = Object.keys(got).filter((fact) => got[fact].source === "trial"), without = (all, drop) => Object.fromEntries(Object.entries(all).filter(([name, one]) => !drop(name, one)));
  const still = closed.filter((fact) => !gone.includes(fact)), { closed: _, ...rest } = next;
  return {
    ...rest, got: without(got, (fact) => gone.includes(fact)), facts: without(flat.facts, (_name, one) => one.by === LABELS.trial),
    open: [...flat.open, ...closed.filter((fact) => gone.includes(fact) && fact !== "heating" && !flat.open.includes(fact))], ...(still.length && { closed: still }), // heating is never asked by itself
  };
}
/** All flats, and to whom the questions went. A card whose day is over is not asked again. */
function withoutTrials(flats, put, now) {
  const kept = flats.map((flat) => withoutOver(flat, now)), was = new Map(flats.map((f, i) => [f.id, [f, kept[i]]]));
  const over = ({ flat, fact, to }) => { const [before, after] = was.get(flat); return to.kind === "card" && Boolean(before.got?.[fact]) && !after.got?.[fact]; };
  return { flats: kept, put: put.filter((one) => was.has(one.flat) && !over(one)) };
}

const cleaned = new WeakMap(); // a flat that did not change is not cleaned again
function plain(flat) {
  if (cleaned.has(flat)) return cleaned.get(flat);
  const { city, open, closed, ...rest } = flat;
  const clean = flatShape({ ...rest, open: open.map((q) => q.id), closed: Object.keys(closed ?? {}) });
  if (clean && city) {
    const { house, ring, ...others } = city;
    clean.city = { ...cityOf(others), ...(house && { house: packedHouse(house) }), ...(ring && { ring: packedRing(ring) }) };
  }
  cleaned.set(flat, clean);
  return clean;
}
/** One flat can be kept: it has an address or a listing. A sample is code. */
export const isKept = (flat) => !flat.sample && Boolean(flat.address || flat.text);

/** Both would be written down the same way: only what is kept counts as a change. */
export const isSame = (a, b) => a === b || JSON.stringify(plain(a)) === JSON.stringify(plain(b));

/**
 * The flats without the city's largest figures, until `over` characters are gone: the houses around first, then the others.
 * Such a flat has no day of reading, so the page offers to read its figures again.
 */
function lighter(flats, over, left) {
  const parts = flats.flatMap(({ id, city = {} }) => Object.entries(city).map(([key, figure]) => ({ id, key, size: JSON.stringify(figure).length })));
  const drop = new Map();
  for (const { id, key, size } of parts.sort((a, b) => (b.key === "ring") - (a.key === "ring") || b.size - a.size)) {
    if (over <= 0) break;
    over -= size;
    drop.set(id, [...(drop.get(id) ?? []), key]);
  }
  left.push(...drop.keys());
  return flats.map((flat) => {
    if (!drop.has(flat.id)) return flat;
    const { read, ...rest } = flat;
    return { ...rest, city: Object.fromEntries(Object.entries(flat.city).filter(([key]) => !drop.get(flat.id).includes(key))) };
  });
}

/** The wishes the page knows, with a weight it knows. */
const wishes = (v) => Object.fromEntries(Object.entries(table(NAME, oneOf(0, 1, 2, 3))(v) ?? {}).filter(([key]) => Object.hasOwn(DEMANDS, key)));

/**
 * The entry as text. today: the day it is written. marks: { born, changed } of each flat by its id. gone: the marks of the
 * flats that were removed. An entry that would be too large loses figures of the city, which can be read again, and left
 * gets the ids of their flats. When that is not enough it throws: an answer of the visitor is never left out silently.
 * Beyond MOST_FLATS flats and MOST_PUT questions that were put, the oldest are not written, and full gets "flats" or "put".
 */
export function write(state, { remember = null, later = false, today, marks = new Map(), gone = [], left = [], full = [] }) {
  const held = withoutTrials(state.flats.filter(isKept).map(plain).filter(Boolean), good(putShape, Infinity)(state.put), Date.now());
  const flats = held.flats.slice(-MOST_FLATS), ids = new Set(flats.map((f) => f.id));
  // A flat is added at the end, and so is a question: the end is the newest.
  const asked = held.put.filter((one) => ids.has(one.flat)), put = asked.slice(-MOST_PUT);
  if (held.flats.length > flats.length) full.push("flats");
  if (asked.length > put.length) full.push("put");
  const plans = Object.fromEntries(Object.entries(state.plans ?? {}).filter(([id]) => ids.has(id)).map(([id, plan]) => [id, planShape(plan)]).filter(([, plan]) => plan));
  if (whole(state.next) === undefined) throw new Error("the next flat number is none");
  const entry = { v: VERSION, written: today, remember: day(remember) ?? null, later: later === true, at: state.at === null || ids.has(state.at) ? state.at : "list", next: state.next, wants: wishes(state.wants), flats: flats.map((f) => { const mark = marks.get(f.id); return mark ? { ...f, born: mark.born, changed: mark.changed } : f; }), plans, put, ...(gone.length && { gone: gone.slice(-MOST_GONE) }) };
  const all = JSON.stringify(entry, withoutKeys);
  if (all.length <= MOST_CHARACTERS) return all;
  const less = JSON.stringify({ ...entry, flats: lighter(entry.flats, all.length - MOST_CHARACTERS, left) }, withoutKeys);
  if (less.length > MOST_CHARACTERS) throw new Error("the flats are too large to be kept");
  return less;
}

/** What an entry holds, clean, or null when it is none of ours: broken, too large, or of another version. now: the time it is read. */
export function read(entry, now = Date.now()) {
  let v = null;
  try {
    if (typeof entry === "string" && entry.length <= MOST_CHARACTERS) v = JSON.parse(entry);
  } catch {
    // Not ours.
  }
  if (!isObject(v) || v.v !== VERSION || !day(v.written)) return null;
  const { flats, put } = withoutTrials(good(flatShape, MOST_FLATS)(v.flats).filter((f, i, all) => isKept(f) && all.findIndex((other) => other.id === f.id) === i), good(putShape, MOST_PUT)(v.put), now);
  const ids = new Set(flats.map((f) => f.id));
  return {
    written: v.written, remember: day(v.remember) ?? null, later: v.later === true,
    flats: flats.map((f) => ({ ...emptied(f), born: f.born ?? f.id, changed: f.changed ?? 0 })), gone: list(born, MOST_GONE)(v.gone) ?? [],
    at: ids.has(v.at) || v.at === "list" ? v.at : null,
    next: Math.max(whole(v.next) ?? 1, 1, ...flats.map((f) => Number(f.id.slice(6)) + 1)),
    wants: wishes(v.wants),
    plans: Object.fromEntries(Object.entries(table(FLAT, planShape, MOST_FLATS)(v.plans) ?? {}).filter(([id]) => ids.has(id))),
    put,
  };
}

// ---- the browser's storage ----
// Each of the two can be missing, blocked or full, and then throws. A browser that fails with one of them is taken as one
// that keeps nothing, so that what the page says about it is true.

/** The device entry as it stands there, or null. It throws where the browser blocks it. */
export const look = () => globalThis.localStorage.getItem(DEVICE);

/** { can, entry }: whether this browser keeps anything, and what an earlier visit kept (read()), or null. tab: what this tab still held beside the device's. */
export function load() {
  try {
    const kept = read(look()), tab = read(globalThis.sessionStorage.getItem(TAB));
    return { can: true, entry: kept?.remember ? kept : tab, ...(kept?.remember && tab && { tab }) };
  } catch {
    return { can: false, entry: null };
  }
}

/**
 * Keeps the entry on the device, or for this tab only; null takes this tab's away. False when the browser refuses. The
 * device entry is never taken away here: other tabs keep theirs in it.
 */
export function save(entry, onDevice) {
  try {
    const { sessionStorage: tab } = globalThis;
    if (entry && onDevice) globalThis.localStorage.setItem(DEVICE, entry);
    else if (entry) tab.setItem(TAB, entry);
    if (!entry || onDevice) tab.removeItem(TAB);
    return true;
  } catch {
    clear([TAB], ["sessionStorage"]);
    return false;
  }
}

/** "Forget everything": takes away all that this site wrote, and then tells the other tabs. A tab that heard it before the entry was gone would take the flats over once more. */
export function forgetAll() {
  clear();
  try {
    globalThis.localStorage.setItem(FORGET, String(Date.now()));
  } catch {
    // A browser that keeps nothing has no other tab that remembers.
  }
}

/** The time of the last forgetting on this device, or null. */
export function forgottenAt() {
  try {
    return globalThis.localStorage.getItem(FORGET);
  } catch {
    return null;
  }
}

/** This tab knows of the forgetting at that time: what it holds from now on is newer. */
export function noteForgotten(at) {
  try {
    if (at !== null) globalThis.sessionStorage.setItem(SEEN, at);
  } catch {
    // A browser that keeps nothing keeps no flat that could be old.
  }
}

/** At load: empties what this tab kept from before a forgetting that it missed. True when there was something of that kind. */
export function clearForgotten() {
  const at = forgottenAt();
  if (at === null) return false;
  let older = false;
  try {
    const { sessionStorage: tab } = globalThis, seen = tab.getItem(SEEN);
    if (seen !== at) {
      older = seen !== null || Array.from({ length: tab.length }, (_, i) => tab.key(i)).some((key) => key === TAB || key.startsWith("nsweb-") || key.startsWith("nsdeploy-"));
      clear(OURS, ["sessionStorage"]);
    }
  } catch {
    // as above
  }
  noteForgotten(at);
  return older;
}

/** Takes away every entry this site wrote, in both storages or in the one that is named, and nothing else. */
export function clear(starts = OURS, stores = ["sessionStorage", "localStorage"]) {
  for (const name of stores) {
    try {
      const store = globalThis[name], keys = Array.from({ length: store.length }, (_, i) => store.key(i));
      for (const key of keys) if (starts.some((start) => key?.startsWith(start))) store.removeItem(key);
    } catch {
      // A browser that keeps nothing has nothing to forget.
    }
  }
}

/** The day the relay said that its free amount is used up, or null. */
export function spentDay() {
  try {
    return globalThis.sessionStorage.getItem(SPENT);
  } catch {
    return null; // a browser that keeps nothing: known until the page is closed
  }
}
export function noteSpent(day) {
  try {
    globalThis.sessionStorage.setItem(SPENT, day);
  } catch {
    // as above
  }
}
