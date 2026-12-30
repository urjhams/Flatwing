// The low stop of the sheet: a small picture, one big line and one small line with the answer of the open question
// (order of 27 December, part 1). (flat, panel, plan, no3d) -> HTML for #capsule. styles/capsule.css draws it.
import { badge, bedroom, cityOf, costParts, legsOf, roomCount, tileWords } from "./city.js";
import { eur, esc } from "./html.js";
import { icon } from "./icons.js";
import { span } from "../../cost.js";
import { hardSign } from "../store.js";

const view = (picture, big, small) => `<span class="cap-pic" aria-hidden="true">${picture}</span><span class="cap-words"><b>${big}</b><small>${small}</small></span>`;
const at = (share) => `${(Math.max(0, Math.min(1, share)) * 100).toFixed(0)}%`;
const figured = (value) => /\d/.test(value);
const capital = (words) => words.charAt(0).toUpperCase() + words.slice(1);

const INKS = ["var(--ink)", "var(--ink2)", "#9aa3b5"];
function donut(parts) {
  const all = parts.reduce((sum, part) => sum + part, 0);
  let done = 0;
  const slices = parts.map((part, i) => `${INKS[i % 3]} ${at(done / all)} ${at((done += part) / all)}`);
  return `<i class="cap-donut" style="background:${all > 0 ? `conic-gradient(${slices.join(",")})` : "var(--fill)"}"></i>`;
}

function cost(flat) {
  const value = cityOf(flat).money?.value;
  if (value === undefined) return view(donut([]), "No figure", "monthly cost");
  if (Array.isArray(value)) return view(donut([1]), span(value), "a month");
  const { about, parts } = costParts(flat);
  return view(donut(parts), `${about ? "About " : ""}${eur(value)}`, "a month, all in");
}

/** The city's night figure on a scale from 30 to 70 dB, in the purple of the noise. */
const scale = (db) => `<i class="cap-scale">${db ? `<u style="left:${at((db - 30) / 40)}"></u>` : ""}</i>`;
function night(flat) {
  const own = bedroom(flat);
  if (own !== undefined) return view(scale(own), `${esc(own)} dB${own < 50 ? ", quiet" : ""}`, flat.got?.side?.source === "visitor" ? "your wall, at night" : "bedroom, at night");
  const { value } = tileWords(flat, "night"), figures = /^[\d.]+( or [\d.]+)?$/.test(value);
  if (figures) return view(scale(parseFloat(value)), `${value} dB`, "outside, at night");
  return view(scale(), value === "looking it up" ? "Looking up" : "No figure", "night noise");
}

/** Yard and street on 21 March, as two bars of up to 12 hours. */
function sun(flat) {
  const v = cityOf(flat).sun?.value;
  const bars = ["yard", "street"].map((side) => `<i style="height:${at(((v?.dates ? v.dates.march[side]?.high : v?.[side]) ?? 0) / 12)}"></i>`).join("");
  const value = tileWords(flat, "sun").value.replace(" on every floor", "");
  return view(`<span class="cap-bars">${bars}</span>`, capital(value), "sun on 21 March");
}

const PLAN = `<svg width="36" height="36" viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="30" height="30" rx="2"/><path d="M3 19h13M16 3v10M16 27v6M16 22h17"/></svg>`;
function rooms(flat, plan, no3d) {
  const walk = flat.sample || no3d === null;
  if (!plan) return view(PLAN, "Add plan", walk ? "see it in 3D" : "see the rooms");
  const count = roomCount(plan);
  return view(PLAN, `${count} ${count === 1 ? "room" : "rooms"}`, walk ? "walk in" : "in the plan");
}

function way(flat) {
  const city = cityOf(flat), { value } = tileWords(flat, "work"), line = city.commute?.value?.lines?.[0];
  const colour = new Map(legsOf(flat, city).map(([name, c]) => [name, c])).get(line) ?? "#0a5fd0";
  const picture = line ? badge(line, colour) : icon("train");
  if (figured(value)) return view(picture, value, "to the centre");
  return view(picture, value === "looking it up" ? "Looking up" : "No figure", "way to the centre");
}

function safety(flat) {
  const { value } = tileWords(flat, "safety"), times = parseFloat(value);
  // Berlin's rate is the mark in the middle of the bar; twice Berlin's and more fills it.
  const picture = `<i class="cap-rate">${figured(value) ? `<s style="width:${at(times / 2)}"></s><u></u>` : ""}</i>`;
  if (figured(value)) return view(picture, `${value} Berlin`, "street robbery");
  return view(picture, value === "looking it up" ? "Looking up" : "No figure", "street robbery");
}

const NEAR = { food: ["cart", "to groceries"], kids: ["child", "within 500 m"], green: ["tree", "to a park"] };
function near(flat, id) {
  const [glyph, small] = NEAR[id], { value } = tileWords(flat, id);
  return view(icon(glyph), figured(value) ? value : value === "looking it up" ? "Looking up" : "No figure", small);
}

const WARNING = `<svg class="cap-warn" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M12 3l10 18H2zM12 10v5M12 18h.01"/></svg>`;

export function capsuleView(flat, panel, plan, no3d) {
  // A flat with a hard sign says the warning at every question, never a number (D-017, D-040).
  if (hardSign(flat)) return view(WARNING, "Don't pay.", "Don't send your ID.");
  if (panel === "night") return night(flat);
  if (panel === "sun") return sun(flat);
  if (panel === "rooms") return rooms(flat, plan, no3d);
  if (panel === "work") return way(flat);
  if (panel === "safety") return safety(flat);
  if (NEAR[panel]) return near(flat, panel);
  return cost(flat); // Cost, its rent check, and no question open
}

/** All flats has no question: the capsule says how many there are. */
export const allCapsule = (count) => view(icon("house"), `${count} ${count === 1 ? "flat" : "flats"}`, "all flats");
