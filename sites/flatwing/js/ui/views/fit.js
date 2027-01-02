// "Really on offer?": (state) -> HTML, the listing check of the flat in state.at. The behaviour is in ../../../flows/fit.test.mjs.
import { readInput, thisFlat } from "../../read_input.js";
import { toAsk } from "./claims.js";
import { lineOf as siteOf } from "../../directory.js";
import { checkFlat, deskOffers, fieldsOf, noData } from "../store.js";
import { choice, tabs, undoButton } from "./flat.js";
import { day, esc, unitIn } from "./html.js";
import { aboutSite } from "./ladder.js";
import { NO_HOUSE, officialRent, rentOf } from "../../rent_agent.js";
import { noDataAnswer, offerLine } from "./owner.js";
import { asksOwner } from "../owner_line.js";
import { consentCardView } from "./consent_card.js";
import { ASKING_DESK, askingLine } from "../asking.js";
import { LEFT_OUT, whoLine, whoTag } from "./who.js";
import { askRow, button, icon, listedSigns, SAMPLES_NOTE, signRow, verdict } from "./signs.js";

// The fields a visitor can correct: [field, label, the words a line with this figure usually holds].
const FIELDS = [
  ["rent", "Cold rent in €", /kalt|cold|rent|miete/i],
  ["size", "Size in m²", /fläche|größe|m²|qm/i],
  ["rooms", "Rooms", /zimmer|\bzi\b|room/i],
  ["floor", "Floor", /etage|floor|stock|\bog\b|geschoss/i],
];

/** The line of the listing that holds this figure, best one that also names it. */
function lineOf(lines, figure, names) {
  const holds = lines.filter((l) => (l.match(/\d[\d.,]*/g) || []).some((n) => asNumber(n) === figure));
  return holds.find((l) => names.test(l)) ?? holds[0];
}

const PIECE = 80; // the most of a line that stands under a field
const asNumber = (text) => +text.replace(/\.(?=\d{3})/g, "").replace(",", ".");

/**
 * The short piece of a line that a figure was read from: the figure with a few words around it. A listing on one line
 * is one long line, so the whole line would stand under every field. A short line stays whole.
 */
function pieceOf(line, figure, names) {
  if (line.length <= PIECE) return line;
  const named = [...line.matchAll(new RegExp(names.source, "gi"))];
  const far = ({ index }) => Math.min(line.length, ...named.map((word) => Math.abs(word.index - index)));
  const [at] = [...line.matchAll(/\d[\d.,]*/g)].filter(([n]) => asNumber(n) === figure).sort((a, b) => far(a) - far(b));
  // Two words before the figure, from the last full stop, comma or semicolon on, and what follows it up to the next words.
  const before = /(?:[^\s,;|•]+[^\S\n]+){0,2}[^\s,;|•]*$/.exec(line.slice(Math.max(0, at.index - 24), at.index))[0];
  const after = /^.{0,36}(?=\s|$)|^.{0,36}/.exec(line.slice(at.index))[0];
  const from = at.index - before.length, to = at.index + after.length;
  return `${from ? "... " : ""}${line.slice(from, to).trim()}${to < line.length ? " ..." : ""}`;
}

function fieldRows(flat) {
  const read = readInput(flat.text).flat;
  const now = fieldsOf(flat);
  const lines = thisFlat(flat.text).split("\n").map((l) => l.trim());
  // A price the listing gives without saying cold or warm: the visitor is asked (BH-040).
  const unsaid = read.rent === undefined && read.price !== undefined && now.rent === undefined && now.warm !== read.price;
  return FIELDS.map(([field, label, names]) => {
    const price = field === "rent" && read.rent === undefined && read.price !== undefined;
    const line = price ? lineOf(lines, read.price, /€/) : read[field] === undefined ? undefined : lineOf(lines, read[field], names);
    const from = price && now.warm === read.price ? "Taken as the warm rent." : now[field] !== read[field] ? "You corrected this." : "";
    const where = line ? `In the listing: <span class="read">${esc(pieceOf(line, price ? read.price : read[field], price ? /€/ : names))}</span>` : "No line of the listing gives this.";
    const ask = price && unsaid ? `<p class="src">It does not say if this is cold or warm.</p>${button("price", "rent", "It is the cold rent")} ${button("price", "warm", "It is the warm rent")}` : "";
    const count = field === "floor" ? " Ground floor (Erdgeschoss) is 0, 1. OG is 1." : "";
    return `<label class="size"><span>${label}<small class="hint">${from} ${where}${count}</small></span>${unitIn(label, `<input data-field="${field}" value="${esc(now[field] ?? "")}" inputmode="decimal">`)}</label>${ask}`;
  }).join("");
}

