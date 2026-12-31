import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "../../../../scripts/waiting.mjs";

const table = JSON.parse(readFileSync(new URL("../../flows/fixtures/expected_table.json", import.meta.url), "utf8"));
const REFS = ["WS-101", "WS-102", "WS-103"];
const sample = async (ref) => {
  const { FLATS } = await import("../flats.js");
  const { withListing } = await import("../ui/samples.js");
  return withListing(FLATS.find((flat) => flat.ref === ref));
};

test("BH-237 on the three samples Is this rent normal gives exactly the results of the expected table", async () => {
  const { rentMarks } = await import("./rent_marks.js");
  const { rentOf } = await import("../rent_agent.js");
  for (const ref of REFS) {
    const result = rentMarks(rentOf(await sample(ref)).check, null);
    for (const { id, status, expect } of table.samples[ref].F6) {
      if (status === "open") continue;
      // Keys that begin with "page_" are held on the running page (BH-316).
      if (id.endsWith(".bar")) {
        assert.deepEqual(result.bar, expect.bar, id);
        for (const [key, value] of Object.entries(expect.marks[0])) assert.deepEqual(result.marks[0][key], value, `${id}: ${key}`);
      } else {
        const mark = result.marks[1];
        assert.deepEqual([mark.name, mark.known], [expect.marks_1.name, expect.marks_1.known], id);
        assert.equal(mark.why?.length > 0, expect.marks_1.why_is_not_empty, id);
        assert.ok(!("from" in mark) && !("to" in mark), `${id}: no figure`);
      }
    }
  }
});
