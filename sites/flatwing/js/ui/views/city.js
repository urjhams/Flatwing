// What the city knows about one flat: the nine tiles and their panels. A figure is { value, source, date }
// (contract "City figure"). A tile shows the figure and one label, as in the prototype; the source and the date
// stand next to the figure in the panel the tile opens.
import { AREAS, BERLIN, BERLIN_MORE, SOURCES } from "../../flats.js";
import { sunOf } from "../../sun.js";
import { inRoom, WINDOW_SOURCE } from "../../walls.js";
import { SAMPLE_STOPS } from "../../../data/baked/sample_stops.js";
import { PLACES } from "../sample_places.js";
import { nightWalls, wallNames } from "../noise.js";
import { VOLUME_NOTE, WINDOW_CHOICES } from "../sound.js";
import { floorOf, picksWall, rawFields, unclearMonth } from "../store.js";
import { ADDED, notUsed, span, sumOf, UNSORTED } from "../../cost.js";
import { costOf } from "../world_bridge.js";
import { askingFigure, askingLine, isDown, notAnswered, sourceOfPanel } from "../asking.js";
import { addressOnly } from "../store.js";
import { esc, eur } from "./html.js";
import { icon } from "./icons.js";
import { rentTile } from "./rent.js";
import { whoSmall, whoTag, whoWords } from "./who.js";

const READ = "read 2026-12-22"; // the figures of the samples (flats.js)
// The safety panel by situation: [name, the police table's group, the sample's key in flats.js].
const ROBBERY = "Straßenraub, Handtaschen-raub";
const BREAK_INS = "Wohnraumeinbruch";
const SITUATIONS = [
  ["On the street", [["Street robbery", ROBBERY, "street_robbery"], ["Assault", "Körper-verletzungen -insgesamt-", "assault"], ["Drug offences", "Rauschgift-delikte", "drugs"]]],
  ["At home", [["Break-ins", BREAK_INS, "break_ins"], ["Arson", "Brandstiftung", "arson"], ["Property damage", "Sach-beschädigung -insgesamt-", "damage"]]],
  ["Your things", [["Bike theft", "Fahrraddiebstahl", "bike_theft"]]],
];
const KINDS = SITUATIONS.flatMap(([, kinds]) => kinds);

/** A sample's places (sample_places.js) as { name, metres }, the nearest first, rounded as the map rounds them. */
const byDistance = (list) => list.map(([name, east, north]) => ({ name, metres: Math.round(Math.hypot(east, north)) })).sort((a, b) => a.metres - b.metres);

/** A sample has its figures in flats.js, in the shape an added flat gets from the city. */
function sample(flat) {
  const from = (key) => {
    const known = SOURCES[key];
    const source = flat.facts[key]?.source ?? known?.source ?? known;
    return { source, date: flat.facts[key]?.date ?? known?.date ?? /\b20\d\d(?:\/\d\d)?\b/.exec(source)?.[0] ?? READ };
  };
  const figure = (key, value) => (value == null ? undefined : { value, ...from(key) });
  const fact = (key) => flat.facts[key]?.value;
  const { night, sun, line, school } = flat.info;
  const shops = PLACES[flat.id]?.shops; // one list for the tile, the panel and the map
  const by = (value) => Object.fromEntries(KINDS.map(([, group, key]) => [group, value(key)]));
  const year = (value, rank) => figure("street_robbery", { years: { 2025: by(value) }, rank });
  const police = flat.info.police;
  const stops = SAMPLE_STOPS.stops[flat.id]?.value;
  return {
    stops: stops && { value: stops, source: SAMPLE_STOPS.source, date: SAMPLE_STOPS.date },
    noise: figure("night", night && { quiet: night[0], loud: night[1] }),
    sun: figure("sun", sun && { yard: sun[0], street: sun[1] }),
    commute: figure("commute_min", fact("commute_min") && { minutes: fact("commute_min"), lines: [line] }),
    shops: figure("supermarket_m", shops && byDistance(shops)),
    kitas: figure("kitas_500m", fact("kitas_500m")),
    school: figure("school_m", fact("school_m") && { name: school, metres: fact("school_m") }),
    crime: fact("street_robbery") == null ? undefined : {
      area: year((key) => fact(key) ?? police?.rates[key], police && { of: AREAS, higher: by((key) => police.higher[key]) }),
      berlin: year((key) => BERLIN[key] ?? BERLIN_MORE[key]),
    },
  };
}

