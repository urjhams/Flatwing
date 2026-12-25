// Which walls of a house the page shows for the night and the sun, what they are called, and which of them has a night
// figure of its own (D-018, D-019). No DOM. The figures themselves come from ../berlin.js and ../walls.js.
import * as berlin from "../berlin.js";
import { streetIn } from "../night_hints.js";
import { normalise } from "../streets.js";
import { inRing } from "../sun.js";
import { wallsOf } from "../walls.js";

/**
 * The night noise of an address, with `mapped`: the city calculated a part of the address's own street near the house. Where
 * no road runs in front of the entrance wall, the page may then not say that the city left the street out.
 */
export async function noiseFor({ at, label }, get) {
  let roads = [];
  const figure = await berlin.nightNoise(at, async (url) => {
    const answer = await get(url);
    const lines = (answer?.features ?? []).filter(({ properties: p }) => p?.kfz > 0 && p.str_name);
    if (lines.length) roads = lines.map((f) => normalise(f.properties.str_name));
    return answer;
  });
  return roads.includes(normalise(streetIn(label))) ? { ...figure, mapped: true } : figure;
}

/** Why the night of a flat is not compared (D-018), as the end of a sentence about it. Only what is so: a street can be in the city's map and not in front of the house. */
export function whyNotCompared({ value: { street }, mapped }) {
  if (street === null) return "the city has no point on its wall towards the entrance";
  if (street && street.calculated !== false) return "the road data could not be read";
  return mapped ? "no road that the city calculated runs in front of it" : "the city did not calculate the noise of its street";
}

/** The two walls of a night figure. A sample has only its two figures from flats.js, and the city calculated its street. */
export const sidesOf = ({ quiet, loud, street = null, yard = null }, sample) => (sample ? { yard: { db: quiet, calculated: false }, street: { db: loud, calculated: true } } : { street, yard });

/** The figure of this wall is the wall's own: its road is calculated, or it is the back of a house whose street is. */
export const isKnown = (sides, side) => sides[side] != null && (sides.street?.calculated === true || sides[side].calculated === true);

/**
 * What the page says of each wall at night, the same in the panel, on the flat map and in the 3D: { street, yard }, each
 * { name, db, known, said }. known: the figure is the wall's own. said: its dB, or why it has none (D-018). end: the walls
 * between the two. The panel has no line for them, and without the street's road they too have only traffic from further away.
 * value: of a night figure, names: from wallNames().
 */
export function nightWalls(value, names, sample) {
  const sides = sidesOf(value ?? {}, sample), none = sides.street && sides.street.calculated !== false ? "not checked" : "not calculated";
  const wall = (side) => { const known = isKnown(sides, side), db = sides[side]?.db ?? null; return { name: names[side], db, known, said: known ? `${db} dB` : none }; };
  return { street: wall("street"), yard: wall("yard"), end: { known: sides.street?.calculated === true } };
}

/** No other house is built against this one. A neighbour can touch only a part of a wall, so each is tried in three places. */
export function standsFree({ outline, around }) {
  return !wallsOf(outline).filter((w) => w.long >= 3).some(({ a, b, out }) => [0.2, 0.5, 0.8].some((k) => {
    const near = a.map((v, i) => v + (b[i] - v) * k + out[i] * 0.5);
    return around.some((house) => inRing(near, house.outline));
  }));
}

const WINDS = { N: "North", NE: "North-east", E: "East", SE: "South-east", S: "South", SW: "South-west", W: "West", NW: "North-west" };
const ACROSS = { N: "S", NE: "SW", E: "W", SE: "NW", S: "N", SW: "NE", W: "E", NW: "SE" };

/**
 * What the two walls are called: { street, yard, compass }. By compass word where "street" and "yard" could mislead
 * (D-019): the street in front has no figure, the back is louder, or the house stands free.
 */
export function wallNames(flat) {
  const value = flat.sample ? undefined : flat.city?.noise?.value, { street, yard } = value ?? {}, ground = flat.city?.house?.value?.ground;
  const faces = street?.faces ?? ACROSS[yard?.faces];
  const unclear = value && (street?.calculated !== true || yard?.db > street.db || (ground && !value.next && standsFree(ground)));
  if (!faces || !unclear) return { street: "Street wall", yard: "Yard wall", compass: false };
  return { street: `${WINDS[faces]} wall`, yard: `${WINDS[ACROSS[faces]]} wall`, compass: true };
}
