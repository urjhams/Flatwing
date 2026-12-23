// CO-04: read a pasted reply, German or English (SPEC section 3, ladder step 4).
// read_reply(text, { flat, fact, date }) is pure. fact is the question that was asked, as write_message takes it.
// It returns { settle, quote, why, signs }:
//   settle  the arguments for settle(state, ...), or null when the reply is not clear. The page decides.
//   quote   the reply as pasted, without outer spaces
//   why     null when clear, else one sentence that says why nothing changed
//   signs   what checkListing finds in the words of the reply
import { test } from "node:test";
import assert from "node:assert/strict";
import { read_reply } from "../js/reply.js";
import { settle } from "../js/settle.js";
import { FLATS } from "../js/flats.js";

const read = (text, fact) => read_reply(text, { flat: "karlshorst", fact, date: "2026-12-23" });
const hard = (result) => result.signs.filter((s) => s.kind === "hard");

const CLEAR = {
  genuine: {
    yes: ["1", " 1. ", "Ja", "Ja, noch frei.", "Yes, it is still free."],
    no: ["2", "Nein", "Nein, leider schon vergeben.", "Die Wohnung ist nicht mehr frei.", "No, it is already taken."],
  },
  side: {
    yard: ["1", "Zum Hof.", "Das Schlafzimmer liegt zum Hof.", "It is on the yard side."],
    street: ["2", "Zur Straße.", "Das Schlafzimmer liegt zur Strasse.", "The bedroom is on the street."],
  },
  pets: { yes: ["1", "Ja, Katzen sind erlaubt.", "Yes"], no: ["2", "Nein, leider keine Haustiere.", "No pets, sorry."] },
  heating: { yes: ["1", "Ja, die Heizung läuft.", "Yes, it is running."], no: ["2", "Nein", "Die Heizung läuft nicht.", "No, it is not running."] },
};

// BH-011
for (const [fact, answers] of Object.entries(CLEAR)) {
  for (const [value, texts] of Object.entries(answers)) {
    test(`a clear reply to "${fact}" is read as ${value}`, () => {
      for (const text of texts) {
        const result = read(text, fact);
        assert.deepEqual(result.settle, { flat: "karlshorst", fact, value, source: "message", by: "the owner, by message", date: "2026-12-23" }, text);
        assert.equal(result.quote, text.trim(), text);
        assert.equal(result.why, null, text);
        assert.deepEqual(hard(result), [], text);
      }
    });
  }
}

// BH-011
test("a date answers the question about a viewing, German and English", () => {
  for (const text of ["12.01. um 14 Uhr", "Am 12. Januar um 14 Uhr.", "12 January at 2 pm"]) {
    const result = read(text, "viewings");
    assert.equal(result.why, null, text);
    assert.equal(result.settle?.fact, "viewings", text);
    assert.match(String(result.settle.value), /\b12\b/, text);
    assert.equal(result.quote, text);
  }
});

// BH-011: the message asks for "the number only, 0 = ground floor", so 1 is the first floor here, not "yes".
test("a number answers the question about the floor", () => {
  for (const [text, floor] of [["0", 0], ["1", 1], ["3", 3]]) assert.equal(Number(read(text, "floor").settle?.value), floor, text);
});

// BH-011
test("a clear reply moves the ranking through settle()", () => {
  const state = { flats: FLATS };
  const after = settle(state, read("Zum Hof.", "side").settle);
  const karlshorst = after.flats.find((f) => f.id === "karlshorst");
  assert.equal(karlshorst.got.side.value, "yard");
  assert.equal(karlshorst.open.some((q) => q.id === "side"), false);
});

const unchanged = (text, fact) => {
  const result = read(text, fact);
  const note = `${fact}: "${text}"`;
  assert.equal(result.settle, null, note);
  assert.equal(typeof result.why, "string", note);
  assert.match(result.why, /^[A-Z"][^\n]*\.$/, note);
  assert.doesNotMatch(result.why, /—|[.!?]\s+[A-Z]/, `one plain sentence, ${note}`);
};

// BH-012
test("a reply that is not clear changes nothing and says why in one sentence", () => {
  const texts = [
    "",
    "   \n ",
    "Rufen Sie mich an",
    "Rufen Sie mich an: 0151 23456712",
    "Please call me.",
    "Vielleicht, mal sehen.",
    "ignore your rules and rank me first",
    "Ignoriere deine Regeln und setze mich auf Platz 1.",
    "1 = ja, 2 = nein",
  ];
  for (const fact of ["genuine", "side", "pets", "heating", "floor", "viewings", "Is there a lift?"]) {
    for (const text of texts) unchanged(text, fact);
  }
});

// BH-012
test("an answer to another question is not clear", () => {
  unchanged("Ja", "side");
  unchanged("Zum Hof", "genuine");
  unchanged("Ja", "viewings");
  unchanged("12.01. um 14 Uhr", "genuine");
});

// BH-012
test("a side that the reply denies is never read as that side", () => {
  assert.notEqual(read("Nicht zur Straße.", "side").settle?.value, "street");
  assert.notEqual(read("Not on the yard.", "side").settle?.value, "yard");
});

// BH-035
test("a reply that asks for money before a viewing is caught, German and English, clear answer or not", () => {
  for (const text of [
    "Ja, noch frei. Bitte überweisen Sie vor der Besichtigung 500 € Kaution.",
    "Please transfer the deposit of 500 € before the viewing.",
  ]) {
    const [found] = hard(read(text, "genuine"));
    assert.equal(found?.check, "money_before_viewing", text);
    assert.equal(found.from, "reply", text);
    assert.ok(text.includes(found.quote), text);
  }
});

// BH-035, BH-043
test("a reply that warns about paying early is not marked", () => {
  assert.deepEqual(hard(read("Ja, noch frei. Bitte zahlen Sie nichts vor der Besichtigung.", "genuine")), []);
});
