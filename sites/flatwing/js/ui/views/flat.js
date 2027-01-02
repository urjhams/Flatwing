// One flat: (state) -> HTML, for the flat in state.at. The behaviour is in ../../../flows/start.test.mjs.
import { wallNames } from "../noise.js";
import { PLAN_PANEL, planOf } from "../plan.js";
import { span } from "../../cost.js";
import { listedBuilt, rentOf, rentVerdict, sourceOf as rentSource, span as rentSpan } from "../../rent_agent.js";
import { rentMarksView } from "./rent_marks.js";
import { checkFlat, doorNumber, fieldsOf, floorOf, hardSign, listed, listedSide, OFFLINE, ranking, unclearMonth } from "../store.js";
import { cityPanel } from "./city.js";
import { claimHeard, claimsView, earlyView, toAsk } from "./claims.js";
import { consentCardView } from "./consent_card.js";
import { evidence } from "../../listing/check/which_fits.js";
import { claimData } from "../claim_data.js";
import { signsState } from "../../tasks/register.js";
import { day, esc, eur, SAMPLES_WORDS } from "./html.js";
import { coldRent } from "../../decide.js";
import { ladderView } from "./ladder.js";
import { openOn, ownerView } from "./owner.js";
import { offeredQuestions } from "../../tasks/questions.js";
import { notReady } from "../../read_input.js";
import { listedSigns } from "./signs.js";
import { questionOf, tilesView } from "./questions.js";
import { nearAsk, rentPanel } from "./rent.js";
import { rentMarks } from "../../tasks/rent_marks.js";
import { icon } from "./icons.js";
import { ownerOf } from "../owner_line.js";
import { twinAsk } from "./start.js";
import { viewingView } from "./viewing.js";
import { waitingView } from "./waiting.js";

export const tabs = (state) => `<nav class="tabs" aria-label="Your flats"><button class="all" data-action="list" aria-label="All flats" aria-current="${state.at === "list"}"></button><div class="run"><i class="glide" aria-hidden="true"></i>${ranking(state).filter((r) => !(state.adding && r.id === state.waiting)).map((r, i) => { // no tab before there is a house
  const flat = state.flats.find((f) => f.id === r.id);
  return `<button data-action="open" data-id="${flat.id}" aria-current="${flat.id === state.at}"><i>${r.out || hardSign(flat) ? "-" : i + 1}</i><span>${esc(flat.name)}</span></button>`;
}).join("")}</div><button class="add-tab" data-action="add-flat" aria-label="Add a flat"><em>Add<span> a flat</span></em></button></nav>`;

/** Undo is there once the visitor has done something (BH-018). */
export const undoButton = (state) => (state.history.length ? `<button class="lnk" data-action="undo">Undo</button>` : "");

export const choice = (state) => (state.twin && !state.adding ? twinAsk()
  : state.choices?.flat === state.at
  ? `<p class="say">Which one do you mean?</p>${state.choices.matches.map((m) => `<button class="big q" data-action="choose" data-id="${esc(m.id)}">${esc(m.label)}</button>`).join("")}`
  : "");

const isOut = (flat) => flat.facts.genuine?.value === false || flat.got?.genuine?.value === "no";

/** A sentence about the rent (rentVerdict): how far it is above the official range for certain, or that the table does not cover the house. A red flat says its warning instead. */
function dearBy(flat, check) {
  const { kind, none, words, over } = rentVerdict(flat);
  if (isOut(flat) || check?.signs.some((s) => s.kind === "hard")) return "";
  return kind === "late" ? none : over ? `The rent is ${rentSpan(words.check.distance.over_high)} a month above the official range.` : "";
}

/**
 * What the facts mean for the person. It claims nothing that is still open. plain: a summary of good facts, which may make
 * room for an open panel on a low screen (capsule.css). A warning, or what to do about the flat, is never hidden.
 */
