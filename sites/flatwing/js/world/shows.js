// What each button shows on the map, as plain data for layers.js: pins, paths, lines, dots, an area, the sun, a stack.
// No three.js in here. Every number comes from prototype/app.js (showOnMap, near, solar).
//
// places = {                       metres east and north of the middle of the neighbourhood
//   shops, parks: [[name, east, north], ...]
//   kitas:        [[name, east, north, places], ...]      school: [name, east, north]
//   trip:         { legs: [[line, colour, [[stop, minute, east, north], ...]], ...] }     the last stop is the goal
//   area:         [name, "east,north;east,north;..."] or a list of [east, north]
//   noise:        [[east, north, dB], ...]                 the samples have their own
//   cost:         [{ title, value, share, colour }, ...]   value in € a month, the shares add up to 1
// }
import { sampleNoise } from "./houses.js";

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const far = ([, east, north]) => Math.round(Math.hypot(east, north));
const nearest = (list) => [...list].sort((a, b) => far(a) - far(b));
const pointsOf = (area) => (typeof area?.[1] === "string" ? area[1].split(";").map((p) => p.split(",").map(Number)) : area);

/** Where the sun stands over Berlin on 21 March at this hour: [from north over east, height], in radians. */
export function solar(hour) {
  const turn = ((hour - 12.2) * 15 * Math.PI) / 180, latitude = 0.9163, up = Math.asin(Math.cos(latitude) * Math.cos(turn));
  const around = Math.acos(clamp(-Math.tan(latitude) * Math.tan(up), -1, 1));
  return [turn > 0 ? 2 * Math.PI - around : around, up];
}
/** The button "Sun" runs from one hour to the other, starts after a moment and takes this long. */
export const SUN_RUN = { from: 7, to: 15.5, after: 900, ms: 5200 };
const SUN_PATH = Array.from({ length: 25 }, (_, i) => solar(6.35 + i * 0.4875));

/** Pins for a list of places, the nearest ones large and with a name. The further they are, the larger all of them. */
function pins(list, colour, named, small) {
  const reach = clamp(far(list[Math.min(named, list.length) - 1]) + 25, 150, 400), grow = reach / 175;
  return {
    reach, pins: list.map(([, x, y], i) => [x, y, colour, (i < named ? 1.25 : 0.7) * grow, (i < named ? 34 : 22) * grow]),
    marks: list.slice(0, named).map((p) => ({ x: p[1], y: p[2], z: (34 + 5 * 1.25) * grow, title: p[0], small: small(p) })),
  };
}
const nearby = (list, colour, named) => {
  if (!list?.length) return null;
  const sorted = nearest(list), { reach, pins: all, marks } = pins(sorted, colour, named, (p) => `${far(p)} m`);
  return { what: { pins: all, paths: [[sorted[0][1], sorted[0][2], colour]] }, marks, more: { reach } };
};

const SHOW = {
  night(places, house) {
    const noise = places.noise ?? (house.hm ? sampleNoise(house.hm) : null);
    return noise?.length ? { what: { noise }, marks: [] } : null;
  },
  sun: () => ({ what: { sun: SUN_PATH }, marks: [] }),
  // At a typed address (no baked hm) the pins are the four shops the panel lists, each with its name. The samples keep
  // the prototype's small pins further out.
  food: ({ shops }, house) => nearby(!shops || house.hm ? shops : nearest(shops).slice(0, 4), "#ff8a3d", 4),
  green: ({ parks }) => nearby(parks, "#4fa83d", 3),
  kids({ kitas = [], school }) {
    if (!kitas.length && !school) return null;
    const got = kitas.length ? pins(nearest(kitas), "#2fb8a0", 3, (p) => `${p[3]} places, ${far(p)} m`) : { reach: 150, pins: [], marks: [] };
    if (!school) return { what: { pins: got.pins }, marks: got.marks, more: { reach: got.reach } };
    const [name, x, y] = school, away = far(school), reach = away < 400 ? Math.max(got.reach, away + 20) : got.reach, grow = reach / 175;
    return {
      what: { pins: [...got.pins, [x, y, "#3d7bff", 1.5 * grow, 40 * grow]], paths: [[x, y, "#3d7bff"]] },
      marks: [...got.marks, { x, y, z: 44, title: name, small: `your school, ${away} m` }], more: { reach },
    };
  },
  work({ trip }) {
    if (!trip?.legs?.length) return null;
    const { legs } = trip, start = legs[0][2][0], goal = legs.at(-1)[2].at(-1), at = (stop) => stop.slice(2, 4);
    // a stop where the visitor changes the line is there once
    const stops = legs.flatMap(([, colour, list], i) => list.slice(i ? 1 : 0).map((stop) => ({ stop, colour })));
    return {
      what: {
        paths: [[...at(start), "#ffb52e"]], lines: legs.map(([, colour, list]) => [list.map(at), colour, 11]),
        dots: stops.map(({ stop, colour }) => [...at(stop), colour, stop === start ? 17 : stop === goal ? 46 : 13]),
      },
      marks: stops.map(({ stop }) => ({
        x: stop[2], y: stop[3], z: 8, title: stop[0], small: stop === start ? `${stop[1]} min on foot` : stop === goal ? `${stop[1]} min` : "",
        first: stop === start || stop === goal, edge: stop === goal,
      })).sort((a, b) => b.first - a.first),
      more: { stop: at(start), end: at(goal) },
    };
  },
  safety(places) {
    const area = pointsOf(places.area);
    if (!(area?.length > 2)) return null;
    const x = area.map((p) => p[0]), width = Math.max(9, (Math.max(...x) - Math.min(...x)) / 140);
    return { what: { area, lines: [[area, "#ffb52e", width]] }, marks: [{ x: 0, y: 0, z: 30, title: "The flat", small: "", first: true }], more: { area } };
  },
  money({ cost }, { at, top }) {
    if (!cost?.length) return null;
    let below = 0;
    const marks = cost.map(({ title, value, share }, i) => {
      const mark = { x: at[0], y: at[1], z: (below + share / 2) * (top - 3), title, small: `${value.toLocaleString("en-GB")} €`, side: i === 1 ? "left" : "right", first: true };
      below += share;
      return mark;
    });
    return { what: { stack: cost.map((c) => [c.share, c.colour]) }, marks };
  },
};

/** { what, marks, more }: what layers.js draws, the names on it, and what the camera needs for the view. Null without data. */
export function showOf(name, house, places = {}) {
  const got = SHOW[name]?.(places ?? {}, house);
  return got ? { more: {}, ...got } : null;
}
