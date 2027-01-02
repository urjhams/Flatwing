// The sun: its hours on the two sides, and which floor.
import { floorOf } from "../../store.js";
import { wallNames } from "../../noise.js";
import { esc } from "../html.js";
import { line, more, ownSide, src, wallSide, yours } from "./common.js";

/** Hours of sun as one figure, or as a range where the floor is not known or the walls of a side differ (D-021). */
export const hours = (range) => (!range ? "" : range.low === range.high ? `${range.low} h` : `${range.low} to ${range.high} h`);
/** The sun of a side on 21 March. A sample has one figure for it, from flats.js. */
export const marchOf = (v, side) => (v.dates ? hours(v.dates.march[side]) : v[side] == null ? "" : `${v[side]} h`);
/** The floor is not known, and a side has the same hours on all of them. */
export const sameEverywhere = (v, key, side) => Boolean(v?.dates && v.floor === null && v.dates[key][side] && v.dates[key][side].low === v.dates[key][side].high);
const DAYS = [["march", "21 March"], ["june", "21 June"], ["december", "21 December"]];
const floorName = (n) => (n === 0 ? "the ground floor" : `floor ${n} (${n}. OG)`);

/** "Which floor?", for every added flat whose house is known. The answer can be changed. */
function floorChoice(flat) {
  const { floors } = flat.city?.house?.value?.ground ?? {}, floor = floorOf(flat);
  if (!floors) return "";
  const buttons = Array.from({ length: floors }, (_, n) => `<button data-action="floor" data-id="${n}" aria-pressed="${n === floor}">${n}</button>`).join("");
  return `<p class="lab">Which floor?</p><p class="src">Ground floor (Erdgeschoss) is 0, 1. OG is 1.</p><div class="floors" role="group" aria-label="Which floor?">${buttons}</div>`;
}

export function sunPanel(flat, figure) {
  const v = figure.value;
  const names = wallNames(flat), own = ownSide(flat), floor = floorOf(flat);
  const head = ["street", "yard"].map((side) => `<th scope="col"${own === side ? ' class="on"' : ""}>${names[side]}${own === side ? `<small>${yours(flat)}</small>` : ""}</th>`).join("");
  // One figure for all floors is no figure of the flat's own floor: it says so (D-021).
  const every = (key, side) => (sameEverywhere(v, key, side) ? " <small>on every floor</small>" : "");
  const cell = (key, side) => `<td>${(v.dates ? hours(v.dates[key][side]) : marchOf(v, side)) || "no free wall"}${every(key, side)}</td>`;
  const rows = DAYS.filter(([key]) => v.dates || key === "march").map(([key, day]) => `<tr><th scope="row">${day}</th>${cell(key, "street")}${cell(key, "yard")}</tr>`).join("");
  const about = flat.sample ? "For the middle floor. June and December are not worked out for the samples."
    : v.floor !== null ? `For ${floorName(v.floor)}. A range means that the walls of one side differ.`
    : floor !== null ? `The city's register counts no floor ${esc(floor)} in this house, so this is the range from the lowest to the highest floor.`
    : "From the lowest to the highest floor, until you say which one is yours.";
  return `${flat.sample ? "" : floorChoice(flat)}<table class="hours"><thead><tr><td></td>${head}</tr></thead><tbody>${rows}</tbody></table>`
    + line("Hours of direct sun by wall.") + more(line(src(figure)) + line(about) + line("Trees, balconies and roof shapes are not counted."));
}

/** Whose sun the tile shows. Where the panel names the walls by compass, so does the tile (D-019). */
export function sunSide(flat) {
  const side = wallSide(flat), names = wallNames(flat);
  return names.compass ? names[side] : `${side} side`;
}
