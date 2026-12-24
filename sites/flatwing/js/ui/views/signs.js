// The signs and questions of checkListing as rows, for "Really on offer?" and for the ladder of a dashed button.
import { esc } from "./html.js";

const ICONS = { no: "M6 6l12 12M18 6L6 18", hm: "M4 8h16M4 16h16M9 5v6M15 13v6", ask: "M9 9a3 3 0 1 1 4 3c-1 .6-1 1-1 2M12 18v.5" };
export const icon = (name) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;

export const button = (action, id, label, look = "lnk") => `<button class="${look}" data-action="${action}" data-id="${esc(id)}">${label}</button>`;
const quoted = (quote) => (quote ? `<q>${esc(quote)}</q>` : "");

export const signRow = (flat) => (s) => {
  const hard = s.kind === "hard";
  // The listing of a sample was not pasted by the visitor.
  const from = flat.sample ? s.source?.replace("The listing you pasted", "The sample listing, invented") : s.source;
  const source = [from, s.date === null ? "date not known" : s.date].filter(Boolean).join(", ");
  return `<div class="${hard ? "no" : "hm"}">${icon(hard ? "no" : "hm")}<span><b>${esc(s.says)}</b>${quoted(s.quote)}<small>${esc(source)}</small>${hard ? button("dismiss", s.id, "That is not what it says") : ""}</span></div>`;
};

// The same note as #about in index.html, which a flat screen hides so that it does not cover the moon button.
export const SAMPLES_NOTE = `<details class="samples"><summary class="lnk">Samples</summary><p class="src">The sample listings, their rents and their sizes are invented. The city figures shown for them are real, from open data about real houses.</p></details>`;

export const askRow = (q) => `<div>${icon("ask")}<span>${quoted(q.quote)}<b>${esc(q.question)}</b>${button("confirm", q.id, "Yes")} ${button("dismiss", q.id, "No")}</span></div>`;
