// What the page says about keeping: the question whether to remember, what is open when the visitor comes back, figures
// that are old, and "Forget everything on this device". (state) -> HTML. The behaviour is in ../../../flows/remember.test.mjs.
import { lineOf } from "../../directory.js";
import { MOST_FLATS, MOST_PUT } from "../../keep.js";
import { checkable, isOld, stillOpen, unread, wayOf } from "../remember.js";
import { day, esc } from "./html.js";
import { icon } from "./icons.js";
import { aboutSite } from "./ladder.js";
import { ASKING_CARD, askingLine, askingSites, READING_AGAIN } from "../asking.js";

export const BLOCKED = "This browser does not let the page keep anything, so your flats are gone when you close or reload it.";
/** The device had no room for the latest changes, and what it kept before them is still there. */
export const NO_ROOM = "This browser has no room for your latest changes, so they are gone when you close or reload the page. What it kept before them is still there.";
/** The city's figures of these flats are too large for the browser (../../keep.js, write). */
export const tooLarge = (names) => `This browser has no room for all of the city's figures. Some of ${names.join(", ")} are left out, and the page offers to read them again when you come back. Your own entries and answers are kept.`;
/** More than an entry holds (../../keep.js, write): what of it is not kept. */
export const FULL = {
  flats: `The page keeps your newest ${MOST_FLATS} flats. Older ones are not kept, so they are gone when you close or reload it.`,
  put: `The page keeps your newest ${MOST_PUT} questions to owners and companies. Older ones are not kept.`,
};
/** The entry was taken away in the browser, not with "Forget everything". */
export const DROPPED = "This browser no longer remembers your flats: what the page kept was removed. They stay here until you close this tab.";
export const GONE = "Everything this page kept on this device is gone.";
export const NOT_GONE = "Your flats are gone, but this browser did not let the page remove the houses it kept. Clear this site's data in the browser's settings.";

/** A day in words: "21 November", with its year when that is not this one. */
export const longDay = (date, now = new Date()) => new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC", ...(Number(date.slice(0, 4)) !== now.getUTCFullYear() && { year: "numeric" }) });

const own = (state) => state.flats.some((f) => !f.sample && f.id !== state.waiting);
const small = (text) => `<p class="src">${text}</p>`;
/** One line that is a button: what is so, and what a press does. */
const ask = (action, id, says, does) => `<button class="back-line" data-action="${action}"${id ? ` data-id="${esc(id)}"` : ""}><span>${esc(says)}</span> <b>${does}</b></button>`;

/** Asked once, when the first flat of his own is there; or, where the browser keeps nothing, that it does. */
function remember({ keep }) {
  if (!keep.can) return keep.told ? "" : `<p class="kept-not" role="status">${keep.old ? NO_ROOM : BLOCKED}</p>`;
  if (keep.since || keep.later) return "";
  return `<section class="keep-ask" aria-label="Remember my flats"><p><b>Remember my flats on this device?</b></p><div class="row"><button class="pill yes" data-action="keep-yes">Remember</button><button class="pill" data-action="keep-later">Not now</button></div><details><summary aria-label="What is kept?"></summary>${small("Kept in this browser only: your flats with their listing text, your wishes and the answers. No account, nothing on a server. You can forget everything at any time.")}</details></section>`;
}

function card({ id, kind, name, sentences, refs }, sending) {
  const site = lineOf((line) => (kind === "card" ? line.kind === "answers" : line.kind === "landlord" && line.name === name));
  const [title, only] = kind === "card" ? [sentences.length > 1 ? "Open the answer cards?" : "Open the answer card?", "Only the code and the listing number are sent to Flatwing's answers site."]
    : [`Ask ${esc(name)}?`, `Only the flat ${refs.length > 1 ? "numbers" : "number"} ${esc(refs.join(", "))} ${refs.length > 1 ? "are" : "is"} sent.`];
  const buttons = sending === id ? askingLine(kind === "card" ? ASKING_CARD : askingSites([{ name, refs }]))
    : `<button class="big a" data-action="keep-send" data-id="${esc(id)}">Send it</button><button class="big q" data-action="keep-decline" data-id="${esc(id)}">Do not send</button>`;
  return `<section class="check"><p><b>${title}</b></p>${sentences.map((s) => `<p class="sent out">${esc(s)}</p>`).join("")}${small(esc(aboutSite(site)))}${small(sending === id ? only : `${only} Nothing is sent before you agree.`)}${buttons}</section>`;
}

/** After "Check now?": one consent card for each site, what waits for a message, and what is new. */
function check(state) {
  const { cards, notes, sending } = state.check;
  const waiting = stillOpen(state).map((one, i) => [one, i]).filter(([one]) => !checkable(one));
  const rows = waiting.map(([one, i]) => {
    const flat = state.flats.find((f) => f.id === one.flat);
    return `<div class="waits"><p><b>${esc(flat.name)}, ${esc(wayOf(one.fact))}</b> Asked on ${day(one.date)}. Waiting for the owner's message: paste the reply when it comes.</p><button class="pill" data-action="keep-reply" data-id="${i}">Paste the reply</button></div>`;
  }).join("");
  const news = notes.map((note) => `<p>${esc(note)}</p>`).join("");
  return `<div class="pan" id="check"><header><b>Your open questions</b><button class="x" data-action="keep-shut" aria-label="Close">${icon("no")}</button></header>${news && `<div class="fresh" role="status">${news}</div>`}${cards.map((one) => card(one, sending)).join("")}${rows}</div>`;
}

/** The city's figures of the open flat: from when they are, once they are old, and what a new reading changed. */
function figures(state) {
  const flat = state.flats.find((f) => f.id === state.at);
  if (!flat || flat.sample) return "";
  if (state.reread?.flat === flat.id) return state.reread.lines ? `<div class="fresh" role="status">${state.reread.lines.map((line) => `<p>${esc(line)}</p>`).join("")}</div>` : askingLine(READING_AGAIN);
  if (unread(flat)) return ask("keep-again", flat.id, flat.address ? "The city's figures were not all read." : "This address was not looked up yet.", flat.address ? "Read them now?" : "Look it up now?");
  return isOld(flat) ? ask("keep-again", flat.id, `These figures are from ${longDay(flat.read)}.`, "Read them again?") : "";
}

/** What stands above a flat and above All flats. While a panel is open it gives way to it. */
export function keepView(state) {
  if (!state.keep || !own(state) || state.at === null || state.adding) return "";
  if (state.panel) return figures(state);
  const n = new Set(stillOpen(state).map(({ flat, fact }) => `${flat} ${fact}`)).size;
  const checking = state.check && !state.check.shut && state.at === "list";
  const open = state.back && n && (!state.check || (state.check.shut && !state.check.sending)) ? ask("keep-check", "", `${n} ${n === 1 ? "question is" : "questions are"} still open.`, "Check now?") : "";
  return (checking ? check(state) : open) + figures(state) + remember(state);
}
