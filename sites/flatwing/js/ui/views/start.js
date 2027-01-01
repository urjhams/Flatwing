// The start screen: (state) -> HTML. The behaviour is in ../../../flows/start.test.mjs.
import { esc, WINGS } from "./html.js";
import { icon } from "./icons.js";
import { clearView } from "./device.js";
import { rowView } from "./rows.js";
import { claimsView } from "./claims.js";
import { PICTURES } from "../read_file.js";
import { addressOf, lineOf } from "../../directory.js";
import { askingLine, LOOKING_UP } from "../asking.js";
import { MODEL_READS } from "../../listing/read/read_listing.js";
import { PROVIDERS } from "../../listing/read/second_reader.js";

// The one question box (#q, #go). It stands on the start screen, and at the bottom of the sheet everywhere else.
const box = (left, placeholder, go, label = "") => `<form id="ask-bar" class="bar glass" autocomplete="off">${left}${label}<textarea id="q" name="q" rows="1" data-agent-check="input" placeholder="${placeholder}" enterkeyhint="go" autocorrect="off" autocapitalize="off" spellcheck="false"></textarea>${go}</form>`;
// What stands at the box before the visitor's first question goes to the free assistant (dom.js fills it).
const FREE = `<div class="free" id="free-ask" aria-live="polite"></div>`;
// The box shows one line and the free send control is wide: the whole sentence stands here before it is sent.
const WORDS = `<p class="asked" id="free-words" aria-hidden="true"></p>`;
// The box of the start page: what was added as rows, a field to paste another, and its two buttons (BH-261, BH-266).
// "wide" is shown on a laptop, "narrow" on a phone (page.css).
const both = (wide, narrow) => `<span class="wide">${wide}</span><span class="narrow">${narrow}</span>`;
const startBox = (rows = []) => `<form id="ask-bar" class="drop glass" autocomplete="off"><label class="ask" for="q">${both("Drop PDFs here, or paste a link, the text or an address", "Paste a link, the text or an address")}</label>${rows.map(rowView).join("")}<textarea id="q" name="q" rows="1" data-agent-check="input" placeholder="One or several" enterkeyhint="go" autocorrect="off" autocapitalize="off" spellcheck="false"></textarea><div class="acts"><input id="files" type="file" aria-label="Choose files" accept="${PICTURES ? "application/pdf,.pdf,image/png,image/jpeg,image/webp" : "application/pdf,.pdf"}" multiple hidden><button type="button" class="lnk" data-action="files">${both("Choose files", PICTURES ? "PDF or photo" : "PDF")}</button><button class="go${rows.some((r) => r.ask) ? " q" : ""}" id="go" data-agent-check="send">Search</button></div></form>` + WORDS + FREE;
export const DOCK_BOX = `<div class="meant" id="meant"></div>` + FREE + WORDS + box(
  `<button type="button" class="ib" data-action="list" data-id="wants" aria-label="What matters to you">${icon("sliders")}</button>`,
  "Can I bring my cat?",
  `<button class="go i" id="go" aria-label="Send">${icon("up")}</button>`,
  `<label class="vh" for="q">Link, address or listing text</label>`,
);

// The send control's words while what is in the box would go to the free assistant: pressing it is what sends.
export const ASK_FREE = "Ask the free assistant";
const WHERE_TO = "Your question and the facts of the flats on this page go to a free AI model on Cloudflare through Flatwing's relay.";
// What the relay keeps (sites/relay/src/limits.js, branch lane/relay): counts, per day.
const KEPT = "a count per day, in total and for each caller under a salted hash of their internet address, kept for one day";
export const FREE_OFFER = `<p>${WHERE_TO} The relay keeps a count.</p><details><summary>What is stored</summary><div>Nothing is stored there except ${KEPT}. With your own key they go to that key's provider instead.</div></details>`;
/** The line for the later questions of a visit. */
export const FREE_AGAIN = `<p>${WHERE_TO}</p>`;

/** The field for the visitor's own key where the free assistant refused, with the marks of the one above (BH-019). */
export const KEY_FOLD = `<details id="free-key-line"><summary>Use your own AI key</summary><form id="free-key-form" autocomplete="off"><label class="vh" for="free-key">Your AI key</label><input id="free-key" type="password" autocomplete="off" placeholder="Paste your key" data-agent-check="key"><label class="vh" for="free-model">Model name, optional</label><input id="free-model" type="text" autocomplete="off" spellcheck="false" placeholder="Model name (optional)"><button class="pill" data-agent-check="key-save">Save</button></form>
<p>With your key, your questions and the facts of your flats go to the company the key is from.</p></details>`;
/** The free relay's refusal, as written, and that field right there. */
export const refusedView = (sentence, again) => `<p>${esc(sentence)}</p>${again ? `<button type="button" class="big q" data-action="ask-again">Try again</button>` : ""}<p>Everything that needs no AI still works.</p>
${KEY_FOLD}`;

