// The night: the two walls, the sound, the hints, and what the tile says of them.
import { inRoom, WINDOW_SOURCE } from "../../../walls.js";
import { nightWalls, wallNames } from "../../noise.js";
import { VOLUME_NOTE, WINDOW_CHOICES } from "../../sound.js";
import { picksWall } from "../../store.js";
import { esc } from "../html.js";
import { icon } from "../icons.js";
import { whoTag } from "../who.js";
import { line, more, ownSide, src, wallSide, yours } from "./common.js";

// Only an answer about the bedroom gives the flat one night figure of its own.
export const bedroom = (flat) => flat.facts.night_db?.value;

/** Why a wall has no night figure of its own. The first sentence would be wrong where the street is in the city's map. */
function whyUnknown({ street }, mapped) {
  if (!street) return "The city has no point on the wall towards the entrance, so this house is not judged.";
  if (street.calculated !== false) return "The road data could not be read just now, so this side is not judged.";
  return `${mapped ? "No calculated road runs in front of this wall." : "The city did not calculate this street."} The figure is only traffic from further away.`;
}

/** The two walls of the house as cards. One with a figure of its own has a sound button over the whole card, wired in dom.js. */
function walls(flat, night, names) {
  const card = (side) => {
    const own = ownSide(flat) === side, { known, db, name, said: state } = night[side];
    const hint = [names.compass && side === "street" && "towards the entrance", own && yours(flat)].filter(Boolean).join(", ");
    const said = names.compass ? `the ${name.toLowerCase()}` : `the ${side} side`;
    const figure = known ? `<b>${esc(db)}<small> dB</small></b> <em>outside the wall</em><button data-action="listen" data-id="${side}" data-db="${esc(db)}" aria-pressed="false" aria-label="Listen to ${esc(said)}, ${esc(db)} dB">${icon("play")}</button>`
      : `<b class="none">${state}</b> <em>${db === null ? "no figure for this wall" : `${esc(db)} dB from further away`}</em>`;
    return `<div class="wall${own ? " on" : ""}${known ? "" : " far"}"><span>${name}</span>${hint && `<small class="at">${hint}</small>`}${figure}</div>`;
  };
  const row = (...sides) => `<div class="side">${sides.map(card).join("")}</div>`;
  return { row };
}

/** The night in the room, for a wall with a figure (D-020). */
export function roomLine(name, db) {
  const { closed, tilted, open } = inRoom(db), about = (said) => (said.startsWith("under") ? said : `about ${said}`);
  // "about" stands once, at the first figure that is one.
  const [a, b, c] = closed.startsWith("under") ? [closed, about(tilted), tilted.startsWith("under") ? about(open) : open] : [about(closed), tilted, open];
  return line(`<b>${name}.</b> In the room ${a} with the window closed, ${b} tilted, ${c} open.`);
}
const [STUDY, STUDY_AT] = WINDOW_SOURCE.source.split(", ");
const ESTIMATE = line(`${whoTag("page")} our own calculation from the city of Berlin's night figure. An estimate: old windows let in more.`) + line(`<small class="src">${whoTag("public")} what a window keeps out, <a href="${STUDY_AT}" target="_blank" rel="noopener">${STUDY}</a></small>`);
const HEAR = `<p class="lab">Listen from</p><div class="sw through" role="group" aria-label="Where you listen from">${WINDOW_CHOICES.map(([id, name]) => `<button data-action="through" data-id="${id}" aria-pressed="${id === "outside"}">${name}</button>`).join("")}</div>`
;
const VOLUME = line(`<small class="src">${VOLUME_NOTE} The sound is generated, the difference in loudness is true.</small>`);

/** Where the walls go by compass word, the visitor says which one is his. */
function wallChoice(flat, names) {
  if (!names.compass || !picksWall(flat)) return "";
  const button = (side) => `<button data-action="wall" data-id="${side}" aria-pressed="${flat.fix?.wall === side}">${names[side]}</button>`;
  return `<p class="lab">Which wall is your bedroom on?</p><div class="sw pick" role="group" aria-label="Which wall is your bedroom on?">${button("yard")}${button("street")}</div>`;
}

/** Reasons to ask or to visit at night (night_hints.js). Never a figure of loudness, and nothing when there are none. */
const hintRows = (hints) => (hints?.length ? `<h4>Worth a look at night</h4><div class="hints">${hints.map(({ text, why, source, date }) => `<p><b>${esc(text[0].toUpperCase() + text.slice(1))}</b>, ${esc(why)}.${src({ source, date })}</p>`).join("")}</div>` : "");

/** The picture: one scale of loudness with the two walls on it. */
function scale(at, names) {
  const mark = (side) => (at[side].known ? `<span style="left:${Math.min(100, Math.max(0, ((at[side].db - 25) / 50) * 100))}%">${names[side].replace(/ (?:wall|side)$/i, "")} <b>${esc(at[side].db)}</b></span>` : "");
  return `<div class="dbscale">${mark("yard")}${mark("street")}</div>`;
}

