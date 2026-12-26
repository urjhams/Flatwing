// node scripts/bake_stops.mjs: asks the timetable service once for each of the three samples which stops are near its
// house, and writes data/baked/sample_stops.js. An added address asks the same question when it is looked up (berlin.js).
// The service allows 100 requests a minute. Run it by hand, not in a loop.
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { nearbyUrl, stopName, stopsAround, TIMETABLE, toMetres } from "../js/berlin.js";
import { PLACES } from "../js/ui/sample_places.js";
import { HOMES } from "../js/world/houses.js";

/** Longitude and latitude of a place in the city's metres: closer with every round, until it is within a millimetre. */
export function toLonLat([east, north]) {
  let lon = 13.4, lat = 52.5;
  for (let i = 0; i < 20; i++) {
    const [x, y] = toMetres(lat, lon);
    lon += (east - x) / 67_800;
    lat += (north - y) / 111_300;
  }
  return [lon, lat];
}

/**
 * The file's content: { source, date, stops: { sample: { value, places } } }, as berlin.js gives them for an address.
 * A sample's place is known to 10 m only (HOMES), so the stop where its trip begins, whose offset from the house is
 * known, says where the house is.
 */
export async function bake(ask, date) {
  const stops = {};
  for (const [id, { km }] of Object.entries(HOMES)) {
    const reply = await ask(nearbyUrl(toLonLat(km.map((k) => k * 1000)), 700), { headers: { "User-Agent": "flatwing-bake/1 (one-off data bake)" }, signal: AbortSignal.timeout(30_000) });
    if (!reply.ok) throw new Error(`The timetable service answered ${reply.status}`);
    const answer = await reply.json();
    const [first, , east, north] = PLACES[id].trip.legs[0][2][0];
    const start = answer.find((s) => stopName(s.name) === first);
    if (!start) throw new Error(`${first} is not among the stops near ${id}`);
    const [x, y] = toMetres(start.location.latitude, start.location.longitude);
    const found = stopsAround(answer, [x - east, y - north]);
    stops[id] = { value: found.map(({ name, metres, lines }) => ({ name, metres, lines })), places: found.map(({ name, where }) => [name, ...where]) };
  }
  return { source: TIMETABLE, date, stops };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { stops, ...from } = await bake(fetch, new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" }));
  // A module, not JSON: the views draw a sample at once, without waiting for a file.
  const rows = Object.entries(stops).map(([id, s]) => `    ${id}: ${JSON.stringify(s)},`).join("\n");
  writeFileSync(new URL("../data/baked/sample_stops.js", import.meta.url), `// Written by scripts/bake_stops.mjs. Offsets in metres from the house: east, north.
export const SAMPLE_STOPS = {
  source: ${JSON.stringify(from.source)},
  date: ${JSON.stringify(from.date)},
  stops: {
${rows}
  },
};
`);
  console.log(`${Object.values(stops).map((s) => s.value.length).join(", ")} stops written`);
}