// The floor goes first, as in the reference: it is the sign the house itself shows.
const rowsOf = (flat, { signs, ask }) => [...listedSigns({ signs })].sort((a, b) => (b.check === "floor") - (a.check === "floor")).map(signRow(flat)).join("") + ask.map(askRow).join("");

// BH-035: while the page asks about money or an ID, no good word stands above: the line, the question, one step.
const STEP = { money_before_viewing: "Pay nothing before you have seen the flat.", id_before_viewing: "Don't send your ID before you have seen the flat." };

// The desk's answers that are a reason to ask. No sign and no verdict: they only take the place of a line that would
// pull against them ("that is a good sign"). A hard sign keeps its own headline.
const DOUBTS = [
  ["another_company", "One thing to ask about: the desk says the contact address belongs to another company."],
  ["not_listed", "One thing to ask about: the contact address is not on the company's pages that the desk read."],
];
export function headlineOf(state, flat, result) {
  const said = Object.values(state.doubts?.[flat.id] ?? {});
  return (result.level !== "hard" && DOUBTS.find(([answer]) => said.includes(answer))?.[1]) || (result.level === "none" && toAsk(flat)) || result.headline;
}

// What the signs add up to stands first, so it is on the first screen of a phone, then the signs; under them the one thing to do: ask.
function verdictOf(state, flat, checked) {
  const result = { ...checked, headline: headlineOf(state, flat, checked) };
  const asked = result.level === "none" && result.ask.find((q) => STEP[q.check]);
  if (!asked) return `${verdict(result)}
<div class="fit">${rowsOf(flat, result)}</div>`;
  const rest = result.ask.filter((q) => q !== asked);
  return `${result.headline === checked.headline ? "" : `${verdict(result)}\n`}<div class="fit">${askRow(asked)}</div>
<p class="say"><b>${esc(STEP[asked.check])}</b></p>${rest.length ? `<div class="fit">${rest.map(askRow).join("")}</div>` : ""}`;
}

const BUTTON = `<button class="big a" data-action="ask" data-id="genuine">Ask the owner</button>`;
// BH-326: where the owner has an agent, the card stands open in the panel. What it sends is the flat's number.
function askFor(flat) {
  const line = asksOwner(flat);
  return line ? consentCardView({ to: { name: line.name, domain: line.domain }, sends: { domain: line.domain, ref: flat.ref } }) : BUTTON;
}

// BH-036: an added address is compared with the official range. Where that is not known, the page says so.
const COMPARED = `<p class="src">${whoTag("table")} The rent is compared with the official range of the Berliner Mietspiegel 2026.</p><button class="lnk" data-action="panel" data-id="rent">See the rent check</button>`;
const NO_RENTS = `<p class="src">The rent is not compared: Flatwing has no figure for rents asked nearby or for the rent index at this address.</p>`;
const WIDE = `<p class="src">${whoTag("table")} The rent is not compared with a figure for this address: its location class is not known. The rent check shows only a wide range.</p><button class="lnk" data-action="panel" data-id="rent">See the rent check</button>`;
/** What "Really on offer?" says about the rent of an added flat: the same answer as the rent check's (rent_agent.js rentOf). */
function rentSaid(flat) {
  if (officialRent(flat)) return COMPARED;
  const { kind } = rentOf(flat);
  if (kind === "address") return `<p class="src">${NO_HOUSE}</p>`;
  return kind === "ok" && !flat.city?.place?.value ? WIDE : NO_RENTS;
}

/** A flat added by its address only: there is no listing, but a reply can still carry a sign. */
function noListing(state, flat) {
  const result = checkFlat(flat);
  const found = result && (result.signs.length || result.ask.length) ? verdictOf(state, flat, result) : "";
  if (!found && noData(flat, "genuine")) return `${noDataAnswer("genuine")}${undoButton(state)}${deskPart(state, flat)}`;
  return `${found}${offerLine(flat)}${askFor(flat)}<p>There is no listing text for this flat. Paste the whole listing on the start screen and I will compare it with the city.</p><button class="big q" data-action="home">Paste a listing</button>${undoButton(state)}${deskPart(state, flat)}`;
}

function check(state, flat) {
  return `${verdictOf(state, flat, checkFlat(flat))}${offerLine(flat)}${askFor(flat)}${!flat.sample && fieldsOf(flat).rent && !flat.city?.rent ? rentSaid(flat) : ""}${undoButton(state)}
${deskPart(state, flat)}<h3>Read from the listing</h3><p class="src">Wrong? Correct it here.</p>${fieldRows(flat)}`;
}

