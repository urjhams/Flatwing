// The postcodes berlin.js holds are the register's: every postcode of data/baked/streets.json, and no other.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { POSTCODES } from "../../js/berlin.js";

test("the postcodes of berlin.js are those of the baked register of streets", () => {
  const { streets } = JSON.parse(readFileSync(new URL("../baked/streets.json", import.meta.url), "utf8"));
  assert.deepEqual([...POSTCODES].sort(), [...new Set(streets.flatMap(([, , , postcodes]) => postcodes.map(String)))].sort());
});
