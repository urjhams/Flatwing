// The one-off bake of Berlin's supermarkets and grocery shops from OpenStreetMap (scripts/bake_shops.mjs).
// Asked for by SPEC.md section 6 (shops from OpenStreetMap, baked, contributors credited).
import test from "node:test";
import assert from "node:assert/strict";
import { bake, QUERY } from "../../scripts/bake_shops.mjs";

const ANSWER = { elements: [
  { type: "node", lat: 52.5, lon: 13.42, tags: { shop: "supermarket", name: "Sample market", phone: "not kept" } },
  { type: "way", center: { lat: 52.501, lon: 13.421 }, tags: { shop: "grocery" } },
  { type: "relation", tags: { shop: "supermarket", name: "No place" } },
] };

// BH-003: every fact with a source. The list carries its date and its credit (SPEC.md section 8, data sources).
test("the bake asks once, keeps name, kind and place only, and writes the date and the credit", async () => {
  const asked = [];
  const out = await bake(async (url, options) => {
    asked.push([url, options]);
    return { ok: true, status: 200, json: async () => ANSWER };
  }, "2026-12-24");
  assert.equal(asked.length, 1);
  const [url, options] = asked[0];
  assert.match(url, /^https:\/\/overpass-api\.de\//);
  assert.ok(options.signal, "a timeout");
  assert.match(options.headers["User-Agent"], /^flatwing-bake/);
  assert.doesNotMatch(options.headers["User-Agent"], /@/);
  assert.equal(new URLSearchParams(options.body).get("data"), QUERY);
  assert.match(QUERY, /\[timeout:\d+\][^]*DE-BE[^]*supermarket\|grocery/);
  assert.equal(out.date, "2026-12-24");
  assert.match(out.credit, /© OpenStreetMap contributors/);
  assert.match(out.licence, /ODbL/);
  assert.deepEqual(out.shops.map(([name, kind]) => [name, kind]), [["Sample market", "supermarket"], ["", "grocery"]]);
  const [, , east, north] = out.shops[0];
  assert.ok(east > 390000 && east < 395000 && north > 5816000 && north < 5820000, `metres: ${east} ${north}`);
});

test("a refusal or an empty answer is an error, so nothing is written over the list", async () => {
  await assert.rejects(bake(async () => ({ ok: false, status: 429 }), "2026-12-24"), /429/);
  await assert.rejects(bake(async () => ({ ok: true, status: 200, json: async () => ({ elements: [], remark: "runtime error" }) }), "2026-12-24"), /no shops/);
});
