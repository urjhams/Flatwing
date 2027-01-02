// "What only the owner knows": one button for each question the city cannot answer. Dashed until answered.
// An answer is read from flat.got (js/settle.js); who said it and when stand on the button. An open question says
// how it would be asked, and a flat with hard signs counts them on a red "Really on offer?" (the prototype's tiles).
import { addressOnly, cardNumber, checkFlat } from "../store.js";
import { REGISTER_ASKS, REGISTER_STEP_1 } from "../../tasks/register.js";
import { clearable, clearUpQuestion } from "../clear_up.js";
import { asksOwner } from "../owner_line.js";
import { day as fullDay } from "./html.js";
import { closes, ownerAnswerView } from "./owner_answer.js";
import { registerEntryView } from "./register_here.js";
import { esc } from "./html.js";
import { icon } from "./icons.js";
import { listedSigns } from "./signs.js";
import { whoTag } from "./who.js";

// [fact, the question, its icon, the words for an answer]
export const QUESTIONS = [
  ["genuine", "Really on offer?", "house", { yes: "On offer", no: "Not on offer" }],
  ["side", "Bedroom side", "bed", { yard: "Yard side", street: "Street side" }],
  ["pets", "Pets allowed?", "paw", { yes: "Pets: yes", no: "Pets: no" }],
  ["viewings", "See it", "cal", {}],
  ["heating", "Heating works?", "flame", { yes: "Heating: yes", no: "Heating: no" }],
];

// D-015: what an owner question says on a flat that has only an address. These words are decided. The one general line
// about tenancy law the page says stands here, with its source; SPEC section 11 otherwise excludes rent-law advice.
const NO_DATA = "I have no data on this for this flat.";
const ONLY_OWNER = "Only the owner can confirm it.";
const NO_LISTING = {
  pets: {
    head: NO_DATA, why: "There is only an address, so there is no owner to ask yet.",
    general: "Small animals such as hamsters need no permission. A cat or a dog usually needs the owner's consent. A standard contract cannot rule out every cat and dog.",
    source: "General tenancy law in Germany: Federal Court of Justice, VIII ZR 340/06 (2007) and VIII ZR 168/12 (2013).",
    confirm: ONLY_OWNER, then: "I look for a line about pets, then help you ask.",
  },
  genuine: {
    head: "I can't tell.", why: "The city knows the house, but not whether a flat in it is free. There is no listing to check yet.",
    general: "See the flat and meet the owner before you pay anything or send a copy of your ID.",
    confirm: ONLY_OWNER, then: "I compare it with the house, then help you ask.",
  },
  side: {
    head: NO_DATA, why: "The city knows the walls of the house, not the rooms behind them.",
    general: "A room away from the street is often quieter at night. The first tile below shows the night noise at the walls.",
    confirm: "The owner or a floor plan can confirm it.", then: "I look for a line about the bedroom, then help you ask.",
  },
};
const ADD_LISTING = `<button class="big a" data-action="add-listing">Add the listing text</button>`;

/** The body of that panel: no data, what holds in general where something does, and the one next step. */
export function noDataAnswer(fact) {
  const a = NO_LISTING[fact];
  if (!a) return `<p><b>${NO_DATA}</b></p>${ADD_LISTING}`;
  const source = a.source ? `<p class="src">${whoTag("public")} ${a.source}</p>` : "";
  return `<p><b>${a.head}</b> ${a.why}</p><div class="general"><b>In general, not about this flat</b><p>${a.general}</p>${source}</div><p>${a.confirm}</p>${ADD_LISTING}<p class="src">${a.then}</p>`;
}

// Picture 04: an answered line has a check, an open one an empty ring.
const mark = (kind) => `<i class="mark ${kind}" aria-hidden="true"></i>`;
export const RING = mark("ring");

// The amber bird of the prototype: a question Flatwing can take to the owner.
const BIRD = (size) => `<svg class="bd" width="${size}" height="${size}" viewBox="0 0 40 40" aria-hidden="true"><path d="M3 13c9-1 14 3 17 10 3-7 8-11 17-10-3 9-8 14-17 20C11 27 6 22 3 13z" fill="#ffb52e"/></svg>`;

/** An answer given through store.answer() stands in the facts, with who gave it and no date. */
function fromFacts(flat, fact) {
  const known = flat.facts[fact === "side" ? "night_db" : fact];
  if (!known?.by) return undefined;
  const value = fact === "side" ? flat.side : known.value ? "yes" : "no";
  return { value, by: known.by };
}

const day = (date) => (date ? fullDay(date) : "");

