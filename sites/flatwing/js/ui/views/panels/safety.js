// The safety panel: the police's figures for the area against Berlin's.
import { BERLIN_ALL } from "../../../flats.js";
import { cityOf } from "../city.js";
import { esc } from "../html.js";
import { line, missing, more, src } from "./common.js";

// The safety panel by situation: [name, the police table's group, the sample's key in flats.js].
const ROBBERY = "Straßenraub, Handtaschen-raub";
const BREAK_INS = "Wohnraumeinbruch";
const SITUATIONS = [
  ["On the street", [["Street robbery", ROBBERY, "street_robbery"], ["Assault", "Körper-verletzungen -insgesamt-", "assault"], ["Drug offences", "Rauschgift-delikte", "drugs"]]],
  ["At home", [["Break-ins", BREAK_INS, "break_ins"], ["Arson", "Brandstiftung", "arson"], ["Property damage", "Sach-beschädigung -insgesamt-", "damage"]]],
  ["Your things", [["Bike theft", "Fahrraddiebstahl", "bike_theft"]]],
];
export const KINDS = SITUATIONS.flatMap(([, kinds]) => kinds);

const latest = (figure) => figure?.value?.years && figure.value.years[Math.max(...Object.keys(figure.value.years))];
const count = (n) => (n == null ? "no figure" : n.toLocaleString("en-US"));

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

export function safety({ area, berlin } = {}) {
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
  const times = timesOf({ crime: { area, berlin } });
  const SAYS = { "Above average": "More reported crime than average", "Below average": "Less reported crime than average", "About average": "Reported crime is about average" };
  const bar = (what, group, theirs = all[group]) => (known(mine[group], theirs) ? `<div class="b"><span>${what}</span>${meter(mine[group], theirs).replace('class="m ', 'class="gauge ')}</div>` : "");
  const bars = [bar("All, close to home", "Kieztaten", all.Kieztaten ?? BERLIN_ALL), bar("Break-ins", BREAK_INS), bar("Bike theft", "Fahrraddiebstahl")].join("");
  const short = (times ? line(`<b>${SAYS[times.word]}</b>`) : "") + `<div class="saf">${bars}</div>` + line("The mark is Berlin. Areas with many visitors look worse.");
  // The source stands above the rows: seven of them are longer than a phone's screen.
  return short + more((meaning ? line(`<b>${meaning}</b>`) : "") + line(src(area)) + beside + `<div class="saf">${rows}</div>` + ten + line(`The dark mark on each bar is Berlin. Cases per 100,000 residents in the police area${name}. Areas with many visitors look worse, because the count is per resident.`));
}

/** The figure of D-038 (BH-352): the area's Kieztaten per 100,000 residents against Berlin's, as { times, text, word }, or null. */
export function timesOf(city) {
  const mine = latest(city.crime?.area)?.Kieztaten;
  if (mine == null) return null;
  const times = mine / (latest(city.crime.berlin)?.Kieztaten ?? BERLIN_ALL);
  const word = times < 0.75 ? "Below average" : times > 1.25 ? "Above average" : "About average";
  // Two decimals close to Berlin's rate, so that an area shows how close it is.
  return { times, text: `${times.toFixed(times >= 0.9 && times <= 1.1 ? 2 : 1)}×`, word };
}
export const safetyOf = (flat) => timesOf(cityOf(flat));
