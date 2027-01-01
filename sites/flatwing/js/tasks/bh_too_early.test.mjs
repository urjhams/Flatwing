import assert from "node:assert/strict";
import { test } from "../../../../scripts/waiting.mjs";

// An invented table, so that these tests do not depend on the real rows.
const ROWS = [
  { thing: "proof_of_income", class: "stage", from: "wants the flat", file: "invented-guide.pdf", page: 2 },
  { thing: "id_copy", class: "not at viewing", file: "invented-guide.pdf", page: 3 },
  { thing: "religion", class: "not allowed", file: "invented-annex.pdf", page: 4 },
  { thing: "wbs_held", class: "stage", from: "viewing", condition: "only for subsidised flats", file: "invented-guide.pdf", page: 3 },
  { thing: "proof_of_creditworthiness", class: "stage", from: "chosen", condition: "with the parts that are not needed blacked out", file: "invented-guide.pdf", page: 8 },
  { thing: "smoking", class: "not covered" },
];
const ID = "eine Kopie Ihres Ausweises";
const INCOME = "einen Einkommensnachweis";
const LISTING = `Helle 2-Zimmer-Wohnung. Bitte bringen Sie ${ID} und ${INCOME} zur Besichtigung mit.`;
/** A model that always recognises these things. */
const recognises = (...asks) => async () => ({ asks });
const ASKS = [{ thing: "id_copy", quote: ID }, { thing: "proof_of_income", quote: INCOME }];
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
  const said = await run(LISTING, recognises({ thing: "id_copy", quote: ID, allowed: true, answer: "allowed" }));
  assert.equal(said.lines[0].answer, "not at viewing");
  const outside = await run(LISTING, recognises({ thing: "shoe size", quote: ID }));
  assert.equal(outside.lines[0].answer, "not covered");
  const madeUp = await run(LISTING, recognises({ thing: "id_copy", quote: "Ausweiskopie per Fax" }, ASKS[1]));
  assert.deepEqual(madeUp.lines.map((line) => line.quote), [INCOME]);
});

test("BH-223 a line says Not yet only where a later stage allows it, and each other case has its exact sentence", async () => {
  const asked = {
    proof_of_income: INCOME, proof_of_creditworthiness: "Ihre Bonitätsauskunft", religion: "Welche Religion haben Sie?",
    id_copy: ID, wbs_held: "Haben Sie einen WBS?",
  };
  const text = `${LISTING} Wir brauchen ${asked.proof_of_creditworthiness}. ${asked.religion} ${asked.wbs_held}`;
  const result = await run(text, recognises(...Object.entries(asked).map(([thing, quote]) => ({ thing, quote }))));
  const says = Object.fromEntries(Object.keys(asked).map((thing) => [thing, lineOf(result, thing).says]));
  assert.deepEqual(says, {
    proof_of_income: "Not yet. This may be asked once you say that you want the flat.",
    proof_of_creditworthiness: "Not yet. This may be asked once the owner has chosen you. Condition: with the parts that are not needed blacked out.",
    religion: "The guidance does not allow this.",
    id_copy: "Not allowed at a viewing. The guidance names no later stage for it.",
    wbs_held: "This may be asked at a viewing. Condition: only for subsidised flats.",
  });
  for (const line of result.lines) assert.doesNotMatch(line.says, /no stage/);
  for (const thing of ["id_copy", "religion"]) assert.doesNotMatch(says[thing], /Not yet/);
});

test("BH-224 a question about smoking is not covered, never not allowed", async () => {
  const quote = "Rauchen Sie?";
  const result = await run(`Schöne Wohnung. ${quote}`, recognises({ thing: "smoking", quote }));
  assert.equal(result.lines[0].says, "This is not covered by the guidance.");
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
  const result = await run(text, recognises({ thing: "id_copy", quote: ID }));
  assert.equal(result.noPraise, true);
  // Without a model the word list finds it, so the text holds one of the list's words.
  assert.equal((await run("Ruhig und hell. Bitte senden Sie eine Ausweiskopie vorab.")).noPraise, true);
  assert.equal((await run("Ruhig und hell. Bitte schicken Sie eine Kopie Ihres Ausweises.")).noPraise, true);
});

/** The line of the sample WS-102. */
const WS102 = "Bitte schicken Sie vorab eine Kopie Ihres Personalausweises.";

test("BH-234 without a model the word list finds what is asked for, with the sentence as its exact words", async () => {
  const { ASK_WORDS } = await import("./too_early.js");
  assert.equal(ASK_WORDS.length, 8);
  assert.deepEqual(ASK_WORDS.map(({ words, thing }) => `${thing}: ${words}`).sort(), [
    "id_copy: Ausweis vorab", "id_copy: Ausweiskopie", "id_copy: ID copy", "id_copy: Kopie des Personalausweises", "id_copy: Personalausweis in Kopie",
    "proof_of_creditworthiness: SCHUFA", "proof_of_income: Gehaltsnachweis", "self_disclosure_form: Selbstauskunft",
  ]);
  const result = await run(`Schöne Wohnung. ${WS102} Viele Grüße`);
  assert.deepEqual(result.lines.map(({ thing, quote }) => [thing, quote]), [["id_copy", WS102]]);
  assert.equal(result.noPraise, true);
  assert.equal(await run("Helle 2-Zimmer-Wohnung mit Balkon."), null);
});

test("BH-234 the word list matches other letter case, longer words and a free middle word, and not a valid copy", async () => {
  const finds = [
    ["id_copy", "Bitte eine AUSWEISKOPIE senden."],
    ["id_copy", "Bitte eine Personalausweiskopie senden."],
    ["id_copy", "Bitte den Personalausweis in\nKopie senden."],
    ["id_copy", "Bitte den Personalausweis als Kopie senden."],
    ["id_copy", "Please send an ID copy."],
    ["id_copy", "Bitte den Ausweis vorab senden."],
    ["self_disclosure_form", "Wir brauchen Selbstauskünfte."],
    ["proof_of_creditworthiness", "Bitte eine SCHUFA-Auskunft."],
    ["proof_of_income", "Bitte drei Gehaltsnachweise."],
    ["id_copy", "Bitte eine Ausweiskopie, also eine ID copy, senden."],
    ["id_copy", "Bitte schicken Sie eine Kopie Ihres Ausweises."],
    ["id_copy", "Bitte eine Kopie des Ausweises senden."],
    ["id_copy", "Bitte den Ausweis in Kopie senden."],
  ];
  for (const [thing, text] of finds) {
    const result = await run(text);
    assert.deepEqual(result.lines.map((line) => line.thing), [thing], text);
    assert.ok(text.includes(result.lines[0].quote), result.lines[0].quote);
    if (thing === "id_copy") assert.equal(result.noPraise, true, text);
  }
  assert.equal(await run("A valid copy of the contract."), null);
});

test("BH-234 beside a model the word list still runs: one line for what both find", async () => {
  const text = `Schöne Wohnung. ${WS102}`;
  const alone = await run(text);
  assert.equal(alone.lines.length, 1);
  assert.deepEqual(await run(text, recognises()), alone);
  assert.equal((await run(text, recognises({ thing: "id_copy", quote: WS102 }))).lines.length, 1);
});
