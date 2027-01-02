// The claims of a listing on the page (F1, BH-281, BH-282): (flat) -> HTML. Every word is text, never markup.
import { resultWords } from "../../tasks/claim_words.js";
import { clearable, clearUpQuestion, keyOf } from "../clear_up.js";
import { ASKS } from "../../tasks/questions.js";
import { closes } from "./owner_answer.js";
import { asksOwner } from "../owner_line.js";
import { day, esc, linked } from "./html.js";
import { hardSign } from "../store.js";
import { cityOf, rentOf } from "../../rent_agent.js";

function item(flat, claim, evidenceFor, marks, praise, asks) {
  const { quote, kind, place, result, source, date } = claim;
  const result_ = resultWords(claim), title = result_ ? `<b>${esc(kind.charAt(0).toUpperCase() + kind.slice(1))}: ${esc(result_)}</b>` : "";
  // The quote is the listing's. The source is what it was held against, and says so.
  const said = source ? `Checked against: ${[linked(source), date && day(date)].filter(Boolean).join(", ")}` : "";
  // No green sign at a rent: it says where the rent stands and praises nothing.
  const tone = praise && result === "fits" && kind !== "rent" ? ' data-tone="good"' : "";
  const done = flat.cleared?.[keyOf(flat, claim)];
  const can = clearable(claim) && flat.company?.knows !== false;
  const ask = can && asksOwner(flat) && !done?.by ? `<button class="lnk" data-action="clear-up" data-id="${flat.id}" data-quote="${esc(quote)}" data-kind="${esc(kind)}">Clear this up</button>` : "";
  const alone = can && !asksOwner(flat) ? itself(claim, evidenceFor) : "";
  // "Is this rent normal?" (BH-315) is the rent claim's own action: once for a flat, at its cold rent.
  const rent = claim === asks && !rentOf(flat).missing?.includes("cold rent") ? `<button class="lnk" data-action="rent-normal" data-id="${flat.id}">Is this rent normal?</button>${marks}` : "";
  return `<li data-result="${esc(result)}" data-place="${esc(place)}"${tone}>${title}<q>${esc(quote)}</q>${alone}${said ? `<span class="src">${said}</span>` : ""}${ask}${rent}${cleared(flat, claim, done)}</li>`;
}

/** Where nobody can be asked, what the data says and the question itself (BH-321). */
function itself(claim, evidenceFor) {
  const found = evidenceFor?.(claim);
  return found ? `<p class="src">${esc(found.data)}</p><p class="ask-this">${esc(clearUpQuestion(found))}</p>` : "";
}

/** One small house for each of the city's count; green: the class of years that holds the year the data fits (BH-360). */
function houses(flat, { kind, quote }, done) {
  const ages = cityOf(flat)?.ages, counts = ages?.value?.counts;
  if (kind !== "year built" || !counts?.length) return "";
  const words = done.fits === "the owner" ? done.statement : done.fits === "the listing" ? quote : "";
  const year = Number(/\b(1[6-9]\d\d|20\d\d)\b/.exec(words)?.[1]);
  const fits = ({ from, to }) => year >= (from ?? -Infinity) && year <= (to ?? Infinity);
  const all = counts.reduce((sum, one) => sum + one.houses, 0), green = counts.filter(fits).reduce((sum, one) => sum + one.houses, 0);
  const row = counts.map((one) => `<i class="house${fits(one) ? " fits" : ""}"></i>`.repeat(one.houses)).join("");
  return `<div class="houses" aria-hidden="true">${row}</div><p class="src">${green} of the ${all} houses in this block fit: ${linked(ages.source)}, ${day(ages.date)}.</p>`;
}

const FITS = { "the listing": "The data fits the listing.", "the owner": "The data fits the owner.", neither: "The data fits neither.", "not known": "The data does not say which one is right." };

