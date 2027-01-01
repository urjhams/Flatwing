// BH-179: F1 on the three samples against the expected table. The model is a stand-in that hands back the table's lines.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "../../../../../scripts/waiting.mjs";
import { houseFrom } from "../../world/houses.js";
import { dataOf, sampleOf } from "../check/fixtures/sample_data.mjs";

const { samples } = JSON.parse(readFileSync(new URL("../../../flows/fixtures/expected_table.json", import.meta.url), "utf8"));
// The fixture building of the world tests.
const E = 400000, N = 5800000;
const outline = [[E - 10, N - 6], [E + 10, N - 6], [E + 10, N + 6], [E - 10, N + 6]];
const house = houseFrom({ id: "h1", centre: [E, N], outline, floors: 5, floor: 2, street: [0, -1] });
const COMPARED = ["quote", "kind", "place", "result", "source", "date"];

test("BH-179 on the three samples Read the listing gives exactly the results of the expected table", async () => {
  const { readListing } = await import("./read_listing.js");
  const { checkClaims } = await import("../check/check_claims.js");
  const { pinsOf } = await import("../../world/pins.js");
  for (const [ref, sample] of Object.entries(samples)) {
    const lines = sample.F1.filter((line) => line.status !== "open");
    const flat = sampleOf(ref);
    for (const words of sample.text_holds) assert.ok(flat.text.includes(words), `${ref}: the text lacks ${words}`);
    if (ref === "WS-101") assert.ok(flat.text.split("\n").includes("Erbaut: 1925"));

    const model = async function* () { for (const { expect: { quote, kind, place } } of lines) yield { quote, kind, place }; };
    const read = await readListing(flat.text, { model });
    assert.equal(read.by, "model", ref);
    const things = Object.fromEntries(lines.filter((l) => l.expect.thing).map((l) => [l.expect.quote, l.expect.thing]));
    const checked = checkClaims(read.claims, await dataOf(flat, { things }));
    const { pins, aboutYou } = pinsOf(house, 2, checked);

    for (const { id, expect } of lines) {
      const same = (c) => c.quote === expect.quote && c.kind === expect.kind;
      const got = checked.find(same);
      assert.ok(got, `${id}: no such claim`);
      for (const [key, want] of Object.entries(expect)) {
        if (COMPARED.includes(key)) assert.equal(got[key], want, `${id} ${key}`);
        else if (key === "source_holds") for (const word of want) assert.ok(got.source.includes(word), `${id}: source ${got.source} lacks ${word}`);
        else if (key === "pinned") assert.equal((want ? pins.map((p) => p.claim) : aboutYou).some(same), true, `${id} pinned ${want}`);
        else assert.ok(key === "thing" || key.startsWith("page_"), `${id}: the test does not hold ${key}`);
      }
      if (expect.result === "ask") for (const key of ["source", "date"]) if (!(key in expect)) assert.equal(got[key], undefined, `${id} ${key}`);
    }
  }
});
