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

test("BH-235 on the three samples Too early to ask gives exactly the results of the expected table", async () => {
  const { tooEarly } = await import("./too_early.js");
  const model = async () => ({ asks: [] });
  for (const ref of REFS) {
    const flat = await sample(ref);
    for (const { id, status, expect } of table.samples[ref].F4) {
      if (status === "open") continue;
      if (expect.text) {
        const reply = table.samples[ref].pasted_reply;
        assert.deepEqual([reply.text, reply.invented], [expect.text, true], id);
      }
      const text = expect.text ?? flat.text;
      const result = await tooEarly(text, { model });
      const alone = await tooEarly(text);
      if (expect.result === null) {
        assert.deepEqual([result, alone], [expect.result, expect.with_no_model], id);
        continue;
      }
      assert.equal(result.lines.length, expect.lines_count, id);
      for (const [key, value] of Object.entries(expect.lines[0])) assert.deepEqual(result.lines[0][key], value, `${id}: ${key}`);
      if (expect.line_has_no_from) assert.equal(result.lines[0].from, undefined, id);
      assert.equal(result.noPraise, expect.noPraise, id);
      for (const word of expect.note_holds ?? []) assert.ok(result.note.includes(word), `${id}: ${word}`);
      assert.equal(expect.with_no_model, "the same", id);
      assert.deepEqual(alone, result, id);
      // The reply is pasted by hand: `tooEarly` gets the text and nothing that could send it.
      if (expect.requests_to_an_owner !== undefined) assert.equal(expect.requests_to_an_owner, 0, id);
    }
  }
});
