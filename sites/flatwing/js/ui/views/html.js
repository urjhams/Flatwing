// What the views share. Text from a listing is data, so it is escaped before it goes into HTML.
export const esc = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/**
 * The one date style of the page (BH-375): short with the year, "31 Dec 2026". Every date that is shown goes through here.
 * The months are written out: browsers do not agree on them ("Sep" or "Sept").
 */
export function day(date) {
  const at = new Date(date ?? NaN);
  return Number.isNaN(at.getTime()) ? "date not known" : `${at.getUTCDate()} ${MONTHS[at.getUTCMonth()]} ${at.getUTCFullYear()}`;
}
const ADDRESS = /(?:,| read through) (https?:\/\/[^\s,]+)/;
/** A source as HTML. A web address in it is no words to read: the name before it is the link to it. */
export function linked(source) {
  const found = ADDRESS.exec(source);
  if (!found) return esc(source);
  return `<a href="${esc(found[1])}" target="_blank" rel="noopener noreferrer">${esc(source.slice(0, found.index))}</a>${esc(source.slice(found.index + found[0].length))}`;
}
/** Under an answer of another site of which js/peer.js left something out. */
/** A number field with the unit its label names: the sheet draws it in the field, after the number (parts.css). */
export const unitIn = (label, input) => { const unit = /€|m²/.exec(label)?.[0]; return unit ? `<span class="unit" data-unit="${unit}">${input}</span>` : input; };
export const PART_LEFT_OUT = "Part of this answer was too long and is left out.";
export const eur = (n) => `${Math.round(n).toLocaleString("en-US")} €`;
export const WINGS = (size) => `<svg width="${size}" height="${size}" viewBox="0 0 40 40" aria-hidden="true"><path class="wl" d="M3 13c9-1 14 3 17 10-5 3-14 1-17-10z" fill="#ffb52e"/><path class="wr" d="M37 13c-9-1-14 3-17 10 5 3 14 1 17-10z" fill="#ffb52e"/><path d="M20 23c-2 4-2 7 0 10 2-3 2-6 0-10z" fill="#f59a12"/></svg>`;

// What the samples are: the note at the end of a screen (signs.js), and the tooltip of the start screen's "Sample" labels.
export const SAMPLES_WORDS = "The sample listings, their rents, their sizes and their rooms are invented, and so is the side each room faces: all of it is sample data. The city figures shown for them are real, from open data about real houses.";
// Here, not in start.js: answers.js needs it while it loads, and start.js is on its own way to answers.js.
export const KEY_FOLD = `<details id="free-key-line"><summary>Use your own AI key</summary><form id="free-key-form" autocomplete="off"><label class="vh" for="free-key">Your AI key</label><input id="free-key" type="password" autocomplete="off" placeholder="Paste your key" data-agent-check="key"><label class="vh" for="free-model">Model name, optional</label><input id="free-model" type="text" autocomplete="off" spellcheck="false" placeholder="Model name (optional)"><button class="pill" data-agent-check="key-save">Save</button></form>
<p>With your key, your questions and the facts of your flats go to the company the key is from.</p></details>`;
