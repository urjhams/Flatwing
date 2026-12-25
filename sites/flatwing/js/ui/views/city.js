// What the city knows about one flat: the nine tiles and their panels. A figure is { value, source, date }
// (contract "City figure"). A tile shows the figure and one label, as in the prototype; the source and the date
// stand next to the figure in the panel the tile opens.
import { AREAS, BERLIN, BERLIN_MORE, SOURCES } from "../../flats.js";
import { sunOf } from "../../sun.js";
import { SAMPLE_STOPS } from "../../../data/baked/sample_stops.js";
import { PLACES } from "../sample_places.js";
import { fieldsOf } from "../store.js";
import { costOf } from "../world_bridge.js";
import { esc, eur } from "./html.js";
import { icon } from "./icons.js";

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

const warmOf = (flat) => (!flat.sample && flat.text ? fieldsOf(flat).warm : undefined);

/** The monthly cost, with what it is made of: a warm rent from the listing, or the cold rent and two averages. */
function moneyOf(flat) {
  const value = flat.facts.monthly_eur?.value;
  if (value === undefined) return undefined;
  if (warmOf(flat) !== undefined) return { value, source: "The warm rent of the listing", date: null };
  const from = flat.sample ? SOURCES.monthly_eur : { source: "The listing's cold rent, plus Berlin's average service charges 2024 and the national average heating cost 2025", date: "2024 and 2025" };
  return { value, source: from.source, date: from.date };
}
const cityOf = (flat) => ({ ...(flat.sample ? { ...sample(flat), parks: parksOf(flat) } : { ...flat.city, sun: sunOf(flat) }), money: moneyOf(flat) });

function money(flat, value) {
  const parts = warmOf(flat) === undefined ? costOf(flat).map(({ title, value: part }) => line(`${title}: ${eur(part)}${title === "Rent" ? "" : ", an average"}.`)).join("")
    : line("The warm rent the listing gives, so no average is added.") + (flat.rent ? line(`Cold rent: ${eur(flat.rent)}.`) : "");
  return line(`<b>${eur(value)} a month, all in</b>`) + parts;
}

const latest = (figure) => figure?.value?.years && figure.value.years[Math.max(...Object.keys(figure.value.years))];
const count = (n) => (n == null ? "no figure" : n.toLocaleString("en-US"));
const src = (figure) => `<small class="src">${esc(figure.source)}, ${esc(figure.date ?? figure.reason ?? "date not known")}</small>`;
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

/** The two walls of the house as cards, each with its sound button. The bedroom is named only when an answer gave its side. */
function walls(flat, { quiet, loud }) {
  // The button lies over its whole card, as in the prototype. Its action is wired in dom.js.
  const card = (id, name, db) => `<div class="wall${bedroom(flat) === db ? " on" : ""}"><span>${name} wall</span><b>${esc(db)}<small> dB</small></b><em>${bedroom(flat) === db ? "bedroom" : "at night"}</em><button data-action="listen" data-id="${esc(id)}" data-db="${esc(db)}" aria-pressed="false" aria-label="Listen to the ${esc(name.toLowerCase())} side, ${esc(db)} dB">${icon("play")}</button></div>`;
  return `<div class="side">${card("yard", flat.sample ? "Yard" : "Quiet", quiet)}${card("street", flat.sample ? "Street" : "Loud", loud)}</div>`;
}
const nextDoor = (metres) => line(`The city calculated no night noise for the walls of the house at this address. These are the walls of the house next door, ${metres} m from the address.`);
const hoursOf = (h) => (h == null ? "no figure, the house has no free wall on that side" : `${h} h`);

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
  return head + shown(stops, (v) => `<div class="near">${v.map(row).join("")}</div>` + line("In a straight line."));
}

/**
 * The way to Alex as a line of stops, which says the minutes and the lines, and one line of sources under it.
 * Only a sample's trip is known stop by stop (sample_places.js); else the lines and the end.
 */
function tripLine(flat, city) {
  const figure = city.commute;
  const { minutes, lines = [] } = figure.value;
  const source = (when) => `<small class="src">${when} ${esc(figure.source)}, ${esc(figure.date ?? figure.reason ?? "date not known")}</small>`;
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
  const own = school?.value == null ? [] : [{ name: places?.school[0] ?? school.value.name, metres: school.value.metres, under: `Primary school of this address. ${esc(school.source)}${school.source.includes(school.date) ? "" : `, ${esc(school.date ?? "date not known")}`}` }];
  const rows = [...own, ...near]
    .map((r, i) => `<div>${numberOf(i, i < own.length ? "#3d7bff" : "#2fb8a0")}<span>${esc(r.name)}<small>${r.under}</small></span><b>${r.metres} m</b></div>`).join("");
  const total = `${kitas.value} ${kitas.value === 1 ? "Kita" : "Kitas"} within 500 m. Places are all places, not free ones.`;
  return `<div class="near">${rows}</div><small class="src">${total} ${esc(kitas.source)}, ${esc(kitas.date ?? kitas.reason ?? "date not known")}.</small>` + (own.length ? "" : schoolLine());
}

