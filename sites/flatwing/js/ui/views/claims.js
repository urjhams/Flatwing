// The claims of a listing on the page (F1, BH-281, BH-282): (flat) -> HTML. Every word is text, never markup.
import { resultWords } from "../../tasks/claim_words.js";
import { ownerOf } from "../owner_line.js";
import { day, esc } from "./html.js";

/** The claim lane check can make evidence of and that may go to the owner (BH-285). */
const clearable = (claim) => claim.result === "differs" && claim.source !== "your wish" && claim.place !== "about you" && claim.kind !== "rent";

function item(flat, claim) {
  const { quote, kind, place, result, source, date } = claim;
  const said = [resultWords(claim), source, date && day(date)].filter(Boolean).map(esc).join(", ");
  // No green sign at a rent: it says where the rent stands and praises nothing.
  const tone = result === "fits" && kind !== "rent" ? ' data-tone="good"' : "";
  const done = flat.cleared?.[quote];
  const ask = clearable(claim) && ownerOf(flat) && !done?.by ? `<button class="lnk" data-action="clear-up" data-id="${flat.id}" data-quote="${esc(quote)}">Clear this up</button>` : "";
  return `<li data-place="${esc(place)}"${tone}><q>${esc(quote)}</q>${said ? `<span class="src">${said}</span>` : ""}${ask}${cleared(claim, done)}</li>`;
}

const FITS = { "the listing": "The data fits the listing.", "the owner": "The data fits the owner.", neither: "The data fits neither.", "not known": "The data does not say which one is right." };

/** What came of "Clear this up": nothing sent, an owner who does not know the flat, or both statements side by side. */
function cleared({ quote, source, date }, done) {
  if (!done) return "";
  if (done.sentence) return `<p class="say" role="status">${esc(done.sentence)}</p>`;
  if (done.known === false) return `<p class="say" role="status">${esc(done.by.split(" ")[0])} does not know this flat</p>`;
  const said = (words, by, when) => `<p><q>${esc(words)}</q><span class="src">${[by, when && day(when)].filter(Boolean).map(esc).join(", ")}</span></p>`;
  return `<section data-statements>${said(quote, source, date)}${said(done.statement, done.by, done.as_of)}<p class="fits">${FITS[done.fits] ?? FITS["not known"]}</p></section>`;
}

/** "2 things to ask about." for the claims that differ from something that is no wish, else null: no headline praises such a flat (BH-281). */
export function toAsk(flat) {
  const n = (flat.claims ?? []).filter((c) => c.result === "differs" && c.source !== "your wish").length;
  return n ? `${n === 1 ? "One thing" : `${n} things`} to ask about.` : null;
}

/** F4 (BH-286): what the listing asks for before it may. tooEarly's result, in flat.early. */
export function earlyView(flat) {
  const { lines, note } = flat?.early ?? {};
  if (!lines?.length) return "";
  const line = ({ quote, says, file, page }) => `<li data-early><q>${esc(quote)}</q><p>${esc(says)}</p>${file ? `<span class="src">${esc(file)}, page ${esc(page)}</span>` : ""}</li>`;
  return `<div class="early"><h3>Too early to ask</h3><ul>${lines.map(line).join("")}</ul><p class="src">${esc(note)}</p></div>`;
}

export function claimsView(flat) {
  const claims = flat?.claims ?? [];
  const why = flat?.claimsWhy ? `<p class="say" role="status">${esc(flat.claimsWhy)}</p>` : "";
  if (!claims.length && !why) return "";
  return `<div class="claims">${why}${claims.length ? `<h3>What the listing says</h3><ul>${claims.map((claim) => item(flat, claim)).join("")}</ul>` : ""}</div>`;
}