export const START_BOX = startBox();

/** "Did you mean": one button for each close street name (store.js didYouMean). */
export const meantButtons = (meant) => (meant ?? []).map((m, i) => `<button type="button" data-action="meant" data-id="${i}">${esc(m.label)}${m.where ? `<small>${esc(m.where)}</small>` : ""}</button>`).join("");

/** The same address again: the two answers (store.js answerTwin). */
export const twinAsk = () => `<p class="say" role="status">This house is already in your list. Is it another flat there?</p><button type="button" class="big q" data-action="twin" data-id="yes">Yes, add another flat</button><button type="button" class="big q" data-action="twin" data-id="no">No, open the one I have</button>`;

/** What happens with what was typed, right under the box: it is looked up, or why it gave no flat. */
function status({ waiting, notice, retry, take, meant, twin }) {
  if (waiting) return askingLine(LOOKING_UP);
  if (twin) return twinAsk();
  if (!notice) return "";
  const label = take ? `Take ${esc(take)}` : retry === true ? "Try again" : `Try ${esc(retry)} without the postcode`;
  const again = retry ? ` <button class="lnk" data-action="retry">${label}</button>` : "";
  return `<p role="status">${esc(notice)}${again}</p>${meant ? `<div class="meant">${meantButtons(meant)}</div>` : ""}`;
}

/** The sample flat of "Answer as the owner yourself": the one whose card moves the order. */
export const TRIAL_REF = "WS-103";
/** The trial form of the answers site, or null while the directory is not read or does not hold that site. */
export function trialForm() {
  const site = lineOf((line) => line.kind === "answers");
  return site?.agent ? `${new URL(addressOf(site)).origin}/#trial=${TRIAL_REF}` : null;
}
// The parts another builder can take: one quiet link, at the start screen's foot and in the technical details (assistant.js).
export const BUILDERS = { url: "https://github.com/urjhams/Flatwing/blob/main/docs/TOOLS.md", words: "For builders: four tools you can reuse" };
const BUILDERS_LINK = `<a class="builders" href="${BUILDERS.url}" target="_blank" rel="noopener noreferrer">${BUILDERS.words}</a>`;

/** The flat the camera flies to: its claims as they arrive, and the one press that opens its page (BH-280). */
function flight({ flats, flying, waiting }) {
  const flat = flats.find((f) => f.id === flying);
  return flat && flat.id !== waiting ? `${claimsView(flat)}${seeButton(flat.id)}` : "";
}
export const seeButton = (id) => `<button type="button" class="big a" data-action="see-flat" data-id="${id}">See this flat</button>`;

export function startView(state, { modelReads = MODEL_READS } = {}) {
  // Kept flats of the visitor: samples do not count, nor one that is still waited for.
  const mine = state.flats.filter((f) => !f.sample && f.id !== state.waiting).length;
  const back = mine ? `<button type="button" class="lnk on-night" data-action="list">Continue with your ${mine} ${mine === 1 ? "flat" : "flats"}</button>` : "";
  const reading = modelReads ? "An AI model reads the text of the listing. Contact details are taken out first." : "The listing is read in your browser.";
  return `<div class="brand">${WINGS(34)}Flatwing</div>
<h1>Drop in the flats you saved.</h1><p>I fly to each building, check what the listing says, and ask what only the owner knows.</p>
${startBox(state.rows)}
${status(state)}${flight(state)}${back}<p class="enough">${reading}</p>
<p class="enough"><span class="wide">No listing at hand? </span><button type="button" class="lnk on-night" data-action="samples">Try three samples</button></p>
<details id="more"><summary>More<span class="vh">, settings</span></summary>
<p><b>Use your own AI key</b></p>
<form id="key-form" autocomplete="off"><label class="vh" for="ai-key">Your AI key</label><input id="ai-key" name="ai-key" type="password" autocomplete="off" placeholder="Paste your key" data-agent-check="key"><label class="vh" for="ai-model">Model name, optional</label><input id="ai-model" type="text" autocomplete="off" spellcheck="false" placeholder="Model name (optional)"><button class="pill" data-agent-check="key-save">Save</button></form>
<p>The key stays in this browser tab. With it, your questions and the facts of your flats go to the company the key is from. With no key, they go to a free AI model on Cloudflare through Flatwing's relay, where nothing is stored except ${KEPT}.</p>
${modelReads ? `<p>The text of a listing goes to an AI model of ${PROVIDERS.join(" or ")} through Flatwing's relay: of a file only the lines with a figure, never a name or a contact box.</p>` : ""}
${clearView(state)}
${BUILDERS_LINK}</details>`;
}
