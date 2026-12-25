// node scripts/bake_night.mjs: asks the public Overpass service of OpenStreetMap once for Berlin's bars, pubs and clubs and
// once for its streets with cobblestones, and writes data/baked/night.json. The page reads that file and never calls the
// service. The service's fair use: two requests with a pause between them, a plain User-Agent, a time limit. Run it by
// hand, not in a loop.
import { writeFileSync } from "node:fs";
import { setTimeout as pause } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { toMetres } from "../js/berlin.js";

const SERVICE = "https://overpass-api.de/api/interpreter", PAUSE = 30_000;
const BERLIN = '[out:json][timeout:170];area["ISO3166-2"="DE-BE"]->.berlin;';
export const QUERIES = [
  `${BERLIN}nwr["amenity"~"^(bar|pub|nightclub)$"](area.berlin);out center tags;`,
  // Roads for cars only: a cobbled footway beside an asphalt road makes no noise at night.
  `${BERLIN}way["highway"~"^(primary|secondary|tertiary|unclassified|residential|living_street)$"]["surface"~"^(cobblestone|sett|unhewn_cobblestone)$"]["name"](area.berlin);out tags geom;`,
];

/** A line without the points that lie within 2 m of the straight way between its bends. */
export function thin(line) {
  const [a, b] = [line[0], line.at(-1)], dx = b[0] - a[0], dy = b[1] - a[1], long = dx * dx + dy * dy || 1;
  let far = 2, at = 0;
  line.forEach(([x, y], i) => {
    const k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / long)), off = Math.hypot(x - a[0] - k * dx, y - a[1] - k * dy);
    if (off > far) [far, at] = [off, i];
  });
  return at ? [...thin(line.slice(0, at + 1)), ...thin(line.slice(at)).slice(1)] : [a, b];
}

async function read(ask, query) {
  const reply = await ask(SERVICE, {
    method: "POST",
    headers: { "User-Agent": "one-off-data-bake/1", "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ data: query }).toString(),
    signal: AbortSignal.timeout(180_000),
  });
  if (!reply.ok) throw new Error(`Overpass answered ${reply.status}`);
  const { elements = [] } = await reply.json();
  if (!elements.length) throw new Error("Overpass gave nothing");
  return elements;
}

/**
 * The file's content, in metres in EPSG:25833. bars: [kind, east, north]. cobbles: for each street name its lines, each as
 * its first corner and then the way to every next one: [east, north, dx, dy, ...].
 */
export async function bake(ask, date, wait = pause) {
  const places = await read(ask, QUERIES[0]);
  await wait(PAUSE);
  const streets = await read(ask, QUERIES[1]);
  const metres = ({ lat, lon }) => toMetres(lat, lon).map(Math.round);
  const bars = places.flatMap(({ lat, lon, center, tags }) => { const at = center ?? { lat, lon }; return at.lat === undefined ? [] : [[tags.amenity, ...metres(at)]]; });
  const cobbles = {};
  for (const { tags, geometry } of streets) {
    if (!tags?.name || !(geometry?.length > 1)) continue;
    const line = thin(geometry.map(metres));
    (cobbles[tags.name] ??= []).push(line.flatMap(([x, y], i) => (i ? [x - line[i - 1][0], y - line[i - 1][1]] : [x, y])));
  }
  return { date, credit: "© OpenStreetMap contributors", licence: "Open Database License (ODbL) 1.0, https://www.openstreetmap.org/copyright", crs: "EPSG:25833", bars, cobbles };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { bars, cobbles, ...head } = await bake(fetch, new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" }));
  // One place and one street on a line, in a fixed order, so that a new bake reads well in a diff.
  const rows = bars.map((bar) => JSON.stringify(bar)).sort(), streets = Object.keys(cobbles).sort().map((name) => `${JSON.stringify(name)}:${JSON.stringify(cobbles[name])}`);
  writeFileSync(new URL("../data/baked/night.json", import.meta.url), `${JSON.stringify(head).slice(0, -1)},"bars":[\n${rows.join(",\n")}\n],"cobbles":{\n${streets.join(",\n")}\n}}\n`);
  console.log(`${bars.length} bars, pubs and clubs and ${streets.length} streets with cobblestones written`);
}
