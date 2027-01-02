// node sites/flatwing/js/world/bake_ground.mjs [<folder>]: streets and trees around the three sample houses, into ground_data.js.
// From the open data of the City of Berlin (gdi.berlin.de, Datenlizenz Deutschland Zero 2.0): the carriageways of the
// street survey of 2014 and 2015, and the register of trees. Run it by hand. With a folder it reads the answers saved there
// as <sample>_<layer>.json, without one it asks the city.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ShapeUtils, Vector2 } from "three";
import { HOMES, sampleBoxes, sampleRoofs } from "./houses.js";
import { covers } from "./shapes.js";

const LAYERS = { cm_fahrbahn: "strassenbefahrung", strassenbaeume: "baumbestand", anlagenbaeume: "baumbestand" };
const REACH = { cm_fahrbahn: 250, strassenbaeume: 150, anlagenbaeume: 150 }; // metres to each side
const LOOSE = 0.6; // metres a street's edge may move when its outline gets fewer corners
const MOST_TREES = 80; // of a house: the nearest
const dm = (metres) => Math.round(metres * 10);

export const urlOf = (layer, [e, n], r = REACH[layer]) => `https://gdi.berlin.de/services/wfs/${LAYERS[layer]}?${new URLSearchParams({ service: "WFS", version: "2.0.0", request: "GetFeature", typeNames: `${LAYERS[layer]}:${layer}`, outputFormat: "application/json", srsName: "EPSG:25833", count: 5000, bbox: `${e - r},${n - r},${e + r},${n + r},EPSG:25833` })}`;

/** An outline with fewer corners (Douglas and Peucker). */
function simple(line) {
  const [a, b] = [line[0], line.at(-1)], dx = b[0] - a[0], dy = b[1] - a[1], long = Math.hypot(dx, dy);
  let far = 0, at = 0;
  line.forEach((p, i) => { const off = long ? Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / long : Math.hypot(p[0] - a[0], p[1] - a[1]); if (off > far) { far = off; at = i; } });
  return far > LOOSE ? [...simple(line.slice(0, at + 1)).slice(0, -1), ...simple(line.slice(at))] : [a, b];
}

/** The carriageways as triangles: points [east, north, ...] in tenths of a metre from the middle, and three places for each. */
export function streetsOf(features, [east, north]) {
  const points = [], faces = [];
  for (const { geometry } of features) for (const rings of geometry.coordinates) {
    const [outline, ...holes] = rings.map((ring) => simple(ring.map(([e, n]) => [e - east, n - north])).slice(0, -1)).filter((ring, i) => i === 0 || ring.length > 2);
    if (outline.length < 3) continue;
    const first = points.length / 2, flat = [outline, ...holes].map((ring) => ring.map((p) => new Vector2(...p)));
    if (ShapeUtils.isClockWise(flat[0])) flat[0].reverse();
    for (const hole of flat.slice(1)) if (!ShapeUtils.isClockWise(hole)) hole.reverse();
    for (const three of ShapeUtils.triangulateShape(flat[0], flat.slice(1))) faces.push(...three.map((i) => first + i));
    for (const p of flat.flat()) points.push(dm(p.x), dm(p.y));
  }
  return { points, faces };
}

/**
 * The trees with a height and a crown in the register, nearest first: [east, north, height, crown] in tenths of a metre.
 * None inside a house, and none between the camera and the flat's house (D-056).
 */
export function treesOf(features, house, [east, north]) {
  const inBox = ({ x, y, w, d, a }, e, n) => { const u = e - x, v = n - y; return Math.abs(u * Math.cos(a) + v * Math.sin(a)) < w / 2 && Math.abs(v * Math.cos(a) - u * Math.sin(a)) < d / 2; };
  const boxes = sampleBoxes(house.hm), roofs = sampleRoofs(house.hm), to = [Math.sin(house.yaw), -Math.cos(house.yaw)];
  return features.map(({ geometry: { coordinates: [e, n] }, properties: p }) => [e - east, n - north, p.baumhoehe, p.kronedurch]).filter(([e, n, high, crown]) => {
    const x = e - house.at[0], y = n - house.at[1], ahead = x * to[0] + y * to[1], aside = Math.abs(x * to[1] - y * to[0]);
    return high > 2 && crown > 1 && !(ahead > 0 && ahead < 95 && aside < 30) && !boxes.some((box) => inBox(box, e, n)) && !roofs.some((outline) => covers({ outline, holes: [] }, e, n));
  }).sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1])).slice(0, MOST_TREES).flatMap((tree) => tree.map(dm));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const folder = process.argv[2], out = {};
  for (const house of Object.values(HOMES)) {
    const middle = house.km.map((km) => km * 1000), got = {};
    for (const layer of Object.keys(LAYERS)) {
      const answer = folder ? JSON.parse(readFileSync(join(folder, `${house.id}_${layer}.json`), "utf8")) : await (await fetch(urlOf(layer, middle))).json();
      if (answer.features.length < answer.numberMatched) throw new Error(`${layer} of ${house.id} is not whole`);
      got[layer] = answer.features;
    }
    out[house.id] = { streets: streetsOf(got.cm_fahrbahn, middle), trees: treesOf([...got.strassenbaeume, ...got.anlagenbaeume], house, middle) };
  }
  const day = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
  writeFileSync(new URL("ground_data.js", import.meta.url), `// Streets and trees around the three sample houses, read on ${day} by bake_ground.mjs. City of Berlin, gdi.berlin.de:
// carriageways of the street survey (strassenbefahrung, 2014 and 2015), register of trees (baumbestand).
// Datenlizenz Deutschland Zero 2.0, https://www.govdata.de/dl-de/zero-2-0. Tenths of a metre from the middle of the sample.
export const GROUND = {
${Object.entries(out).map(([id, one]) => `  ${id}: ${JSON.stringify(one)},`).join("\n")}
};
`);
  for (const [id, { streets, trees }] of Object.entries(out)) console.log(id, streets.faces.length / 3, "triangles of street,", trees.length / 4, "trees");
}
