// The names in the picture, as data. The page draws them as HTML and decides which ones fit. No three.js in here.
// Every number comes from prototype/app.js (names). A label is { id, title, small, kind, at, first }:
//   kind   roof (above a place) | left | right | street | yard | room | size | house
//   at     { x, y, z } in the city (metres east, north, up) or { flat: [x, up, y] } in the drawing of the flat
//   first  is shown even if it covers another one         edge  stays in the picture when its place is outside
import { roofsOf } from "./fronts.js";

const OPPOSITE = { left: "right", right: "left", top: "bottom", bottom: "top" };

export function labelsOf({ state, view, house, name, plan, side, marks = [], sign = null }) {
  if (view === "land") return [];
  if (state.flat > 0.92 && plan && state.lift > 0.85) return ofFlat(plan, side);
  if (state.flat >= 0.05) return [];
  const list = marks.map((m, i) => ({ id: `mark${i}`, title: m.title, small: m.small, kind: m.side ?? "roof", at: { x: m.x, y: m.y, z: m.z }, first: !!m.first, edge: !!m.edge }));
  if (sign && !marks.length) {
    // The city's number beside the roof's outermost corner on the left, where nothing is red; the listing's floor over its block.
    const [city, listing] = floorWords(sign), put = (id, title, kind, [x, y], z) => ({ id, title, small: "", kind, at: { x, y, z }, first: true, edge: true });
    list.push(put("city", city, "left", cornerOf(house, state), sign.low - 0.5), put("sign", listing, "roof", house.at, sign.top - 1.8));
  }
  if (name && !["flat", "area"].includes(view) && !marks.some((m) => m.side)) list.push({ id: "house", title: name, small: "", kind: "house", at: { x: house.at[0], y: house.at[1], z: (sign && !marks.length ? sign.top : house.top) + 3 }, first: !list.length, ...(sign && !marks.length && { edge: true }) });
  return list;
}

/** Of the corners at the left edge of the house in the picture the nearest one, as [east, north]: the front of the roof. */
function cornerOf(house, { yaw = house.yaw, pitch = 0.6, dist = 100 }) {
  if (!house.hm && !house.outline) return house.at;
  const seen = ([east, north]) => {
    const x = east - house.at[0], y = north - house.at[1], near = x * Math.sin(yaw) - y * Math.cos(yaw);
    return { east, north, near, across: ((x * Math.cos(yaw) + y * Math.sin(yaw)) * dist) / (dist - near * Math.cos(pitch)) };
  };
  const corners = roofsOf(house).flat().map(seen), edge = Math.min(...corners.map((c) => c.across)) + EDGE_WIDTH;
  const front = corners.filter((c) => c.across <= edge).reduce((a, b) => (b.near > a.near ? b : a));
  return [front.east, front.north];
}
const EDGE_WIDTH = 1.5; // metres: less than the gap between a name and its place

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
