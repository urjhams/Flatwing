// The start screen: (state) -> HTML. The behaviour is in ../../../flows/start.test.mjs.
import { esc, eur, SAMPLES_WORDS, WINGS } from "./html.js";
import { icon } from "./icons.js";import { deviceView } from "./device.js";
import { DAYS } from "../../world/kept.js";
import { addressOf, lineOf } from "../../directory.js";
import { askingLine, LOOKING_UP } from "../asking.js";

// The one question box (#q, #go). It stands on the start screen, and at the bottom of the sheet everywhere else.
const box = (left, placeholder, go, label = "") => `<form id="ask-bar" class="bar glass" autocomplete="off">${left}${label}<textarea id="q" name="q" rows="1" data-agent-check="input" placeholder="${placeholder}" enterkeyhint="go" autocorrect="off" autocapitalize="off" spellcheck="false"></textarea>${go}</form>`;
// What stands at the box before the visitor's first question goes to the free assistant (dom.js fills it).
const FREE = `<div class="free" id="free-ask" aria-live="polite"></div>`;
// The box shows one line and the free send control is wide: the whole sentence stands here before it is sent.
const WORDS = `<p class="asked" id="free-words" aria-hidden="true"></p>`;
// The start screen asks for one thing, and says so above the box.
export const START_BOX = `<label class="ask" for="q">Berlin street and house number</label>` + box("", "e.g. Karl-Marx-Allee 90", `<button class="go" id="go">Paste</button>`) + WORDS + FREE;
const ENOUGH = "That is enough. Add the listing text for rent and checks. Portal links cannot be opened.";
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

/** The sample flat of "Try it as the owner": the one whose card moves the order. */
export const TRIAL_REF = "WS-103";
/** The trial form of the answers site, or null while the directory is not read or does not hold that site. */
export function trialForm() {
  const site = lineOf((line) => line.kind === "answers");
  return site?.agent ? `${new URL(addressOf(site)).origin}/#trial=${TRIAL_REF}` : null;
}
/** The way there. The directory is read at the press (dom.js), so that opening the page asks nobody. */
const TRIAL = `<button class="trial" data-action="trial"><b>Try it as the owner</b><small>Answer for a sample flat as its owner would, then ask Flatwing and see your answer arrive. <span>One minute.</span></small></button>`;

/** The page plays itself (../tour.js). It shares a row with the AI key's line, so that nothing above it moves. */
const TOUR = `<button class="show" data-action="tour">${icon("play")}Show me in 30 seconds</button>`;

// The parts another builder can take: one quiet link, at the start screen's foot and in the technical details (assistant.js).
export const BUILDERS = { url: "https://github.com/urjhams/Flatwing/blob/main/docs/TOOLS.md", words: "For builders: four tools you can reuse" };
const BUILDERS_LINK = `<a class="builders" href="${BUILDERS.url}" target="_blank" rel="noopener noreferrer">${BUILDERS.words}</a>`;

export function startView(state) {
  const tries = state.flats.filter((f) => f.sample).map((f) => `<button data-action="open" data-id="${f.id}" aria-describedby="samples-tip">${f.name}<small>${eur(f.rent)} cold</small><em>Sample</em></button>`).join("");
  // The flats the visitor added or changed are still there after coming back here.
  const back = state.flats.some((f) => !f.sample && f.id !== state.waiting) ? `<button class="lnk" data-action="list">Your flats</button>` : "";
  // kept: the browser still holds looked-up houses, for example after a reload. talked: there are questions to forget.
  const plans = Object.keys(state.plans ?? {}).length;
  // Right after "Start over" its Undo stands where the button was, until there is something new to clear.
  const cleared = state.history.at(-1)?.cleared && !back && !state.talked && !plans;
  const again = cleared ? `<button class="lnk" data-action="undo">Undo</button>`
    : state.history.length || state.kept || state.talked || plans ? `<button class="lnk" data-action="restart">Start over</button>` : "";
  const clears = cleared ? `<p class="clears">Cleared: your flats, wishes and answers in this comparison. Undo brings them back until you reload or close the page.</p>`
    : `${back || state.history.length || plans ? `<p class="clears">It clears your flats, wishes and answers in this comparison; Undo brings them back until you reload or close the page.</p>` : ""}<p class="enough">Start over forgets the houses looked up in this browser; without it they are deleted on your first visit after ${DAYS} days.</p>`;
  // A block of its own, under all that a first visit shows: the headline rests at the same place for both (page.css).
  const yours = back || again ? `<div class="yours">${back} ${again}${again && clears}${deviceView(state)}</div>` : deviceView(state);
  return `<div class="brand">${WINGS(34)}Flatwing</div>
<h1>One of these windows is yours.</h1><p>Show me a flat. I'll fly over and tell you what the listing leaves out.</p>
${START_BOX}
${status(state)}${state.notice && !state.waiting ? "" : `<p class="enough" id="enough">${ENOUGH}</p>`}
<div class="ways">${TOUR}<details id="key-line"><summary>Use your own AI key<span class="vh">, settings</span></summary>
<form id="key-form" autocomplete="off"><label class="vh" for="ai-key">Your AI key</label><input id="ai-key" name="ai-key" type="password" autocomplete="off" placeholder="Paste your key" data-agent-check="key"><label class="vh" for="ai-model">Model name, optional</label><input id="ai-model" type="text" autocomplete="off" spellcheck="false" placeholder="Model name (optional)"><button class="pill" data-agent-check="key-save">Save</button></form>
<p>The key stays in this browser tab. With it, your questions and the facts of your flats go to the company the key is from. With no key, they go to a free AI model on Cloudflare through Flatwing's relay, where nothing is stored except ${KEPT}.</p></details></div>
<div class="tries"><span>Or visit one of ours</span><div class="tryrow"><div id="tries">${tries}</div><div id="samples-tip" role="tooltip" class="tip">${SAMPLES_WORDS}</div></div>${TRIAL}${BUILDERS_LINK}${yours}</div>`;
}