function headline(state, flat, check) {
  // "Not theirs" only where the named company does not know the flat. An owner who says it is let is not accused.
  const tell = (says, plain = false) => ({ says, plain });
  if (isOut(flat)) return tell(flat.company?.knows === false ? "Not theirs. Leave this one." : "Already taken. Leave this one.");
  // D-017: a red flat gets its warning, never praise. The floor, the sign the house itself shows, goes first.
  const red = check?.signs.filter((s) => s.kind === "hard") ?? [];
  if (red.length) return tell(red.some((s) => s.check === "floor") ? "The listing names a floor that isn't there." : red[0].says);
  const signs = signsState(flat.signs);
  if (signs.state === "does not") {
    return tell(signs.by === "from the owner's reply" ? `The owner will not sign the Wohnungsgeberbestätigung, from the owner's reply, ${day(signs.as_of)}.`
      : `${signs.by?.split(" ")[0] ?? "The owner"} will not sign the Wohnungsgeberbestätigung (${[signs.by, signs.as_of && day(signs.as_of)].filter(Boolean).join(", ")}).`);
  }
  if (toAsk(flat)) return tell(toAsk(flat));
  if (flat.early?.noPraise) return tell("Read what the listing asks for first.");
  const night = flat.facts.night_db?.value;
  // What the listing says about the bedroom stands as its word, until somebody else answers.
  const given = flat.got?.side ?? listedSide(flat);
  const side = given?.value;
  if (given?.source === "listing") {
    const loud = night >= 50 ? " It is loud there." : "";
    return tell(`The listing says the bedroom faces the ${side === "yard" ? "yard" : "street"}.${loud}`, night < 50);
  }
  const names = wallNames(flat), wall = names.compass && names[side]?.toLowerCase();
  if (wall && !(night < 50)) return tell(`The bedroom is on the ${wall}${night >= 50 ? ", and it is loud there" : ""}.`);
  if (night >= 50) return tell(side === "yard" ? "The bedroom is on the yard, and it is still loud there." : "The bedroom gets the street. Listen first.");
  // The answer is there, the noise map is not: the side is said, and nothing about the noise.
  if (night === undefined && (side === "yard" || side === "street")) return tell(`The bedroom is on the ${side} side.`);
  if (night !== undefined) {
    const [yard, street] = flat.info.sun ?? [];
    return tell(street > yard ? "Sleep in the quiet. The sun is on the street side." : "Sleep in the quiet.", true);
  }
  const month = flat.facts.monthly_eur?.value;
  const others = listed(state).filter((f) => f.id !== flat.id && !isOut(f) && f.facts.monthly_eur);
  const cheapest = month !== undefined && others.length > 0 && others.every((f) => f.facts.monthly_eur.value > month);
  // Without the city's two walls there is nothing the bedroom's side would choose between.
  if (flat.city?.noise && flat.city.noise.value == null) return tell("The city has no night noise figure for this house.");
  return tell(cheapest ? "The cheapest. But where is the bedroom?" : "So where is the bedroom?");
}

const ordinal = (n) => (n === 0 ? "ground floor" : `${n}${(n % 100 > 10 && n % 100 < 14) ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")} floor`);

/** Size, floor and monthly cost, only what is known. A floor the city's register does not count is only what the listing says. */
function facts(flat) {
  const floor = floorOf(flat);
  const says = floor > flat.city?.house?.value?.floors ? ", it says" : "";
  const month = flat.facts.monthly_eur, unclear = month ? undefined : unclearMonth(flat);
  return [flat.size && `${esc(flat.size)} m²`, flat.rooms && `${esc(flat.rooms)} ${flat.rooms === "1" ? "room" : "rooms"}`, floor !== null && `${ordinal(floor)}${flat.floorFrom === floor ? ", from the floor plan sheet" : says}`, month && `<b>${eur(month.value)}</b> a month, all in`, unclear && `<b>${span(unclear.range)}</b> a month`, !month && !unclear && coldRent(flat) != null && `<b>${eur(coldRent(flat))}</b> cold, charges not known`].filter(Boolean).join(", ");
}

export const NO_ADDRESS_FOUND = "I could not find the address in this listing. Type it here.";
/** A listing without a house: said at the top of the flat, with the field that takes the address. */
function placeAsk(flat) {
  if (flat.sample || !flat.text || flat.address || flat.looking || flat.matches) return "";
  if (flat.unbuilt || flat.project) return notThere(flat);
  const which = flat.which ?? [];
  const asks = which.length ? `This listing names ${which.length} Berlin addresses. Which one is the flat?` : NO_ADDRESS_FOUND;
  return `<div class="place"><p class="say" role="status"><b>${esc(asks)}</b></p>${which.map((one) => `<button class="big q" data-action="place" data-id="${esc(one)}">${esc(one)}</button>`).join("")}${field(which.length ? "Another street and number" : "Street and house number")}</div>`;
}
const field = (label) => `<input id="place" autocomplete="off" placeholder="${label}" aria-label="${label}"><button class="big a" data-action="place">Show this house</button>`;

/**
 * A house the city does not have (BH-387, BH-392) and a project without a house number (BH-391). A new building is
 * said as a fact; an old year, or none, is a question about the number and never a verdict.
 */
