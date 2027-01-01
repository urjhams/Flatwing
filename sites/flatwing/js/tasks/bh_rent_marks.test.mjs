import assert from "node:assert/strict";
import { test } from "../../../../scripts/waiting.mjs";
import { readFileSync } from "node:fs";
import { rentCheck } from "../rent.js";
import { askingRents } from "../rent_sources.js";

const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const table = json("../../data/baked/mietspiegel2026.json");
const invented = json("../../tests/fixtures/rent/asking_rents_invented.json");
const rpc = (inner) => JSON.stringify({ result: { content: [{ type: "text", text: JSON.stringify(inner) }] }, jsonrpc: "2.0", id: 1 });
/** A stand-in for fetch that answers with the invented asking rents: 11 and 33 euros per m². */
const post = async (url, init) => {
  const inner = JSON.parse(init.body).params.name === "berlin_districts" ? { success: true, data: invented.districts } : invented.market;
  return { ok: true, status: 200, text: async () => rpc(inner) };
};
const near = () => askingRents("Kreuzberg", { post, visit: {} });
const check = (cold_rent, built = 1900) => rentCheck({ cold_rent, area: 72, wohnlage: "einfach", built, part: "West" }, table);
const marks = async (...args) => (await import("./rent_marks.js")).rentMarks(...args);

test("BH-230 the flat's bar stands between two marks, each with its source and date", async () => {
  const official = check(1000);
  const result = await marks(official, await near());
  assert.equal(result.bar.eur_month, 1000);
  const [range, asked] = result.marks;
  assert.deepEqual([range.name, range.known, range.from, range.to], ["official range", true, official.range.low.eur_month, official.range.high.eur_month]);
  assert.deepEqual([range.source, range.date], [official.range.low.source, official.range.low.date]);
  assert.deepEqual([asked.name, asked.known, asked.from, asked.to], ["GUTHMANN asking rents", true, 11 * 72, 33 * 72]);
  assert.match(asked.source, /GUTHMANN/);
  assert.equal(asked.date, "2026-11-11");
});

test("BH-231 code says where the bar stands against each mark, the same on every run", async () => {
  const { rentMarks } = await import("./rent_marks.js");
  const rents = await near();
  for (const [rent, position] of [[5000, "above"], [100, "below"], [800, "inside"]]) {
    const first = rentMarks(check(rent), rents);
    assert.deepEqual(first.marks.map((mark) => mark.position), [position, position]);
    assert.deepEqual(rentMarks(check(rent), rents), first);
  }
  assert.ok(rentMarks.length <= 2, "it takes the official check and the asking rents, and no model");
});

test("BH-232 a mark that is not known is said to be not known, with why, and no figure", async () => {
  const down = { reason: "GUTHMANN did not answer in 8 seconds." };
  for (const rents of [down, null]) {
    const [range, asked] = (await marks(check(1000), rents)).marks;
    assert.equal(range.known, true);
    assert.deepEqual([asked.known, asked.from, asked.to], [false, undefined, undefined]);
    assert.ok(asked.why.length > 0);
    if (rents) assert.ok(asked.why.includes(rents.reason));
  }
  // a house of 2027: the table holds no range for it. A flat with no year gets a wide range, and that counts as known
  const failed = check(1000, 2027);
  assert.equal(failed.ok, false);
  const result = await marks(failed, await near());
  const [range, asked] = result.marks;
  assert.deepEqual([range.known, range.from, range.to], [false, undefined, undefined]);
  assert.ok(range.why.includes(failed.reason));
  assert.deepEqual([asked.known, asked.from, result.bar.eur_month], [true, 11 * 72, 1000]);
});