/** The figure in the room for the window the visitor picked (styles/parts.css shows one of them). */
function heard(at, side) {
  const { db } = at[side], room = inRoom(db);
  const said = [["outside", `${db} dB outside`], ["tilted", `${room.tilted} inside`], ["closed", `${room.closed} inside`]];
  return `<p class="inroom">${said.map(([id, words]) => `<span data-room="${id}">${esc(words)}</span>`).join("")}</p>`;
}

export function night(city, flat, figure, value) {
  // Without a figure for the bedroom's wall: what is known near the house, each with what it is the source of (D-037).
  const near = knownNear(city, flat);
  const names = wallNames(flat), at = nightWalls(value, names, flat.sample), known = ["yard", "street"].filter((side) => at[side].known);
  // Where the other wall has a figure, the sentence names the wall it is about.
  const about = known.length ? `<b>${names.street}.</b> ` : "";
  const why = at.street.known ? "" : line(about + whyUnknown(value, figure.mapped));
  const ask = at.street.known ? "" : line("Ask the owner about the bedroom side and the night noise, or visit on a Friday after 22:00.");
  const side = known.includes(ownSide(flat)) ? ownSide(flat) : known[0];
  const { row } = walls(flat, at, names);
  // The yard's card always comes before the street's (scripts/check_night.mjs reads them in that order), folded or not.
  const cards = side === "street" ? more(row("yard")) + row("street") : row("yard");
  // One card with its figure and its button is in sight, the other wall is in the fold.
  const short = (value.next ? nextDoor(value.next) : "") + (side ? scale(at, names) + cards + HEAR + heard(at, side) : row("yard", "street") + why) + line("Traffic only, 22:00 to 6:00.");
  return short + more(line(src(figure)) + (side === "yard" ? row("street") : "") + (side ? why : "") + ask + line(`Traffic only, the average from 22:00 to 6:00.${known.length ? " Calculated by the city." : ""}`) + wallChoice(flat, names)
    + (known.length ? `<div class="room">${known.map((s) => roomLine(names[s], at[s].db)).join("")}${ESTIMATE}</div>${VOLUME}` : "") + hintRows(flat.city?.hints) + (near ? line(`<small class="src">${esc(near.from)}</small>`) : "") + unreadHints(flat.city));
}

/** What could not be read of them: the page asks again when the panel opens the next time. */
const unreadHints = ({ hints, hintsUnread } = {}) => (hintsUnread ? `<p class="src">${hints?.length ? "Some of the night hints" : "The night hints"} could not be read just now.</p>` : "");

const nextDoor = (metres) => line(`The city calculated no night noise for the walls of the house at this address. These are the walls of the house next door, ${metres} m from the address.`);

/** The wall in front, as the panel, the map and the 3D call it. */
export const frontWall = (value, flat) => nightWalls(value, wallNames(flat), flat.sample).street;

export const tileWall = (value, flat) => nightWalls(value, wallNames(flat), flat.sample)[wallSide(flat)];

/** Where that wall has no figure of its own: what is known near the house (night_hints.js), with where it is from. Never a dB. */
export function knownNear(city, flat) {
  if (bedroom(flat) !== undefined || !city.noise?.value || tileWall(city.noise.value, flat).known || !city.hints?.length) return null;
  // Each source says what it is the source of: the bars are never read as the city's (D-037).
  const osm = city.hints.filter((h) => /OpenStreetMap/.test(h.source)), road = city.hints.filter((h) => !osm.includes(h));
  const named = (hints) => hints.map((h) => h.text.replace(/^\d+ /, "").replace(/ (?:within \d+ m|on this street|in front)$/, ""));
  const line = (what, { source, date }) => `${what[0].toUpperCase()}${what.slice(1)}: ${source.split(", layer")[0].replace(/, noise map$/, "")}, ${date}.`;
  const from = [...(osm.length ? [line(named(osm).join(", "), osm[0])] : []), line(["night noise not calculated", ...named(road)].join(", "), road[0] ?? city.noise)];
  return { what: city.hints.map((h) => h.text).join(", "), from: from.join(" ") };
}

/** The night on the tile. Without a calculated street no figure stands there alone (D-018). */
export function nightTile(value, city, flat) {
  const { street, yard } = nightWalls(value, wallNames(flat), flat.sample);
  if (bedroom(flat) !== undefined) return `${bedroom(flat)} dB`;
  const wall = tileWall(value, flat);
  if (!wall.known) return wall.said;
  if (!street.known) return street.said; // a figure does not stand alone without the street's road (D-018)
  if (value.next) return "No figure"; // the rest of the sentence stands under it: nextSaid()
  return yard.known ? `${yard.db} or ${street.db}` : `${street.db}`;
}

/** The words under "No figure" where the house next door stands in: its figures, each with its side. */
export function nextSaid(value, flat) {
  const { street, yard } = nightWalls(value, wallNames(flat), flat.sample);
  return `for this house. Next door: ${yard.known ? `${yard.db} dB at the back, ` : ""}${street.db} dB at the street`;
}
