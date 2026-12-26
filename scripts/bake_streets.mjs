// node scripts/bake_streets.mjs [register.json]: turns Berlin's address register into the street list the matcher reads,
// sites/flatwing/data/baked/streets.json. With a path it reads a local copy (GeoJSON, as the WFS gives it). Without one
// it pages through the city's WFS. Run it by hand. Data: Datenlizenz Deutschland Zero 2.0.
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

const SERVICE = "https://gdi.berlin.de/services/wfs/adressen_berlin";
const TARGET = new URL("../sites/flatwing/data/baked/streets.json", import.meta.url);
const berlinDay = (time) => new Date(time).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });

/** The file's content: one [name, str_nr, district indexes, postcodes] per street key of the register. */
export function bake(features, date) {
  const byKey = new Map();
  for (const { properties: p } of features) {
    const street = byKey.get(p.str_nr) ?? byKey.set(p.str_nr, { name: p.str_name, districts: new Set(), postcodes: new Set() }).get(p.str_nr);
    street.districts.add(p.ort_name);
    street.postcodes.add(+p.plz);
  }
  if (!byKey.size) throw new Error("The register gave no street");
  const districts = [...new Set(features.map((f) => f.properties.ort_name))].sort((a, b) => a.localeCompare(b, "de"));
  const streets = [...byKey]
    .sort(([keyA, a], [keyB, b]) => a.name.localeCompare(b.name, "de") || keyA.localeCompare(keyB))
    .map(([key, s]) => [s.name, key, [...s.districts].map((d) => districts.indexOf(d)).sort((a, b) => a - b), [...s.postcodes].sort((a, b) => a - b)]);
  return {
    date,
    source: `Address register of the City of Berlin (Adressen Berlin), ${SERVICE}`,
    licence: "Datenlizenz Deutschland Zero 2.0, https://www.govdata.de/dl-de/zero-2-0",
    fields: ["name", "str_nr", "districts", "postcodes"],
    districts,
    streets,
  };
}

/** The whole register from the city's service, page by page in a fixed order. A short answer is an error. */
export async function fromService(get, size = 50_000) {
  const features = [];
  let first;
  for (;;) {
    const query = new URLSearchParams({
      service: "WFS", version: "2.0.0", request: "GetFeature", typeNames: "adressen_berlin:adressen_berlin", outputFormat: "application/json",
      propertyName: "str_name,str_nr,plz,ort_name", sortBy: "adressid", count: size, startIndex: features.length,
    });
    const reply = await get(`${SERVICE}?${query}`, { signal: AbortSignal.timeout(120_000) });
    if (!reply.ok) throw new Error(`The register answered ${reply.status}`);
    const page = await reply.json();
    first ??= page;
    for (const feature of page.features) features.push(feature);
    if (page.features.length < size) break;
  }
  if (features.length < first.numberMatched) throw new Error(`The register gave only ${features.length} of ${first.numberMatched} addresses`);
  return { features, timeStamp: first.timeStamp };
}

/** Bakes from the copy at argv[0], or from the service, writes the list and returns a line on its size. */
export async function main(argv, get, target = TARGET) {
  const register = argv[0] ? JSON.parse(readFileSync(argv[0], "utf8")) : await fromService(get);
  const out = bake(register.features, berlinDay(register.timeStamp ?? Date.now()));
  // One street on one line, so that a new bake reads well in a diff.
  const text = `${JSON.stringify({ ...out, streets: [] }).slice(0, -3)}[\n${out.streets.map((s) => JSON.stringify(s)).join(",\n")}\n]}\n`;
  writeFileSync(target, text);
  return `${out.streets.length} streets from ${register.features.length} addresses, ${Buffer.byteLength(text)} bytes, ${gzipSync(text).length} bytes gzipped`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) console.log(await main(process.argv.slice(2), fetch));
