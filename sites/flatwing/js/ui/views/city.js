// What the city knows about one flat: the figure of each question and its panel. A figure is { value, source, date }
// (contract "City figure"). The source and the date stand next to the figure in the panel.
import { AREAS, BERLIN, BERLIN_ALL, BERLIN_MORE, SOURCES } from "../../flats.js";
import { sunOf } from "../../sun.js";
import { SAMPLE_STOPS } from "../../../data/baked/sample_stops.js";
import { PLACES } from "../sample_places.js";
import { floorOf } from "../store.js";
import { span } from "../../cost.js";
import { askingFigure, askingLine, isDown, notAnswered, sourceOfPanel } from "../asking.js";
import { addressOnly, doorNumber, hardSign } from "../store.js";
import { rentVerdict } from "../../rent_agent.js";
import { planForCheck } from "../../listing/check/plan_rooms.js";
import { esc, eur } from "./html.js";
import { icon } from "./icons.js";
import { rentTile } from "./rent.js";
import { line, missing, more, shown, src, wallSide, yours } from "./panels/common.js";
import { KINDS, safety, timesOf } from "./panels/safety.js";
import { costParts, money, moneyOf, refusedOf } from "./panels/money.js";
import { bedroom, frontWall, knownNear, night, nightTile, nextSaid, roomLine, tileWall } from "./panels/night.js";
import { hours, marchOf, sameEverywhere, sunPanel, sunSide } from "./panels/sun.js";
import { badge, legRows, legsOf, stopsList, tripLine } from "./panels/way.js";
import { kids, parkRows, shopRows } from "./panels/near.js";
export { costParts } from "./panels/money.js";
export { badge, bedroom, hours, legsOf, roomLine };

const READ = "read 2026-12-22"; // the figures of the samples (flats.js)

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
  const year = (value, total, rank) => figure("street_robbery", { years: { 2025: { ...by(value), Kieztaten: total } }, rank });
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
      area: year((key) => fact(key) ?? police?.rates[key], police?.total, police && { of: AREAS, higher: by((key) => police.higher[key]) }),
      berlin: year((key) => BERLIN[key] ?? BERLIN_MORE[key], BERLIN_ALL),
    },
  };
}

/** The parks around a sample's house, the nearest first. An added address gets them from the city (berlin.js). */
function parksOf(flat) {
  const parks = PLACES[flat.id]?.parks;
  if (!parks) return undefined;
  return { value: byDistance(parks), source: "OpenStreetMap contributors", date: "2026-12-22" }; // sample_places.js
}

export const cityOf = (flat) => ({ ...(flat.sample ? { ...sample(flat), parks: parksOf(flat) } : { ...flat.city, sun: sunOf(flat, floorOf(flat)) }), money: moneyOf(flat) });

/** The rooms as a German listing counts them (BH-333, plan_rooms.js), or null where a name does not tell. */
export function roomCount(plan) {
  const { rooms, unclear } = planForCheck(plan);
  return unclear ? null : rooms;
}
/** Drawn spaces without one name are not called rooms. */
export const unnamed = (plan) => !plan.rooms.some((r) => r.name);