// [id, name, the key of its figure, its icon, the figure on the tile, the label under it, the panel]
const TILES = [
  ["night", "Night noise", "noise", "moon", (v, city, flat) => (bedroom(flat) === undefined ? `${v.quiet} or ${v.loud}` : `${bedroom(flat)} dB`), (city, flat) => (bedroom(flat) !== undefined ? "bedroom" : !city.noise?.value ? "at night" : city.noise.value.next ? "dB next door" : "dB at night"),
    (city, flat) => shown(city.noise, (v) => (v.next ? nextDoor(v.next) : "") + walls(flat, v) + line("Calculated by the city for each wall, at night, outside. The sound is generated, the difference in loudness is true."))],
  ["sun", "Sun", "sun", "sun", (v) => v.street != null && `${v.street} h`, () => "street side",
    (city, flat) => (!city.sun && flat.asking ? line("The sun is being worked out: the houses up to 300 m away are still being read.") : shown(city.sun, (v) => line(`<b>Street side: ${hoursOf(v.street)}</b>`) + line(`<b>Yard side: ${hoursOf(v.yard)}</b>`)
      + (flat.sample ? "" : line("For the middle floor, at the wall nearest the address. Trees, balconies and roof shapes are not counted."))))],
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
  ["money", "Monthly cost", "money", "coins", (v) => eur(v), () => "a month, all in",
    (city, flat) => shown(city.money, (v) => money(flat, v), "it needs a warm rent, or the cold rent, the size and the heating, from a listing.")],
];

// A plan is stood up in 3D where the flat has its house there (why() in world_bridge.js gives null).
function roomsTile(flat, open, plan, no3d) {
  const count = plan && roomCount(plan);
  const [figure, label] = plan ? [`${count} ${count === 1 ? "room" : "rooms"}`, flat.sample || no3d === null ? "walk in" : "in the plan"] : ["Add plan", no3d === null ? "see it in 3D" : "see the rooms"];
  return `<button class="tile" data-action="panel" data-id="rooms" aria-pressed="${esc(open === "rooms")}">${icon("plan")}<b>${figure}</b><em>${label}</em></button>`;
}

// What the page already knows or never asks for: no "looking it up" for it.
const NOT_ASKED = ["money"];

function tile(flat, city, open, [id, name, key, glyph, text, under]) {
  const figure = key === "crime" ? city.crime?.area : city[key];
  const missingValue = key === "crime" ? robberies(city) == null : figure?.value == null;
  const found = missingValue ? "" : text(figure.value, city, flat);
  const asked = key === "sun" ? "ring" : key; // the sun is worked out once the houses further out are there
  const waits = key !== "money" && (flat.looking || (!flat.sample && flat.asking && !flat.city?.[asked] && !NOT_ASKED.includes(key)));
  const value = waits ? "looking it up" : found || "no figure";
  const label = esc(under(city, flat));
  return `<button class="tile${waits ? " wait" : ""}" data-action="panel" data-id="${esc(id)}" aria-pressed="${esc(open === id)}" aria-label="${esc(name)}: ${esc(value)}, ${label}">${icon(glyph)}<b>${esc(value)}</b><em>${label}</em></button>`;
}

const CLOSE = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>`;

// A panel's title where the tile's name is too short for it.
const TITLES = { kids: "Kitas and school", work: "To Alexanderplatz, the city centre" };

/** The panel of the open fact, or "". The plan's panel comes from plan.js (withPlan). */
export function cityPanel(flat, open) {
  const panel = TILES.find(([id]) => id === open && id !== "rooms");
  if (!panel) return "";
  const [, name, , glyph, , , body] = panel;
  return `<div class="pan"><header>${icon(glyph)}<b>${TITLES[open] ?? name}</b><button class="x" data-action="open" data-id="${esc(flat.id)}" aria-label="Close">${CLOSE}</button></header>${body(cityOf(flat), flat)}</div>`;
}

/** The nine tiles. */
export function cityView(flat, open, plan, no3d) {
  const city = cityOf(flat);
  return `<div class="tiles">${TILES.map((t) => (t[0] === "rooms" ? roomsTile(flat, open, plan, no3d) : tile(flat, city, open, t))).join("")}</div>`;
}
