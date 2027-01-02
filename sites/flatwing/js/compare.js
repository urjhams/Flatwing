// The fair rules for a list of flats. Pure functions on the same input as decide.js: no page, no network.
// A flat loses only if it loses even in its best case, and a missing figure never sets a flat aside.
import { coldRent, DEMANDS, rate, utility } from "./decide.js";

const YEARS = "half of the changes of an area's rate from one year to the next, measured against the earlier year, are this large or smaller (Police Berlin, 143 areas, 2020 to 2025). Between two flats it is a share of the smaller of the two rates.";

/**
 * How far apart two figures are "about the same", each with its reason. A fact without an entry has no limit, so any
 * difference counts: night noise, monthly cost, Kitas, school and shop have no source that states their error.
 * `share`: the limit is a share of the smaller rate, as the change of a year is one of the earlier rate, and a difference
 * under it is about the same. Else "limit or less".
 */
export const LIMITS = {
  commute_min: { limit: 1, reason: "Timetable times are whole minutes." },
  sun_h: { limit: 0.2, reason: "Our calculation samples every 10 minutes and rounds to 0.1 h." },
  break_ins: { limit: 0.3, share: true, reason: `Break-ins: ${YEARS}` },
  bike_theft: { limit: 0.18, share: true, reason: `Bike theft: ${YEARS}` },
  street_robbery: { limit: 0.32, share: true, reason: `Street robbery: ${YEARS}` },
};

// What counts until the visitor has chosen: the same four wishes the page starts with.
const DEFAULTS = { quiet: 1, sun: 1, commute: 1, cost: 1 };
const PARTS = Object.values(DEMANDS).flatMap((d) => d.parts);
const HIGHER = new Set(PARTS.filter((p) => p.good > p.bad).map((p) => p.fact));

// The 1e-9 is for sums like 5 - 4.8, which a computer gives as 0.20000000000000018.
function about(fact, a, b) {
  const { limit = 0, share } = LIMITS[fact] ?? {};
  const apart = Math.abs(a - b);
  return share ? a === b || apart < limit * Math.min(a, b) - 1e-9 : apart <= limit + 1e-9;
}
const better = (fact, a, b) => !about(fact, a, b) && (HIGHER.has(fact) ? a > b : a < b);

/**
 * { best, worst } of one figure of a flat, or null. The rent question's two sums only stand for "low" and "high".
 * A `said` question is the listing's claim: both its answers stay open, and the claim fills no gap.
 */
function spread(flat, fact) {
  const own = flat.facts[fact];
  const asked = flat.open.find((q) => q.id !== "rent" && q.options.some((o) => fact in o.sets));
  const all = asked ? asked.options.map((o) => o.sets[fact] ?? (asked.said ? undefined : own?.value)) : own?.range ?? [own?.value];
  if (all.some((v) => v == null)) return null;
  const [low, high] = [Math.min(...all), Math.max(...all)];
  return HIGHER.has(fact) ? { best: high, worst: low } : { best: low, worst: high };
}

/** The facts on which b is better than a, even with b's worst case against a's best case. */
const ahead = (b, a, facts) => facts.filter((f) => b.of[f] && a.of[f] && better(f, b.of[f].worst, a.of[f].best));

/** b is better on everything that counts: every figure known, none worse beyond the limit, one better beyond it. */
const beats = (b, a, counts) => counts.every((f) => b.of[f] && a.of[f] && !better(f, a.of[f].best, b.of[f].worst)) && ahead(b, a, counts).length > 0;

const alike = (a, b, counts) => counts.every((f) => {
  const [x, y] = [a.of[f], b.of[f]];
  return x && y ? about(f, x.best, y.best) && about(f, x.worst, y.worst) : x === y;
});

// Never the order of the list: flats with the same figures are told apart by their id only.
const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

// How an owner's answer card arrives (ui/store.js cardSaid): a typed code is a message by "answer card".
const CARD = { source: "message", by: "answer card" };

/**
 * The owner's agent says it is let: a "no" from the owner's answer card or from the company's own site. A company
 * that does not know the flat has not let it: that is a hard sign. A pasted reply and a trial card are no agent.
 */
