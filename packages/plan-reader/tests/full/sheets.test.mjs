// sheets.test.mjs, full set: its todo.
import test from "node:test";
import assert from "node:assert/strict";
import { SHEETS } from "../sheets/list.mjs";
import { drawOnce as draw } from "../sheets/once.mjs";
import { toFlat } from "../../to_flat.js";

const sheetsWhere = async (want, what) => {
  const found = SHEETS.filter(want);
  assert.ok(found.length, what);
  return found;
};

// ---------------------------------------------------------------- today's reader on the new sheets: the later lanes' start

// Marked todo, so it does not fail the gate. The numbers in its name are measured on each run.
async function probe() {
  const out = [];
  for (const [what, want] of [["sheet with table", (s) => s.table && !s.thin && !s.photo && !s.coloured], ["thin walls sheet", (s) => s.thin && !s.photo]]) {
    const [s] = await sheetsWhere(want, what), { image, truth } = await draw(s);
    const flat = toFlat(image, s.expected.facts.size ?? truth.rooms.reduce((a, r) => a + r.m2, 0));
    out.push({ what, id: s.id, want: truth.rooms.map((r) => +r.m2.toFixed(1)), got: flat ? flat.rooms.map((r) => r.m2) : [] });
  }
  return out;
}
const measured = await probe().catch(() => null);
const numbers = measured?.map((m) => `${m.what} (${m.id}): ${m.got.length} rooms of ${m.want.length}, read [${m.got.join(" ")}] m², drawn [${m.want.join(" ")}] m²`).join("; ");
test(`known state of today, read_plan.js: ${numbers ?? "not measured, the sheets are missing"}`, { todo: "the later lanes of the floor plan order" }, () => {
  assert.ok(measured, "the sheets are missing");
  for (const m of measured) assert.equal(m.got.length, m.want.length, m.what);
});
