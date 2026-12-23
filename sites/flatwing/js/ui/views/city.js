// What the city knows about one flat: the nine tiles and their panels. A figure is { value, source, date }
// (contract "City figure") and its source and date stand next to it, on the tile and in the panel.
import { BERLIN, SOURCES } from "../../flats.js";
import { PLACES } from "../sample_places.js";
import { fieldsOf } from "../store.js";
import { costOf } from "../world_bridge.js";
import { esc, eur } from "./html.js";
import { icon } from "./icons.js";

const READ = "read 2026-12-22"; // the figures of the samples (flats.js)
const ROWS = [["On the street", "Street robbery", "Straßenraub, Handtaschen-raub", "street_robbery"], ["At home", "Break-ins", "Wohnraumeinbruch", "break_ins"], ["Your things", "Bike theft", "Fahrraddiebstahl", "bike_theft"]];

/** A sample has its figures in flats.js, in the shape an added flat gets from the city. */
function sample(flat) {
  const from = (key) => {
    const known = SOURCES[key];
    const source = flat.facts[key]?.source ?? known?.source ?? known;
    return { source, date: flat.facts[key]?.date ?? known?.date ?? /\b20\d\d(?:\/\d\d)?\b/.exec(source)?.[0] ?? READ };
  };
  const figure = (key, value) => (value == null ? undefined : { value, ...from(key) });
  const fact = (key) => flat.facts[key]?.value;
  const { night, sun, line, shop, school } = flat.info;
  const year = (value) => figure("street_robbery", { years: { 2025: Object.fromEntries(ROWS.map(([, , group, key]) => [group, value(key)])) } });
  return {
    noise: figure("night", night && { quiet: night[0], loud: night[1] }),
    sun: figure("sun", sun && { yard: sun[0], street: sun[1] }),
    commute: figure("commute_min", fact("commute_min") && { minutes: fact("commute_min"), lines: [line] }),
    shops: figure("supermarket_m", fact("supermarket_m") && [{ name: shop, metres: fact("supermarket_m") }]),
    kitas: figure("kitas_500m", fact("kitas_500m")),
    school: figure("school_m", fact("school_m") && { name: school, metres: fact("school_m") }),
    crime: fact("street_robbery") == null ? undefined : { area: year(fact), berlin: year((key) => BERLIN[key]) },
  };
}
/** The parks around a sample's house, the nearest first. No source gives them for an added address. */
function parksOf(flat) {
  const parks = flat.sample && PLACES[flat.id]?.parks;
  if (!parks) return undefined;
  const value = parks.map(([name, east, north]) => ({ name, metres: Math.round(Math.hypot(east, north)) })).sort((a, b) => a.metres - b.metres);
  return { value, source: "OpenStreetMap contributors", date: "2026-12-22" }; // sample_places.js
}

const warmOf = (flat) => (!flat.sample && flat.text ? fieldsOf(flat).warm : undefined);

/** The monthly cost, with what it is made of: a warm rent from the listing, or the cold rent and two averages. */
function moneyOf(flat) {
  const value = flat.facts.monthly_eur?.value;
  if (value === undefined) return undefined;
  if (warmOf(flat) !== undefined) return { value, short: "The listing", source: "The warm rent of the listing", date: null };
  const from = flat.sample ? SOURCES.monthly_eur : { source: "The listing's cold rent, plus Berlin's average service charges 2024 and the national average heating cost 2025", date: "2024 and 2025" };
  return { value, short: "Averages, 2024/25", source: from.source, date: from.date };
}
const cityOf = (flat) => ({ ...(flat.sample ? sample(flat) : flat.city), parks: parksOf(flat), money: moneyOf(flat) });

function money(flat, value) {
  const parts = warmOf(flat) === undefined ? costOf(flat).map(({ title, value: part }) => line(`${title}: ${eur(part)}${title === "Rent" ? "" : ", an average"}.`)).join("")
    : line("The warm rent the listing gives, so no average is added.") + (flat.rent ? line(`Cold rent: ${eur(flat.rent)}.`) : "");
  return line(`<b>${eur(value)} a month, all in</b>`) + parts;
}

