// "What only the owner knows": one button for each question the city cannot answer. Dashed until answered.
// An answer is read from flat.got (js/settle.js); who said it and when stand on the button. An open question says
// how it would be asked, and a flat with hard signs counts them on a red "Really on offer?" (the prototype's tiles).
import { checkFlat } from "../store.js";
import { esc } from "./html.js";
import { icon } from "./icons.js";

// [fact, the question, its icon, the words for an answer]
export const QUESTIONS = [
  ["genuine", "Really on offer?", "house", { yes: "On offer", no: "Not on offer" }],
  ["side", "Bedroom side", "bed", { yard: "Yard side", street: "Street side" }],
  ["pets", "Pets allowed?", "paw", { yes: "Pets: yes", no: "Pets: no" }],
  ["viewings", "See it", "cal", {}],
  ["heating", "Heating works?", "flame", { yes: "Heating: yes", no: "Heating: no" }],
];

// The amber bird of the prototype: a question Flatwing can take to the owner.
const BIRD = (size) => `<svg class="bd" width="${size}" height="${size}" viewBox="0 0 40 40" aria-hidden="true"><path d="M3 13c9-1 14 3 17 10 3-7 8-11 17-10-3 9-8 14-17 20C11 27 6 22 3 13z" fill="#ffb52e"/></svg>`;

/** An answer given through store.answer() stands in the facts, with who gave it and no date. */
function fromFacts(flat, fact) {
  const known = flat.facts[fact === "side" ? "night_db" : fact];
  if (!known?.by) return undefined;
  const value = fact === "side" ? (known.value === flat.info.night?.[0] ? "yard" : "street") : known.value ? "yes" : "no";
  return { value, by: known.by };
}

const day = (date) => (date ? new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }) : "");

/**
 * How an open question would be asked. A private person the listing names is asked by name. A company is asked by
 * the flat number, at its site or by message. Without a number, and about the heating, which no site is asked
 * (js/ladder.js), only a message goes.
 */
function way(flat, fact) {
  const person = /^Anbieter: ([^,\n]{1,40}), privat\b/m.exec(flat.text ?? "")?.[1];
  if (fact === "heating") return "by message";
  return person ?? (flat.ref ? "ask owner" : "by message");
}

function button(flat, check, [fact, question, glyph, words]) {
  const got = flat.got?.[fact] ?? fromFacts(flat, fact);
  // BH-030: a "yes, still free" from anywhere but the company's own site is a claim, so the button stays dashed.
  const claim = fact === "genuine" && got?.value === "yes" && got.source !== "site";
  const solid = got && !claim;
  const hard = fact === "genuine" && check?.level === "hard" ? check : undefined;
  const count = hard?.signs.filter((s) => s.kind === "hard").length;
  const odd = hard ? `${count} odd ${count === 1 ? "thing" : "things"}` : "";
  // A tile with hard signs keeps its question (the demo presses it by name) and says the state under it.
  const main = solid ? (words[got.value] ?? got.value) : question;
  const state = hard && !solid ? "Doesn't fit" : "";
  const who = got ? [got.by, day(got.date)].filter(Boolean).join(", ") : "";
  const answered = claim ? `A claim, not proof. ${who}` : who;
  const under = [state, odd, answered].filter(Boolean).join(". ") || way(flat, fact);
  const action = fact === "genuine" ? "offer" : "ask";
  // The tile is short; a screen reader hears the whole warning, which also stands first in the panel.
  const label = `${question}${got ? ` ${esc(got.value)}, ${esc(under)}` : `, ${esc(under)}`}${hard ? `. ${esc(hard.headline)}` : ""}`;
  return `<button class="tile ${solid ? "a" : "q"}${hard ? " bad" : ""}" data-action="${action}" data-id="${fact}" aria-label="${label}">${solid ? icon(glyph) : BIRD(26)}<b>${esc(main)}</b><em>${esc(under)}</em></button>`;
}

export function ownerView(flat) {
  const check = checkFlat(flat);
  return `<h3>${BIRD(24)}What only the owner knows</h3><div class="tiles owner">${QUESTIONS.map((q) => button(flat, check, q)).join("")}</div>
<p class="hint">Solid buttons show. Dashed ones look it up, ask the owner's site, or write the message for you.</p>`;
}
