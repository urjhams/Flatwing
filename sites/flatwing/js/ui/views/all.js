// One question for all flats, on the list screen (BH-026, BH-031): the box, one consent card for each partner,
// one button that agrees to them, a bird for each flat, the answers as they come and a message for every other
// flat. The behaviour is in ../../../flows/ask_all.test.mjs and ../../../flows/weak1_ask_all.test.mjs.
import { write_message } from "../../message.js";
import { lineOf } from "../../directory.js";
import { answerOf } from "../../ladder.js";
import { PLAIN } from "../../fit_words.js";
import { addressOnly, goesLast, listed, messageNumber, ranking } from "../store.js";
import { esc, WINGS } from "./html.js";
import { icon } from "./icons.js";
import { aboutSite } from "./ladder.js";
import { QUESTIONS, refuses } from "./owner.js";
import { askingLine, askingSites } from "../asking.js";
import { whoWords } from "./who.js";

// A whole question, from its first word to its last: a single word such as "dog" or "viewing" in another question means nothing.
const whole = (...forms) => new RegExp(`^(?:${forms.join("|")})[ .?!]*$`, "i");
const WE = "(?:i|we)", FLAT = "(?:it|the flat|this flat)", PET = "(?:pets?|cats?|dogs?)";
const WHERE = "(?:(?:on|to|towards) )?(?:the )?(?:street|yard)(?: side)?";

// Pets and the bedroom side are also said as a statement, or as "ask ... if ..." (the plan of 2026-12-25, part A).
const ASK = "(?:(?:can|could) you )?(?:please )?ask (?:[^.?!,]+? )?(?:if|whether) ";
const FRAG = "(?:bitte )?(?:frage?|fragen sie)(?: [^.?!,]+?)?,? ob ";
const A_PET = `(?:(?:my|our|a|an) )?${PET}`, WELCOME = "(?:allowed|welcome|ok|okay)";
const TIER = "(?:haustiere?|katzen?|hunde?)", MEIN = "(?:(?:meine?n?|unsere?n?|eine?n?) )?";
const BEDROOM = "das schlafzimmer", ZUR = "(?:zur|zum) (?:straße|strasse|hof|hinterhof)";

/** The questions the page offers: [fact, the button, the visitor's own words that mean it, the question that is asked]. */
export const FIXED = [
  ["pets", "Pets allowed?", whole(`(?:can|may) ${WE} (?:bring|have|keep) ${A_PET}`, `(?:(?:is|are) )?${A_PET} (?:(?:is|are) )?${WELCOME}(?: (?:here|there|in ${FLAT}))?`,
    `${WE} (?:have|own) (?:(?:my|our|a|an|one|two) )?${PET}`, `${ASK}(?:${A_PET} (?:is|are) ${WELCOME}|${WE} (?:can|may) (?:bring|have|keep) ${A_PET})(?: (?:here|there|in ${FLAT}))?`,
    `(?:ist|sind) ${MEIN}${TIER} erlaubt`, `darf ich ${MEIN}${TIER} (?:mitbringen|halten|haben)`, `(?:ich habe|wir haben) ${MEIN}${TIER}`,
    `${FRAG}(?:${MEIN}${TIER} erlaubt (?:ist|sind)|(?:ich|wir) ${MEIN}${TIER} (?:mitbringen|halten|haben) (?:darf|dürfen))`), "Are pets allowed?"],
  ["side", "Bedroom side?", whole(`(?:is|does) the bedroom (?:face |facing )?${WHERE}(?: or ${WHERE})?`, `(?:${ASK})?the bedroom (?:faces|is(?: facing)?) ${WHERE}(?: or ${WHERE})?`,
    "(?:(?:can|could) you )?(?:please )?(?:ask (?:[^.?!,]+? )?)?which side (?:does the bedroom face|is the bedroom on|the bedroom (?:faces|is on))", "bedroom side",
    `(?:ist|liegt|geht) ${BEDROOM} ${ZUR}(?: oder ${ZUR})?`, `(?:auf )?welcher seite (?:ist|liegt) ${BEDROOM}`, `${FRAG}${BEDROOM} ${ZUR} (?:liegt|geht|ist)`), "Does the bedroom face the street or the yard?"],
  ["floor", "Which floor?", whole(`(?:on )?(?:which|what) floor(?: is ${FLAT}(?: on)?)?`), "Which floor is it on?"],
  ["viewings", "When to see it?", whole(`(?:when )?(?:can|could|may) ${WE} (?:see|view|visit) ${FLAT}`, "when can it be viewed", "when (?:is|are) (?:the )?viewings?", "when to see it"), "When can it be viewed?"],
  ["genuine", "Still on offer?", whole(`(?:is ${FLAT} )?(?:still|really) (?:free|available|on offer)`), "Is it really on offer?"],
];

