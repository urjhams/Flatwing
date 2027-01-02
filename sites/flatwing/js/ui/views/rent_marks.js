// F6: the asked rent as a bar between the two marks (BH-288): (rentMarks' result, { words, plain }) -> HTML.
// Where it stands is said in words and never as praise, so there is no green sign to leave out when `plain`.
import { day, esc, eur } from "./html.js";

const OFFICIAL = "official range";
const span = (mark) => (mark.from === mark.to ? eur(mark.from) : `${eur(mark.from)} to ${eur(mark.to)}`);

/** `near`: the way to ask GUTHMANN (rent.js), which stands at its line while there is no figure. */
export function rentMarksView({ bar, marks }, { words, near } = {}) {
  const known = marks.filter((mark) => mark.known), asked = bar?.eur_month;
  // Where the asked rent stands is said at the asked rent, and a mark's figures stand alone: never "415 to 839 € above".
  const where = (mark) => (mark.name !== OFFICIAL ? `${mark.position} ${mark.name}` : words || (mark.position === "depends" ? "depends on the year built" : `${mark.position} the official range`));
  const row = (mark) => (mark.known
    ? `<li data-mark="${esc(mark.name)}"><b>${esc(mark.name.charAt(0).toUpperCase() + mark.name.slice(1))}: ${span(mark)}</b><span class="src">${esc(mark.source)}, ${day(mark.date)}</span></li>`
    : `<li><b>${esc(mark.name)}</b>: not known. ${mark.name === OFFICIAL || !near?.html ? esc(mark.why) : `${near.asked ? "" : esc(mark.why)}${near.html}`}</li>`);
  // The drawn bar: the official range as a band, the other mark as a ring, the asked rent as the dark line.
  const all = [asked, ...known.flatMap((mark) => [mark.from, mark.to])], from = Math.min(...all), wide = (Math.max(...all) - from) * 1.12 || 1;
  const at = (euros) => `${(((euros - from) / wide + 0.05) * 100).toFixed(1)}%`, part = (mark) => `style="left:${at(mark.from)};width:${(((mark.to - mark.from) / wide) * 100).toFixed(1)}%"`;
  const drawn = asked != null && known.length ? `<div class="rentbar" aria-hidden="true">${known.map((mark) => (mark.name === OFFICIAL ? `<i ${part(mark)}></i>` : `<em ${part(mark)}></em>`)).join("")}<u style="left:${at(asked)}"></u></div>` : "";
  const line = asked == null ? "" : `<p data-bar><b>${eur(asked)}</b> ${known.length ? `asked, ${esc(known.map(where).join(", "))}` : "a month asked"}</p>`;
  return `<div class="marks">${line}${drawn}<ul>${marks.map(row).join("")}</ul></div>`;
}