// [id, name, the key of its figure, its icon, the figure on the tile, the label under it, the panel]
const TILES = [
  ["night", "Night noise", "noise", "moon", nightTile, (city, flat) => (bedroom(flat) !== undefined ? yours(flat) : !city.noise?.value ? "at night" : !(tileWall(city.noise.value, flat).known && frontWall(city.noise.value, flat).known) ? tileWall(city.noise.value, flat).name : city.noise.value.next ? nextSaid(city.noise.value, flat) : "dB at night"),
    (city, flat) => (city.noise?.value == null ? missing(city.noise) : night(city, flat, city.noise, city.noise.value))],
  ["sun", "Sun", "sun", "sun", (v, city, flat) => marchOf(v, wallSide(flat)) + (sameEverywhere(v, "march", wallSide(flat)) ? " on every floor" : ""), (city, flat) => (flat.got?.side?.source === "visitor" ? "your wall" : sunSide(flat)),
    (city, flat) => (!city.sun && flat.asking ? line("The sun is being worked out: the houses up to 300 m away are still being read.") : city.sun?.value == null ? missing(city.sun) : sunPanel(flat, city.sun))],
  ["rooms"], // the plan step, not a figure of the city (plan.js)
  ["work", "To Alex", "commute", "train", (v) => `${v.minutes} min`, (city) => (city.commute?.value?.lines?.length ? `${city.commute.value.lines.join(", ")} to Alex` : "to Alex"),
    (city, flat) => (city.commute?.value == null ? missing(city.commute) + stopsList(flat, city) : legRows(flat, city) + more(tripLine(flat, city) + stopsList(flat, city)))],
  ["food", "Groceries", "shops", "cart", (v) => v[0] && `${v[0].metres} m`, (city) => city.shops?.value?.[0]?.name ?? "next shop",
    (city) => (city.shops?.value == null ? missing(city.shops) : shopRows(city.shops.value) + more(line("In a straight line.") + line(src(city.shops))))],
  ["kids", "Kitas", "kitas", "child", (v) => `${v} ${v === 1 ? "Kita" : "Kitas"}`, () => "within 500 m",
    (city, flat) => kids(flat, city)],
  ["safety", "Safety", "crime", "shield", (v, city) => timesOf(city).text, () => "Berlin's rate",
    (city) => safety(city.crime)],
  ["green", "Park", "parks", "tree", (v) => v[0] && `${v[0].metres} m`, (city) => city.parks?.value?.[0]?.name ?? "to a park",
    parkRows],
  ["money", "Monthly cost", "money", "coins", (v) => (Array.isArray(v) ? span(v) : eur(v)), (city) => (Array.isArray(city.money?.value) ? "a month" : "a month, all in"),
    (city, flat) => money(flat, city.money) + refusedOf(flat)],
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

// What the page already knows or never asks for: no "looking it up" for it.
const NOT_ASKED = ["money"];

/** The figure of a tile is on its way. */
export function waitsFor(flat, key) {
  const asked = key === "sun" ? "ring" : key; // the sun is worked out once the houses further out are there
  return key !== "money" && Boolean(flat.looking || (!flat.sample && flat.asking && !flat.city?.[asked] && !NOT_ASKED.includes(key)));
}
const figureOf = (city, key) => (key === "crime" ? city.crime?.area : city[key]);

/** The figure of a question and the words for it, as HTML: what the capsule and the assistant say. Not for "rooms", which is the plan's. */
export function tileWords(flat, id) {
  const [, , key, , text, under] = TILES.find(([one]) => one === id), city = cityOf(flat), figure = figureOf(city, key);
  const found = (key === "crime" ? !timesOf(city) : figure?.value == null) ? "" : text(figure.value, city, flat);
  const waits = waitsFor(flat, key);
  const hinted = id === "night" && !waits ? knownNear(city, flat) : null;
  if (hinted) return { value: esc(hinted.what), label: esc(`${found}, ${under(city, flat)}`) };
  // The timetable did not answer: that is no missing figure, and the panel offers to ask again.
  const silent = !waits && id === "work" && isDown(figure);
  const lends = flat.nextDoor && found ? `, from number ${doorNumber(flat.nextDoor)} next door` : "";
  return { value: esc(waits ? "looking it up" : silent ? "Try again" : found || "no figure"), label: esc(silent ? "timetable did not answer" : under(city, flat) + lends) };
}

export const coldOnly = (flat) => !flat.sample && Boolean(flat.rent) && moneyOf(flat)?.value == null;

/**
 * The one figure of a question (BH-351): the tile, the panel's heading and the capsule all show this. Not for "rooms",
 * which is the plan's.
 */
export function figureText(flat, id) {
  // A cold rent alone is no month, and it is shown as what it is, as in the Cost panel.
  if (id === "money" && coldOnly(flat)) return `${eur(flat.rent)} cold`;
  const { value } = tileWords(flat, id);
  if (value === "looking it up") return "Looking up";
  // A hint near the house can hold digits of its own: only figures of the night noise are one.
  if (id === "night" && bedroom(flat) === undefined) return /^[\d.]+( or [\d.]+)?$/.test(value) ? `${value} dB` : "No figure";
  if (!/\d/.test(value)) return "No figure";
  const text = value.replace(" on every floor", "").replace(/ Kitas?$/, "");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A real limit is passed (BH-353): the rent above the range where the cap can apply, or safety above average. Only these are amber. */
export function isOver(flat, id) {
  if (hardSign(flat)) return false; // it says its warning instead
  if (id === "money") return rentVerdict(flat).over;
  return id === "safety" && timesOf(cityOf(flat))?.times > 1.25;
}
export const overMark = (flat, id) => (isOver(flat, id) ? " data-over" : "");

// "About" while a part of the month is an average (BH-367).
const aboutWord = (flat, id) => (id === "money" && city_isAbout(flat) ? "About " : "");
const city_isAbout = (flat) => { const value = moneyOf(flat)?.value; return value !== undefined && !Array.isArray(value) && costParts(flat).about; };
/** Beside the heading's figure: the street's night figure where the bedroom's is another, and how often the way changes. */
function besides(flat, id, city) {
  if (id === "night" && bedroom(flat) !== undefined && city.noise?.value) {
    const { known, db } = frontWall(city.noise.value, flat);
    return known && db !== bedroom(flat) ? `<small>street ${esc(db)} dB</small>` : "";
  }
  if (id !== "work" || city.commute?.value == null) return "";
  const changes = Math.max(0, (city.commute.value.lines?.length ?? 1) - 1);
  return `<small>${changes ? `${changes} ${changes === 1 ? "change" : "changes"}` : "direct"}</small>`;
}

// A panel's title where the tile's name is too short for it.
const TITLES = { kids: "Kitas and school", work: "To Alexanderplatz, the city centre" };

/** The panel of the open question, or "". The plan's panel comes from plan.js (withPlan). */
export function cityPanel(flat, open) {
  const panel = TILES.find(([id]) => id === open && id !== "rooms");
  if (!panel) return "";
  const [, name, key, glyph, , , body] = panel, city = cityOf(flat);
  const down = isDown(figureOf(city, key)), waits = waitsFor(flat, key);
  // Who did not answer stands first; who is asked now stands where the figure will be.
  const failed = down ? line(`<b>${esc(notAnswered(sourceOfPanel(open), Object.keys(flat.city ?? {}).filter((other) => other !== key).map((other) => figureOf(flat.city, other))))}</b>`) : "";
  const retry = open === "work" && down ? next("commute-again", "Try again: the timetable did not answer") : "";
  // The rent check is a row of the Cost panel.
  const rent = open === "money" && !addressOnly(flat) ? rentTile(flat, open) : ""; // an address alone has no rent to check
  return `<div class="pan"><header>${icon(glyph)}<b>${TITLES[open] ?? name}</b><em${overMark(flat, open)}>${aboutWord(flat, open)}${figureText(flat, open)}</em>${besides(flat, open, city)}<button class="x" data-action="open" data-id="${esc(flat.id)}" aria-label="Close">${icon("no")}</button></header>${flat.nextDoor && figureOf(city, key)?.value != null && key !== "money" ? line(`These figures are from number ${esc(doorNumber(flat.nextDoor))} next door.`) : ""}${waits ? askingLine(askingFigure(open)) : failed + body(city, flat) + retry + step(flat, city, key)}${rent}</div>`;
}
