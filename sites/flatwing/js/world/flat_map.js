// The flat map of a flat: what stands in the picture until the 3D is ready, and where there is none (BH-024). North is up.
// It is drawn from what the page already holds and asks for nothing: the roofs of a sample, the answer of the city's
// register for an added address, and before that answer the address itself with the houses of a look-up next door.
import { HOMES, neighbours, sampleRoofs } from "./houses.js";
import { PALE, SIDE, sideAt } from "./sides.js";
import { showOf } from "./shows.js";
import { day, esc } from "../ui/views/html.js";

const FAR = 90; // metres: the houses around that are drawn
const REACH = 80; // metres from the middle to the edge of the map
const RINGS = [25, 50, 75]; // metres, while no house is known
const DOTS = "The dots are the noise points on the walls: orange to the street, blue to the yard.";

const points = (ring) => ring.map(([east, north]) => `${+east.toFixed(1)},${+(0 - north).toFixed(1)}`).join(" ");
const shape = (kind, fill, ring) => `<polygon class="${kind}" fill="${fill}" points="${points(ring)}"/>`;
const near = (ring) => shape("near", "#8b97b3", ring), own = (ring) => shape("own", "#ffb52e", ring);
const touches = (ring) => ring.some((corner) => Math.hypot(...corner) < FAR);

// The caption and its source stand under the drawing as page text: inside it they shrank with it and lay over houses.
const svg = (name, reach, middle, shapes, [title, ...source], what = "house") => `<figure><svg viewBox="${-reach} ${-reach} ${2 * reach} ${2 * reach}" data-at="${middle}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Map of ${esc(name)}, north is up, the ${what} is marked">
${shapes}</svg><figcaption><b>${esc(title)}</b>${source.map((line) => `<span>${esc(line)}</span>`).join("")}</figcaption></figure>`;

/** The night noise as marks on the walls, where the 3D has its bars. rows: what shows.js draws, from `middle`. */
const noiseOf = (house, places) => showOf("night", house, places)?.what.noise ?? [];
function noise(house, rows, [x, y]) {
  return rows.map(([east, north, db, side]) => `<circle class="noise" cx="${+(east - x).toFixed(1)}" cy="${+(y - north).toFixed(1)}" r="2.2" fill="${db === null ? PALE : SIDE[side ?? (house.hm ? sideAt(house, [east, north]) : "end")]}"/>`).join("");
}

function sampleMap(flat, night) {
  const home = HOMES[flat.id], [x, y] = home.at; // the flat's house is the middle of the map
  const around = neighbours(home).filter((b) => b.dist < FAR);
  const boxes = around.map((b) => `<rect class="near" fill="#8b97b3" x="${-b.w / 2}" y="${-b.d / 2}" width="${b.w}" height="${b.d}" transform="translate(${(b.x - x).toFixed(1)} ${(y - b.y).toFixed(1)}) rotate(${Math.round((-b.a * 180) / Math.PI)})"/>`);
  const roofs = sampleRoofs(home.hm).map((roof) => own(roof.map(([e, n]) => [e - x, n - y])));
  // The map reaches as far as the farthest corner of a house it draws, so that none is cut.
  const reach = Math.ceil(Math.max(REACH, ...around.map((b) => Math.max(Math.abs(b.x - x), Math.abs(b.y - y)) + Math.hypot(b.w, b.d) / 2)));
  return svg(flat.name, reach, home.at, boxes.join("") + roofs.join("") + (night ? noise(home, noiseOf(home, {}), home.at) : ""), [`${flat.name}, north is up`, ...(night ? [DOTS] : []), "Berlin 3D building model (LoD2), read 22 Dec 2026"]);
}

/** Before the register has given the house, or when it cannot: the address point, with the houses a look-up next door has brought. */
function pointMap(flat, flats, here) {
  let read = null;
  for (const { id, city } of flats) {
    const { value, date } = city?.house ?? {};
    if (id === flat.id || !value?.outline) continue;
    const rings = [...value.outline, ...value.around.map((b) => b.outline)].map(here).filter(touches);
    if (rings.length > (read?.rings.length ?? 0)) read = { rings, date };
  }
  const rings = RINGS.map((r) => `<circle class="ring" r="${r}" fill="none" stroke="#8b97b3" stroke-width="0.5"/>`).join("");
  return svg(flat.name, REACH, [0, 0], (read?.rings.map(near).join("") ?? "") + rings + `<circle class="point" r="4" fill="#ffb52e" stroke="#fff" stroke-width="1.2"/>`, [
    flat.address.label.split(",")[0],
    "The amber point is the address, north is up. The rings are 25 m apart.",
    ...(read ? [`The houses: Berlin city register of buildings (ALKIS), read ${day(read.date)}`] : []),
  ], "address");
}

/** The map of a flat as HTML, or null while nobody knows where it is. flats: all of the page. night: the night noise is open. */
export function mapOf(flat, { flats = [], night = false } = {}) {
  if (flat.sample) return HOMES[flat.id] ? sampleMap(flat, night) : null;
  if (!flat.address?.at) return null;
  const { value, date } = flat.city?.house ?? {}, [x, y] = flat.address.at, here = (ring) => ring.map(([e, n]) => [e - x, n - y]);
  if (!value?.outline?.length) return pointMap(flat, flats, here);
  const local = value.outline.map(here), others = value.around.map((b) => here(b.outline)).filter(touches); // as on a sample's map
  const reach = Math.max(others.length ? REACH : 40, ...local.flat(2).map((metres) => Math.abs(metres) * 1.8));
  const figure = flat.city.noise, dots = night && figure?.places ? noiseOf({}, { noise: figure.places, walls: figure.value }) : [];
  return svg(flat.name, reach, [0, 0], others.map(near).join("") + local.map(own).join("") + noise({}, dots, [0, 0]), [
    flat.address.label.split(",")[0],
    dots.length ? DOTS : others.length ? "With the houses around it, north is up." : "Only this house is in the data: no neighbours, no streets.",
    `Berlin city register of buildings (ALKIS), read ${day(date)}`,
  ]);
}

/** Where the map in this element stands on the screen: { at, scale, x, y } for above() in camera.js, or null without one. */
export function mapViewOf(element) {
  const drawn = element?.querySelector?.("svg[data-at]"), seen = drawn?.getScreenCTM?.();
  return seen?.a > 0 ? { at: drawn.dataset.at.split(",").map(Number), scale: seen.a, x: seen.e, y: seen.f } : null;
}