function isLet({ got, company }) {
  const said = got?.genuine;
  return said?.value === "no" && company?.knows !== false && (said.source === "site" || (said.source === CARD.source && said.by === CARD.by));
}

function entry(flat, weights, limit) {
  // decide.js scores the flat. A listed range counts there with its middle, and the rent question's sums not at all.
  const facts = Object.fromEntries(Object.entries(flat.facts).map(([k, f]) => [k, f.range ? { value: (f.range[0] + f.range[1]) / 2 } : f]));
  const { out, noNight, mid } = rate({ ...flat, facts, open: flat.open.filter((q) => q.id !== "rent") }, weights, { rent: limit });
  const of = Object.fromEntries(PARTS.map((p) => [p.fact, spread(flat, p.fact)]));
  // D-018: without a night figure there is none to compare, so such a flat beats no flat that has one.
  if (noNight) of.night_db = null;
  return { id: flat.id, flat, out: out || isLet(flat), noNight, mid, of };
}

/**
 * Ranks the flats and says which are beaten. Small differences can go round in a circle (a beats b, b beats c,
 * c beats a). No flat of such a circle beats another one of it.
 */
function order(entries, counts) {
  const staying = entries.filter((e) => !e.out);
  const reach = new Map(staying.map((b) => [b, new Set(staying.filter((a) => beats(b, a, counts)))]));
  for (const via of staying) for (const from of staying) if (reach.get(from).has(via)) for (const to of reach.get(via)) reach.get(from).add(to);
  const above = new Map(entries.map((a) => [a, staying.filter((b) => beats(b, a, counts) && !reach.get(a)?.has(b))]));
  // A flat is beaten only by a flat that stays itself, so every reason names one that does.
  const memo = new Map();
  const beaten = (a) => memo.get(a) ?? memo.set(a, above.get(a).some((b) => !beaten(b))).get(a);
  // How many flats stand one above the other over this one: a flat never ranks above one that beats it.
  const levels = new Map();
  const depth = (a) => levels.get(a) ?? levels.set(a, a.out ? 0 : Math.max(0, ...above.get(a).map((b) => depth(b) + 1))).get(a);
  for (const e of entries) Object.assign(e, { depth: depth(e), key: JSON.stringify(counts.map((f) => e.of[f])) });
  const sorted = [...entries].sort((a, b) => a.out - b.out || a.noNight - b.noNight || a.depth - b.depth || b.mid - a.mid || a.key.localeCompare(b.key) || byId(a, b));
  // A flat takes the rank of the first flat before it that it is about the same as, whatever stands between them.
  sorted.forEach((e, i) => {
    e.group = sorted.slice(0, i).find((o) => o.out === e.out && o.noNight === e.noNight && o.depth === e.depth && alike(e, o, counts))?.group ?? i;
  });
  sorted.sort((a, b) => a.group - b.group); // stable: within a shared rank the order above stays
  sorted.forEach((e, i) => (e.rank = e.group === sorted[i - 1]?.group ? sorted[i - 1].rank : i + 1));
  for (const e of sorted) e.by = above.get(e).filter((b) => !beaten(b)).sort((a, b) => a.rank - b.rank || byId(a, b))[0];
  return sorted;
}

/** The flats that can go, each with one reason and the data to check it. */
function toGo(sorted, counts, limit) {
  if (sorted.length <= 3) return [];
  const stay = sorted.filter((e) => !e.out && !e.by);
  const every = PARTS.map((p) => p.fact);
  return sorted.flatMap((e) => {
    const rent = coldRent(e.flat);
    let why;
    if (isLet(e.flat)) why = { reason: "let", check: { site: e.flat.got.genuine.by, date: e.flat.got.genuine.date } };
    else if (limit != null && rent > limit) why = { reason: "limit", check: { limit, rent } };
    else if (e.by) why = { reason: "beaten", check: { by: e.by.id, on: ahead(e.by, e, counts) } };
    else return [];
    // What speaks for it: better than the flat that beats it, or else than every flat that stays.
    const rivals = why.reason === "beaten" ? [e.by] : stay;
    const speaks = every.filter((f) => rivals.some((r) => r.of[f]) && rivals.every((r) => !r.of[f] || ahead(e, r, [f]).length));
    return [{ id: e.id, ...why, for: speaks }];
  });
}

