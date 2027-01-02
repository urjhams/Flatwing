// Questions about the ranking, the wishes and the listing check that the page answers itself, so they cost no model
// call: (state, text) -> what was asked, and the answer as HTML for the answer panel (dom.js). The behaviour is in
// ../../../flows/budget.test.mjs.
import { DEMANDS } from "../../decide.js";
import { sunOf } from "../../sun.js";
import { nightOf } from "../../walls.js";
import { whyNotCompared } from "../noise.js";
import { checkFlat, goesLast, hardSign, listed, openQuestions, ranking, rawFields, setWeight, unclearMonth } from "../store.js";
import { ADDED, span, sumOf } from "../../cost.js";
import { askingFigure, CITY, isDown } from "../asking.js";
import { waitsFor } from "./city.js";
import { esc, eur, KEY_FOLD } from "./html.js";
import { whoSmall } from "./who.js";

/** The relay's free amount is used up for today: one sentence, and the visitor's own key beside it (BH-019). */
export const USED_UP = "Today's free questions are used up. Everything with a button still works, and you can use your own AI key.";
export const usedUpView = `<div class="free spent"><p>${USED_UP}</p>${KEY_FOLD}</div>`;

// ---- what was asked ----
const MOST = { quietest: "quiet", cheapest: "cost", sunniest: "sun", "best for sleep": "quiet", "best for sleeping": "quiet" };
const WHICH = /^(?:which|what)(?: one)?(?: of (?:my|the|these) flats| flat)? (?:is|comes|ranks) (?:(?:the|my) )?(first|best for sleep(?:ing)?|best|quietest|cheapest|sunniest)(?: (?:flat|one))?(?:,? and why)?$/i;
const SHOW = "(?:please )?(?:(?:can|could) you )?(?:please )?(?:show|give)(?: me)? (?:the|my) ranking(?: again| now)?";
const RANKING = new RegExp(`^${SHOW}$`, "i"), THEN = new RegExp(`[,.!]? (?:(?:and|then) )?${SHOW}$`, "i");
const WHY = /^why (?:(?:is|comes) (.+?) (?:first|on top|in first place)|does (.+?) come first)$/i;
const FIT = /^does (.+?) fit (?:its|the) house$/i;
// "Check the rent", "Is the rent of Kreuzberg fair?": the panel of the rent check answers it.
const NAMED = "(?: (?:of|for|in) (.+?))?", RENT_WORDS = "(?:fair|ok|okay|legal|allowed|normal|high|too high|in the official range|inside the official range)";
const RENT = new RegExp(`^(?:(?:please )?(?:check|show(?: me)?) (?:the |my )?rent(?: check)?${NAMED}|(?:please )?(?:do|run) (?:a|the) rent check${NAMED}|rent check${NAMED}|is (?:the |my )?rent${NAMED} ${RENT_WORDS}|is (.+?)(?:['’]s)? rent ${RENT_WORDS})$`, "i");
const OFF = /^(.+?) (?:(?:does not|do not|doesn['’]t|don['’]t) (?:really )?matter|(?:is|are) not important)(?: to me)?(?: any ?more)?$/i;
const ON = /^(.+?) (?:matters?|(?:is|are) important)(?: to me)?$/i;

// The visitor's words for a wish, beside its label.
const CALLED = {
  quiet: ["quiet", "noise", "night noise", "quiet night"], sun: ["sun", "sunlight"], commute: ["commute"],
  cost: ["cost", "monthly cost", "costs", "price", "low cost"], late: ["safety late at night", "safety at night"], breakins: ["break-ins"],
  bike: ["bike theft", "bike"], child: ["kitas", "kitas and school"], groceries: ["groceries", "shops nearby", "supermarket nearby"],
};
const plain = (words) => words.toLowerCase().replace(/^(?:an?|the|my) /, "");
const wishOf = (words) => Object.keys(DEMANDS).find((key) => [DEMANDS[key].label.toLowerCase(), ...CALLED[key]].includes(plain(words)));

/** The one listed flat with this name, or the open one for "it" and "this flat". */
function flatOf(state, words) {
  const name = plain(words).replace(/ (?:flat|one)$/, "");
  if (["it", "this"].includes(name)) return listed(state).find((f) => f.id === state.at);
  const named = listed(state).filter((f) => f.name.toLowerCase() === name);
  return named.length === 1 ? named[0] : undefined;
}

