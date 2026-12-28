// The signs and questions of checkListing as rows, for "Really on offer?" and for the ladder of a dashed button.
import { fieldsOf } from "../store.js";
import { esc } from "./html.js";
import { icon as drawn } from "./icons.js";
import { whoWords } from "./who.js";

const ICONS = { hm: "M4 8h16M4 16h16M9 5v6M15 13v6", ask: "M9 9a3 3 0 1 1 4 3c-1 .6-1 1-1 2M12 18h.01" };
export const icon = (name) => name === "no" ? drawn("no") : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"${name === "ask" ? ' stroke-linecap="round"' : ""} aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;

export const button = (action, id, label, look = "lnk") => `<button class="${look}" data-action="${action}" data-id="${esc(id)}">${label}</button>`;
const quoted = (quote) => (quote ? `<q>${esc(quote)}</q>` : "");

// The first sentence of a sign is its headline, the rest is set smaller. A company's name may hold a full stop, and
// what is said about a company is one sentence.
function sentences({ check, says }) {
  const parts = check !== "company_unknown" && /^([\s\S]*?[.!?])\s+(\p{Lu}[\s\S]*)$/u.exec(says);
  return parts ? [parts[1], parts[2]] : [says, ""];
}

/** What the rent sign compares, each figure with where it is from and when. A figure that is not there is left out. */
function rentFigures(flat) {
  const { rent, size } = fieldsOf(flat);
  const { value, source, date } = flat.city?.rent ?? {};
  if (!rent || !size || !value?.nearby) return "";
  const eur = (n) => n.toFixed(2);
  const from = flat.fix?.rent !== undefined || flat.fix?.size !== undefined ? "Your correction" : flat.sample ? "The sample listing, invented" : "The listing you pasted";
  const when = date ?? "date not known";
  const [low, high] = value.index ?? [];
  // The two rents that are compared are headline figures; what they rest on stays small under them.
  return [
    [`This flat: ${eur(rent / size)} € per m²`, ` (${rent} € cold, ${size} m²).`, { source: from }],
    [`Others nearby ask: ${eur(value.nearby)} € per m².`, "", { source, date: when }],
    high && ["", `Rent index range: ${eur(low)} to ${eur(high)} € per m².`, { source: "Berlin rent index", date: when }],
  ].filter(Boolean).map(([figure, rest, whose]) => `<small>${figure && `<strong>${esc(figure)}</strong>`}${esc(rest)} ${whoWords(whose)}.</small>`).join("");
}

/** What the signs add up to, first in "Really on offer?" and over the answer of a company that does not know the flat. */
export const verdict = ({ level, headline }) => `<p class="${level === "hard" ? "stop" : "say"}"><b>${esc(headline)}</b></p>`;

/** The signs that "Really on offer?" lists: its rows and the number on its tile are both these. */
export const listedSigns = (check) => check.signs;

export const signRow = (flat) => (s) => {
  const hard = s.kind === "hard";
  // The listing of a sample was not pasted by the visitor.
  const from = flat.sample ? s.source?.replace("The listing you pasted", "The sample listing, invented") : s.source;
  const source = [from, s.date === null ? "date not known" : s.date].filter(Boolean).join(", ");
  const [head, rest] = sentences(s);
  // The rent sign's figures carry their own sources, so its one line of sources is not said twice.
  const figures = s.check === "rent_low" ? rentFigures(flat) : "";
  return `<div class="${hard ? "no" : "hm"}">${icon(hard ? "no" : "hm")}<span><b>${esc(head)}</b>${rest ? `<small>${esc(rest)}</small>` : ""}${quoted(s.quote)}${figures || `<small>${whoWords({ source: from }, source)}</small>`}${hard ? button("dismiss", s.id, "That is not what it says") : ""}</span></div>`;
};

// The same note as #about in index.html, which a flat screen hides so that it does not cover the moon button.
export const SAMPLES_NOTE = `<details class="samples"><summary class="lnk">Samples</summary><p class="src">The sample listings, their rents, their sizes and their rooms are invented, and so is the side each room faces: all of it is sample data. The city figures shown for them are real, from open data about real houses.</p></details>`;

export const askRow = (q) => `<div>${icon("ask")}<span>${quoted(q.quote)}<b>${esc(q.question)}</b>${button("confirm", q.id, "Yes")} ${button("dismiss", q.id, "No")}</span></div>`;
