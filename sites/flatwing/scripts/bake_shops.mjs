// node scripts/bake_shops.mjs: asks the public Overpass service of OpenStreetMap once for the supermarkets and
// grocery shops of Berlin and writes data/baked/shops.json. The page reads that file and never calls the service.
// The service's fair use: one request, a plain User-Agent, a time limit. Run it by hand, not in a loop.
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { toMetres } from "../js/berlin.js";

const SERVICE = "https://overpass-api.de/api/interpreter";
export const QUERY = '[out:json][timeout:120];area["ISO3166-2"="DE-BE"]->.berlin;nwr["shop"~"^(supermarket|grocery)$"](area.berlin);out center tags;';

/** The file's content: each shop as [name, kind, east, north], metres in EPSG:25833. */
export async function bake(ask, date) {
  const reply = await ask(SERVICE, {
    method: "POST",
    headers: { "User-Agent": "flatwing-bake/1 (one-off data bake)", "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ data: QUERY }).toString(),
    signal: AbortSignal.timeout(180_000),
  });
  if (!reply.ok) throw new Error(`Overpass answered ${reply.status}`);
  const { elements = [] } = await reply.json();
  const shops = elements.flatMap(({ lat, lon, center, tags }) => {
    const at = center ?? { lat, lon };
    return at.lat === undefined ? [] : [[tags.name ?? "", tags.shop, ...toMetres(at.lat, at.lon).map(Math.round)]];
  });
  if (!shops.length) throw new Error("Overpass gave no shops");
  return { date, credit: "© OpenStreetMap contributors", licence: "Open Database License (ODbL) 1.0, https://www.openstreetmap.org/copyright", crs: "EPSG:25833", shops };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const out = await bake(fetch, new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" }));
  const file = new URL("../data/baked/shops.json", import.meta.url);
  // One shop on one line, so that a new bake reads well in a diff.
  writeFileSync(file, `${JSON.stringify({ ...out, shops: [] }).slice(0, -3)}[\n${out.shops.map((s) => JSON.stringify(s)).join(",\n")}\n]}\n`);
  console.log(`${out.shops.length} shops written`);
}