/**
 * How an open question would be asked. A private person the listing names is asked by name. A company is asked by
 * the flat number, at its site; a flat with only an address needs the listing first. Without a number, and about the heating,
 * which no site is asked (js/ladder.js), it is asked at the viewing.
 */
function way(flat, fact) {
  if (addressOnly(flat)) return "needs the listing";
  const person = /^Anbieter: ([^,\n]{1,40}), privat\b/m.exec(flat.text ?? "")?.[1];
  if (fact === "heating") return "at the viewing";
  return person ?? (flat.ref ? "ask owner" : "at the viewing");
}

/** The questions of "What only the owner knows" that are still open, as [fact, words], in the order of the tiles. */
export const openOn = (flat) => QUESTIONS.filter(([fact]) => {
  const got = flat.got?.[fact] ?? fromFacts(flat, fact);
  return !got || got.source === "listing" || (fact === "genuine" && got.value === "yes" && got.source !== "site");
}).map(([fact, question, , says]) => [fact, flat.got?.[fact]?.source === "listing" ? `${question} (the listing says ${(says[flat.got[fact].value] ?? flat.got[fact].value).toLowerCase()}, not checked)` : question]);
export const stillOpen = (flat) => openOn(flat).map(([, words]) => words);

/** An answer that says no to something, in full or for one animal: it is never shown in the green of a yes. */
export const refuses = (value) => /(?<!\p{L})(?:no(?! problem)|not|nein|nicht|keine?)(?!\p{L})/iu.test(String(value));

const saidBy = (got) => [got.by, day(got.date)].filter(Boolean).join(", ");
const claimed = (got) => `A claim, not proof. ${saidBy(got)}`;

// ponytail: lane tasks' two questions by their words. Importing its module here would load it with the store, before a test's stand-in.
const GENUINE = "Really on offer?", HEATING = "Does the heating work?";
// The offered question that is the same question as one of the buttons.
const FACT_OF = { [GENUINE]: "genuine", [HEATING]: "heating" };

/** The questions an owner's agent has answered. */
const answeredBy = (flat) => new Set((flat.answers ?? []).filter((one) => closes(one.answer)).map((one) => one.question));

/**
 * Every open question of one flat, in the order of "Check at the viewing" where nobody can be asked: the offered ones,
 * the others, then step 1 of "Can I register here?". With an owner's agent, the ones that are not offered above.
 */
export function openQuestions(flat, questions = () => [], evidenceFor = () => null) {
  const asks = Boolean(asksOwner(flat));
  const offered = addressOnly(flat) ? [] : questions(flat).map((one) => ({ ...one, fact: one.fact ?? FACT_OF[one.question] }));
  // Where nobody can be asked, "Heating works?" stays an entry of the list also while its question is offered (BH-317).
  const taken = new Set(offered.map((one) => one.fact).filter((fact) => fact && (asks || fact !== "heating")));
  const rest = openOn(flat).filter(([fact]) => !taken.has(fact) && (fact !== "viewings" || (!asks && !addressOnly(flat))))
    .map(([fact, words]) => ({ fact, question: fact === "viewings" ? "When can I see it?" : words }));
  const sent = (flat.sentWords ?? []).filter((words) => words !== REGISTER_ASKS).map((words, i) => ({ fact: `sent-${i}`, question: words }));
  const claims = asks ? [] : (flat.claims ?? []).filter(clearable).flatMap((claim, i) => {
    const found = evidenceFor(claim);
    return found ? [{ fact: `claim-${i}`, question: clearUpQuestion(found) }] : [];
  });
  const step = !asks && !addressOnly(flat) && !flat.signs && flat.company?.knows !== false ? [{ fact: "signs", question: REGISTER_STEP_1 }] : [];
  const all = [...(asks ? [] : offered), ...rest, ...claims, ...sent, ...step];
  const done = answeredBy(flat);
  return all.filter((one, i) => !done.has(one.question) && all.findIndex((other) => other.question === one.question) === i); // a sent question that is offered too stands once
}

/** What "Really on offer?" was answered, in the panel: the tile's words and who said it. The listing's word is no answer. */
export function offerLine(flat) {
  const got = flat.got?.genuine ?? fromFacts(flat, "genuine");
  const words = got && got.source !== "listing" && QUESTIONS[0][3][got.value];
  if (!words) return "";
  return `<p class="offered"><b>${words}.</b> ${esc(got.value === "yes" && got.source !== "site" ? claimed(got) : saidBy(got))}</p>`;
}

