// "What only the owner knows": one button for each question the city cannot answer. Dashed until answered.
// An answer is read from flat.got (js/settle.js); who said it and when stand on the button.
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

/** An answer given through store.answer() stands in the facts, with who gave it and no date. */
function fromFacts(flat, fact) {
  const known = flat.facts[fact === "side" ? "night_db" : fact];
  if (!known?.by) return undefined;
  const value = fact === "side" ? (known.value === flat.info.night?.[0] ? "yard" : "street") : known.value ? "yes" : "no";
  return { value, by: known.by };
}

const day = (date) => (date ? new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }) : "");

function button(flat, [fact, question, glyph, words]) {
  const got = flat.got?.[fact] ?? fromFacts(flat, fact);
  // BH-030: a "yes, still free" from anywhere but the company's own site is a claim, so the button stays dashed.
  const claim = fact === "genuine" && got?.value === "yes" && got.source !== "site";
  const solid = got && !claim;
  const main = solid ? (words[got.value] ?? got.value) : question;
  const who = got ? [got.by, day(got.date)].filter(Boolean).join(", ") : "";
  const under = claim ? `A claim, not proof. ${who}` : who;
  const action = fact === "genuine" ? "offer" : "ask";
  return `<button class="tile ${solid ? "a" : "q"}" data-action="${action}" data-id="${fact}" aria-label="${question}${got ? ` ${esc(got.value)}, ${esc(under)}` : ""}">${icon(glyph)}<b>${esc(main)}</b>${under ? `<em>${esc(under)}</em>` : ""}</button>`;
}

export const ownerView = (flat) => `<h3>What only the owner knows</h3><div class="tiles owner">${QUESTIONS.map((q) => button(flat, q)).join("")}</div>`;