/**
 * The question the page can answer itself, or undefined: { kind, ... }. Only a whole line counts, as in all.js: a
 * question with anything more in it goes to the assistant.
 */
export function askedOf(state, text) {
  if (text.length > 200 || /\n/.test(text.trim()) || !listed(state).length) return undefined;
  const line = text.trim().replace(/\s+/g, " ").replace(/[ .?!]+$/, "");
  const which = WHICH.exec(line)?.[1].toLowerCase();
  if (which) return MOST[which] ? { kind: "most", wish: MOST[which] } : { kind: "first" };
  if (RANKING.test(line)) return { kind: "ranking" };
  const why = WHY.exec(line);
  if (why) {
    const flat = flatOf(state, why[1] ?? why[2]);
    return flat && { kind: "why", flat: flat.id };
  }
  const fit = FIT.exec(line)?.[1].replace(/^(?:the )?listing of /i, "").replace(/(?:['’]s)? listing$/i, "");
  if (fit) {
    const own = /^(?:the|its|this|my)$/i.test(fit), flat = flatOf(state, own ? "it" : fit);
    return flat ? { kind: "fit", flat: flat.id } : own ? { kind: "fit" } : undefined;
  }
  const rent = RENT.exec(line);
  if (rent) {
    const named = rent.slice(1).find(Boolean), flat = flatOf(state, named && !/^(?:the|my) flat$/i.test(named) ? named : "it");
    return flat ? { kind: "rent", flat: flat.id } : named ? undefined : { kind: "rent" };
  }
  const said = line.replace(THEN, "");
  for (const [form, weight] of [[OFF, 0], [ON, 1]]) {
    const wish = wishOf(form.exec(said)?.[1] ?? "");
    if (wish) return { kind: "wish", wish, weight };
  }
  return undefined;
}

// ---- the answer ----
const PER = "per 100,000 residents";
// A fact of the ranking in words.
const SAYS = {
  night_db: (v) => `${v} dB at night, outside the bedroom's wall`, sun_h: (v) => `${v} h of sun in the bedroom`,
  commute_min: (v) => `${v} min to Alexanderplatz, the city centre`, monthly_eur: (v) => `${eur(v)} a month, all in`,
  street_robbery: (v) => `${v} street robberies ${PER}`, break_ins: (v) => `${v} break-ins ${PER}`, bike_theft: (v) => `${v} bike thefts ${PER}`,
  kitas_500m: (v) => `${v} Kitas within 500 m`, school_m: (v) => `${v} m to the primary school`, supermarket_m: (v) => `${v} m to the next shop`,
};
const LISTING = { source: "The listing you pasted. Where it names no warm rent: with Berlin's average service charges 2024 and the national average heating cost 2025", date: "2024 and 2025" };
const OWN_SERVICE = { source: "The listing you pasted, with its service charges and the national average heating cost 2025", date: "2025" };
/** Where a figure is from. An added flat has the source of its noise and sun beside the figures of its walls. */
export function sourceOf(flat, fact) {
  const own = flat.facts[fact];
  if (own?.source) return own;
  const lines = !flat.sample && flat.text ? rawFields(flat) : {};
  const month = lines.warm !== undefined ? { source: "The listing you pasted", date: "not checked" } : sumOf(lines, flat.text) ? { source: ADDED } : lines.service !== undefined ? OWN_SERVICE : LISTING;
  return { night_db: flat.city?.noise, sun_h: sunOf(flat), monthly_eur: month }[fact] ?? {};
}
const cite = ({ source, date }) => (source ? whoSmall({ source, date }) : "");
const line = (html) => `<p>${html}</p>`;

/** D-018: the city did not calculate this flat's street, so its night figure is not compared. */
const uncalculated = (flat) => Boolean(!flat.info?.night && flat.city?.noise?.value && nightOf(flat.city.noise.value, "street") === null);
export const valueOf = (flat, fact) => (fact === "night_db" && uncalculated(flat) ? undefined : flat.facts[fact]?.value ?? undefined);
/** What the open question about the bedroom could make of a fact: the figure of each side, or nothing. */
export const either = (flat, fact) => {
  const values = flat.open.find((q) => q.id === "side")?.options.map((o) => o.sets[fact]).filter((v) => v != null) ?? [];
  return values.length > 1 && !(fact === "night_db" && uncalculated(flat)) ? [...new Set(values)] : null;
};

/** The month where the listing leaves two sums possible, in words, or nothing. */
const unsureMonth = (flat, fact) => {
  const unclear = fact === "monthly_eur" && valueOf(flat, fact) === undefined && unclearMonth(flat);
  return unclear ? `${span(unclear.range)} a month. ${unclear.unclear}${cite({ source: ADDED })}` : "";
};

/** The flats that may be praised (D-017), and one line for each other one. */
export function fair(state) {
  const by = new Map(state.flats.map((f) => [f.id, f])), good = [], rest = [];
  for (const { id, out } of ranking(state)) {
    const flat = by.get(id), name = `<b>${esc(flat.name)}</b>`;
    if (goesLast(flat)) rest.push([flat, `${name} has no place: ${esc(flat.company.name)} says it is not theirs.`]);
    else if (hardSign(flat)) rest.push([flat, `${name} has no place: it has a red warning. ${esc(checkFlat(flat).headline.replace(/[.]?$/, "."))}`]);
    else if (out) rest.push([flat, `${name} is ruled out.`]);
    else good.push(flat);
  }
  return { good, rest };
}
const others = (rest) => rest.map(([, said]) => line(said)).join("");
const NONE = line("<b>No flat is first.</b> Every flat here has a red warning or is ruled out.");

/** The flat's figure for each wish that is on, with its source. */
function figures(state, flat) {
  const wanted = Object.keys(DEMANDS).filter((key) => state.wants[key]);
  return wanted.map((key) => {
    const known = DEMANDS[key].parts.flatMap(({ fact }) => {
      const value = valueOf(flat, fact), open = value === undefined && either(flat, fact);
      if (value === undefined && !open) return unsureMonth(flat, fact) || [];
      return `${esc(SAYS[fact](open ? open.join(" or ") : value))}${open ? ", the bedroom side is open" : ""}.${cite(sourceOf(flat, fact))}`;
    });
    return line(`<b>${DEMANDS[key].label}:</b> ${known.join(" ") || "no figure, so it is not compared."}`);
  }).join("");
}

/** Why the first flat has no night figure to compare, as the end of a sentence. The bedroom's own wall can lack one where the street has one. */
export function whyNoNight(flat) {
  const { city, open } = flat;
  if (waitsFor(flat, "noise")) return `the page is still a${askingFigure("night").slice(1)}`;
  if (isDown(city?.noise)) return `${CITY} did not answer`;
  if (!city?.noise?.value) return "the city has no night figure for this house";
  if (city.noise.value.street?.calculated !== true) return whyNotCompared(city.noise);
  // While the side is open nobody knows that the bedroom is behind the wall without a point.
  return open.some((q) => q.id === "side") ? "the city has no figure for the yard wall, and the bedroom side is open" : "the city has no figure for the bedroom's wall";
}

/** D-018: the flats that rank() puts below those with a night figure. */
const unfigured = (state) => new Set(ranking(state).filter((r) => r.noNight).map((r) => r.id));

/** `said`: a flat the answer has already spoken about. */
function first(state, said) {
  const { good, rest: all } = fair(state), [top] = good, rest = all.filter(([f]) => f.id !== said);
  if (!top) return NONE + others(rest);
  const name = `<b>${esc(top.name)}`;
  const alone = good.length === 1;
  const wished = Object.values(state.wants).some(Boolean);
  // D-018: a first flat without a night figure is not praised. Then no flat has one: those with a figure go before it.
  const noNight = !alone && ranking(state).find((r) => r.id === top.id).noNight;
  const byOther = Object.entries(state.wants).some(([key, on]) => on && key !== "quiet") ? "On your other wishes, taken together, it does best of the flats that can be ranked." : "No other wish is on, so the flats stand in the order they were added.";
  const why = noNight ? `${name} is first.</b> Quiet nights could not be compared: ${whyNoNight(top)}. ${byOther}` : alone ? `${name} is the only flat to rank.</b>` : wished ? `${name} is first.</b> Of the flats that can be ranked, it does best on what matters to you, taken together.`
    : `${name} is first.</b> No wish is on, so the flats stand in the order they were added.`;
  const moves = !alone && openQuestions(state).length ? line("An open question can still change which flat is first.") : "";
  const last = unfigured(state);
  const behind = !state.wants.quiet || noNight ? "" : good.slice(1).filter((f) => (uncalculated(f) || last.has(f.id)) && f.city?.noise?.value).map((f) => line(`<b>${esc(f.name)}</b> stands behind the flats with a night figure: ${whyNoNight(f)}.`)).join("");
  return line(why) + figures(state, top) + moves + behind + others(rest);
}

/** The best flat for one wish: only flats with a figure of their own, and what the others lack. */
function most(state, wish) {
  const [{ fact, good: high, bad: low }] = DEMANDS[wish].parts, up = high > low;
  const { good, rest } = fair(state);
  const known = good.filter((f) => valueOf(f, fact) !== undefined).sort((a, b) => (up ? -1 : 1) * (valueOf(a, fact) - valueOf(b, fact)));
  const best = known.filter((f) => valueOf(f, fact) === valueOf(known[0], fact));
  const word = Object.keys(MOST).find((w) => MOST[w] === wish);
  const row = (flat) => line(`<b>${esc(flat.name)}:</b> ${esc(SAYS[fact](valueOf(flat, fact)))}.${cite(sourceOf(flat, fact))}`);
  const lacks = (flat) => {
    const open = either(flat, fact);
    return line(`<b>${esc(flat.name)}</b> is not compared: ${open ? `${esc(SAYS[fact](open.join(" or ")))}, the bedroom side is open.${cite(sourceOf(flat, fact))}` : unsureMonth(flat, fact) || (wish === "quiet" && (flat.address || flat.city?.noise?.value) ? `${whyNoNight(flat)}.` : "there is no figure for it.")}`);
  };
  const said = !known.length ? "<b>I can't say.</b> No flat that can be ranked has a figure for this."
    : known.length === 1 ? `<b>Nothing to compare yet.</b> Only one flat that can be ranked has a figure for this.`
      : `<b>${best.map((f) => esc(f.name)).join(" and ")} ${best.length > 1 ? "are" : "is"} the ${word}</b> of the flats that can be compared.`;
  return line(said) + known.map(row).join("") + good.filter((f) => !known.includes(f)).map(lacks).join("") + others(rest);
}

function order(state) {
  const { good, rest } = fair(state);
  const wanted = Object.keys(DEMANDS).filter((key) => state.wants[key]).map((key) => DEMANDS[key].label);
  return `${good.length ? good.map((f, i) => line(`<b>${i + 1}. ${esc(f.name)}</b>`)).join("") : NONE}${others(rest)}${line(wanted.length ? `What matters to you: ${wanted.join(", ")}.` : "No wish is on, so the flats stand in the order they were added.")}`;
}

function whyFirst(state, id) {
  const { good, rest } = fair(state), flat = state.flats.find((f) => f.id === id);
  if (good[0]?.id === id) return first(state);
  const warned = rest.find(([f]) => f.id === id);
  return line(warned ? warned[1] : `<b>${esc(flat.name)} is not first.</b>`) + first(state, id);
}

/**
 * The page's answer: { html, state, open }. `state` is the page's state after it (a wish is set as its button sets
 * it), `open` the flat whose listing check opens instead of an answer.
 */
export function answerTo(state, asked) {
  if (asked.kind === "fit") return asked.flat ? { state, open: asked.flat } : { state, html: line('Which flat? Open it and ask again, or name it: "Does the Kreuzberg listing fit its house?"') };
  if (asked.kind === "rent") return asked.flat ? { state, open: asked.flat, panel: "rent" } : { state, html: line('Which flat? Open it and ask again, or name it: "Is the rent of Kreuzberg fair?"') };
  if (asked.kind === "wish") {
    const { wish, weight } = asked, label = DEMANDS[wish].label;
    const already = Boolean(state.wants[wish]) === Boolean(weight);
    const next = already ? state : setWeight(state, wish, weight);
    const now = weight ? (already ? "already counts" : "counts now") : already ? "is already off" : "does not count any more";
    return { state: next, html: line(`<b>${label} ${now}.</b>`) + first(next) };
  }
  const html = { first: () => first(state), most: () => most(state, asked.wish), ranking: () => order(state), why: () => whyFirst(state, asked.flat) }[asked.kind]();
  return { state, html };
}