function button(flat, check, [fact, question, glyph, words]) {
  const got = flat.got?.[fact] ?? fromFacts(flat, fact);
  // BH-030: a "yes, still free" from anywhere but the company's own site is a claim, so the button stays dashed.
  const claim = fact === "genuine" && got?.value === "yes" && got.source !== "site";
  const listed = got?.source === "listing"; // the listing's word: the owner can still confirm it
  const solid = got && !claim && !listed;
  const hard = fact === "genuine" && check?.level === "hard" ? check : undefined;
  const count = hard && listedSigns(hard).length;
  const odd = hard ? `${count} odd ${count === 1 ? "thing" : "things"}` : "";
  // A tile with hard signs keeps its question (the demo presses it by name) and says the state under it.
  const main = solid ? (words[got.value] ?? got.value) : question;
  const state = hard && !solid ? "Doesn't fit" : "";
  const who = got ? saidBy(got) : "";
  const answered = claim ? claimed(got) : listed ? `The listing says ${(words[got.value] ?? got.value).toLowerCase()}` : who;
  const under = [state, odd, answered].filter(Boolean).join(". ") || way(flat, fact);
  const action = fact === "genuine" ? "offer" : "ask";
  // The tile is short; a screen reader hears the whole warning, which also stands first in the panel.
  const label = `${question}${got ? ` ${esc(got.value)}, ${esc(under)}` : `, ${esc(under)}`}${hard ? `. ${esc(hard.headline)}` : ""}`;
  return `<button class="tile ${solid ? "a" : "q"}${hard ? " bad" : ""}${solid && refuses(got.value) ? " refused" : ""}" data-action="${action}" data-id="${fact}" aria-label="${label}">${solid ? icon(glyph) : BIRD(26)}<b>${esc(main)}</b><em>${esc(under)}</em></button>`;
}

const SILENT = (by) => `${by} did not answer. Ask these yourself, then paste the reply here.`;
const NO_AGENT = "This owner has no agent yet. Ask these yourself, then paste the reply here.";

/** What is answered, one line each, with who said it and the day. */
function said(flat) {
  const lines = QUESTIONS.flatMap(([fact, question, glyph, words]) => {
    const got = flat.got?.[fact] ?? fromFacts(flat, fact);
    // A side the plan shows is nobody's word, so it is no line here.
    if (!got || got.source === "listing" || got.source === "plan" || (fact === "genuine" && got.value === "yes" && got.source !== "site")) return [];
    const who = got.source === "message" && got.by === "the owner, by message" ? `from the owner's reply, ${fullDay(got.date)}` : saidBy(got);
    return [`<li><button class="tile a${refuses(got.value) ? " refused" : ""}" data-action="${fact === "genuine" ? "offer" : "ask"}" data-id="${fact}" aria-label="${esc(`${question} ${got.value}, ${who}`)}">${mark("check")}<b>${esc(words[got.value] ?? got.value)}</b><em>${esc(who)}</em></button></li>`];
  });
  return lines.length ? `<ul id="owner-said">${lines.join("")}</ul>` : "";
}

/** "Really on offer?": the one open question that stays a button. */
function genuineButton(flat, why) {
  const check = checkFlat(flat), hard = check?.level === "hard" ? check : undefined;
  const count = hard && listedSigns(hard).length;
  const got = flat.got?.genuine ?? fromFacts(flat, "genuine"); // a claim from anywhere but the company's own site (BH-030)
  const claim = got && got.source !== "listing" && claimed(got);
  const under = hard ? [`Doesn't fit. ${count} odd ${count === 1 ? "thing" : "things"}`, claim].filter(Boolean).join(". ") : claim || why;
  const label = `${GENUINE} ${under ?? ""}${hard ? `. ${hard.headline}` : ""}`;
  return `<button class="tile q${hard ? " bad" : ""}" data-action="offer" data-id="genuine" aria-label="${esc(label)}">${BIRD(26)}<b>${GENUINE}</b>${under ? `<em>${esc(under)}</em>` : ""}</button>`;
}

const offeredItem = (flat) => (one) => `<li data-offered>${RING}${one.fact === "genuine" ? genuineButton(flat, one.why)
  : `<button class="tile" data-action="ask-offered" data-id="${esc(one.question)}"><b>${esc(one.question)}</b></button>${one.why ? `<p class="src">${esc(one.why)}</p>` : ""}`}</li>`;

/** The field for a pasted reply, and what was read in it, which counts only after the visitor's yes. */
function replyBox(flat) {
  const read = flat.replyRead;
  const right = read?.found.length ? `<p class="say"><b>I read this. Right?</b></p>${read.found.map((one) => `<p class="say">${esc(one.words)}</p>`).join("")}<button class="big a" data-action="heard" data-id="yes">Yes, tick it off</button><button class="big q" data-action="heard" data-id="no">No</button>` : "";
  return `<div class="reply-box"><h4>Got a reply?</h4><p class="src">Paste it, and I tick off what it answers.</p><textarea id="reply" rows="3" aria-label="Paste the reply" placeholder="Paste the reply here"></textarea><button class="big" data-action="read">Read the reply</button><p class="say" role="status" data-reply>${esc(read?.why ?? "")}</p>${right}</div>`;
}

