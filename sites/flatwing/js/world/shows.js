// What each button shows on the map, as plain data for layers.js: pins, paths, lines, dots, an area, the sun, a stack.
// No three.js in here. Every number comes from prototype/app.js (showOnMap, near, solar).
//
// places = {                       metres east and north of the middle of the neighbourhood
//   shops, parks: [[name, east, north], ...]
//   kitas:        [[name, east, north, places], ...]      school: [name, east, north]
//   trip:         { legs: [[line, colour, [[stop, minute, east, north], ...]], ...] }     the last stop is the goal
//   area:         [name, "east,north;east,north;..."] or a list of [east, north]
//   stops:        [[name, east, north], ...]               the stops the panel of the trip lists
//   numbered      true: a pin the panel lists carries the number of its row on its head
//   noise:        [[east, north, dB, side], ...]           side: "street", "yard" or "end". The samples have their own, without a side
//   walls:        { street, yard }                         the value of the noise figure (js/berlin.js): whether the street in front is calculated
//   names         { street, yard, compass }                what the panel calls the two walls (js/ui/noise.js). compass: the names say where they look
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

/** How far the picture reaches when a numbered pin this far away must be in it, with room for its head. */
const inView = (metres) => Math.min(metres * 1.15 + 25, 1000);

/** Pins for a list of places, the nearest ones large and with a name. The further they are, the larger all of them. all: the picture reaches to the last named one. */
function pins(list, colour, named, small, all = false) {
  const last = far(list[Math.min(named, list.length) - 1]);
  const reach = all && last > 375 ? inView(last) : clamp(last + 25, 150, 400), grow = reach / 175;
  return {
    reach, pins: list.map(([, x, y], i) => [x, y, colour, (i < named ? 1.25 : 0.7) * grow, (i < named ? 34 : 22) * grow]),
    marks: list.slice(0, named).map((p) => ({ x: p[1], y: p[2], z: (34 + 5 * 1.25) * grow, title: p[0], small: small(p) })),
  };
}
const nearby = (list, colour, named, numbered) => {
  if (!list?.length) return null;
  const sorted = nearest(list), { reach, pins: all, marks } = pins(sorted, colour, named, (p) => `${far(p)} m`, numbered);
  return { what: { pins: all, paths: [[sorted[0][1], sorted[0][2], colour]] }, marks, more: { reach } };
};

/**
 * The pins of the rows of a panel, in its order, get their row's number as a sixth value. Numbered heads that would cover
 * each other stand one above the other. marks: their names, which rise with them (a row without a name gives undefined).
 */
function numberRows(rows, marks, reach) {
  rows.forEach((pin, i) => {
    const [x, y] = pin, under = rows.slice(0, i).filter((other) => Math.hypot(other[0] - x, other[1] - y) < reach * 0.14);
    if (under.length) {
      const tall = Math.max(...under.map((other) => other[4])) + reach * 0.2;
      if (marks[i]) marks[i].z += tall - pin[4];
      pin[4] = tall;
    }
    pin[5] = i + 1;
  });
}

/**
 * What the camera of the trip has to be told (shot() in camera.js) so that all these places are in the picture too. It
 * looks at three quarters of the way to its `stop`, about as far around as the stop is away, with the goal ahead. So
 * the nearest such point is looked for, in every direction, from which the house and each place can be seen.
 */
function lookAt(places, [east, north]) {
  const long = Math.hypot(east, north) || 1, ahead = [east / long, north / long];
  for (let size = 120; size < 3000; size += 20) for (let i = 0; i < 24; i++) {
    const turn = (i * Math.PI) / 12, stop = [Math.cos(turn) * size, Math.sin(turn) * size];
    const seen = [[0, 0], ...places].every(([x, y]) => {
      const dx = x - stop[0] * 0.75, dy = y - stop[1] * 0.75, along = dx * ahead[0] + dy * ahead[1], aside = Math.abs(dx * ahead[1] - dy * ahead[0]);
      return aside <= size * 0.85 && along <= size * 1.3 && along >= -size * 1.6;
    });
    if (seen) return stop;
  }
  return places[0];
}