/** The offered question that the typed words are: one question only, so that nothing asked is left out unsaid. */
export function meant(typed) {
  const sentences = typed.split(/(?<=[.?!])\s+/);
  const asked = sentences.filter((s) => s.endsWith("?"));
  const question = asked.length === 1 ? asked[0] : sentences.length === 1 ? sentences[0] : null;
  return question ? FIXED.find(([, , means]) => means.test(question)) : undefined;
}

const words = (fact, value) => QUESTIONS.find(([id]) => id === fact)?.[3][value] ?? (fact === "floor" ? `Floor ${value}` : value);

/** A flat number stays on one line: the word that holds it does not break at its hyphen. */
const unbroken = (text, refs) => text.split(/(\s+)/).map((word) => (refs.some((ref) => word.includes(ref)) ? `<span class="ref">${esc(word)}</span>` : esc(word))).join("");

const declines = (domain, look) => `<button class="${look}" data-action="all-decline" data-id="${esc(domain)}">Do not send</button>`;

function card({ domain, name, sentence, refs }, sending, alone) {
  // One line for all that are asked stands under the cards. With one card, its "Do not send" stands with the button that sends.
  const leave = alone || sending?.includes(domain) ? "" : declines(domain, "pill");
  const about = aboutSite(lineOf((line) => line.domain === domain));
  return `<p><b>Ask ${esc(name)}?</b></p><p class="sent out">${unbroken(sentence, refs)}</p>${about ? `<p class="src">${esc(about)}</p>` : ""}${leave}`;
}

const COUNTS = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
/** The one main action, named for the number of flats it still asks or gets a message for. */
const askButton = (n) => `<button class="big a" data-action="all-send">${n === 1 ? "Ask one flat" : `Ask all ${COUNTS[n] ?? n}`}</button>`;

// The birds (prototype/index.html, askAll): they leave one after another, and come home with the answers one by one.
// A bird with no site to wait for comes straight back. Times in ms from the press.
const LEAVE = 120, APART = 170, FLY = 1150, HOME_FROM = 1760, NEXT = 850;

/**
 * When a row's bird moves, counted from now so that a redraw goes on where the flight was. CSS does the moving,
 * so nothing waits for it, and with reduced motion the birds stay and the answers are simply there.
 */
function flight({ at, to, back }, flats, flat, answered) {
  const gone = Date.now() - at;
  const times = { out: LEAVE + flats.indexOf(flat) * APART - gone };
  if (answered) {
    const door = to[flat.id]?.domain;
    const arrives = LEAVE + flats.indexOf(flat) * APART + FLY;
    const before = flats.slice(0, flats.indexOf(flat)).filter((f) => to[f.id]?.domain === door).length;
    // A flat that only gets a message has no site to wait for: its bird turns as it reaches the end.
    times.back = (door ? Math.max((back[door] ?? at) - at, HOME_FROM, arrives) + before * NEXT : arrives) - gone;
    times.home = times.back + NEXT;
  }
  const style = Object.entries(times).map(([name, ms]) => `--${name}:${Math.round(ms)}ms`).join(";");
  return { classes: answered ? " flies lands" : " flies", style: ` style="${style}"` };
}

