// "What only the owner knows": one button for each question the city cannot answer. Dashed until answered.
// An answer is read from flat.got (js/settle.js); who said it and when stand on the button. An open question says
// how it would be asked, and a flat with hard signs counts them on a red "Really on offer?" (the prototype's tiles).
import { addressOnly, checkFlat } from "../store.js";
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

// The amber bird of the prototype: a question Flatwing can take to the owner.
const BIRD = (size) => `<svg class="bd" width="${size}" height="${size}" viewBox="0 0 40 40" aria-hidden="true"><path d="M3 13c9-1 14 3 17 10 3-7 8-11 17-10-3 9-8 14-17 20C11 27 6 22 3 13z" fill="#ffb52e"/></svg>`;

/** An answer given through store.answer() stands in the facts, with who gave it and no date. */
function fromFacts(flat, fact) {
  const known = flat.facts[fact === "side" ? "night_db" : fact];
  if (!known?.by) return undefined;
  const value = fact === "side" ? flat.side : known.value ? "yes" : "no";
  return { value, by: known.by };
}

const day = (date) => (date ? new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }) : "");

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

export function ownerView(flat) {
  const check = checkFlat(flat);
  return `<h3>${BIRD(24)}What only the owner knows</h3><div class="tiles owner">${QUESTIONS.map((q) => button(flat, check, q)).join("")}</div>
<p class="hint">Solid buttons show. ${addressOnly(flat) ? "Dashed ones need the owner. Add the listing text and I can help you ask." : "Dashed ones look it up, ask the owner's site, or go on the list to check at the viewing."}</p>`;
}