const ELSEWHERE = `<details><summary class="big q">Search the pictures and the text elsewhere</summary>
<p>Pictures: save one and give it to an image search, such as Google Lens or TinEye.</p>
<p>Text: copy one whole sentence, put it in quotation marks and search for it. If the same pictures or words show up with another address or price, ask why.</p></details>
<details><summary class="big q">Where to report a listing</summary>
<p>Tell the portal where you found it: use the report link on the listing.</p>
<p>If you have already paid or sent your ID, go to the police. In Berlin you can also do that online, at the Internetwache.</p></details>`;

// ---- the landlords desk ----
export const DESK = "landlords desk (unofficial)";
export const DESK_SAYS = "says the Berlin landlords desk (unofficial)";
export const NOT_PUBLIC = "The landlords desk is not public yet.";
export const deskLine = () => siteOf((line) => line.kind === "desk");
export const UNSEEN = "The company name or the address holds invisible characters, so nothing was sent. Type it again without them.";
/** Characters that a card cannot show (Unicode Cc and Cf), such as a zero width space or a change of direction: they would leave unseen. */
export const holdsUnseen = (...words) => words.some((one) => /[\p{Cc}\p{Cf}]/u.test(one));
const DESK_TITLES = {
  official: "One of the company's own addresses", named_by_company: "Named on the company's own site", another_company: "It belongs to another company",
  not_listed: "Not on the pages the desk read", unreadable: "The desk could not read this address",
};
/** What the desk answered about an address (partners.contact), for this panel and for the assistant: { title, lines, sources }. */
export function deskAnswer(reply) {
  if (reply.known === false) return { title: "The desk does not know this company", lines: reply.companies.length ? [`It knows ${reply.companies.join(", ")}.`] : [], sources: [] };
  return {
    title: DESK_TITLES[reply.answer],
    lines: [`“${reply.sentence}”`, ...(reply.answer === "not_listed" ? ["That is a reason to ask, never a verdict."] : []), "The desk cannot know whether a flat exists.", ...(reply.shortened ? [LEFT_OUT] : [])],
    sources: [...reply.sources, ...reply.contact_pages.map((url) => ({ url, title: "Its contact page" }))],
  };
}

/** One source: where it leads stands in the open, and it never says who called it (partners.js keeps web addresses only). */
const sourceLine = ({ url, date, title = "Source" }) => `<p class="src"><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(title)}: ${esc(new URL(url).host)}</a>${date ? `, ${day(date)}` : ""}</p>`;

/** The addresses of a listing or a reply that names a city-owned company, and what the desk says. Nothing while it is not public. */
function deskPart(state, flat) {
  const line = deskLine(), offers = line?.agent ? deskOffers(flat) : [];
  if (!offers.length) return "";
  const now = state.desk?.flat === flat.id ? state.desk : null;
  return `<div class="desk"><h3>Whose address is this?</h3>${offers.map(({ company, value }, i) => {
    const open = now?.company === company && now.value === value ? now : null;
    const head = `<p class="sent out">${esc(value)}</p>`;
    if (!open) return `${head}<button class="big q" data-action="desk" data-id="${i}">Check this address with the landlords desk</button>`;
    if (open.sending) return `${head}${askingLine(ASKING_DESK)}`;
    if (open.reply) {
      const { title, lines, sources } = deskAnswer(open.reply);
      return `${head}<div role="status"><p><b>${esc(title)}</b></p>${lines.map((text) => `<p>${esc(text)}</p>`).join("")}${whoLine({ source: "desk" }, "the Berlin landlords desk (unofficial)")}</div>${sources.map(sourceLine).join("")}`;
    }
    if (open.said) return `${head}<p class="say" role="status">${esc(open.said)}</p><button class="big q" data-action="desk" data-id="${i}">Check this address with the landlords desk</button>`;
    return `<p><b>Ask the ${DESK}?</b></p><p class="sent out">${esc(company)}: ${esc(value)}</p><p class="src">${esc(aboutSite(line))}</p>
<p class="src">Sent: the company name and this address. Not your flats. Nothing is sent before you agree, and nobody opens the address.</p>
<button class="big a" data-action="desk-send">Send it</button><button class="big q" data-action="desk-decline">Do not send</button>`;
  }).join("")}</div>`;
}

export function fitView(state) {
  const flat = state.flats.find((f) => f.id === state.at);
  const signs = checkFlat(flat);
  // Without a listing and without a sign there are no pictures and no text to search for elsewhere (D-015).
  const bare = noData(flat, "genuine") && !signs?.signs.length && !signs?.ask.length;
  return `${tabs(state)}${state.notice ? `<p class="say" role="status">${esc(state.notice)}</p>` : ""}${choice(state)}<div class="pan"><header><b>Really on offer?</b><button class="x" data-action="open" data-id="${flat.id}" aria-label="Close">${icon("no")}</button></header>
${flat.text ? check(state, flat) : noListing(state, flat)}
${bare ? "" : ELSEWHERE}${SAMPLES_NOTE}</div>`;
}
