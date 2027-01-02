// The way to the city centre: the trip as a line of stops, and the stops near the house.
import { PLACES } from "../../sample_places.js";
import { esc } from "../html.js";
import { whoWords } from "../who.js";
import { line, missing, numberOf, src } from "./common.js";

export const badge = (line, colour) => `<span class="ln" style="background:${esc(colour)}">${esc(line)}</span>`;
// The colours of the city's own signs, by the kind of the line; a line of the trip keeps the trip's colour.
const KIND_COLOURS = { suburban: "#00713f", subway: "#0a4c9e", tram: "#be1414", bus: "#95276e" };
export const legsOf = (flat, city) => (flat.sample ? PLACES[flat.id]?.trip : city.commute?.places)?.legs ?? [];

/** The stops near the house, each with its distance and its lines. */
export function stopsList(flat, city) {
  const head = "<h4>Stops nearby</h4>";
  // An added address has its stops beside its trip (commute in berlin.js).
  const stops = flat.sample ? city.stops : city.commute?.places?.stops;
  if (!stops) return head + line(flat.asking && !city.commute ? "The stops near the house are still being looked up." : "The stops near the house could not be read. Try again later.");
  const colours = new Map(legsOf(flat, city).map(([name, colour]) => [name, colour]));
  const row = ({ name, metres, lines }, i) => `<div>${numberOf(i, "#8db4ff")}<span>${esc(name)}<small class="lns">${lines.map(([l, kind]) => badge(l, colours.get(l) ?? KIND_COLOURS[kind] ?? "#0a5fd0")).join(" ")}</small></span><b>${metres} m</b></div>`;
  // The stops and their lines are the timetable's, the metres to them are worked out here.
  const ours = { ...stops, ours: true };
  return head + (stops.value == null ? missing(ours) : `<div class="near">${stops.value.map(row).join("")}</div>` + line("In a straight line.") + line(src(ours)));
}

/** One line for each leg: the line, where it is boarded and where it is left. The stations between are in the fold. */
export function legRows(flat, city) {
  const { minutes, lines = [] } = city.commute.value;
  const trip = flat.sample ? PLACES[flat.id]?.trip : undefined;
  const colours = new Map(legsOf(flat, city).map(([name, colour]) => [name, colour]));
  const rows = trip?.min === minutes
    ? [`Walk ${trip.walk} m`, ...trip.legs.map(([name, colour, halts]) => `${badge(name, colour)} ${esc(halts[0][0])} to ${esc(halts.at(-1)[0])}`)]
    : [...lines.map((l) => badge(l, colours.get(l) ?? "#0a5fd0")), "to Alexanderplatz"];
  return rows.map(line).join("");
}

/**
 * The way to Alex as a line of stops, which says the minutes and the lines, and one line of sources under it.
 * Only a sample's trip is known stop by stop (sample_places.js); else the lines and the end.
 */
export function tripLine(flat, city) {
  const figure = city.commute;
  const { minutes, lines = [] } = figure.value;
  const source = (when) => `<small class="src">${when} ${whoWords(figure)}</small>`;
  const stop = (name, under, color, kind = "") => `<div${kind} style="--c:${esc(color)}"><b>${name}</b>${under}</div>`;
  const goal = (after) => `<small>city centre</small>${after} min`;
  const colours = new Map(legsOf(flat, city).map(([name, colour]) => [name, colour]));
  const trip = flat.sample ? PLACES[flat.id]?.trip : undefined;
  if (trip?.min !== minutes) {
    const ride = lines.map((l) => stop(badge(l, colours.get(l) ?? "#0a5fd0"), "", colours.get(l) ?? "#0a5fd0")).join("");
    return `<div class="trip">${stop("Home", "", "transparent", ' class="walk"')}${ride}${stop("Alexanderplatz", goal(minutes), colours.get(lines.at(-1)) ?? "#0a5fd0")}</div>` + source("Tuesday, 8:30.");
  }
  // Where the line changes, the stop is shown once: with the line that leaves it.
  const stops = trip.legs.map(([name, color, halts], i) => halts.slice(0, i < trip.legs.length - 1 ? -1 : undefined)
    .map(([at, after], j) => stop(`${j === 0 ? `${badge(name, color)} ` : ""}${esc(at)}`, at === "Alexanderplatz" ? goal(after) : `${after} min`, color)).join("")).join("");
  return `<div class="trip">${stop(`${trip.legs[0][2][0][1]} min walk`, `${trip.walk} m`, "transparent", ' class="walk"')}${stops}</div>` + source("Stops: BVG timetable, Tuesday 12 Jan 2027, 8:30.");
}
