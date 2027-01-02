// The list screen: (state) -> HTML. The behaviour is in ../../../flows/list.test.mjs.
import { span } from "../../cost.js";
import { twinAsk } from "./start.js";
import { coldRent, DEMANDS, utility } from "../../decide.js";
import { sunOf } from "../../sun.js";
import { saidLine } from "../../who_said.js";
import { saidOf } from "../remember.js";
import { isKnown, sidesOf } from "../noise.js";
import { floorOf, goesLast, hardSign, listed, openQuestions, ranking, stillAsked, unclearMonth } from "../store.js";
import { askedHere, registerPanel } from "./after.js";
import { allView, askForm } from "./all.js";
import { tabs, undoButton } from "./flat.js";
import { esc, eur } from "./html.js";
import { deviceView } from "./device.js";
import { viewingView } from "./viewing.js";
import { standView } from "./stand.js";

// What an open question asks, the most telling first: [id, the question about a flat].
const ASKS = [
  ["genuine", (name) => `Is ${name} really on offer?`],
  ["heating", (name) => `Is the house in ${name} heated?`],
  ["side", (name) => `Which side does the bedroom face in ${name}?`],
  ["rent", (name) => `What is the rent in ${name}?`],
];

const look = (flat) => `<button class="big" data-action="open" data-id="${flat.id}">Look at ${esc(flat.name)}</button>`;

// The registration step while a question is still open: only once an owner, a partner site or an answer card has
// answered something, so the first screen keeps to the flats. Sample data and a plan are no answer. It never
// goes away once it was used.
const FROM_OTHERS = ["site", "card", "message"];
const answered = (state) => askedHere(state) || listed(state).some((f) => Object.values(f.got ?? {}).some((g) => FROM_OTHERS.includes(g.source)));
// The registering itself is one flat's (BH-314). What stays here is the assistant's card and answer.
const moveIn = (state) => (answered(state) ? registerPanel(state) : "");

const checkThere = (state, flat) => viewingView(state, flat, ["See the flat and meet the owner before you pay any money."]);

/** No "go" at a flat whose listing asks too early (F4, BH-286): it is not praised. */
const goTitle = (flat) => (flat.early?.noPraise ? `Too early to praise: ${esc(flat.name)}` : `Go and see it: ${esc(flat.name)}`);

/** Under an open question: the flat in first place can be seen now. A flat with a red sign is never that flat (DS-08). */
function goAndSee(state, flat) {
  if (!flat) return { up: "", after: moveIn(state) };
  const says = `<p class="src">It is in first place now. The question above could still change that.</p>${checkThere(state, flat)}`;
  const title = goTitle(flat);
  if (!answered(state)) return { up: "", after: `<div class="pan"><p><b>${title}</b></p>${says}</div>` };
  // With a real answer the registration step is there (BH-025): one folded line above the ranking.
  return { up: `<details class="guide"><summary><b>${title}</b></summary>${says}</details>`, after: registerPanel(state) };
}

/** The line above the ranking, and the large cards that come after it. */
const parts = (line, after = "") => ({ line, after });
const withSee = (line, { up, after }) => parts(line + up, after);
const short = (title, more) => `<div class="note"><b>${title}</b>${more}</div>`;

/** One flat of his own has nothing to be ranked against (D-014). */
const firstFlat = (state, flat) => `<div class="note"><b>${esc(flat.name)} is your first flat.</b><p>${flat.text ? "Add a second flat and I will rank them." : "Add the listing text to see rent and checks, or add a second flat and I will rank them."}</p></div>${moveIn(state)}`;

/** Says where the samples are, once he has a flat of his own, with the button that brings them or takes them away. */
function samplesLine(state) {
  const samples = state.flats.filter((f) => f.sample);
  if (!samples.length || samples.length === state.flats.length) return "";
  const gone = samples.some((f) => f.aside);
  // Fewer than three are left once he removed some.
  const [the, are, them] = samples.length === 3 ? ["The three samples", "are", "samples"] : samples.length === 2 ? ["The two samples", "are", "samples"] : ["The sample", "is", "sample"];
  const said = gone ? `${the} left your list when you added a flat of your own.` : `${the} ${are} back in your list.`;
  return `<p class="src setline">${said}</p><button class="lnk" data-action="open" data-id="samples">${gone ? "Show" : "Hide"} the ${them}</button>`;
}