/** What came of "Clear this up": nothing sent, an owner who does not know the flat, or both statements side by side. */
function cleared(flat, claim, done) {
  const { quote, source, date } = claim;
  if (!done) return "";
  if (done.sentence) return `<p class="say" role="status">${esc(done.sentence)}</p>`;
  if (done.known === false) return `<p class="say" role="status">${esc(done.by.split(" ")[0])} does not know this flat</p>`;
  const said = (words, by, when, fits) => `<p${fits ? ' class="fit-one"' : ""}><q>${esc(words)}</q><span class="src">${[by, when && day(when)].filter(Boolean).map(esc).join(", ")}</span></p>`;
  return `<section data-statements>${said(quote, "the listing", null, done.fits === "the listing")}${said(done.statement, done.by, done.as_of, done.fits === "the owner")}<p class="fits">${FITS[done.fits] ?? FITS["not known"]}</p>${source ? `<p class="src">Checked against: ${[linked(source), date && day(date)].filter(Boolean).join(", ")}</p>` : ""}${houses(flat, claim, done)}</section>`;
}

// ponytail: a model words the statement, so this word list can miss a way to say "nobody knows". The fix is a field
// from the owner's agent that says so (contract "Owner agent's answer").
const NO_ANSWER = /\b(cannot|can't|could not|couldn't|unable|unknown|unclear|not sure|no (information|data|record|answer|details?)|(not|no) know|don't know|doesn't know|did not answer|(must|has to|have to|needs? to|will) (answer|check|confirm|reply|get back)|someone|a person|our team|unbekannt|unklar|keine (information|angabe|auskunft))|mitarbeit|wei(ß|ss)\b|\bwissen\b/i;
/** The words could be held against the data, so they name a fact, whatever else they say. */
const NAMES_A_FACT = new Set(["the listing", "the owner", "neither"]);

/**
 * The owner has said something about this claim: a statement after "Clear this up", or an answer to the question
 * about its kind. "A person must answer" and "did not answer" say nothing.
 */
export const claimHeard = (flat, claim) => {
  const done = flat.cleared?.[keyOf(flat, claim)];
  if (done?.statement && (NAMES_A_FACT.has(done.fits) || !NO_ANSWER.test(done.statement))) return true;
  return (flat.answers ?? []).some((one) => one.question === ASKS[claim.kind] && closes(one.answer));
};

/** "2 things to ask about." for the claims that differ from something that is no wish and that the owner has not answered, else null (BH-281). */
export function toAsk(flat) {
  const n = (flat.claims ?? []).filter((c) => c.result === "differs" && c.source !== "your wish" && !claimHeard(flat, c)).length;
  return n ? `${n === 1 ? "One thing" : `${n} things`} to ask about.` : null;
}

/** F4 (BH-286): what the listing asks for before it may. tooEarly's result, in flat.early. */
export function earlyView(flat) {
  const { lines, note } = flat?.early ?? {};
  if (!lines?.length) return "";
  const line = ({ quote, says, file, page }) => `<li data-early><q>${esc(quote)}</q><p>${esc(says)}</p>${file ? `<span class="src">${esc(file)}, page ${esc(page)}</span>` : ""}</li>`;
  return `<div class="early"><h3>Too early to ask</h3><ul>${lines.map(line).join("")}</ul><p class="src">${esc(note)}</p></div>`;
}

/** "What the listing says" (BH-355): the claims to look at first, the ones that fit folded into one line. */
export function claimsView(flat, evidenceFor, marks = "") {
  const claims = flat?.claims ?? [];
  const why = flat?.claimsWhy ? `<p class="say" role="status">${esc(flat.claimsWhy)}</p>` : "";
  if (!claims.length && !why) return "";
  const praise = !hardSign(flat) && !flat.early?.noPraise;
  const rents = claims.filter((c) => c.kind === "rent"), asks = rents.find((c) => /kalt|cold/i.test(c.quote)) ?? rents[0];
  const list = (some) => (some.length ? `<ul>${some.map((claim) => item(flat, claim, evidenceFor, marks, praise, asks)).join("")}</ul>` : "");
  const fit = claims.filter((c) => c.result === "fits");
  const look = claims.filter((c) => c.result !== "fits").sort((a, b) => (b.result === "differs") - (a.result === "differs"));
  const line = !look.length ? `${fit.length} ${fit.length === 1 ? "line of the listing fits" : "lines of the listing fit"}`
    : `${fit.length} more ${fit.length === 1 ? "line fits" : "lines fit"}`;
  const fold = fit.length ? `<details class="fits"><summary>${line}</summary>${list(fit)}</details>` : "";
  return `<section id="listing-says" class="claims">${why}${claims.length ? `<h3>What the listing says</h3>${list(look)}${fold}` : ""}</section>`;
}
