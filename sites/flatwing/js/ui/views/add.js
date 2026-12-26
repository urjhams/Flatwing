// The form that adds a flat (D-016): (state) -> HTML. It stands in the sheet where the flat's content stands.
// The behaviour is in ../../../flows/add_flat.test.mjs.
import { esc } from "./html.js";
import { icon } from "./icons.js";
import { meantButtons, twinAsk } from "./start.js";
import { askingLine, LOOKING_UP } from "../asking.js";

/** What happens with what was sent, right under its field: the wait, the choice between houses or close names, or why no flat. */
function status({ flats, waiting, notice, retry, take, meant, twin }) {
  if (twin) return twinAsk();
  if (waiting) {
    const matches = flats.find((f) => f.id === waiting)?.matches;
    if (!matches) return askingLine(LOOKING_UP);
    // What was read differently from what was typed, such as another postcode, stands above the choice.
    return `<p class="wait" role="status">${notice ? `${esc(notice)} ` : ""}Which one do you mean?</p>${matches.map((m) => `<button type="button" class="big q" data-action="choose" data-id="${esc(m.id)}">${esc(m.label)}</button>`).join("")}`;
  }
  if (!notice) return "";
  const label = take ? `Take ${esc(take)}` : retry === true ? "Try again" : `Try ${esc(retry)} without the postcode`;
  return `<p class="wait" role="status">${esc(notice)}${retry ? ` <button type="button" class="lnk" data-action="retry">${label}</button>` : ""}</p>${meant ? `<div class="meant">${meantButtons(meant)}</div>` : ""}`;
}

// The page's one question box stays #q: these fields have other ids, and no agent mark.
export const addView = (state) => `<div class="add"><header><h2>Add a flat to compare</h2><button class="x" data-action="add-close" aria-label="Close">${icon("no")}</button></header>
<form id="add-bar" autocomplete="off"><label for="add-street">Berlin street and house number</label>
<div class="line"><input id="add-street" type="text" data-suggest="street" enterkeyhint="go" autocorrect="off" spellcheck="false"><button class="go">Go</button></div></form>
${state.adding === "street" ? status(state) : ""}<p class="src">The address is enough for the house and the city figures.</p>
<form id="add-more" autocomplete="off"><label for="add-text">Or the listing text</label>
<textarea id="add-text" rows="4" placeholder="Paste the text of the listing. It adds rent, size and the checks."></textarea>
<button class="big q">Add</button></form>
${state.adding === "text" ? status(state) : ""}<p class="src">Portal links cannot be opened. Copy the page and paste it here.</p></div>`;
