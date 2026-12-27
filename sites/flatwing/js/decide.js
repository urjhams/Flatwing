// The decision engine. No AI and no network: the same input always gives the same answer.
//
// A flat has facts ({value}) and open questions. A question marked `said` has the listing's word for now: the flat
// is scored by that word, and the question is still asked. An open question has an owner and a few possible
// answers, and each answer settles one or more facts at once: which side the bedroom faces decides
// the noise and the sun together. A gate is a yes/no fact that rules a flat out.

/** What a person can care about. `good` scores 1, `bad` scores 0, in between is a straight line. */
export const DEMANDS = {
  quiet: { label: "Quiet nights", parts: [{ fact: "night_db", good: 38, bad: 60 }] },
  sun: { label: "Sun in the room", parts: [{ fact: "sun_h", good: 7, bad: 0 }] },
  commute: { label: "Short commute", parts: [{ fact: "commute_min", good: 10, bad: 45 }] },
  cost: { label: "Low monthly cost", parts: [{ fact: "monthly_eur", good: 650, bad: 1600 }] },
  late: { label: "Safe late at night", parts: [{ fact: "street_robbery", good: 30, bad: 500 }] },
  breakins: { label: "Few break-ins", parts: [{ fact: "break_ins", good: 90, bad: 450 }] },
  bike: { label: "Bike stays mine", parts: [{ fact: "bike_theft", good: 150, bad: 1300 }] },
  child: { label: "Small child", parts: [{ fact: "kitas_500m", good: 8, bad: 0 }, { fact: "school_m", good: 200, bad: 1500 }] },
  groceries: { label: "Groceries nearby", parts: [{ fact: "supermarket_m", good: 150, bad: 900 }] },
};
export const GATES = ["genuine", "heating"];

const clamp = (x) => Math.max(0, Math.min(1, x));
export const utility = (part, value) => clamp((value - part.bad) / (part.good - part.bad));
const needed = (weights) => Object.entries(weights).filter(([, w]) => w).flatMap(([k]) => DEMANDS[k].parts.map((p) => p.fact));

/** Score from 0 to 100. A fact that has no figure is left out, never guessed. */
function score(values, weights) {
  let sum = 0;
  let total = 0;
  for (const [key, weight] of Object.entries(weights)) {
    const each = weight ? DEMANDS[key].parts.filter((p) => values[p.fact] != null).map((p) => utility(p, values[p.fact])) : [];
    if (!each.length) continue;
    sum += weight * (each.reduce((a, b) => a + b, 0) / each.length);
    total += weight;
  }
  return total ? (sum / total) * 100 : 50;
}

const known = (flat) => Object.fromEntries(Object.entries(flat.facts).map(([k, f]) => [k, f.value]));
// A night figure of its own, or a bedroom that is still asked for where every answer sets a figure (nightOf in walls.js). A
// wall without a point of the city has none, so while the bedroom may be behind it the flat has none either (D-018).
const hasNight = (flat) => flat.facts.night_db?.value != null || flat.open.some((q) => !q.said && q.options.every((o) => o.sets.night_db != null));
const isGate = (question) => question.options.some((o) => GATES.some((g) => g in o.sets));
const matters = (question, weights) => { const n = needed(weights); return question.options.some((o) => Object.keys(o.sets).some((f) => n.includes(f))); };
const failed = (values) => GATES.some((g) => values[g] === false);
// With a rent limit, the rent of a flat whose listing names none can rule it out, whatever the demands are.
const rules = (flat, q, limits) => limits?.rent != null && flat.rent == null && q.options.some((o) => "monthly_eur" in o.sets);
// The cold rent is the listing's own, or else the answered figure (an answer leaves `by` on monthly_eur).
export const coldRent = (flat) => flat.rent ?? ("by" in (flat.facts.monthly_eur ?? {}) ? flat.facts.monthly_eur.value : undefined);
const open = (flat, weights, limits) => flat.open.filter((q) => isGate(q) || matters(q, weights) || rules(flat, q, limits));

