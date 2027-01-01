// F6: the asked rent as a bar between the two marks (BH-288): (rentMarks' result, { words, plain }) -> HTML.
// Where it stands is said in words and never as praise, so there is no green sign to leave out when `plain`.
import { day, esc, eur } from "./html.js";

const OFFICIAL = "official range";

export function rentMarksView({ bar, marks }, { words } = {}) {
  const row = (mark) => {
    if (!mark.known) return `<li><b>${esc(mark.name)}</b>: not known. ${esc(mark.why)}</li>`;
    const official = mark.name === OFFICIAL;
    const where = official && words ? words : `${mark.position} ${official ? "the " : ""}${mark.name}`;
    const span = mark.from === mark.to ? eur(mark.from) : `${eur(mark.from)} to ${eur(mark.to)}`;
    return `<li data-mark="${esc(mark.name)}"><b>${span}</b> ${esc(where)}<span class="src">${esc(mark.source)}, ${day(mark.date)}</span></li>`;
  };
  return `<div class="marks">${bar ? `<p data-bar><b>${eur(bar.eur_month)}</b> a month asked</p>` : ""}<ul>${marks.map(row).join("")}</ul></div>`;
}
