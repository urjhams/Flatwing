import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readInput } from "../js/read_input.js";

// The layouts of five real listing pages with invented values. See fixtures/pages/README.md.
const dir = new URL("./fixtures/pages/", import.meta.url);
const expected = JSON.parse(readFileSync(new URL("expected.json", dir), "utf8"));

for (const [file, want] of Object.entries(expected)) {
  test(`whole page, layout ${file}`, () => {
    const { place, flat, level } = readInput(readFileSync(new URL(file, dir), "utf8"));
    assert.deepEqual({ ...(place.address || {}), ...(place.plz && { plz: place.plz }), ...(place.district && { district: place.district }), ...flat }, want);
    assert.equal(level, want.street ? "building" : "area");
  });
}