function notThere(flat) {
  const say = (words) => `<p class="say" role="status"><b>${esc(words)}</b></p>`;
  if (flat.project) return `<div class="place">${say("This project has no house number yet")}<p class="sub">${esc(flat.project)}</p>${field("Street and house number")}</div>`;
  const number = /\s(\d+\s?[a-z]?)(?=,|$)/i.exec(flat.query)?.[1].replace(/(\d)(?=[a-z])/i, "$1 ") ?? "";
  // listedYear() takes no year far ahead, and a house that is still being built has one: the "Baujahr" line counts then.
  const year = listedBuilt(flat)?.year ?? (Number(/(?<![\p{L}])Baujahr\s*:?\s*(20\d\d)/iu.exec(flat.text)?.[1]) || undefined), ready = fieldsOf(flat).ready;
  const young = year >= 2025 || ready >= "2025";
  const said = young ? `The city does not have number ${number} yet.${year ? ` The listing says built ${year}.` : ""}`
    : `Is number ${number} right? The city's register does not have it.`;
  const door = flat.door && doorNumber(flat.door);
  const next = !flat.door ? "" : !flat.nextDoor ? `<button class="big a" data-action="next-door" data-id="${flat.id}">Use number ${esc(door)} next door for the street</button>`
    : `<p class="sub">Way, groceries, Kitas, park and safety are from number ${esc(door)} next door.</p><p class="sub">On the map: new house, not in the city's model yet.</p>`;
  return `<div class="place">${say(said)}${next}${young ? "" : field("Street and house number")}</div>`;
}

/** "Not ready yet: 1 Sep 2031" (BH-392): a date, never a sign against the flat. */
function notYet(flat) {
  const ready = flat.text && fieldsOf(flat).ready;
  if (!notReady(ready)) return "";
  const [year, month, date] = ready.split("-");
  const words = date ? day(ready) : month ? day(`${ready}-01`).replace(/^1 /, "") : year;
  return `<p class="sub ready">Not ready yet: ${words}</p>`;
}

/** Two files of one flat that say two things (BH-389): both stand with their file. */
const twoFiles = (flat) => (flat.two ?? []).map((line) => `<p class="src">${esc(line)}</p>`).join("");

/** Why an added flat is not in 3D (why() in world_bridge.js), in one sentence each. */
export const NO_3D = {
  soon: "The 3D view of this house is on its way.",
  address: "The 3D view needs one house: a street and a house number.",
  slow: "The 3D of this house could not be drawn. The map and the figures are complete.",
  webgl: "This browser shows no 3D, so there is only a flat picture of this house.",
  late: "The city's register of buildings did not answer in time, so there is no 3D view of this house.",
  failed: "The city's register of buildings could not be read, so there is no 3D view of this house.",
  none: "The city's register has no building at this address, so there is no 3D view of it.",
  floors: "The city's register gives no number of floors for this house, so there is no 3D view of it.",
  broken: "The 3D view of this house could not be built, so there is only a flat picture of it.",
};
/** Why an added flat has no 3D. While it is on its way the page says nothing: the flat map stands there. */
const noPicture = (flat, no3d) => (flat.sample || !no3d || no3d === "soon" || no3d === "address" ? "" : `<p class="say">${NO_3D[no3d]}</p>`);
/** While the 3D is made behind the flat map. It stands beside the city's heading. */
const DRAWING = `<p class="drawing">Drawing the house...</p>`;
/** Where the houses in the 3D of an added flat come from. */
const pictureSource = (flat, no3d) => (flat.sample || no3d !== null || !flat.address ? ""
  : `<p class="src">The houses in the 3D: Berlin city register of buildings (ALKIS), read ${day(flat.city.house.date)}. A house is drawn 3.2 m high plus 2.8 m a floor.</p>`);

/** "Is this rent normal?" (BH-315) for a flat with an asked rent and no claim that holds it. The press asks no site. */
function rentNormal(flat, marks) {
  if (flat.claims?.some((c) => c.kind === "rent") || rentOf(flat).missing?.includes("cold rent")) return "";
  return `<button class="big" data-action="rent-normal">Is this rent normal?</button>${marks}`;
}

/** The white warning card of a scam flat, first on its page (BH-356, D-043). */
function scamCard(check, flat) {
  const signs = check?.signs.filter((s) => s.kind === "hard") ?? [];
  const check_ = ownerOf(flat) ? `<button data-action="offer" data-id="genuine" class="big q">Check the company</button>` : "";
  return signs.length ? `<section id="scam-card"><p class="label">Warning signs of a scam</p><p class="big-words">Don't pay. Don't send your ID.</p><ul>${signs.map((s) => `<li>${esc(s.says)}</li>`).join("")}</ul></section><button data-id="${flat.id}" data-action="remove" class="big">Leave this flat</button>${check_}` : "";
}

