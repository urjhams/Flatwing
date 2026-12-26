// The one-off bake of Berlin's street names from the city's address register (scripts/bake_streets.mjs).
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bake, fromService, main } from "../../../../scripts/bake_streets.mjs";

const row = (str_name, str_nr, plz, ort_name, hnr = 1) => ({ type: "Feature", properties: { str_name, str_nr, plz, ort_name, hnr } });
const REGISTER = [
  row("Schloßstraße", "03975", "13467", "Hermsdorf"),
  row("Ahornweg", "00002", "12589", "Rahnsdorf"),
  row("Schloßstraße", "03974", "12163", "Steglitz"),
  row("Schloßstraße", "03974", "12165", "Steglitz", 2),
  row("Schloßstraße", "03974", "12203", "Lichterfelde", 3),
  row("Schloßstraße", "03974", "12163", "Steglitz", 4),
];
const page = (features, numberMatched = features.length) => ({ type: "FeatureCollection", features, numberMatched, timeStamp: "2026-12-24T23:30:00Z" });

// BH-003: every fact with a source. The list carries its date, its source and its licence.
test("the bake keeps one row per street key, with its districts and postcodes, and says where it is from", () => {
  const out = bake(REGISTER, "2026-12-25");
  assert.equal(out.date, "2026-12-25");
  assert.match(out.source, /gdi\.berlin\.de\/services\/wfs\/adressen_berlin/);
  assert.match(out.licence, /Datenlizenz Deutschland Zero 2\.0/);
  assert.deepEqual(out.fields, ["name", "str_nr", "districts", "postcodes"]);
  const named = out.streets.map(([name, key, districts, plz]) => [name, key, districts.map((i) => out.districts[i]), plz]);
  assert.deepEqual(named, [
    ["Ahornweg", "00002", ["Rahnsdorf"], [12589]],
    ["Schloßstraße", "03974", ["Lichterfelde", "Steglitz"], [12163, 12165, 12203]],
    ["Schloßstraße", "03975", ["Hermsdorf"], [13467]],
  ]);
});

test("a register with no street is an error, so nothing is written over the list", () => {
  assert.throws(() => bake([], "2026-12-25"), /no street/);
});

test("the service is paged through in a fixed order, asking for the four fields only", async () => {
  const asked = [];
  const out = await fromService(async (url) => {
    asked.push(new URL(url));
    const start = +asked.at(-1).searchParams.get("startIndex");
    return { ok: true, status: 200, json: async () => page(REGISTER.slice(start, start + 4), 6) };
  }, 4);
  assert.equal(out.features.length, 6);
  assert.equal(out.timeStamp, "2026-12-24T23:30:00Z");
  assert.deepEqual(asked.map((u) => u.searchParams.get("startIndex")), ["0", "4"]);
  assert.equal(asked[0].origin + asked[0].pathname, "https://gdi.berlin.de/services/wfs/adressen_berlin");
  assert.equal(asked[0].searchParams.get("typeNames"), "adressen_berlin:adressen_berlin");
  assert.equal(asked[0].searchParams.get("propertyName"), "str_name,str_nr,plz,ort_name");
  assert.equal(asked[0].searchParams.get("sortBy"), "adressid");
  assert.equal(asked[0].searchParams.get("count"), "4");
});

test("a refusal or a register that comes back short is an error", async () => {
  await assert.rejects(fromService(async () => ({ ok: false, status: 503 }), 4), /503/);
  await assert.rejects(fromService(async () => ({ ok: true, status: 200, json: async () => page(REGISTER.slice(0, 2), 6) }), 4), /2 of 6/);
});

test("given a local copy it writes the list, one street on a line, dated by the copy, and asks nobody", async () => {
  const dir = mkdtempSync(join(tmpdir(), "streets-"));
  const copy = join(dir, "register.json");
  const target = join(dir, "streets.json");
  writeFileSync(copy, JSON.stringify(page(REGISTER)));
  const report = await main([copy], () => assert.fail("asked the service"), target);
  const text = readFileSync(target, "utf8");
  assert.equal(JSON.parse(text).date, "2026-12-25", "23:30 UTC is the next day in Berlin");
  assert.equal(text.split("\n").filter((line) => line.startsWith('["')).length, 3);
  assert.match(report, /3 streets.*bytes.*gzipped/);
});

test("without a path it reads the service", async () => {
  const target = join(mkdtempSync(join(tmpdir(), "streets-")), "streets.json");
  await main([], async () => ({ ok: true, status: 200, json: async () => page(REGISTER) }), target);
  assert.equal(JSON.parse(readFileSync(target, "utf8")).streets.length, 3);
});