const latest = (figure) => figure?.value?.years && figure.value.years[Math.max(...Object.keys(figure.value.years))];
const count = (n) => (n == null ? "no figure" : n.toLocaleString("en-US"));
const src = (figure) => `<small class="src">${esc(figure.source)}, ${esc(figure.date ?? figure.reason ?? "date not known")}</small>`;
const line = (text) => `<p>${text}</p>`;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** 2026-12-22 as "22 Dec 2026", for the one short line on a tile. The panel keeps the source and date in full. */
const brief = (date) => date?.replace(/^(?:read )?(\d{4})-(\d\d)-(\d\d).*$/, (_, y, m, d) => `${+d} ${MONTHS[m - 1]} ${y}`) ?? "date not known";

/** A figure that is not there is named, with its source and the reason. Never a guess. */
const missing = (figure) => (figure
  ? line(`No figure: ${esc(figure.reason ?? "the source has none")}.`) + line(src({ ...figure, reason: undefined }))
  : line("No figure yet. Nothing here is guessed."));
const shown = (figure, text) => (figure?.value == null ? missing(figure) : text(figure.value) + line(src(figure)));

function safety({ area, berlin } = {}) {
  const mine = latest(area);
  if (!mine) return missing(area);
  const all = latest(berlin) ?? {};
  const rows = ROWS.map(([where, what, group]) => line(`<b>${where}</b><br>${what}: ${count(mine[group])}, Berlin ${count(all[group])}.`)).join("");
  const years = Object.entries(area.value.years);
  const ten = years.length > 1 ? line(`Street robbery by year: ${years.map(([y, row]) => `${y}: ${count(row[ROWS[0][2]])}, Berlin ${count(berlin?.value?.years?.[y]?.[ROWS[0][2]])}`).join("; ")}.`) : "";
  const name = area.value.name ? ` ${esc(area.value.name)}` : "";
  return rows + ten + line(src(area)) + line(`Cases per 100,000 residents in the police area${name}. Areas with many visitors look worse, because the count is per resident.`);
}

const ROBBERY = ROWS[0][2];
const robberies = (city) => latest(city.crime?.area)?.[ROBBERY];
/** How often a street robbery happens here against all of Berlin. */
const againstBerlin = (city) => `${(robberies(city) / (latest(city.crime.berlin)?.[ROBBERY] ?? BERLIN.street_robbery)).toFixed(1)}×`;
// Only an answer about the bedroom gives the flat one night figure of its own.
const bedroom = (flat) => flat.facts.night_db?.value;
// The rooms a flat is let with: the kitchen counts here as in the reference, a hall or a bath does not.
const roomCount = (plan) => plan.rooms.filter((r) => !/hall|flur|diele|bath|bad|toilet|wc/i.test(r.name ?? "")).length;