/** The listed company said that it does not know this flat, so there is nobody to send a message to. */
const unknownTo = (flat) => flat.company?.knows === false;

/** One flat's row: its name, who is asked and how, and what happens to it (reference 12_ask_all and 13_answers). */
function lane(state, flat) {
  const { fact, fixed, cards, sending, flight: flown } = state.all;
  const to = cards.find((c) => c.refs.includes(flat.ref));
  // A flat whose number is on a card is still to be asked, also when it holds a claim.
  const got = fixed && !to ? answerOf(flat, fact) : undefined;
  const unknown = unknownTo(flat);
  // A bird leaves a flat that is asked at a site in this press, and one that gets a message and has a number.
  const messaged = flown && !got && !unknown && flat.ref && !state.all.declined?.includes(flat.ref);
  const air = flown?.to[flat.id] || messaged ? flight(flown, listed(state), flat, !to) : { classes: "", style: "" };
  const tone = `${unknown ? " no" : ""}${got && refuses(got.value) ? " refused" : ""}`;
  const open = (rest) => `<section class="lane${tone}${air.classes}" data-flat="${flat.id}"${air.style}>${rest}</section>`;
  const line = (text, refs = []) => `<div class="src said" style="grid-column:1/-1">${unbroken(text, refs)}</div>`;
  const gone = unknown ? `<p class="said"><b>Not ours.</b> ${esc(flat.company.name)} does not know this flat.${goesLast(flat) && ranking(state).at(-1).id === flat.id ? " Last place." : ""}</p>` : "";
  const answer = got ? `<div class="src said" style="grid-column:1/-1">${whoWords(got)}</div>${got.note ? line(got.note) : ""}${gone}` : "";
  // An answered flat's row is the answer itself, with its source. While its bird flies, the way stays above it.
  // A flat that was answered before the press has no bird: no way, no door and nothing that flies.
  if (got && !flown?.to[flat.id]) return `<section class="lane${tone}" data-flat="${flat.id}"><p><b>${esc(flat.name)}: ${esc(words(fact, got.value))}</b></p>${answer}</section>`;
  const door = to ?? flown?.to[flat.id];
  const [who, how] = door ? [door.name, "has an agent"] : addressOnly(flat) ? ["No owner yet", "needs the listing"] : ["By message", "you send it"];
  const head = `<b>${esc(flat.name)}</b><span class="way"><i>${WINGS(30)}</i></span><em>${esc(who)}<small>${how}</small></em>`;
  if (got) return open(`${head}<p class="said"><b><span class="vh">${esc(flat.name)}: </span>${esc(words(fact, got.value))}</b></p>${answer}`);
  if (unknown && !to) return open(`${head}${gone}`);
  // "No answer" only once a site was asked: before the press the row is its name and its door.
  const why = !fixed ? "Sites answer only the offered questions." : !flat.ref ? "Its listing has no flat number, so no site can be asked." : flown?.to[flat.id] ? "No answer from a site." : "";
  const message = addressOnly(flat) ? "" : flown ? "A message to copy is ready below." : "It gets a message to copy.";
  const next = !to ? [why, message].filter(Boolean).join(" ") : sending?.includes(to.domain) ? `Being asked with flat number ${flat.ref}...` : "";
  return open(`${head}${gone}${next ? line(next, to ? [flat.ref] : []) : ""}`);
}

/** How many flats are asked where, once the visitor agrees: one consent for each company stays. */
function asking(cards, flats, byMessage) {
  if (!cards.length) return "";
  const many = (n) => `${n} ${n === 1 ? "flat" : "flats"}`;
  const at = cards.map((c, i) => {
    const n = flats.filter((f) => c.refs.includes(f.ref)).length;
    return `${i ? n : `${many(n)} ${n === 1 ? "is" : "are"} asked`} at ${c.name}`;
  }).join(" and ");
  const rest = byMessage ? ` ${many(byMessage)} ${byMessage === 1 ? "gets" : "get"} a message to copy.` : "";
  return `<p class="say">${esc(`If you agree, ${at}.${rest}`)}</p>`;
}