const SHOW = {
  // Only a street that is known to be calculated has values (D-018): otherwise its bars have none (null), and its figure is
  // only traffic from further away. So is the yard's then: its bars stay, and its name says no figure, unless a calculated road
  // runs at the back.
  night({ noise: given, walls, names: called = { street: "Street side", yard: "Yard side" } }, house) {
    const noise = given ?? (house.hm ? sampleNoise(house.hm) : null), known = walls?.street?.calculated === true;
    if (!noise?.length) return null;
    const rows = noise.map((row) => (row[3] === "street" && !known ? [row[0], row[1], null, row[3]] : row));
    const unknown = walls?.street && walls.street.calculated !== false ? "not checked" : "not calculated";
    const names = ["street", "yard"].flatMap((side) => {
      const mine = rows.filter((row) => row[3] === side), { db, faces } = walls?.[side] ?? {};
      if (!mine.length || !faces) return [];
      const middle = (k) => mine.reduce((sum, row) => sum + row[k], 0) / mine.length, high = Math.max(...mine.map((row) => (row[2] === null ? 6 : (row[2] - 26) / 2)));
      return [{ x: middle(0), y: middle(1), z: high + 2, title: called[side], small: [!called.compass && faces, known || walls[side].calculated === true ? `${db} dB` : unknown].filter(Boolean).join(", ") }];
    });
    return { what: { noise: rows }, marks: names };
  },
  sun: () => ({ what: { sun: SUN_PATH }, marks: [] }),
  // At a typed address (no baked hm) the pins are the four shops the panel lists, each with its name. The samples keep
  // the prototype's small pins further out.
  food({ shops, numbered }, house) {
    const got = nearby(!shops || house.hm ? shops : nearest(shops).slice(0, 4), "#ff8a3d", 4, numbered);
    if (got && numbered) numberRows(got.what.pins.slice(0, 4), got.marks, got.more.reach);
    return got;
  },
  green: ({ parks }) => nearby(parks, "#4fa83d", 3),
  kids({ kitas = [], school, numbered }) {
    if (!kitas.length && !school) return null;
    const got = kitas.length ? pins(nearest(kitas), "#2fb8a0", 3, (p) => `${p[3]} places, ${far(p)} m`, numbered) : { reach: 150, pins: [], marks: [] };
    if (!school) {
      if (numbered) numberRows(got.pins.slice(0, 3), got.marks, got.reach);
      return { what: { pins: got.pins }, marks: got.marks, more: { reach: got.reach } };
    }
    const [name, x, y] = school, away = far(school), listed = numbered && kitas.length > 0;
    const reach = away < 400 ? Math.max(got.reach, away + 20) : listed ? Math.max(got.reach, inView(away)) : got.reach, grow = reach / 175;
    const own = [x, y, "#3d7bff", 1.5 * grow, 40 * grow], ownMark = { x, y, z: 44, title: name, small: `your school, ${away} m` };
    // The panel lists the school first, and has no rows without a Kita.
    if (listed) {
      ownMark.z = own[4] + 5 * own[3]; // at the top of its pin, as the names of the Kitas
      numberRows([own, ...got.pins.slice(0, 3)], [ownMark, ...got.marks], reach);
    }
    return { what: { pins: [...got.pins, own], paths: [[x, y, "#3d7bff"]] }, marks: [...got.marks, ownMark], more: { reach } };
  },
  work({ trip, stops: around, numbered }) {
    const near = around?.length ? pins(nearest(around), "#8db4ff", around.length, (p) => `${far(p)} m`) : null;
    if (near && numbered) numberRows(near.pins, near.marks, near.reach);
    if (!trip?.legs?.length) {
      if (!near) return null;
      const end = near.pins[0].slice(0, 2); // no goal: the camera looks towards the nearest stop
      return { what: { pins: near.pins }, marks: near.marks, more: { stop: lookAt(near.pins, end), end } };
    }
    const { legs } = trip, start = legs[0][2][0], goal = legs.at(-1)[2].at(-1), at = (stop) => stop.slice(2, 4);
    // a stop where the visitor changes the line is there once
    const stops = legs.flatMap(([, colour, list], i) => list.slice(i ? 1 : 0).map((stop) => ({ stop, colour })));
    // The stop where the trip begins has one name, with the minutes on foot, above its pin when it is a listed one.
    const own = near?.marks.find((m) => m.title === start[0] && Math.hypot(m.x - start[2], m.y - start[3]) < 150);
    const others = near?.marks.filter((m) => m !== own) ?? [];
    const order = (m) => (m.first ? 0 : m.title === own?.title ? 1 : others.includes(m) ? 2 : 3); // who gets the room first
    return {
      what: {
        ...(near && { pins: near.pins }),
        paths: [[...at(start), "#ffb52e"]], lines: legs.map(([, colour, list]) => [list.map(at), colour, 11]),
        dots: stops.map(({ stop, colour }) => [...at(stop), colour, stop === start ? 17 : stop === goal ? 46 : 13]),
      },
      marks: stops.map(({ stop }) => ({
        ...(own && stop === start ? { x: own.x, y: own.y, z: own.z } : { x: stop[2], y: stop[3], z: 8 }), title: stop[0], small: stop === start ? `${stop[1]} min on foot` : stop === goal ? `${stop[1]} min` : "",
        first: (stop === start && !own) || stop === goal, edge: stop === goal, // a numbered pin can do without its name
      })).concat(others).sort((a, b) => order(a) - order(b)),
      more: { stop: near ? lookAt([at(start), ...near.pins], at(goal)) : at(start), end: at(goal) },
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
