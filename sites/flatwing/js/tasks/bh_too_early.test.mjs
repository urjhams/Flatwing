import assert from "node:assert/strict";
import { test } from "../../../../scripts/waiting.mjs";

// An invented table, so that these tests do not depend on the real rows.
const ROWS = [
  { thing: "proof of income", from: "wants the flat", file: "invented-guide.pdf", page: 2 },
  { thing: "id copy", from: "chosen", file: "invented-guide.pdf", page: 3 },
  { thing: "religion", from: "never", file: "invented-annex.pdf", page: 4 },
  { thing: "smoking", from: "not covered", file: "invented-annex.pdf", page: 5 },
];
const ID = "eine Kopie Ihres Ausweises";
const INCOME = "einen Einkommensnachweis";
const LISTING = `Helle 2-Zimmer-Wohnung. Bitte bringen Sie ${ID} und ${INCOME} zur Besichtigung mit.`;
/** A model that always recognises these things. */
const recognises = (...asks) => async () => ({ asks });
const ASKS = [{ thing: "id copy", quote: ID }, { thing: "proof of income", quote: INCOME }];
const run = async (text, model) => (await import("./too_early.js")).tooEarly(text, { model, rows: ROWS });
const lineOf = (result, thing) => result.lines.find((line) => line.thing === thing);

test("BH-221 too early to ask appears when a listing or a reply asks for papers, with the exact words", async () => {
  const reply = `Gern. Schicken Sie uns vorab ${ID} und ${INCOME}.`;
  for (const text of [LISTING, reply]) {
    const result = await run(text, recognises(...ASKS));
    assert.deepEqual(result.lines.map((line) => line.quote), [ID, INCOME]);
  }
  assert.equal(await run("Helle 2-Zimmer-Wohnung mit Balkon.", recognises()), null);
});

test("BH-222 the model only recognises the thing, and code gives the answer from the table", async () => {
  const said = await run(LISTING, recognises({ thing: "id copy", quote: ID, allowed: true, answer: "allowed" }));
  assert.equal(said.lines[0].answer, "not yet");
  const outside = await run(LISTING, recognises({ thing: "shoe size", quote: ID }));
  assert.equal(outside.lines[0].answer, "not covered");
  const madeUp = await run(LISTING, recognises({ thing: "id copy", quote: "Ausweiskopie per Fax" }, ASKS[1]));
  assert.deepEqual(madeUp.lines.map((line) => line.quote), [INCOME]);
});

test("BH-223 a line says Not yet and the stage, or that it may be asked at no stage", async () => {
  const text = `${LISTING} Welche Religion haben Sie?`;
  const result = await run(text, recognises(ASKS[1], { thing: "religion", quote: "Welche Religion haben Sie?" }));
  const later = lineOf(result, "proof of income").says;
  assert.match(later, /Not yet/);
  assert.match(later, /wants the flat/);
  const never = lineOf(result, "religion").says;
  assert.match(never, /no stage/);
  assert.doesNotMatch(never, /Not yet|viewing|wants the flat|chosen/);
});

test("BH-224 a question about smoking is not covered, never not allowed", async () => {
  const quote = "Rauchen Sie?";
  const result = await run(`Schöne Wohnung. ${quote}`, recognises({ thing: "smoking", quote }));
  assert.match(result.lines[0].says, /not covered/i);
  assert.doesNotMatch(result.lines[0].says, /not allowed/i);
});

test("BH-225 every line names its file and page, and the result says it is guidance, not legal advice", async () => {
  const result = await run(LISTING, recognises(...ASKS));
  assert.deepEqual(result.lines.map(({ file, page }) => [file, page]), [["invented-guide.pdf", 3], ["invented-guide.pdf", 2]]);
  assert.match(result.note, /data protection authorities/);
  assert.match(result.note, /not legal advice/);
});

test("BH-226 a flat whose listing asks for an ID copy must not be praised", async () => {
  const text = `Ruhig, hell, günstig, mit Balkon. Bitte senden Sie ${ID} vorab.`;
  const result = await run(text, recognises({ thing: "id copy", quote: ID }));
  assert.equal(result.noPraise, true);
});