/** The parks around a sample's house, the nearest first. An added address gets them from the city (berlin.js). */
function parksOf(flat) {
  const parks = PLACES[flat.id]?.parks;
  if (!parks) return undefined;
  return { value: byDistance(parks), source: "OpenStreetMap contributors", date: "2026-12-22" }; // sample_places.js
}

// The warm rent the listing or the visitor gives, and the sum of the listing's three parts (cost.js).
const warmOf = (flat) => (!flat.sample && flat.text ? rawFields(flat).warm : undefined);
const addedOf = (flat) => (!flat.sample && flat.text ? sumOf(rawFields(flat), flat.text) : undefined);

/** The line for a warm rent that the page did not use, because the listing's own figures are higher. */
const refusedOf = (flat) => { const said = !flat.sample && flat.text ? notUsed(rawFields(flat)) : ""; return said && line(said); };

/** The monthly cost, with what it is made of: a warm rent from the listing, or the cold rent and two averages. */
function moneyOf(flat) {
  const value = flat.facts.monthly_eur?.value, unclear = unclearMonth(flat);
  if (unclear) return { value: unclear.range, source: ADDED, date: null };
  if (value === undefined) return undefined;
  if (warmOf(flat) !== undefined) return { value, source: "The warm rent of the listing", date: null };
  if (addedOf(flat)) return { value, source: ADDED, date: null };
  const from = flat.sample ? SOURCES.monthly_eur : { source: "The listing's cold rent, plus Berlin's average service charges 2024 and the national average heating cost 2025", date: "2024 and 2025" };
  return { value, source: from.source, date: from.date };
}
export const cityOf = (flat) => ({ ...(flat.sample ? { ...sample(flat), parks: parksOf(flat) } : { ...flat.city, sun: sunOf(flat, floorOf(flat)) }), money: moneyOf(flat) });

function money(flat, value) {
  const added = addedOf(flat), sums = added?.range ?? [added?.total], differs = added && warmOf(flat) !== undefined && !sums.includes(value);
  const said = () => added.parts.map(([title, part]) => line(`${title}: ${eur(part)}.`)).join("");
  if (Array.isArray(value)) return line(`<b>${span(value)} a month</b>`) + said() + line(added.unclear);
  const parts = warmOf(flat) !== undefined ? line("The warm rent the listing gives, so no average is added.") + (flat.rent ? line(`Cold rent: ${eur(flat.rent)}.`) : "")
      + (differs ? line(`${added.unclear ? `${added.unclear} ` : ""}Its cold rent${added.unclear === UNSORTED ? " and the costs it names" : ", service charges and heating"} add up to ${added.range ? span(added.range) : eur(added.total)}.`) : "")
    : added ? said() + (added.inside ? line(`Heating: ${eur(added.inside)}, already in the service charges.`) : "")
      : costOf(flat).map(({ title, value: part }) => line(`${title}: ${eur(part)}${title === "Rent" ? "" : ", an average"}.`)).join("");
  return line(`<b>${eur(value)} a month, all in</b>`) + parts;
}