// [id, name, the key of its figure, the short name of its source, its icon, the figure on the tile, the label under it, the panel]
const TILES = [
  ["night", "Night noise", "noise", "Noise map", "moon", (v, city, flat) => (bedroom(flat) === undefined ? `${v.quiet} or ${v.loud} dB` : `${bedroom(flat)} dB`), (city, flat) => (bedroom(flat) === undefined ? "at night" : "bedroom"),
    (city, flat) => shown(city.noise, (v) => line(`<b>${flat.sample ? "Yard" : "Quiet"} wall: ${v.quiet} dB</b>`) + line(`<b>${flat.sample ? "Street" : "Loud"} wall: ${v.loud} dB</b>`) + line("Calculated by the city for each wall, at night, outside."))],
  ["sun", "Sun", "sun", "Our calculation", "sun", (v) => `${v.street} h`, () => "street side",
    (city) => shown(city.sun, (v) => line(`<b>Street side: ${v.street} h</b>`) + line(`<b>Yard side: ${v.yard} h</b>`))],
  ["rooms"], // the plan step, not a figure of the city (plan.js)
  ["work", "To Alex", "commute", "VBB timetable", "train", (v) => `${v.minutes} min`, (city) => (city.commute?.value?.lines?.length ? `${city.commute.value.lines.join(", ")} to Alex` : "to Alex"),
    (city) => shown(city.commute, (v) => line(`<b>${v.minutes} min to Alexanderplatz</b>, on a Tuesday at 08:30.`) + (v.lines?.length ? line(`Lines: ${esc(v.lines.join(", "))}.`) : ""))],
  ["food", "Groceries", "shops", "OpenStreetMap", "cart", (v) => v[0] && `${v[0].metres} m`, (city) => city.shops?.value?.[0]?.name ?? "next shop",
    (city) => shown(city.shops, (v) => v.map((s) => line(`<b>${esc(s.name)}: ${s.metres} m</b>, straight line.`)).join(""))],
  ["kids", "Kitas", "kitas", "Kita register", "child", (v) => `${v} ${v === 1 ? "Kita" : "Kitas"}`, () => "within 500 m",
    (city) => shown(city.kitas, (v) => line(`<b>${v} Kitas within 500 m</b>`)) + shown(city.school, (v) => line(`Primary school of the catchment: <b>${esc(v.name)}, ${v.metres} m</b>`))],
  ["safety", "Safety", "crime", "Police Berlin", "shield", (v, city) => againstBerlin(city), () => "Berlin's rate",
    (city) => safety(city.crime)],
  ["green", "Park", "parks", "OSM", "tree", (v) => v[0] && `${v[0].metres} m`, (city) => city.parks?.value?.[0]?.name ?? "to a park",
    (city) => shown(city.parks, (v) => v.map((p) => line(`<b>${esc(p.name)}: ${p.metres} m</b>, straight line.`)).join(""))],
  ["money", "Monthly cost", "money", null, "coins", (v) => eur(v), () => "a month, all in",
    (city, flat) => shown(city.money, (v) => money(flat, v))],
];

function roomsTile(flat, open, plan) {
  const count = plan && roomCount(plan);
  const [figure, label] = plan ? [`${count} ${count === 1 ? "room" : "rooms"}`, flat.sample ? "walk in" : "in the plan"] : ["Add plan", "see the rooms"];
  return `<button class="tile" data-action="panel" data-id="rooms" aria-pressed="${open === "rooms"}">${icon("plan")}<b>${figure}</b><em>${label}</em></button>`;
}

// What the page already knows or never asks for: no "looking it up" for it.
const NOT_ASKED = ["sun", "shops", "parks", "money"];

function tile(flat, city, open, [id, name, key, short, glyph, text, under]) {
  const figure = key === "crime" ? city.crime?.area : city[key];
  const missingValue = key === "crime" ? robberies(city) == null : figure?.value == null;
  const found = missingValue ? "" : text(figure.value, city, flat);
  const waits = key !== "money" && (flat.looking || (flat.asking && !flat.city?.[key] && !NOT_ASKED.includes(key)));
  const value = waits ? "looking it up" : found || "no figure";
  const label = esc(under(city, flat));
  // The monthly cost is worked out, not read: its short line says from what (moneyOf).
  const from = found && !waits ? (short ? `${short}, ${esc(brief(figure.date))}` : figure.short) : "";
  return `<button class="tile${waits ? " wait" : ""}" data-action="panel" data-id="${id}" aria-pressed="${open === id}" aria-label="${name}: ${esc(value)}, ${label}${from ? `, ${from}` : ""}">${icon(glyph)}<b>${esc(value)}</b><em>${label}</em>${from ? `<small class="src">${from}</small>` : ""}</button>`;
}

const CLOSE = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>`;

/** The tiles, and under them the panel of the one that is open. The plan's panel comes from plan.js (withPlan). */
export function cityView(flat, open, plan) {
  const city = cityOf(flat);
  const panel = TILES.find(([id]) => id === open && id !== "rooms");
  return `<div class="tiles">${TILES.map((t) => (t[0] === "rooms" ? roomsTile(flat, open, plan) : tile(flat, city, open, t))).join("")}</div>${panel ? `<div class="pan"><header><b>${panel[1]}</b><button class="x" data-action="open" data-id="${flat.id}" aria-label="Close">${CLOSE}</button></header>${panel[7](city, flat)}</div>` : ""}`;
}
