import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "../../../../scripts/waiting.mjs";

// The rows of the table are written from the two files of D-069. Here only what the behaviour itself says.
test("BH-220 the table answers for every stage and every thing, with the file and page of its row", async () => {
  const { STAGES, THINGS, mayAsk } = await import("./stages.js");
  assert.deepEqual([...STAGES], ["viewing", "wants the flat", "chosen"]);
  for (const thing of ["name", "contact", "id_copy", "proof_of_income", "smoking"]) assert.ok(THINGS.includes(thing), thing);
  for (const thing of THINGS) {
    for (const stage of STAGES) {
      const { answer, from, file, page } = mayAsk(stage, thing);
      assert.ok(["allowed", "not yet", "not allowed", "not at viewing", "not covered"].includes(answer), `${stage}, ${thing}: ${answer}`);
      if (answer === "not yet") assert.ok(STAGES.indexOf(from) > STAGES.indexOf(stage), `${stage}, ${thing}: ${from}`);
      if (answer !== "not covered") assert.ok(file && page, `${thing}: no file or page`);
    }
  }
  assert.equal(mayAsk("viewing", "name").answer, "allowed");
  assert.equal(mayAsk("viewing", "contact").answer, "allowed");
  for (const stage of STAGES) assert.equal(mayAsk(stage, "id_copy").answer, "not at viewing");
  assert.equal(mayAsk("viewing", "smoking").answer, "not covered");
  assert.equal(mayAsk("viewing", "a thing that no file speaks of").answer, "not covered");
});

// The expected rows are read out of the contract, so a stage moved in stages.js alone is caught.
const contract = () => {
  const text = readFileSync(new URL("../../../../docs/agent/CONTRACTS.md", import.meta.url), "utf8");
  return [...text.matchAll(/^\| `(\w+)` \|[^|]*\| (stage|not allowed|not at viewing|not covered) \| ([^|]*) \|[^|]*\| ([^|]*) \|/gm)]
    .map(([, thing, cls, from, where]) => ({ thing, class: cls, from, where }));
};

test("INV-001 walks the whole table of what an owner may ask for", async () => {
  const { STAGES, THINGS, ROWS, mayAsk } = await import("./stages.js");
  const written = contract();
  assert.deepEqual([...THINGS].sort(), written.map((row) => row.thing).sort());
  assert.equal(new Set(THINGS).size, THINGS.length, "one row per thing");
  for (const row of written) {
    const own = ROWS.find((r) => r.thing === row.thing);
    const also = own.also ? ` (also ${own.also.map((a) => `${a.file} p. ${a.page}`).join(", ")})` : "";
    const where = own.file ? `${own.file} p. ${own.page}${also}` : "-";
    assert.deepEqual([own.class, own.from ?? "-", where], [row.class, row.from, row.where], row.thing);
    if (row.class !== "not covered") assert.ok(own.file && own.page, `${row.thing}: no file or page`);
    for (const [at, stage] of STAGES.entries()) {
      const expected = row.class !== "stage" ? row.class : at >= STAGES.indexOf(row.from) ? "allowed" : "not yet";
      assert.equal(mayAsk(stage, row.thing).answer, expected, `${stage}, ${row.thing}`);
    }
  }
  for (const stage of STAGES) {
    assert.equal(mayAsk(stage, "smoking").answer, "not covered");
    assert.equal(mayAsk(stage, "a thing that no file speaks of").answer, "not covered");
  }
});