/** The one thing to do next, in one line: the question that can still change the first place, or go and see it. */
function note(state, flatOf) {
  const top = ranking(state).find((r) => !r.out && !hardSign(flatOf(r.id)));
  const [question] = openQuestions(state);
  const flats = listed(state);
  const alone = flats.length === 1 && !flats[0].sample;
  if (question && alone) return parts(firstFlat(state, flats[0]), moveIn(state));
  if (question) {
    const flat = flatOf(question.flat);
    const [, ask] = ASKS.find(([id]) => question.asks.includes(id));
    return withSee(short(ask(esc(flat.name)), `<p>The answer could change which flat is in first place.</p>${look(flat)}`), goAndSee(state, top && flatOf(top.id)));
  }
  // A flat its company does not know is no flat that is left.
  if (!top && flats.some((f) => hardSign(f) && !goesLast(f) && !ranking(state).find((r) => r.id === f.id).out))
    return parts(short("Don't pay and don't send your ID", "<p>Every flat left here has a red warning, so none of them is first.</p>"), moveIn(state));
  if (!top) return parts(short("No flat is left", `<p>${flats.length ? "Every flat here is ruled out, or the company it names does not know it." : "Add a flat to compare."}</p>`));
  const flat = flatOf(top.id);
  return parts(short(goTitle(flat), `<p>${alone ? "" : "No open question can move it from first place."}</p><details><summary>Before you go</summary>${checkThere(state, flat)}</details>${look(flat)}`), registerPanel(state));
}

const want = (state) => ([key, weight]) => `<button class="pill" data-action="want" data-id="${key}" aria-pressed="${weight > 0}">${DEMANDS[key].label}</button>`;

// What a demand is called in a row when the flat does well or badly on it: [well, badly, best of all the flats].
const WHY = {
  quiet: ["quiet nights", "loud nights"], sun: ["sunny room", "little sun"], commute: ["short commute", "long commute", "shortest commute"],
  cost: ["low monthly cost", "high monthly cost", "lowest monthly cost"], late: ["few street robberies", "many street robberies"],
  breakins: ["few break-ins", "many break-ins"], bike: ["few bike thefts", "many bike thefts"],
  child: ["close to Kitas and school", "far from Kitas and school"], groceries: ["shops close by", "shops far away"],
};

/** How the flat does on each wanted demand that it has a figure for, on the ranking's own scale. */
const scored = (flat, wants) => Object.entries(wants).flatMap(([key, weight]) => {
  const each = weight ? DEMANDS[key].parts.filter((p) => flat.facts[p.fact]?.value != null).map((p) => utility(p, flat.facts[p.fact].value)) : [];
  return each.length ? [{ key, score: each.reduce((a, b) => a + b, 0) / each.length }] : [];
});

const GOOD = (score) => score >= 2 / 3, BAD = (score) => score <= 1 / 3;

/** What a wanted demand could not be compared on: the night without a calculated street (D-018), the sun without a floor (D-021). */
function notCompared(flat, wants) {
  if (flat.sample) return [];
  const noise = flat.city?.noise?.value, sides = noise && sidesOf(noise);
  const floor = floorOf(flat);
  return [
    wants.quiet && noise && !isKnown(sides, "street") && (sides.street ? `night noise not ${sides.street.calculated === null ? "checked" : "calculated"}` : "the city has no point on the wall towards the entrance"),
    // Without a figure of its own floor: none is given, or the register does not count the one that is.
    wants.sun && sunOf(flat, floor)?.value?.floor === null && (floor === null ? "sun needs the floor" : `the city's register counts no floor ${esc(floor)} in this house`),
  ].filter(Boolean);
}

/**
 * Why the flat stands where it does: a wanted demand it does well on and one it does badly on. The one that the
 * fewest flats share comes first, and one that every flat shares is said only when there is nothing else.
 */
function reason(flat, wants, flats) {
  if (goesLast(flat)) return `${esc(flat.company.name)} says: not ours`;
  const all = flats.filter((f) => !goesLast(f)).map((f) => scored(f, wants));
  const same = ({ key }, is) => all.map((list) => list.find((s) => s.key === key)).filter((s) => s && is(s.score));
  const sharedByAll = (s, is) => {
    const have = all.filter((list) => list.some((o) => o.key === s.key)).length;
    return have > 1 && same(s, is).length === have;
  };
  const mine = scored(flat, wants);
  const pick = (is, order) => mine.filter((s) => is(s.score)).sort((a, b) => same(a, is).length - same(b, is).length || order * (b.score - a.score))[0];
  const picked = [[pick(GOOD, 1), GOOD, 0], [pick(BAD, -1), BAD, 1]].filter(([s]) => s);
  const own = picked.filter(([s, is]) => !sharedByAll(s, is));
  const said = (own.length ? own : picked).map(([s, is, side]) => {
    // Where another flat would be called the same, the better of them says that it is the best.
    const others = same(s, is).filter((o) => o.score !== s.score);
    const best = own.length && !side && others.length && others.every((o) => o.score < s.score);
    return (best && WHY[s.key][2]) || WHY[s.key][side];
  }).join(", ");
  const words = [said, ...notCompared(flat, wants)].filter(Boolean).join(", ");
  if (words) return words[0].toUpperCase() + words.slice(1);
  return flat.open.some((q) => q.id === "side") ? "Bedroom side unknown" : "";
}

