// What the panels share: a figure's source line, what is missing, and the side the bedroom is on.
import { esc } from "../html.js";
import { whoSmall } from "../who.js";

// The noise map's layer names are the developer's words: the panel names the map, and the date stands behind it.
const plainly = ({ source }) => (source?.includes("ua_stratlaerm_2022") ? `the city's noise map 2022, ${source.includes("eubahn") ? "tram tracks" : "traffic"}` : null);
const said = (figure) => (plainly(figure) ? `${plainly(figure)}, ${figure.date ?? figure.reason ?? "date not known"}` : undefined);
// A table's address is no words to read: its publisher's name is the link to it.
const TABLE = /(<\/span> )([^<]*?), (https:\/\/[^\s,"<>&]+\.xlsx)/;
export const src = (figure) => whoSmall(figure, said(figure)).replace(TABLE, (_, mark, name, url) => `${mark}<a href="${url}" target="_blank" rel="noopener noreferrer">${name}</a>`);
export const line = (text) => `<p>${text}</p>`;
/** A figure that is not there is named, with its source and the reason. Never a guess. */
export const missing = (figure, why) => (figure
  ? line(`No figure: ${esc(figure.reason ?? "the source has none")}.`) + line(src({ ...figure, reason: undefined }))
  : line(why ? `No figure: ${why}` : "No figure yet. Nothing here is guessed."));
/** What a short panel does not show: kept whole behind one closed row (BH-366). */
export const more = (inner) => (inner ? `<details><summary class="lnk">Details and source</summary><div>${inner}</div></details>` : "");
export const shown = (figure, text, why) => (figure?.value == null ? missing(figure, why) : text(figure.value) + more(line(src(figure))));

/** The side the bedroom is on, from an answer, a plan or the visitor's own choice. */
export const ownSide = (flat) => ["street", "yard"].find((side) => side === flat.got?.side?.value);
export const yours = (flat) => (flat.got?.side?.source === "visitor" ? "your wall" : "bedroom");
export const wallSide = (flat) => ownSide(flat) ?? "street";

/** The number of a row, in the colour of its pin: the pin's head carries the same one (world/shows.js). */
export const numberOf = (i, colour) => `<i class="no" style="--pin:${esc(colour)}">${i + 1}</i>`;
