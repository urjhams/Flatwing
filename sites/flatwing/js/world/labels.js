// The names in the picture, as data. The page draws them as HTML and decides which ones fit. No three.js in here.
// Every number comes from prototype/app.js (names). A label is { id, title, small, kind, at, first }:
//   kind   roof (above a place) | left | right | street | yard | room | size | house
//   at     { x, y, z } in the city (metres east, north, up) or { flat: [x, up, y] } in the drawing of the flat
//   first  is shown even if it covers another one         edge  stays in the picture when its place is outside
import { LENS } from "./camera.js";
import { roofsOf } from "./fronts.js";

const OPPOSITE = { left: "right", right: "left", top: "bottom", bottom: "top" };

/** arrived: a flight from another building brought the camera here: its name is among the names whatever the view shows. */
export function labelsOf({ state, view, house, name, plan, side, marks = [], sign = null, high = 0, sheet = 0, arrived = false }) {
  if (view === "land") return [];
  if (state.flat > 0.92 && plan && state.lift > 0.85) return ofFlat(plan, side);
  if (state.flat >= 0.05) return [];
  // Seen from far, "The flat" and the name point at the same spot: after a flight the name stands for both.
  const list = (arrived && view === "area" ? [] : marks).map((m, i) => ({ id: `mark${i}`, title: m.title, small: m.small, kind: m.side ?? "roof", at: { x: m.x, y: m.y, z: m.z }, first: !!m.first, edge: !!m.edge }));
  let over = null; // the height of the house's name over missing floors: above both floor names
  if (sign && !marks.length) {
    // Both floor figures stand left of the roof's outermost corner, where the house's name cannot push them: the city's
    // number at the real roof, where nothing is red, and the listing's floor level with its block, a name's height higher.
    const [city, listing] = floorWords(sign), put = (id, title, [x, y], z) => ({ id, title, small: "", kind: "left", at: { x, y, z }, first: true, edge: true });
    const { at: corner, apart } = cornerOf(house, state, high), roof = sign.low - 0.5;
    // At its block when that is high enough over the city's name, or SPARE short of it: a pixel or two on that house.
    const level = Math.max(sign.top - 1.8, roof + apart), cap = sign.top + OVER, above = level > cap && level - cap <= SPARE ? cap : level;
    list.push(put("city", city, corner, roof), put("sign", listing, corner, above));
    over = Math.max(sign.top + 3, above + apart / 2);
  }
  // Over missing floors on a very low screen the two floor names need the whole height: the panel says which flat it is.
  if (name && (arrived || (!["flat", "area"].includes(view) && !marks.some((m) => m.side))) && !(over && isLow(high, sheet))) list.push({ id: "house", title: name, small: "", kind: "house", at: { x: house.at[0], y: house.at[1], z: over ?? house.top + 3 }, first: !list.length, ...(sign && !marks.length && { edge: true }) });
  return list;
}

/**
 * How far from the top, in pixels, the place of "City: N floors" has to be, so that the listing's name has room above it
 * under the top edge, where js/ui/dom.js holds a name whose place is higher (118): with the house's name there too, or alone.
 */
export const cityAt = (high, sheet) => (isLow(high, sheet) ? 160 : 178);
const isLow = (high, sheet) => high > 0 && high - sheet < 195; // the three names end 195 pixels from the top

/**
 * Of the corners at the left edge of the house in the picture the nearest one, as [east, north]: the front of the roof.
 * apart: how many metres of height two names need there, in a picture `high` pixels high.
 */
function cornerOf(house, { yaw = house.yaw, pitch = 0.6, dist = 100 }, high) {
  const seen = ([east, north]) => {
    const x = east - house.at[0], y = north - house.at[1], near = x * Math.sin(yaw) - y * Math.cos(yaw), depth = dist - near * Math.cos(pitch);
    return { east, north, near, depth, across: ((x * Math.cos(yaw) + y * Math.sin(yaw)) * dist) / depth };
  };
  const corners = house.hm || house.outline ? roofsOf(house).flat().map(seen) : [seen(house.at)], edge = Math.min(...corners.map((c) => c.across)) + EDGE_WIDTH;
  const front = corners.filter((c) => c.across <= edge).reduce((a, b) => (b.near > a.near ? b : a));
  return { at: [front.east, front.north], apart: high ? (NAME_APART * LENS * front.depth) / (high * Math.cos(pitch)) : 0 };
}
const EDGE_WIDTH = 1.5; // metres: less than the gap between a name and its place
const NAME_APART = 34; // pixels from one name to the next above it: a name is 34 high (js/ui/dom.js)
const OVER = 1.6, SPARE = 0.3; // metres: how far over its block a name still points at it, and what it may give up to stay there

/** What the two names of missing floors say: in the picture, and to a screen reader. */
export const floorWords = ({ listed, register }) => [`City: ${register} floor${register === 1 ? "" : "s"}`, `Listing: ${ordinal(listed)} floor`];

export function ordinal(n) {
  const tens = n % 100, ones = n % 10;
  return n + (tens > 10 && tens < 14 ? "th" : ["th", "st", "nd", "rd"][ones] ?? "th");
}

function ofFlat(plan, side) {
  const { w, d } = plan, edge = { left: [-w / 2 - 1.3, 0], right: [w / 2 + 1.3, 0], top: [0, -d / 2 - 1.3], bottom: [0, d / 2 + 1.3] }, lying = side === "left" || side === "right";
  const put = (id, title, small, kind, x, up, y, first = false) => ({ id, title, small, kind, at: { flat: [x, up, y] }, first });
  return [
    put("street", "Street", "", "street", edge[side][0], 0, edge[side][1], true),
    put("yard", "Yard", "", "yard", edge[OPPOSITE[side]][0], 0, edge[OPPOSITE[side]][1], true),
    ...[...plan.rooms].sort((a, b) => b.m2 - a.m2).filter((r) => r.m2 >= (r.name === "Hall" ? 5 : 4))
      .map((r) => put(`room${r.id}`, r.name || `${r.m2.toFixed(1)} m²`, r.name ? `${r.m2.toFixed(1)} m²` : "", "room", r.at[0], 0.9, r.at[1])),
    lying ? put("wide", `${w.toFixed(1)} m`, "", "size", 0, 0, d / 2 + 0.8) : put("wide", `${w.toFixed(1)} m`, "", "size", -w / 2 + 0.8, 0, d / 2 + 1.4),
    lying ? put("deep", `${d.toFixed(1)} m`, "", "size", w / 2 + 1.5, 0, d / 2 - 0.6) : put("deep", `${d.toFixed(1)} m`, "", "size", -w / 2 - 1.3, 0, 0),
  ];
}