/** Every way these questions could be answered, as a list of picked options. */
const outcomes = (list) => list.reduce((all, q) => all.flatMap((done) => q.options.map((o) => [...done, { q, o }])), [[]]);

/**
 * Lowest, highest and middle score of a flat, and whether a gate or the rent limit rules it out.
 * `missing` names the wanted facts that have no figure and that no open question can settle.
 * `noNight`: quiet nights matter and the flat has no night figure to compare (D-018). rank() puts it below those that have one.
 * A flat whose rent nobody knows is not over the limit. The listing's own monthly_eur is the full monthly cost, with service
 * charges and heating, so it is never held against the limit.
 */
export function rate(flat, weights, limits = {}) {
  const base = known(flat);
  const all = outcomes(flat.open.filter((q) => !q.said && !isGate(q) && matters(q, weights))).map((picks) => score(Object.assign({}, base, ...picks.map((p) => p.o.sets)), weights));
  const low = Math.min(...all);
  const high = Math.max(...all);
  const missing = needed(weights).filter((f) => base[f] == null && !flat.open.some((q) => q.options.some((o) => f in o.sets)));
  const rent = coldRent(flat);
  return { id: flat.id, low, high, mid: (low + high) / 2, out: failed(base) || (limits.rent != null && rent > limits.rent), noNight: Boolean(weights.quiet) && !hasNight(flat), missing };
}

/** Two results of rate(), best first. A flat without a figure scores as if nothing spoke against it, so noNight goes before the score. */
const better = (a, b) => a.out - b.out || a.noNight - b.noNight || b.mid - a.mid;

/** Best first, with quiet nights on the flats without a night figure after those with one. Flats that a gate or the rent limit rules out come last. Ties keep the order the flats were added. */
export function rank(flats, weights, limits) {
  return flats.map((flat) => rate(flat, weights, limits)).sort(better);
}

/** The same flats with some questions answered, as {questionId: optionId}. The input is not changed. */
export function settle(flats, flatId, answers, by) {
  return flats.map((flat) => {
    if (flat.id !== flatId) return flat;
    const facts = { ...flat.facts };
    let open = flat.open;
    for (const [id, optionId] of Object.entries(answers)) {
      const question = open.find((q) => q.id === id);
      const option = question?.options.find((o) => o.id === optionId);
      if (!option) throw new Error(`${flatId} has no open question ${id} with the answer ${optionId}`);
      // `said`: the listing has put its own figures in already, and they go with its word.
      if (question.said) for (const fact of question.options.flatMap((o) => Object.keys(o.sets))) delete facts[fact];
      for (const [fact, value] of Object.entries(option.sets)) facts[fact] = { ...facts[fact], value, by };
      open = open.filter((q) => q !== question);
    }
    return { ...flat, facts, open };
  });
}

/**
 * The questions still worth asking, most useful first, one entry per owner and flat.
 * It is useful when at least one possible answer changes which flat comes first. What the visitor
 * can look up alone (owner "you") comes before bothering anyone, and "is it genuine" before the rest.
 */
export function questions(flats, weights, limits) {
  const top = rank(flats, weights, limits).find((r) => !r.out)?.id;
  const list = [];
  for (const flat of flats) {
    if (rate(flat, weights, limits).out) continue;
    const asked = open(flat, weights, limits);
    for (const owner of new Set(asked.map((q) => q.owner))) {
      const mine = asked.filter((q) => q.owner === owner);
      const gates = mine.filter(isGate);
      const pass = gates.map((q) => ({ q, o: q.options.find((o) => !failed(o.sets)) }));
      // A gate that fails settles the matter, so it counts once, whatever the other answers are.
      const cases = [...gates.map((q) => [{ q, o: q.options.find((o) => failed(o.sets)) }]), ...outcomes(mine.filter((q) => !isGate(q))).map((p) => [...pass, ...p])];
      const changes = [];
      for (const picks of cases) {
        const after = rank(settle(flats, flat.id, Object.fromEntries(picks.map((p) => [p.q.id, p.o.id]))), weights, limits).find((r) => !r.out)?.id;
        if (after !== top) changes.push({ if: picks.map((p) => p.o.says).filter(Boolean), first: after ?? null });
      }
      if (changes.length) list.push({ flat: flat.id, owner, asks: mine.map((q) => q.id), share: changes.length / cases.length, changes, aboutTop: flat.id === top });
    }
  }
  if (!list.length && top) list.push(...together(flats, weights, limits, top));
  const early = (q) => (q.owner === "you" ? 2 : q.asks.includes("genuine") ? 1 : 0);
  return list.sort((a, b) => b.aboutTop - a.aboutTop || early(b) - early(a) || b.share - a.share);
}