const latest = (figure) => figure?.value?.years && figure.value.years[Math.max(...Object.keys(figure.value.years))];
const count = (n) => (n == null ? "no figure" : n.toLocaleString("en-US"));
// The noise map's layer names are the developer's words: the panel names the map, and the date stands behind it.
const plainly = ({ source }) => (source?.includes("ua_stratlaerm_2022") ? `the city's noise map 2022, ${source.includes("eubahn") ? "tram tracks" : "traffic"}` : null);
const said = (figure) => (plainly(figure) ? `${plainly(figure)}, ${figure.date ?? figure.reason ?? "date not known"}` : undefined);
// A table's address is no words to read: its publisher's name is the link to it.
const TABLE = /(<\/span> )([^<]*?), (https:\/\/[^\s,"<>&]+\.xlsx)/;
const src = (figure) => whoSmall(figure, said(figure)).replace(TABLE, (_, mark, name, url) => `${mark}<a href="${url}" target="_blank" rel="noopener noreferrer">${name}</a>`);
const line = (text) => `<p>${text}</p>`;
/** A figure that is not there is named, with its source and the reason. Never a guess. */
const missing = (figure, why) => (figure
  ? line(`No figure: ${esc(figure.reason ?? "the source has none")}.`) + line(src({ ...figure, reason: undefined }))
  : line(why ? `No figure: ${why}` : "No figure yet. Nothing here is guessed."));
const shown = (figure, text, why) => (figure?.value == null ? missing(figure, why) : text(figure.value) + line(src(figure)));

/** A figure against Berlin's, in words. */
function versus(mine, all) {
  const k = mine / all;
  if (k >= 1.12) return `${k.toFixed(1)} times Berlin's rate`;
  return k <= 0.88 ? "below Berlin's rate" : "close to Berlin's rate";
}
/** The bar of one figure, with a mark at Berlin's. */
function meter(mine, all) {
  const k = mine / all;
  const top = Math.max(mine, all) * 1.04;
  const at = (n) => `${((n / top) * 100).toFixed(1)}%`;
  return `<b>${k.toFixed(1)} times</b><div class="m ${k > 1.5 ? "high" : k > 1.12 ? "mid" : "low"}"><i style="width:${esc(at(mine))}"></i><u style="left:${esc(at(all))}"></u></div>`;
}
const known = (mine, all) => mine != null && all > 0;

/** In how many of the police areas a rate is higher, in the prototype's words. Nothing without a rank. */
function placeAmong(rank, group) {
  const higher = rank?.higher[group];
  if (higher == null) return "";
  if (higher < 3) return `<small>among the 3 highest of ${rank.of} areas</small>`;
  return `<small>${higher >= rank.of - Math.floor(rank.of / 10) ? "among the lowest tenth in Berlin" : `lower than in ${higher} of ${rank.of} areas`}</small>`;
}

function safety({ area, berlin } = {}) {
  const mine = latest(area);
  if (!mine) return missing(area);
  const all = latest(berlin) ?? {};
  const meaning = [["Street robbery is", ROBBERY], ["Break-ins are", BREAK_INS]].filter(([, group]) => known(mine[group], all[group])).map(([what, group]) => `${what} ${versus(mine[group], all[group])}.`).join(" ");
  const row = ([what, group]) => `<div class="b"><span>${what}: ${count(mine[group])}, Berlin ${count(all[group])}.</span>${known(mine[group], all[group]) ? meter(mine[group], all[group]) : ""}${placeAmong(area.value.rank, group)}</div>`;
  const rows = SITUATIONS.map(([where, kinds]) => `<h4>${where}</h4>${kinds.map(row).join("")}`).join("");
  const years = Object.entries(area.value.years);
  const ten = years.length > 1 ? line(`Street robbery by year: ${years.map(([y, row]) => `${y}: ${count(row[ROBBERY])}, Berlin ${count(berlin?.value?.years?.[y]?.[ROBBERY])}`).join("; ")}.`) : "";
  const name = area.value.name ? ` ${esc(area.value.name)}` : "";
  // Berlin's figures come from the same table as a rule; where they do not, their own source is said.
  const beside = berlin?.value && src(berlin) !== src(area) ? line(`Berlin's figures: ${src(berlin)}`) : "";
  // The source stands above the rows: seven of them are longer than a phone's screen.
  return (meaning ? line(`<b>${meaning}</b>`) : "") + line(src(area)) + beside + `<div class="saf">${rows}</div>` + ten + line(`The dark mark on each bar is Berlin. Cases per 100,000 residents in the police area${name}. Areas with many visitors look worse, because the count is per resident.`);
}

const robberies = (city) => latest(city.crime?.area)?.[ROBBERY];
/** How often a street robbery happens here against all of Berlin. */
const againstBerlin = (city) => `${(robberies(city) / (latest(city.crime.berlin)?.[ROBBERY] ?? BERLIN.street_robbery)).toFixed(1)}×`;
// Only an answer about the bedroom gives the flat one night figure of its own.
const bedroom = (flat) => flat.facts.night_db?.value;
// The rooms a flat is let with: the kitchen counts here as in the reference, a hall, a bath or a storage room does not.
const roomCount = (plan) => plan.rooms.filter((r) => !/hall|flur|diele|bath|bad|toilet|wc|storage|abstell/i.test(r.name ?? "")).length;

/** The side the bedroom is on, from an answer, a plan or the visitor's own choice. */
const ownSide = (flat) => ["street", "yard"].find((side) => side === flat.got?.side?.value);
const yours = (flat) => (flat.got?.side?.source === "visitor" ? "your wall" : "bedroom");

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
  return `<div class="side">${card("yard")}${card("street")}</div>`;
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
  + line(`<small class="src">${VOLUME_NOTE} The sound is generated, the difference in loudness is true.</small>`);

/** Where the walls go by compass word, the visitor says which one is his. */
function wallChoice(flat, names) {
  if (!names.compass || !picksWall(flat)) return "";
  const button = (side) => `<button data-action="wall" data-id="${side}" aria-pressed="${flat.fix?.wall === side}">${names[side]}</button>`;
  return `<p class="lab">Which wall is your bedroom on?</p><div class="sw pick" role="group" aria-label="Which wall is your bedroom on?">${button("yard")}${button("street")}</div>`;
}

/** Reasons to ask or to visit at night (night_hints.js). Never a figure of loudness, and nothing when there are none. */
const hintRows = (hints) => (hints?.length ? `<h4>Worth a look at night</h4><div class="hints">${hints.map(({ text, why, source, date }) => `<p><b>${esc(text[0].toUpperCase() + text.slice(1))}</b>, ${esc(why)}.${src({ source, date })}</p>`).join("")}</div>` : "");

function night(flat, figure, value) {
  const names = wallNames(flat), at = nightWalls(value, names, flat.sample), known = ["yard", "street"].filter((side) => at[side].known);
  // Where the other wall has a figure, the sentence names the wall it is about.
  const about = known.length ? `<b>${names.street}.</b> ` : "";
  const why = at.street.known ? "" : line(about + whyUnknown(value, figure.mapped)) + line("Ask the owner about the bedroom side and the night noise, or visit on a Friday after 22:00.");
  return (value.next ? nextDoor(value.next) : "") + walls(flat, at, names) + why + line(`Traffic only, the average from 22:00 to 6:00.${known.length ? " Calculated by the city." : ""}`) + line(src(figure)) + wallChoice(flat, names)
    + (known.length ? `<div class="room">${known.map((side) => roomLine(names[side], at[side].db)).join("")}${ESTIMATE}</div>${HEAR}` : "") + hintRows(flat.city?.hints) + unreadHints(flat.city);
}

/** What could not be read of them: the page asks again when the panel opens the next time. */
const unreadHints = ({ hints, hintsUnread } = {}) => (hintsUnread ? `<p class="src">${hints?.length ? "Some of the night hints" : "The night hints"} could not be read just now.</p>` : "");

const nextDoor = (metres) => line(`The city calculated no night noise for the walls of the house at this address. These are the walls of the house next door, ${metres} m from the address.`);

/** Hours of sun as one figure, or as a range where the floor is not known or the walls of a side differ (D-021). */
export const hours = (range) => (!range ? "" : range.low === range.high ? `${range.low} h` : `${range.low} to ${range.high} h`);
/** The sun of a side on 21 March. A sample has one figure for it, from flats.js. */
const marchOf = (v, side) => (v.dates ? hours(v.dates.march[side]) : v[side] == null ? "" : `${v[side]} h`);
/** The floor is not known, and a side has the same hours on all of them. */
const sameEverywhere = (v, key, side) => Boolean(v?.dates && v.floor === null && v.dates[key][side] && v.dates[key][side].low === v.dates[key][side].high);
const DAYS = [["march", "21 March"], ["june", "21 June"], ["december", "21 December"]];
const floorName = (n) => (n === 0 ? "the ground floor" : `floor ${n} (${n}. OG)`);

/** "Which floor?", for every added flat whose house is known. The answer can be changed. */
function floorChoice(flat) {
  const { floors } = flat.city?.house?.value?.ground ?? {}, floor = floorOf(flat);
  if (!floors) return "";
  const buttons = Array.from({ length: floors }, (_, n) => `<button data-action="floor" data-id="${n}" aria-pressed="${n === floor}">${n}</button>`).join("");
  return `<p class="lab">Which floor?</p><p class="src">Ground floor (Erdgeschoss) is 0, 1. OG is 1.</p><div class="floors" role="group" aria-label="Which floor?">${buttons}</div>`;
}

function sunPanel(flat, figure) {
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
    + line(src(figure)) + line(about) + line("Trees, balconies and roof shapes are not counted.");
}

/** The number of a row, in the colour of its pin: the pin's head carries the same one (world/shows.js). */
const numberOf = (i, colour) => `<i class="no" style="--pin:${esc(colour)}">${i + 1}</i>`;

/** The shops around the flat, the nearest first. */
function shopRows(shops) {
  const rows = [...shops].sort((a, b) => a.metres - b.metres).slice(0, 4);
  return `<div class="near">${rows.map((s, i) => `<div>${numberOf(i, "#ff8a3d")}<span>${esc(s.name)}</span><b>${s.metres} m</b></div>`).join("")}</div>`;
}

const badge = (line, colour) => `<span class="ln" style="background:${esc(colour)}">${esc(line)}</span>`;
// The colours of the city's own signs, by the kind of the line; a line of the trip keeps the trip's colour.
const KIND_COLOURS = { suburban: "#00713f", subway: "#0a4c9e", tram: "#be1414", bus: "#95276e" };
const legsOf = (flat, city) => (flat.sample ? PLACES[flat.id]?.trip : city.commute?.places)?.legs ?? [];

/** The stops near the house, each with its distance and its lines. */
function stopsList(flat, city) {
  const head = "<h4>Stops nearby</h4>";
  // An added address has its stops beside its trip (commute in berlin.js).
  const stops = flat.sample ? city.stops : city.commute?.places?.stops;
  if (!stops) return head + line(flat.asking && !city.commute ? "The stops near the house are still being looked up." : "The stops near the house could not be read. Try again later.");
  const colours = new Map(legsOf(flat, city).map(([name, colour]) => [name, colour]));
  const row = ({ name, metres, lines }, i) => `<div>${numberOf(i, "#8db4ff")}<span>${esc(name)}<small class="lns">${lines.map(([l, kind]) => badge(l, colours.get(l) ?? KIND_COLOURS[kind] ?? "#0a5fd0")).join(" ")}</small></span><b>${metres} m</b></div>`;
  // The stops and their lines are the timetable's, the metres to them are worked out here.
  return head + shown({ ...stops, ours: true }, (v) => `<div class="near">${v.map(row).join("")}</div>` + line("In a straight line."));
}

/**
 * The way to Alex as a line of stops, which says the minutes and the lines, and one line of sources under it.
 * Only a sample's trip is known stop by stop (sample_places.js); else the lines and the end.
 */
function tripLine(flat, city) {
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
  return `<div class="trip">${stop(`${trip.legs[0][2][0][1]} min walk`, `${trip.walk} m`, "transparent", ' class="walk"')}${stops}</div>` + source("Stops: BVG timetable, Tuesday 12 January 2027, 8:30.");
}

/**
 * The school, then the three nearest Kitas, the nearest first. A sample's names and places are in sample_places.js, an
 * added address has them beside the city's figures (berlin.js). Without names the panel keeps the count.
 */
function kids(flat, city) {
  const places = flat.sample ? PLACES[flat.id] : undefined;
  const { kitas, school } = city;
  const list = flat.sample ? places?.kitas : kitas?.places;
  const count = () => shown(kitas, (v) => line(`<b>${v} Kitas within 500 m</b>`));
  const schoolLine = () => shown(school, (v) => line(`Primary school of the catchment: <b>${esc(v.name)}, ${v.metres} m</b>`));
  if (!list?.length || kitas?.value == null) return count() + schoolLine();
  const near = list.map(([name, east, north, count]) => ({ name, metres: Math.round(Math.hypot(east, north)), under: `Kita, ${esc(count)} places` }))
    .sort((a, b) => a.metres - b.metres).slice(0, 3);
  const own = school?.value == null ? [] : [{ name: places?.school[0] ?? school.value.name, metres: school.value.metres, under: `Primary school of this address. ${whoWords(school)}` }];
  const rows = [...own, ...near]
    .map((r, i) => `<div>${numberOf(i, i < own.length ? "#3d7bff" : "#2fb8a0")}<span>${esc(r.name)}<small>${r.under}</small></span><b>${r.metres} m</b></div>`).join("");
  const total = `${kitas.value} ${kitas.value === 1 ? "Kita" : "Kitas"} within 500 m. Places are all places, not free ones.`;
  return `<div class="near">${rows}</div><small class="src">${total} ${whoWords(kitas)}.</small>` + (own.length ? "" : schoolLine());
}

/** The wall in front, as the panel, the map and the 3D call it. */
const frontWall = (value, flat) => nightWalls(value, wallNames(flat), flat.sample).street;

/** The wall that the night and the sun tile speak of: the bedroom's side where one is known, else the wall at the entrance. */
const wallSide = (flat) => ownSide(flat) ?? "street";
const tileWall = (value, flat) => nightWalls(value, wallNames(flat), flat.sample)[wallSide(flat)];

/** Where that wall has no figure of its own: what is known near the house (night_hints.js), with where it is from. Never a dB. */
function knownNear(city, flat) {
  if (bedroom(flat) !== undefined || !city.noise?.value || tileWall(city.noise.value, flat).known || !city.hints?.length) return null;
  // Each source says what it is the source of: the bars are never read as the city's (D-037).
  const osm = city.hints.filter((h) => /OpenStreetMap/.test(h.source)), road = city.hints.filter((h) => !osm.includes(h));
  const named = (hints) => hints.map((h) => h.text.replace(/^\d+ /, "").replace(/ (?:within \d+ m|on this street|in front)$/, ""));
  const line = (what, { source, date }) => `${what[0].toUpperCase()}${what.slice(1)}: ${source.split(", layer")[0].replace(/, noise map$/, "")}, ${date}.`;
  const from = [...(osm.length ? [line(named(osm).join(", "), osm[0])] : []), line(["night noise not calculated", ...named(road)].join(", "), road[0] ?? city.noise)];
  return { what: city.hints.map((h) => h.text).join(", "), from: from.join(" ") };
}

/** The night on the tile. Without a calculated street no figure stands there alone (D-018). */
function nightTile(value, city, flat) {
  const { street, yard } = nightWalls(value, wallNames(flat), flat.sample);
  if (bedroom(flat) !== undefined) return `${bedroom(flat)} dB`;
  const wall = tileWall(value, flat);
  if (!wall.known) return wall.said;
  if (!street.known) return street.said; // a figure does not stand alone without the street's road (D-018)
  if (value.next) return "No figure"; // the rest of the sentence stands under it: nextSaid()
  return yard.known ? `${yard.db} or ${street.db}` : `${street.db}`;
}

/** The words under "No figure" where the house next door stands in: its figures, each with its side. */
function nextSaid(value, flat) {
  const { street, yard } = nightWalls(value, wallNames(flat), flat.sample);
  return `for this house. Next door: ${yard.known ? `${yard.db} dB at the back, ` : ""}${street.db} dB at the street`;
}

/** Whose sun the tile shows. Where the panel names the walls by compass, so does the tile (D-019). */
function sunSide(flat) {
  const side = wallSide(flat), names = wallNames(flat);
  return names.compass ? names[side] : `${side} side`;
}

// What the figure of a tile is, where the tile's own name is not the words for it: said on the tile, in at most three.
const HEADS = { rooms: "Floor plan", work: "Commute", safety: "Street robbery" };
// The words are drawn by styles/page.css beside the icon, so that a tile stays its icon, its figure and its label.
const head = (id, name) => `data-head="${HEADS[id] ?? name}"`;

// [id, name, the key of its figure, its icon, the figure on the tile, the label under it, the panel]
const TILES = [
  ["night", "Night noise", "noise", "moon", nightTile, (city, flat) => (bedroom(flat) !== undefined ? yours(flat) : !city.noise?.value ? "at night" : !(tileWall(city.noise.value, flat).known && frontWall(city.noise.value, flat).known) ? tileWall(city.noise.value, flat).name : city.noise.value.next ? nextSaid(city.noise.value, flat) : "dB at night"),
    (city, flat) => (city.noise?.value == null ? missing(city.noise) : night(flat, city.noise, city.noise.value))],
  ["sun", "Sun", "sun", "sun", (v, city, flat) => marchOf(v, wallSide(flat)) + (sameEverywhere(v, "march", wallSide(flat)) ? " on every floor" : ""), (city, flat) => (flat.got?.side?.source === "visitor" ? "your wall" : sunSide(flat)),
    (city, flat) => (!city.sun && flat.asking ? line("The sun is being worked out: the houses up to 300 m away are still being read.") : city.sun?.value == null ? missing(city.sun) : sunPanel(flat, city.sun))],
  ["rooms"], // the plan step, not a figure of the city (plan.js)
  ["work", "To Alex", "commute", "train", (v) => `${v.minutes} min`, (city) => (city.commute?.value?.lines?.length ? `${city.commute.value.lines.join(", ")} to Alex` : "to Alex"),
    (city, flat) => (city.commute?.value == null ? missing(city.commute) : tripLine(flat, city)) + stopsList(flat, city)],
  ["food", "Groceries", "shops", "cart", (v) => v[0] && `${v[0].metres} m`, (city) => city.shops?.value?.[0]?.name ?? "next shop",
    (city) => shown(city.shops, (v) => shopRows(v) + line("In a straight line."))],
  ["kids", "Kitas", "kitas", "child", (v) => `${v} ${v === 1 ? "Kita" : "Kitas"}`, () => "within 500 m",
    (city, flat) => kids(flat, city)],
  ["safety", "Safety", "crime", "shield", (v, city) => againstBerlin(city), () => "Berlin's rate",
    (city) => safety(city.crime)],
  ["green", "Park", "parks", "tree", (v) => v[0] && `${v[0].metres} m`, (city) => city.parks?.value?.[0]?.name ?? "to a park",
    (city, flat) => shown(city.parks, (v) => v.map((p) => line(`<b>${esc(p.name)}: ${p.metres} m</b>, straight line.`)).join("")
      + (flat.sample ? "" : line("Public green spaces of 3,000 m² or more, to their nearest edge.")))],
  ["money", "Monthly cost", "money", "coins", (v) => (Array.isArray(v) ? span(v) : eur(v)), (city) => (Array.isArray(city.money?.value) ? "a month" : "a month, all in"),
    (city, flat) => shown(city.money, (v) => money(flat, v), "it needs a warm rent, or the cold rent with its service charges and heating costs, or the cold rent, the size and the kind of heating, from a listing.") + refusedOf(flat)],
];

const next = (action, words, id) => `<button class="big a" data-action="${action}"${id ? ` data-id="${id}"` : ""}>${words}</button>`;

/**
 * The next step of a card that has no figure (judge 2, task B), or "". A flat added by its address needs its listing
 * for the month; a listing without the month's figures has them corrected. A listing without an address has no house,
 * so no card of the city can have a figure until it is added with one.
 */
function step(flat, city, key) {
  if (flat.sample || figureOf(city, key)?.value != null) return "";
  if (key === "money") return addressOnly(flat) ? next("add-listing", "Add the listing text") : next("offer", "Correct the listing's figures", "genuine");
  return flat.address || flat.query || flat.coords || flat.matches ? "" : line("This flat has no address, so the city cannot be asked.") + next("add-flat", "Add it again with its address");
}

// A plan is stood up in 3D where the flat has its house there (why() in world_bridge.js gives null).
function roomsTile(flat, open, plan, no3d) {
  const count = plan && roomCount(plan);
  const [figure, label] = plan ? [`${count} ${count === 1 ? "room" : "rooms"}`, flat.sample || no3d === null ? "walk in" : "in the plan"] : ["Add plan", no3d === null ? "see it in 3D" : "see the rooms"];
  return `<button class="tile" data-action="panel" data-id="rooms" aria-pressed="${esc(open === "rooms")}" ${head("rooms")}>${icon("plan")}<b>${figure}</b><em>${label}</em></button>`;
}

// What the page already knows or never asks for: no "looking it up" for it.
const NOT_ASKED = ["money"];

/** The figure of a tile is on its way. */
export function waitsFor(flat, key) {
  const asked = key === "sun" ? "ring" : key; // the sun is worked out once the houses further out are there
  return key !== "money" && Boolean(flat.looking || (!flat.sample && flat.asking && !flat.city?.[asked] && !NOT_ASKED.includes(key)));
}
const figureOf = (city, key) => (key === "crime" ? city.crime?.area : city[key]);

function tile(flat, city, open, [id, name, key, glyph, text, under]) {
  const figure = figureOf(city, key);
  const missingValue = key === "crime" ? robberies(city) == null : figure?.value == null;
  const found = missingValue ? "" : text(figure.value, city, flat);
  const waits = waitsFor(flat, key);
  const hinted = id === "night" && !waits ? knownNear(city, flat) : null;
  if (hinted) {
    const second = `${found}, ${under(city, flat)}`;
    return `<button class="tile door hinted" data-action="panel" data-id="night" aria-pressed="${esc(open === id)}" aria-label="${esc(`${name}: ${hinted.what}, ${second}. ${hinted.from}`)}" ${head(id, name)}>${icon(glyph)}<b>${esc(hinted.what)}</b><em>${esc(second)}</em><small>${esc(hinted.from)}</small></button>`;
  }
  // The timetable did not answer: that is no missing figure, and the tile itself asks again.
  const silent = !waits && id === "work" && isDown(figure);
  const value = waits ? "looking it up" : silent ? "Try again" : found || "no figure";
  const label = esc(silent ? "timetable did not answer" : under(city, flat));
  const door = label.startsWith("for this house."); // a whole sentence, across the row
  return `<button class="tile${door ? " door" : ""}${waits ? " wait" : value.length > 9 && ["night", "sun", "money"].includes(id) ? " long" : ""}${/ wall$/.test(label) && label !== "your wall" ? " named" : ""}" data-action="${silent ? "commute-again" : "panel"}" data-id="${esc(id)}" aria-pressed="${esc(open === id)}" aria-label="${esc(HEADS[id] ? `${name}, ${HEADS[id].toLowerCase()}` : name)}: ${esc(value)}${door ? "" : ","} ${label}" ${head(id, name)}>${icon(glyph)}<b>${esc(value)}</b><em>${label}</em></button>`;
}

/** What a tile of an open flat says: its figure and its label, the words of tile() as they are read out. */
export function tileWords(flat, id) {
  const html = tile(flat, cityOf(flat), null, TILES.find(([one]) => one === id));
  return { value: /<b>([^<]*)<\/b>/.exec(html)[1], label: /<em>([^<]*)<\/em>/.exec(html)[1] };
}

const CLOSE = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>`;

// A panel's title where the tile's name is too short for it.
const TITLES = { kids: "Kitas and school", work: "To Alexanderplatz, the city centre" };

/** The panel of the open fact, or "". The plan's panel comes from plan.js (withPlan). */
export function cityPanel(flat, open) {
  const panel = TILES.find(([id]) => id === open && id !== "rooms");
  if (!panel) return "";
  const [, name, key, glyph, , , body] = panel, city = cityOf(flat);
  const down = isDown(figureOf(city, key));
  // Who did not answer stands first; who is asked now stands where the figure will be.
  const failed = down ? line(`<b>${esc(notAnswered(sourceOfPanel(open), Object.keys(flat.city ?? {}).filter((other) => other !== key).map((other) => figureOf(flat.city, other))))}</b>`) : "";
  return `<div class="pan"><header>${icon(glyph)}<b>${TITLES[open] ?? name}</b><button class="x" data-action="open" data-id="${esc(flat.id)}" aria-label="Close">${CLOSE}</button></header>${waitsFor(flat, key) ? askingLine(askingFigure(open)) : failed + body(city, flat) + step(flat, city, key)}</div>`;
}

/** The nine tiles, and under them the rent, as wide as the row. */
export function cityView(flat, open, plan, no3d) {
  const city = cityOf(flat);
  return `<div class="tiles">${TILES.map((t) => (t[0] === "rooms" ? roomsTile(flat, open, plan, no3d) : tile(flat, city, open, t))).join("")}${rentTile(flat, open)}</div>`;
}