/** The flat as it would be after this answer. "No, it is not on offer" is taken as said by the owner's answer card. */
function answered(flat, question, option) {
  const open = flat.open.filter((q) => q !== question);
  if (option.sets.genuine === false) return { ...flat, open, got: { ...flat.got, genuine: { value: "no", ...CARD } } };
  const facts = { ...flat.facts };
  if (question.said) for (const o of question.options) for (const name of Object.keys(o.sets)) delete facts[name];
  for (const [name, value] of Object.entries(option.sets)) facts[name] = { value };
  return { ...flat, facts, open };
}

/**
 * What the owner side or the visitor answered is not asked again, also a yes by message or card that stays a claim and
 * open in decide.js. The listing's own words are no answer, and a reply that could not be read (`quote`) is none.
 */
const answeredAlready = (flat, q) => {
  const got = flat.got?.[q.id];
  return Boolean(got && got.source !== "listing" && got.quote === undefined);
};

/** The one question whose answer can still put one more flat on the list of those that can go, or null. */
function lastQuestion(sorted, canGo, weights, counts, limit) {
  const listed = new Set(canGo.map((g) => g.id));
  const removes = (e, q) => {
    // The answer can be a cold rent over the limit, whatever the two stand-in sums say.
    if (q.id === "rent") return limit != null && coldRent(e.flat) == null && sorted.length > 3 && !listed.has(e.id);
    return q.options.some((o) => {
      // Heating is none of the three reasons.
      if (o.sets.heating === false) return false;
      const after = sorted.map((x) => entry(x === e ? answered(e.flat, q, o) : x.flat, weights, limit));
      return toGo(order(after, counts), counts, limit).some((g) => !listed.has(g.id));
    });
  };
  // What the visitor can look up alone comes first, then by rank. "Is it on offer" comes last: its "no" lists a flat
  // only from an answer card or a company's site, any other question's answer also by message.
  const early = (q) => (q.owner === "you" ? 2 : q.id === "genuine" ? 0 : 1);
  const all = sorted.filter((e) => !e.out).flatMap((e) => e.flat.open.filter((q) => !answeredAlready(e.flat, q)).map((q) => ({ e, q }))).sort((a, b) => early(b.q) - early(a.q) || a.e.rank - b.e.rank || byId(a.e, b.e));
  const found = all.find(({ e, q }) => removes(e, q));
  return found ? { flat: found.e.id, owner: found.q.owner, asks: [found.q.id] } : null;
}

/** The rows of a table of these flats: what counts and is not about the same for all of them. */
const rowsOf = (entries, counts) => counts.filter((f) => entries.some((a) => entries.some((b) => !alike(a, b, [f]))))
  .map((fact) => ({ fact, of: Object.fromEntries(entries.map((e) => [e.id, e.of[fact]])) }));

/**
 * Up to 3 flats with one over the rent limit: it keeps its figures. `side` stays as BH-025 has it (no row and no line
 * names such a flat), so the table's rows stand here, with the ids over the limit, said once, and in `only` the one flat
 * left within it, where there is one: then the page does not say "About the same".
 */
function withOver(entries, counts, limit) {
  const over = limit == null ? [] : entries.filter((e) => coldRent(e.flat) > limit);
  if (!over.length || entries.length > 3) return null;
  const within = entries.filter((e) => !e.out);
  return { ids: over.map((e) => e.id), rows: rowsOf([...within, ...over], counts), ...(within.length === 1 && { only: within[0].id }) };
}

