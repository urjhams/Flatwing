// After the choice (BH-025, BH-021): what a move needs, asked from the Ankommen registration guide, a site
// by another team. state.after: { group, activity, sending, said, reply }. Behaviour: ../../../flows/after.test.mjs.
import { lineOf } from "../../directory.js";
import { esc, PART_LEFT_OUT } from "./html.js";
import { aboutSite } from "./ladder.js";
import { ASKING_GUIDE, askingLine } from "../asking.js";
import { whoLine } from "./who.js";

export const GUIDE = "Ankommen registration guide";
/** Who says it, wherever an answer of the guide stands. */
export const GUIDE_SAYS = `says the ${GUIDE}, a site by another team`;
export const GROUPS = { non_eu: "Not an EU citizen", eu: "EU citizen", ch: "Swiss citizen" };
export const ACTIVITIES = { employee: "Employee", student: "Student", self_employed: "Self-employed", other: "Something else" };

/** The two choices in words, as the consent cards show them, or null for values the form does not have. */
export const guideChoice = ({ group, activity } = {}) => (Object.hasOwn(GROUPS, group) && Object.hasOwn(ACTIVITIES, activity)
  ? `Anmeldung (register your address). ${GROUPS[group]}. ${ACTIVITIES[activity]}.` : null);

const select = (id, label, choices, chosen) => `<label class="lab" for="${id}">${label}</label><select id="${id}">${Object.entries(choices).map(([value, text]) =>
  `<option value="${value}"${value === chosen ? " selected" : ""}>${text}</option>`).join("")}</select>`;

export const registerForm = ({ after = {} }) => `${select("group", "Your citizenship", GROUPS, after.group)}${select("activity", "What you do", ACTIVITIES, after.activity)}
<button class="big" data-action="register">What do I need to register there?</button>`;

function answer(reply) {
  // The guide cites one page several times, so the same title and link is listed once.
  const sources = [...new Map(reply.sources.map((s) => [`${s.title} ${s.url}`, s])).values()];
  const body = reply.applies === false ? `<p>${esc(reply.why_not ?? "")}</p>`
    : `<p><b>Deadline:</b> ${esc(reply.deadline.text)}</p><p><b>Documents to bring</b></p><ul>${reply.documents.map(({ en, de }) => `<li>${esc(de ? `${en} (${de})` : en)}</li>`).join("")}</ul>`;
  // Only a web address becomes a link, and its host stands beside the title: both are another site's data.
  const links = sources.map(({ title, url }) => `<li>${/^https?:\/\//i.test(url) && URL.canParse(url) ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(title)}: ${esc(new URL(url).host)}</a>` : esc(title)}</li>`).join("");
  return `${whoLine({ source: "guide" }, `the ${GUIDE}, a site by another team.`)}${body}<p><b>Sources</b></p><ul>${links}</ul>${reply.shortened === true ? whoLine({ source: "page" }, PART_LEFT_OUT) : ""}${typeof reply.checked === "string" ? `<p class="src">The guide says it checked these sources on ${esc(reply.checked)}.</p>` : ""}`;
}

/**
 * What was asked belongs to the screen it was asked on: a flat's, or All flats. A card that was not sent yet is an errand
 * for later and also waits on All flats. An answer shows nowhere else.
 */
export const askedHere = ({ after, at }) => Boolean(after)
  && (after.at === undefined || after.at === at || (at === "list" && !after.reply && !after.said && !after.sending));

/** The consent card, the wait and the answer, under the note. */
export function registerPanel(state) {
  if (!askedHere(state)) return "";
  const { after } = state;
  const { group, activity, sending, said, reply } = after;
  const sent = `<p class="sent out">${guideChoice(after)}</p>`;
  const about = aboutSite(lineOf((line) => line.kind === "guide"));
  const now = said ? `<p class="say" role="status">${esc(said)}</p>`
    : sending ? askingLine(ASKING_GUIDE)
    : reply ? `${sent}${answer(reply)}`
    : `<p><b>Ask the ${GUIDE}?</b></p>${sent}${about ? `<p class="src">${esc(about)}</p>` : ""}<p class="src">Only these three choices are sent. Nothing is sent before you agree.</p>
<button class="big" data-action="register-send">Send it</button><button class="big q" data-action="register-decline">Do not send</button>`;
  return `<div class="pan">${now}</div>`;
}

// Where the row stands: at the end of a flat's questions (views/flat.js), and before the last lines of All flats (views/list.js).
const PLACES = ['<button class="lnk" data-action="remove"', '<details class="samples">'];
/**
 * The way to the guide for every flat from the start: a quiet row that opens the two choices, in the HTML of a screen. A screen
 * that shows the choices already has no second one. On a flat the card and the answer stand under the row, where they were asked for.
 */
export function withGuide(html, state) {
  const place = html.includes('data-action="register"') ? undefined : PLACES.find((one) => html.includes(one));
  if (!place) return html;
  const words = state.at === "list" ? "After you have chosen a flat: what you need to register there." : "After you have chosen: what you need to register at this address.";
  const row = `<details class="guide"><summary><span>${words}</span> <small>Asks the ${GUIDE}, a site by another team.</small></summary>${registerForm(state)}</details>${registerPanel(state)}`;
  return html.replace(place, () => row + place);
}