/** Why a gate rules the flat out, in the words of its own panel and with who said so. */
function outBecause(flat) {
  const fact = ["genuine", "heating"].find((key) => flat.facts[key]?.value === false);
  const from = fact && (flat.got?.[fact] ?? (flat.facts[fact].source && flat.facts[fact]));
  return fact ? `Ruled out. ${esc(saidOf(fact, "no"))}.${from ? ` ${esc(saidLine(from))}` : ""}` : "Ruled out";
}

const row = (flat, place, out, wants, flats) => {
  const month = flat.facts.monthly_eur, unclear = month ? undefined : unclearMonth(flat);
  const cold = !month && !unclear && coldRent(flat) != null;
  const price = month ? eur(month.value) : unclear ? span(unclear.range) : cold && eur(coldRent(flat));
  const red = hardSign(flat);
  const warn = red ? "Don't pay yet" : "";
  // A red flat gets no praise, only its warning (D-017). "Not ours" is one.
  const why = goesLast(flat) ? reason(flat, wants, flats) : out ? outBecause(flat) : red ? "" : reason(flat, wants, flats);
  // The size is short and comes first, so a line that wraps or is cut loses the least important part last.
  const sub = [!out && flat.size ? `${esc(flat.size)} m²` : "", warn, why].filter(Boolean).join(", ");
  return `<button class="flat${out ? " out" : ""}" data-action="open" data-id="${flat.id}"><span class="no">${out || red ? "-" : place}</span><span><b>${esc(flat.name)}</b><span class="s">${sub}</span></span>${price ? `<span class="p">${price}<small>${cold ? "cold, charges not known" : "a month"}</small></span>` : ""}</button>`;
};

/** Under the wishes: for which flats "Quiet nights" could not be compared (D-018). */
function quietNote(state, flatOf) {
  if (!state.wants.quiet) return "";
  const flats = ranking(state).filter((r) => r.noNight && !r.out).map((r) => flatOf(r.id)).filter((f) => !f.sample && f.city?.noise?.value);
  // Where the street is calculated only the yard side has no point. The bedroom is behind it, or may be.
  const isOpen = (f) => f.open.some((q) => q.id === "side");
  const isYard = (f) => f.city.noise.value.street?.calculated === true;
  const said = (some, why) => (some.length ? `<p class="compared">Quiet nights could not be compared for ${some.map((f) => esc(f.name)).join(", ")}: the city has no figure ${why}.</p>` : "");
  return said(flats.filter((f) => !isYard(f)), "there that counts") + said(flats.filter((f) => isYard(f) && !isOpen(f)), "for the bedroom's wall")
    + said(flats.filter((f) => isYard(f) && isOpen(f)), "for the yard wall, and the bedroom side is open");
}

/** "Start over", the last button of All flats (BH-276): only where there is something to clear. After it, "Undo" stands. */
function startOverLink({ history, kept, talked, plans, flats, waiting }) {
  const own = flats.some((f) => !f.sample && f.id !== waiting);
  if (history.at(-1)?.cleared && !own && !talked && !Object.keys(plans ?? {}).length) return "";
  return own || history.length || kept || talked || Object.keys(plans ?? {}).length ? `<button class="lnk" data-action="restart">Start over</button>` : "";
}

export function listView(state) {
  const flatOf = (id) => state.flats.find((f) => f.id === id);
  const { line, after } = note(state, flatOf);
  const aside = new Set(state.setAside);
  return `${tabs(state)}${allView(state)}${line}${standView(state)}${state.twin && !state.adding ? twinAsk() : ""}${state.notice ? `<p class="say" role="status">${esc(state.notice)}</p>` : ""}
<div class="lead wants"><h2>What matters to you?</h2></div><div class="wishrow"><div class="chips wishes" role="group" aria-label="What matters to you">${Object.entries(state.wants).map(want(state)).join("")}</div><span class="more" aria-hidden="true">›</span></div>${listed(state).length > 1 ? `<h3 class="rank">Your ranking</h3>` : ""}
<div class="flats">${ranking(state).filter((r) => !aside.has(r.id)).map((r, i) => row(flatOf(r.id), i + 1, r.out, state.wants, listed(state))).join("")}</div>${after}${quietNote(state, flatOf)}
${samplesLine(state)}
${askForm()}
${undoButton(state)}
<details class="samples"><summary class="lnk">Samples</summary><p class="src">The sample listings, their rents, their sizes and their rooms are invented, and so is the side each room faces: all of it is sample data. The city figures shown for them are real, from open data about real houses.</p></details>
${startOverLink(state)}
${deviceView(state)}`;
}