/** Up to 3 flats side by side: only what differs, and which to see first with a line for it and one against it. */
function sideBySide(all, counts) {
  // A flat that is let, over the limit or failed a gate is in no row and no line.
  const sorted = all.filter((e) => !e.out);
  const rows = rowsOf(sorted, counts);
  const [top, ...others] = sorted;
  // Flats that share the first rank are about the same, so none of them is named.
  if (!top || others[0]?.rank === 1) return { rows, first: null };
  // The true lines, the largest difference first: how far one flat is ahead on the scale of decide.js, its worst case
  // against the other's best. Equal differences keep the order of the wishes, then of the ids.
  const lines = (ofTop) => counts.flatMap((fact) => [...others].sort(byId).flatMap((o) => {
    const [win, lose] = ofTop ? [top, o] : [o, top];
    if (!ahead(win, lose, [fact]).length) return [];
    const part = PARTS.find((p) => p.fact === fact);
    return [{ fact, than: o.id, gap: utility(part, win.of[fact].worst) - utility(part, lose.of[fact].best) }];
  })).sort((a, b) => b.gap - a.gap);
  const [pros, cons] = [lines(true), lines(false)];
  // Never one fact for both lines. Where all that speaks against it is on the strongest fact for it, the next one speaks for it.
  const pro = pros.find((p) => !cons.length || cons.some((c) => c.fact !== p.fact)) ?? pros[0];
  const con = cons.find((c) => c.fact !== pro?.fact);
  const say = ({ fact, than }) => ({ fact, than });
  return { rows, first: pro ? { id: top.id, for: say(pro), against: con ? say(con) : null } : null };
}

/**
 * Why a flat is not among the three: an answer that rules it out (a gate), or its rank. A rank shared through a chain
 * of flats is not "about the same": that is only said of a flat that is so with one of those shown.
 */
function leftOut(e, shown, counts, limit) {
  const no = (fact) => e.flat.facts[fact]?.value === false || e.flat.got?.[fact]?.value === "no";
  const gate = e.out && ((no("genuine") && ["offer", "genuine", "an answer says it is not on offer"]) || (no("heating") && ["heating", "heating", "an answer says the building is not being heated"]));
  if (gate) {
    const [reason, fact, says] = gate;
    const { by, date } = e.flat.got?.[fact] ?? {};
    return { id: e.id, reason, says, check: { by, date } };
  }
  const rent = coldRent(e.flat);
  if (limit != null && rent > limit) return { id: e.id, reason: "limit", says: "over your rent limit", check: { limit, rent } };
  if (shown.some((s) => alike(e, s, counts))) return { id: e.id, reason: "rank", says: "about the same as one of the three shown" };
  const tied = shown.some((s) => s.rank === e.rank);
  return { id: e.id, reason: "rank", says: tied ? "not among the three shown" : "ranked behind the three shown" };
}

/** More than 3 flats: the three best still on offer, side by side. */
function bestThree(sorted, counts, limit) {
  const shown = sorted.filter((e) => !e.out).slice(0, 3);
  return { ...sideBySide(shown, counts), left: sorted.filter((e) => !shown.includes(e)).map((e) => leftOut(e, shown, counts, limit)) };
}

/**
 * wants: the visitor's wishes as in decide.js, only once the visitor has chosen them. limit: the highest cold rent.
 * hard: the ids of the flats with a hard sign. They are never ranked or compared.
 * side is for up to 3 flats. shortlist is for more than 3 where nothing can go and no question is left, or where the
 * visitor pressed "Compare now" (compareNow), whatever is left to do or was kept: side by side of the three best still
 * on offer, as side, with left: [{ id, reason: "offer" | "heating" | "limit" | "rank", says, check? }].
 */
export function compare(flats, { wants, limit, hard = [], compareNow = false } = {}) {
  const weights = wants ?? DEFAULTS;
  const counts = Object.entries(weights).filter(([, w]) => w).flatMap(([k]) => DEMANDS[k].parts.map((p) => p.fact));
  const warned = new Set(hard);
  const sorted = order(flats.filter((f) => !warned.has(f.id)).map((f) => entry(f, weights, limit)), counts);
  const canGo = toGo(sorted, counts, limit);
  const question = lastQuestion(sorted, canGo, weights, counts, limit);
  return {
    chosen: Boolean(wants),
    counts,
    ranks: sorted.map(({ id, rank }) => ({ id, rank })),
    hard: flats.filter((f) => warned.has(f.id)).map((f) => f.id).sort(),
    unknown: sorted.flatMap((e) => {
      const facts = counts.filter((f) => !e.of[f]);
      return facts.length ? [{ id: e.id, facts, says: "not enough known" }] : [];
    }),
    side: sorted.length && sorted.length <= 3 ? sideBySide(sorted, counts) : null,
    overLimit: withOver(sorted, counts, limit),
    canGo,
    question,
    shortlist: sorted.length > 3 && (compareNow || (!canGo.length && !question)) ? bestThree(sorted, counts, limit) : null,
  };
}
