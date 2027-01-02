// The low stop of the sheet: a small picture, one big line and one small line with the answer of the open question
// (order of 27 December, part 1). (flat, panel, plan, no3d) -> HTML for #capsule. styles/capsule.css draws it.
import { badge, bedroom, cityOf, coldOnly, costParts, figureText, legsOf, overMark, roomCount, unnamed } from "./city.js";
import { icon } from "./icons.js";
import { timesOf } from "./panels/safety.js";
import { esc } from "./html.js";
import { clockView } from "./waiting.js";
import { hardSign } from "../store.js";

// The picture stands on the capsule and, small, on the tile of the same question.
const view = (picture, big, small) => ({ picture, big, small });
const at = (share) => `${(Math.max(0, Math.min(1, share)) * 100).toFixed(0)}%`;
const figured = (value) => /\d/.test(value);

const INKS = ["var(--ink)", "var(--ink2)", "#9aa3b5"];
function donut(parts) {
  const all = parts.reduce((sum, part) => sum + part, 0);
  let done = 0;
  const slices = parts.map((part, i) => `${INKS[i % 3]} ${at(done / all)} ${at((done += part) / all)}`);
  return `<i class="cap-donut" style="background:${all > 0 ? `conic-gradient(${slices.join(",")})` : "var(--fill)"}"></i>`;
}

function cost(flat) {
  const value = cityOf(flat).money?.value;
  if (value === undefined) return coldOnly(flat) ? view(donut([]), figureText(flat, "money"), "charges not known") : view(donut([]), "No figure", "monthly cost");
  if (Array.isArray(value)) return view(donut([1]), figureText(flat, "money"), "a month");
  const { about, parts } = costParts(flat);
  return view(donut(parts), `${about ? "About " : ""}${figureText(flat, "money")}`, "a month, all in");
}

/** The city's night figure on a scale from 30 to 70 dB, in the purple of the noise. */
const scale = (db) => `<i class="cap-scale">${db ? `<u style="left:${at((db - 30) / 40)}"></u>` : ""}</i>`;
function night(flat) {
  const own = bedroom(flat), value = figureText(flat, "night");
  if (own !== undefined) return view(scale(own), `${value}${own < 50 ? ", quiet" : ""}`, flat.got?.side?.source === "visitor" ? "your wall, at night" : "bedroom, at night");
  if (figured(value)) return view(scale(parseFloat(value)), value, "outside, at night");
  return view(scale(), value, "night noise");
}

/** Yard and street on 21 March, as two bars of up to 12 hours. */
function sun(flat) {
  const v = cityOf(flat).sun?.value;
  const bars = ["yard", "street"].map((side) => `<i style="height:${at(((v?.dates ? v.dates.march[side]?.high : v?.[side]) ?? 0) / 12)}"></i>`).join("");
  return view(`<span class="cap-bars">${bars}</span>`, figureText(flat, "sun"), "sun on 21 March");
}

const PLAN = `<svg width="36" height="36" viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="30" height="30" rx="2"/><path d="M3 19h13M16 3v10M16 27v6M16 22h17"/></svg>`;
function rooms(flat, plan, no3d) {
  const walk = flat.sample || no3d === null;
  if (!plan) return view(PLAN, "Add plan", walk ? "see it in 3D" : "see the rooms");
  const count = unnamed(plan) ? plan.rooms.length : roomCount(plan);
  const word = unnamed(plan) ? "space" : "room";
  return view(PLAN, count === null ? "The plan" : `${count} ${word}${count === 1 ? "" : "s"}`, walk ? "walk in" : "in the plan");
}

function way(flat) {
  const city = cityOf(flat), value = figureText(flat, "work"), line = city.commute?.value?.lines?.[0];
  const colour = new Map(legsOf(flat, city).map(([name, c]) => [name, c])).get(line) ?? "#0a5fd0";
  const picture = line ? badge(line, colour) : icon("train");
  return view(picture, value, figured(value) ? "to the centre" : "way to the centre");
}

function safety(flat) {
  const value = figureText(flat, "safety"), times = timesOf(cityOf(flat))?.times;
  // Berlin's rate is the mark in the middle of the bar; twice Berlin's and more fills it.
  const picture = `<i class="cap-rate">${figured(value) ? `<s style="width:${at(times / 2)}"></s><u></u>` : ""}</i>`;
  return view(picture, figured(value) ? `${value} Berlin` : value, "reported crime nearby");
}

const NEAR = { food: ["cart", "to groceries"], kids: ["child", "within 500 m"], green: ["tree", "to a park"] };
function near(flat, id) {
  const [glyph, small] = NEAR[id], value = figureText(flat, id);
  return view(icon(glyph), id === "kids" && figured(value) ? `${value} ${value === "1" ? "Kita" : "Kitas"}` : value, small);
}

const WARNING = `<svg class="cap-warn" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M12 3l10 18H2zM12 10v5M12 18h.01"/></svg>`;

/** The picture and the words of one question; Cost for its rent check and for no question open. */
function parts(flat, panel, plan, no3d) {
  if (panel === "night") return night(flat);
  if (panel === "sun") return sun(flat);
  if (panel === "rooms") return rooms(flat, plan, no3d);
  if (panel === "work") return way(flat);
  if (panel === "safety") return safety(flat);
  if (NEAR[panel]) return near(flat, panel);
  return cost(flat);
}
export const pictureOf = (flat, panel) => parts(flat, panel).picture;

const CHECK = `<svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#157a4a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg>`;
/** While an owner's agent is asked, and until its answer is read (BH-361). */
const waiting = ({ by, state }) => (state === "answered" ? view(CHECK, `${esc(by)} answered`, "Tap to read") : view(icon("chat"), `Asking ${esc(by)}`, "You can look around"));

export function capsuleView(flat, panel, plan, no3d, wait) {
  // A flat with a hard sign says the warning at every question, never a number (D-017, D-040).
  const hard = hardSign(flat);
  const { picture, big, small } = hard ? view(WARNING, "Don't pay.", "Don't send your ID.") : wait ? waiting(wait) : parts(flat, panel, plan, no3d);
  const question = panel === "rent" || !panel || panel === "ask" || panel === "offer" ? "money" : panel;
  return `<span class="cap-pic" aria-hidden="true">${picture}</span><span class="cap-words"${wait ? "" : overMark(flat, question)}><b>${big}</b><small>${small}</small></span>${wait && !hard ? clockView(wait) : ""}`;
}

/** All flats has no question: the capsule says how many there are. */
export const allCapsule = (count) => {
  const words = `${count} ${count === 1 ? "flat" : "flats"}`;
  return `<span class="cap-pic" aria-hidden="true">${icon("house")}</span><span class="cap-words"><b>${words}</b><small>all flats</small></span>`;
};