function result(state) {
  const { fact, fixed, cards, notes, sending, declined = [] } = state.all;
  const got = (flat) => (fixed ? answerOf(flat, fact) : undefined);
  // What a flat's row says ("Not ours.") is not said a second time as a note.
  const flats = listed(state);
  const inRows = flats.filter(unknownTo).map((flat) => `${flat.company.name} does not know flat ${flat.ref}.`);
  // Every flat with no answer and no card waiting gets the message, but not one its company does not know.
  const messages = flats.filter((flat) => !got(flat) && !unknownTo(flat) && !addressOnly(flat) && !cards.some((c) => c.refs.includes(flat.ref))).map((flat) => {
    const { german, meaning } = write_message({ ref: messageNumber(flat) }, fact);
    return `<span class="lab">Message for ${esc(flat.name)}</span><p class="sent out">${esc(german)}</p><p class="src">${esc(meaning)}</p><button class="big q" data-action="all-copy" data-id="${flat.id}">Copy the message</button>`;
  });
  const waiting = cards.length ? `<p class="src">Only the flat numbers and the question are sent. Your budget, your other flats and which one is first stay here.</p>` : "";
  const rows = `<div class="all3">${flats.map((flat) => lane(state, flat)).join("")}</div>`;
  // Who is asked what stands above the button that agrees to it, and each company can still be left out.
  const asked = cards.filter((c) => sending?.includes(c.domain));
  const alone = cards.length === 1 && !sending?.length;
  const consent = `${cards.map((c) => card(c, sending, alone)).join("")}${asked.length ? askingLine(askingSites(asked)) : ""}${waiting}`;
  // A company that was left out is not part of the press any more: its flats' messages are already below.
  const left = flats.filter((flat) => cards.some((c) => c.refs.includes(flat.ref)) || (!got(flat) && !unknownTo(flat) && !addressOnly(flat) && !declined.includes(flat.ref)));
  const agree = cards.length && !sending?.length ? askButton(left.length) + (alone ? declines(cards[0].domain, "big q") : "") : "";
  const ifYes = sending?.length ? "" : asking(cards, flats, messages.length); // he has agreed already
  return `${notes.filter((n) => !inRows.includes(n)).map((n) => `<p class="say" role="status">${esc(n)}</p>`).join("")}${consent}${rows}${ifYes}${agree}${messages.join("")}`;
}

/** The panel opens with the question that is asked, and can be closed (reference 12_ask_all). */
const title = (fact) => `<header>${WINGS(22)}<b>${esc(FIXED.find(([id]) => id === fact)?.[3] ?? (Object.hasOwn(PLAIN, fact) ? `About the ${PLAIN[fact]}` : fact))}</b><button class="x" data-action="all-shut" aria-label="Close">${icon("no")}</button></header>`;

/** The box and the buttons for such a question. */
export const askForm = () => `<div class="lead"><h2>One question for all flats</h2></div>
<input id="all" type="text" maxlength="200" placeholder="Type one, such as: is there a lift?" aria-label="Your yes or no question for all flats">
<button class="pill" data-action="all">Ask all flats</button>
<div class="chips" role="group" aria-label="Questions for all flats">${FIXED.map(([id, label]) => `<button class="pill" data-action="all" data-id="${id}">${label}</button>`).join("")}</div>`;

/** The answers to that question: they stand where the assistant's answer stands, above the ranking (D-013). */
export const allView = (state) => (state.all && !state.all.shut ? `<div class="pan" id="asked">${title(state.all.fact)}${result(state)}</div>` : "");
