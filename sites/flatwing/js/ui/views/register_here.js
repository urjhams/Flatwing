// F5 on the page, "Can I register here?" (BH-287, BH-314, BH-324, BH-328). Every word of another site is text.
import { GROUPS, OWNER_UNKNOWN, REGISTER_STEP_1, signsState } from "../../tasks/register.js";
import { ownerOf } from "../owner_line.js";
import { day, esc } from "./html.js";

const when = (date) => (date ? day(date) : "");

/** What step 1 knows, in words, with the rule the owner quoted. */
export function signsWords(signs, rule) {
  if (signs.state === "does not know this flat") return `<p>${OWNER_UNKNOWN}</p>`;
  const who = [signs.by, when(signs.as_of)].filter(Boolean).map(esc).join(", ");
  return `<p><b>${esc(signs.state)}${signs.condition ? `, if ${esc(signs.condition.replace(/^if\s+/i, ""))}` : ""}</b></p>${rule ? `<p><q>${esc(rule)}</q></p>` : ""}${who ? `<p class="src">${who}</p>` : ""}`;
}

export function registerEntryView(flat, state) {
  const signs = signsState(flat.signs), now = state?.register?.flat === flat.id ? state.register : null;
  const asks = !flat.silent && !flat.signs && ownerOf(flat);
  return `<div id="register-here"><h4>Can I register here?</h4><p>${REGISTER_STEP_1}</p>${signsWords(signs, flat.signs?.rule)}${flat.silent ? `<p class="say" role="status">${esc(flat.silent.by)} did not answer.</p>` : ""}${asks ? `<button class="big" data-action="register-owner">Ask the owner</button>` : ""}<button class="big" data-action="register-papers">What papers do I need?</button>${now ? step2(now, signs) : ""}</div>`;
}

const step2 = (now, signs) => `${GROUPS.map(({ value, label }) => `<button class="big" data-action="register-group" data-id="${value}">${label}</button>`).join("")}<label for="move-in">Move-in date (optional)</label><input id="move-in" type="date"${now.moveIn ? ` value="${esc(now.moveIn)}"` : ""}><p class="src">Only your citizenship group goes to the Ankommen guide, a site by another team.</p>${now.said ? `<p class="say" role="status">${esc(now.said)}</p>` : ""}${now.result ? checklistView({ ...now.result, fromOwner: { ...now.result.fromOwner, signs } }) : ""}${now.guide ? guideAnswerView(now.guide) : ""}`;

const GUIDE_FORM = `<form id="ask-guide" autocomplete="off"><label for="guide-question">Ask the guide something else</label><input id="guide-question" maxlength="300" placeholder="My landlord does not give me the paper"><button type="submit" class="big q">Ask</button><p class="src">This goes to the Ankommen guide's own agent. It may take some seconds.</p></form>`;

const paper = ({ en, de }) => esc(de ? `${en} (${de})` : en);
const source = ({ title, url }) => `<li>${/^https:\/\//i.test(url) && URL.canParse(url) ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(title)}: ${esc(new URL(url).host)}</a>` : `${esc(title)} ${esc(url)}`}</li>`;

/** The checklist of step 2, and under it the field for a further question. The words are the tool's own. */
export function checklistView({ fromOwner, fromYou = [], deadline, sources = [], checked, applies, why_not: why, said }) {
  const body = said ? `<p class="say" role="status">Ankommen did not answer.</p>` : applies === false ? `<p>${esc(why ?? "")}</p>` : "";
  const list = fromYou.length ? `<ul>${fromYou.map((one) => `<li>${paper(one)}</li>`).join("")}</ul>` : "";
  const due = deadline ? `<p>${esc(deadline.text)}</p>${deadline.last_day ? `<p><b>Last day to register: ${day(deadline.last_day)}</b></p>` : ""}` : "";
  const who = said ? "" : `<p class="src">From the Ankommen registration guide, a site by another team.</p>`;
  return `<div class="checklist">${who}${body}<h5>From the owner</h5>${fromOwner.paper ? `<p>${paper(fromOwner.paper)}</p>` : ""}${signsWords(fromOwner.signs)}<h5>From you</h5>${list}${due}${sources.length ? `<ul>${sources.map(source).join("")}</ul>` : ""}${checked ? `<p class="src">Checked ${esc(day(checked))}</p>` : ""}</div>${GUIDE_FORM}`;
}

/** The guide's agent's answer: a quote, and each source as text with its whole address, never a link (BH-328). */
export function guideAnswerView({ words, sources = [], more, said }) {
  if (said) return `<p class="say" role="status">${esc(said)}</p>`;
  return `<blockquote style="white-space: pre-line">${esc(words)}</blockquote>${more ? `<p class="src">The answer goes on. This is its beginning.</p>` : ""}${sources.length ? `<ul>${sources.map(({ title, url }) => `<li>${esc(title)}: ${esc(url)}</li>`).join("")}</ul>` : ""}`;
}