/**
 * questions() tries one owner against the middle score of the other flats. Answers about two flats together can
 * still move the first place (SPEC section 5: every combination). Then the first flat is listed with its worst
 * answer, and every flat that can pass it with its best one.
 */
function together(flats, weights, limits, top) {
  const tries = (flat, asked) => outcomes(asked).map((picks) => ({ picks, ...rate(settle([flat], flat.id, Object.fromEntries(picks.map((p) => [p.q.id, p.o.id])))[0], weights, limits) }));
  const ends = flats.map((flat, i) => ({ flat, i, ...tries(flat, open(flat, weights, limits)).sort(better)[0] }));
  const first = ends.find((e) => e.flat.id === top);
  const worst = tries(first.flat, open(first.flat, weights, limits)).sort(better).at(-1);
  const rivals = ends.filter((e) => e !== first && !e.out && (better(e, worst) || e.i - first.i) < 0).sort(better);
  if (!rivals.length) return [];
  return [first, ...rivals].flatMap(({ flat }) => {
    const asked = open(flat, weights, limits);
    return [...new Set(asked.map((q) => q.owner))].map((owner) => {
      const mine = asked.filter((q) => q.owner === owner);
      const sorted = tries(flat, mine).sort(better);
      const { picks } = flat.id === top ? sorted.at(-1) : sorted[0];
      const change = { if: picks.map((p) => p.o.says).filter(Boolean), first: flat.id === top ? rivals[0].flat.id : flat.id };
      return { flat: flat.id, owner, asks: mine.map((q) => q.id), share: 0, changes: [change], aboutTop: flat.id === top };
    });
  });
}

const ASKS = { genuine: "Is it really on offer?", side: "Which side does the bedroom face?", heating: "Is the building being heated?", rent: "How high is the rent?" };
const FIGURES = {
  night_db: "night noise", sun_h: "sun in the room", commute_min: "the commute", monthly_eur: "the monthly cost",
  street_robbery: "street robbery", break_ins: "break-ins", bike_theft: "bike theft",
  kitas_500m: "day-care places nearby", school_m: "the way to school", supermarket_m: "the way to a supermarket",
};

/** The win: no open question can change the first place. It says what to check when you see that flat. */
export function verdict(flats, weights, limits) {
  const first = rank(flats, weights, limits).find((r) => !r.out);
  if (!first || questions(flats, weights, limits).length) return { done: false };
  const flat = flats.find((f) => f.id === first.id);
  const check = [
    ...open(flat, weights, limits).map((q) => ({ about: q.id, says: ASKS[q.id] ?? `Still open: ${q.id}` })),
    ...first.missing.map((fact) => ({ about: fact, says: `There is no figure for ${FIGURES[fact]}.` })),
  ];
  // A rent limit cannot rule out a flat whose cold rent nobody knows, so that is named as the thing to ask.
  if (limits?.rent != null && coldRent(flat) == null) {
    const says = "Ask for the cold rent. Without it your rent limit is not checked.";
    const at = check.findIndex((c) => c.about === "rent");
    check.splice(at < 0 ? check.length : at, at < 0 ? 0 : 1, { about: "rent", says });
  }
  return { done: true, flat: first.id, says: "Go and see it", check };
}