/** Lane tasks' offer for this flat (BH-283, BH-243). */
function offered(flat, { all } = {}) {
  const check = checkFlat(flat);
  const open = openOn(flat).some(([fact]) => fact === "genuine");
  return offeredQuestions({ ref: flat.ref, text: flat.text, claims: (flat.claims ?? []).filter((claim) => !claimHeard(flat, claim)), offer: { open, signs: check?.level === "hard" ? listedSigns(check).length : 0 }, all });
}

export function flatView(state, { questions = offered } = {}) {
  const flat = state.flats.find((f) => f.id === state.at);
  const sub = facts(flat);
  const hard = checkFlat(flat);
  const over = dearBy(flat, hard), { says, plain } = headline(state, flat, hard);
  // A house the table does not cover is said in the headline; a rent above the range stands under it (BH-354, D-034).
  const late = over && rentVerdict(flat).kind === "late";
  // "The cheapest" says nothing beside a rent that is too high.
  const other = over ? says.replace("The cheapest. But where", "Where") : says;
  const head = late ? `${over} ${other}` : other;
  const summary = plain && !over;
  const table = over ? `${late ? "" : `<p class="sub">${over}</p>`}<p class="sub">Rent check: ${esc(rentSource())}. A reason to ask, never a verdict.</p>` : "";
  // "Is this rent normal?": the bar between its marks, or the rent verdict's one sentence where there is no check (a house after 2024, the city still looked up).
  const verdict = rentVerdict(flat), marks = state.marks?.flat !== flat.id ? "" : verdict.words && state.marks.result ? rentMarksView(rentMarks(verdict.now.check, state.rents?.[flat.id]?.rents ?? null), { near: nearAsk(flat, state.rents?.[flat.id]) }) : verdict.none ? `<div class="marks"><p>${esc(verdict.none)}</p></div>` : "";
  const panel = state.panel === "rooms" ? PLAN_PANEL : cityPanel(flat, state.panel) || ladderView(state, flat) || rentPanel(state, flat) || "";
  const mine = !flat.matches && questionOf(state.panel); // else an owner's panel, which stands after the tiles
  const data = flat.claims?.length ? claimData(state, flat, { claims: flat.claims }) : null;
  const evidenceFor = (claim) => data && evidence(claim, data);
  const guess = flat.rough && flat.address ? `<p class="say">This link showed an area, not a pin. This is the house nearest to the middle of it. Check that it is yours.</p>` : "";
  const card = state.consent && state.consent.at === state.at ? `<div id="ask-card" class="pan"><button type="button" class="x" data-action="card-close" aria-label="Close">${icon("no")}</button>${consentCardView(state.consent.card)}</div>` : "";
  // While an owner's agent is asked, and what came of it (BH-357): where the card stood.
  const wait = !card && state.wait?.at === flat.id ? waitingView(state.wait) : "";
  return `${tabs(state)}${scamCard(hard, flat)}${state.notice ? `<p class="say" role="status">${esc(state.notice)}</p>` : ""}${flat.offline ? `<p class="say">${esc(OFFLINE)}</p>` : ""}${placeAsk(flat)}
${plain ? "" : "<i hidden data-says></i>"}${hardSign(flat) ? "<i hidden data-warn></i>" : ""}${summary ? "<i hidden data-plain></i>" : ""}<div class="lead"><h2>${esc(head)}</h2>${flat.address ? `<p class="sub">${esc(flat.address.label)}</p>` : ""}${sub ? `<p class="sub">${sub}</p>` : ""}${notYet(flat)}${twoFiles(flat)}${table}</div>${card}${wait}${guess}${noPicture(flat, state.no3d)}${choice(state)}
${claimsView(flat, evidenceFor, marks)}${earlyView(flat)}${rentNormal(flat, marks)}
${flat.matches ? "" : tilesView(flat, state.panel, planOf(state, flat.id), mine ? panel : "")}
${mine ? "" : panel}
${ownerView(flat, state, { questions, evidenceFor, list: (entries) => viewingView(state, flat, [], entries) })}
<h3>What the city knows</h3>${!flat.sample && state.no3d === "soon" && flat.address ? DRAWING : ""}${flat.matches ? `<p class="src">The city's figures are read once you say which house.</p>` : ""}
${pictureSource(flat, state.no3d)}
<div class="end"><button class="end-btn" data-action="remove" data-id="${flat.id}">${icon("trash")}Remove this flat</button><details class="samples"><summary class="end-btn">${icon("house")}Samples</summary><p class="src">${SAMPLES_WORDS}</p></details></div>${undoButton(state)}`;
}
