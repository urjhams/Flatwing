// What is near the house: the shops, the Kitas and the school, the parks.
import { PLACES } from "../../sample_places.js";
import { esc } from "../html.js";
import { whoWords } from "../who.js";
import { line, missing, more, numberOf, shown, src } from "./common.js";

/** The shops around the flat, the nearest first. */
export function shopRows(shops) {
  const rows = [...shops].sort((a, b) => a.metres - b.metres).slice(0, 4);
  return `<div class="near">${rows.map((s, i) => `<div>${numberOf(i, "#ff8a3d")}<span>${esc(s.name)}</span><b>${s.metres} m</b></div>`).join("")}</div>`;
}

/**
 * The school, then the three nearest Kitas, the nearest first. A sample's names and places are in sample_places.js, an
 * added address has them beside the city's figures (berlin.js). Without names the panel keeps the count.
 */
export function kids(flat, city) {
  const places = flat.sample ? PLACES[flat.id] : undefined;
  const { kitas, school } = city;
  const list = flat.sample ? places?.kitas : kitas?.places;
  // Without names the two lines are all there is, so nothing is folded.
  const full = (figure, text) => (figure?.value == null ? missing(figure) : text(figure.value) + line(src(figure)));
  const count = () => full(kitas, (v) => line(`<b>${v} Kitas within 500 m</b>`));
  const schoolLine = () => full(school, (v) => line(`Primary school of the catchment: <b>${esc(v.name)}, ${v.metres} m</b>`));
  if (!list?.length || kitas?.value == null) return count() + schoolLine();
  const near = list.map(([name, east, north, count]) => ({ name, metres: Math.round(Math.hypot(east, north)), under: `Kita, ${esc(count)} places` }))
    .sort((a, b) => a.metres - b.metres).slice(0, 3);
  const own = school?.value == null ? [] : [{ name: places?.school[0] ?? school.value.name, metres: school.value.metres, under: `Primary school of this address. ${whoWords(school)}` }];
  const rows = [...own, ...near]
    .map((r, i) => `<div>${numberOf(i, i < own.length ? "#3d7bff" : "#2fb8a0")}<span>${esc(r.name)}<small>${r.under}</small></span><b>${r.metres} m</b></div>`);
  const total = `${kitas.value} ${kitas.value === 1 ? "Kita" : "Kitas"} within 500 m. Places are all places, not free ones.`;
  // The school and the nearest Kita are shown, the others are one fold away.
  return `<div class="near">${rows.slice(0, own.length + 1).join("")}</div>` + more((rows.length > own.length + 1 ? `<div class="near">${rows.slice(own.length + 1).join("")}</div>` : "") + `<small class="src">${total} ${whoWords(kitas)}.</small>` + (own.length ? "" : schoolLine()));
}

const park = (p) => line(`<b>${esc(p.name)}: ${p.metres} m</b>, straight line.`);
export function parkRows(city, flat) {
  if (city.parks?.value == null) return shown(city.parks);
  const [first, ...others] = city.parks.value;
  return (first ? park(first) : "") + more(others.map(park).join("") + (flat.sample ? "" : line("Public green spaces of 3,000 m² or more, to their nearest edge.")) + line(src(city.parks)));
}
