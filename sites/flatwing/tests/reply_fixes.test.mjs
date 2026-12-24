// Review findings on reading a pasted reply (slice CO-04).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkListing } from "../js/fit.js";
import { write_message } from "../js/message.js";
import { read_reply } from "../js/reply.js";
import { bestTime } from "./timing.mjs";

const [listed] = JSON.parse(readFileSync(new URL("../data/owners.json", import.meta.url), "utf8"));
const read = (text, fact, more) => read_reply(text, { flat: "karlshorst", fact, date: "2026-12-23", ...more });

// BH-035
test("a possible demand in a reply comes back as a question, with its line", () => {
  for (const [text, check] of [
    ["Bitte schicken Sie mir eine Kopie Ihres Ausweises.", "id_before_viewing"],
    ["Ja, noch frei. Bitte senden Sie mir vorab eine Ausweiskopie.", "id_before_viewing"],
    ["Sobald ich die Kaution habe, können wir einen Termin zur Besichtigung machen.", "money_before_viewing"],
    ["Die Provision beträgt 2 Monatsmieten.", "commission"],
  ]) {
    const result = read(text, "genuine");
    assert.deepEqual(result.ask, checkListing({ text: "", replies: [text] }).ask, text);
    assert.ok(result.ask.some((a) => a.check === check && a.from === "reply" && text.includes(a.quote)), text);
  }
});

// BH-035
test("a commission asked in the name of a listed company is a hard sign in a reply", () => {
  const text = `Im Auftrag von ${listed.name}: die Provision beträgt 900 €.`;
  const result = read(text, "genuine", { company: { name: listed.name, onList: true, knows: null } });
  assert.deepEqual(result.signs.map((s) => [s.check, s.kind]), [["commission", "hard"]]);
});

// BH-011
test("a yes or no to the visitor's own question is kept as a quote", () => {
  const question = "Ist eine Einbauküche dabei?";
  assert.match(write_message({ ref: "WS-103" }, question).german, /1 = ja, 2 = nein/);
  for (const text of ["1", "2", "Ja", "Nein, leider nicht", "Yes", "No."]) {
    const { settle, why } = read(text, question);
    assert.deepEqual(settle, { flat: "karlshorst", fact: question, value: text, source: "message", by: "the owner, by message", date: "2026-12-23" }, text);
    assert.equal(why, null, text);
  }
});

// BH-012
test("a bare number is no answer to an own question that is not yes or no", () => {
  for (const text of ["1", "Ja"]) assert.equal(read(text, "Wie hoch ist die Kaution?").settle, null, text);
});

// BH-011: the message asks for "nur Datum und Uhrzeit"
test("date and time only is read as a viewing time", () => {
  for (const text of ["12.01. 14 Uhr", "12.01., 14 Uhr", "12.01.2027, 14:00", "12. Januar, 14 Uhr", "Montag, 12.01. um 14 Uhr", "12.01.27 um 14 Uhr", "Monday, 12 January, 2 pm", "29.02. um 14 Uhr"]) {
    const { settle } = read(text, "viewings");
    assert.equal(settle?.value, text, text);
  }
});

// BH-012
test("a date that does not exist, or no time, changes nothing", () => {
  for (const text of ["31.02. um 14 Uhr", "31. April um 14 Uhr", "29.02.2027 um 14 Uhr", "12.01. 14", "12.01.", "14 Uhr"]) {
    assert.equal(read(text, "viewings").settle, null, text);
  }
});

// BH-012: a pasted reply has no length limit. A hostile one must not freeze the page.
test("a very long run of dots or exclamation marks is read at once", () => {
  read("Ja.x", "genuine"); // warm-up
  for (const mark of [".", "!", " ."]) {
    const ms = bestTime(() => assert.equal(read(`Ja${mark.repeat(60_000)}x`, "genuine").settle, null), 3000);
    assert.ok(ms < 3000, `${JSON.stringify(mark)}: ${Math.round(ms)} ms`);
  }
});