const codeFold = (flat) => `<details class="card-code"><summary>I have a code from the owner</summary>${cardNumber(flat)
  ? `<input id="code" autocomplete="off" autocapitalize="characters" aria-label="A code from the owner (FW-XXXX)"><button class="big" data-action="code">Open the answer card</button>`
  : `<input id="adno" autocomplete="off" aria-label="Listing number"><button class="big" data-action="adno">Use this number</button>`}</details>`;

function seeIt(flat) {
  const line = asksOwner(flat);
  if (!line?.page || !flat.ref) return "";
  return `<a id="see-it" class="big a" href="${esc(`${new URL(line.page).origin}/?flat=${encodeURIComponent(flat.ref)}`)}" target="_blank" rel="noopener">See it</a><p class="src">You book the viewing in ${esc(line.name)}' own window. Flatwing does not see what you type there.</p>`;
}

/** The section "Only the owner knows" (BH-326). `questions` is lane tasks' offer, `list` draws "Check at the viewing". */
export function ownerView(flat, state, { questions = () => [], evidenceFor, list = (entries) => entries.map((one) => one.html ?? "").join("") } = {}) {
  // Picture 04: how many lines are answered and how many are open, beside the title.
  const head = (open) => {
    // Heating that was answered stands as a line of said() already.
    const typed = [...answeredBy(flat)].filter((question) => question !== HEATING || !flat.got?.heating);
    const answered = (said(flat).match(/<li>/g) ?? []).length + typed.length;
    const count = [answered && `${answered} answered`, open && `${open} open`].filter(Boolean).join(", ");
    return `<section id="owner-knows"><h3>${BIRD(24)}Only the owner knows</h3>${count ? `<small class="count">${count}</small>` : ""}`;
  };
  const panel = state?.panel === "ask"; // the open panel holds its own reply and code field
  if (addressOnly(flat)) {
    const check = checkFlat(flat);
    return `${head(0)}<div class="tiles owner">${QUESTIONS.map((q) => button(flat, check, q)).join("")}</div>${registerEntryView(flat, state)}${list([])}</section>`;
  }
  const done = answeredBy(flat);
  const offered = questions(flat).filter((one) => !done.has(one.question)).map((one) => ({ ...one, fact: one.fact ?? FACT_OF[one.question] }));
  const line = asksOwner(flat);
  const entries = openQuestions(flat, () => offered, evidenceFor).map((one) => (one.fact === "genuine" ? { ...one, html: genuineButton(flat, one.why) } : one));
  // The newest answer first, with its reply field; the earlier ones under it, each with its question and day.
  const latest = !flat.asked ? "" : flat.asked.sentence ? `<p class="say" role="status">${esc(flat.asked.sentence)}</p>` : `<p class="src">${esc(flat.asked.question)}</p>${ownerAnswerView(flat.asked.answer)}`;
  const older = (flat.answers ?? []).filter((one) => !one.answer || one.answer !== flat.asked?.answer).reverse()
    .map((one) => `<p class="src">${esc(one.question)}</p>${one.answer ? ownerAnswerView(one.answer, true) : `<p>${esc(one.sentence)}</p><p class="src">${day(one.date)}</p>`}`).join("");
  const answer = latest || older ? `<div id="owner-answer">${latest}${older}</div>` : "";
  const rest = `${panel ? "" : replyBox(flat)}`;
  if (!line && flat.company?.knows !== false) {
    const why = flat.silent ? SILENT(flat.silent.by) : NO_AGENT;
    return `${head(entries.length)}<p class="no-agent">${esc(why)}</p>${said(flat)}${list(entries)}${rest}${answer}${registerEntryView(flat, state)}${panel ? "" : codeFold(flat)}</section>`;
  }
  const offers = offered.length ? `<ol id="offered">${offered.map(offeredItem(flat)).join("")}</ol>` : "";
  const ask = line ? `<form id="ask-owner" autocomplete="off"><label for="owner-question">Ask the owner</label><input id="owner-question" maxlength="300"><button type="submit" class="big">Ask</button></form>` : "";
  // "open" counts every question, also those beyond the three that are offered.
  const open = questions(flat, { all: true }).filter((one) => !done.has(one.question)).length;
  return `${head(open)}${said(flat)}${offers}${ask}${answer}${registerEntryView(flat, state)}${list(entries)}${rest}${panel ? "" : codeFold(flat)}${seeIt(flat)}</section>`;
}
