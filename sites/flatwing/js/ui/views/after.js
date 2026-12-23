// After the choice (BH-025, BH-021): what a move needs, asked from the Ankommen registration guide, a site
// by another team. state.after: { group, activity, sending, said, reply }. Behaviour: ../../../flows/after.test.mjs.
import { esc } from "./html.js";

export const GUIDE = "Ankommen registration guide";
const GROUPS = { non_eu: "Not an EU citizen", eu: "EU citizen", ch: "Swiss citizen" };
const ACTIVITIES = { employee: "Employee", student: "Student", self_employed: "Self-employed", other: "Something else" };

const select = (id, label, choices, chosen) => `<label class="lab" for="${id}">${label}</label><select id="${id}">${Object.entries(choices).map(([value, text]) =>
  `<option value="${value}"${value === chosen ? " selected" : ""}>${text}</option>`).join("")}</select>`;

export const registerForm = ({ after = {} }) => `${select("group", "Your citizenship", GROUPS, after.group)}${select("activity", "What you do", ACTIVITIES, after.activity)}
<button class="big" data-action="register">What do I need to register there?</button>`;

function answer(reply) {
  // The guide cites one page several times, so the same title and link is listed once.
  const sources = [...new Map(reply.sources.map((s) => [`${s.title} ${s.url}`, s])).values()];
  const body = reply.applies === false ? `<p>${esc(reply.why_not)}</p>`
    : `<p><b>Deadline:</b> ${esc(reply.deadline.text)}</p><p><b>Documents to bring</b></p><ul>${reply.documents.map(({ en, de }) => `<li>${esc(de ? `${en} (${de})` : en)}</li>`).join("")}</ul>`;
  // Only a web address becomes a link: the reply is another site's data.
  const links = sources.map(({ title, url }) => `<li>${/^https?:\/\//i.test(url) ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(title)}</a>` : esc(title)}</li>`).join("");
  return `<p class="src">Answer from the ${GUIDE}, a site by another team.</p>${body}<p><b>Sources</b></p><ul>${links}</ul>${typeof reply.checked === "string" ? `<p class="src">The guide says it checked these sources on ${esc(reply.checked)}.</p>` : ""}`;
}

/** The consent card, the wait and the answer, under the note. */
export function registerPanel({ after }) {
  if (!after) return "";
  const { group, activity, sending, said, reply } = after;
  const sent = `<p class="sent out">Anmeldung (register your address). ${GROUPS[group]}. ${ACTIVITIES[activity]}.</p>`;
  const now = said ? `<p class="say" role="status">${esc(said)}</p>`
    : sending ? `<p role="status">Asking the ${GUIDE}...</p>`
    : reply ? `${sent}${answer(reply)}`
    : `<p><b>Ask the ${GUIDE}?</b></p>${sent}<p class="src">Only these three choices are sent. Nothing is sent before you agree.</p>
<button class="big" data-action="register-send">Send it</button><button class="big q" data-action="register-decline">Do not send</button>`;
  return `<div class="pan">${now}</div>`;
}
