// Quân's two decisions of 23 December on js/fit.js (slice CO-08). The texts are invented.
//   (a) A mixed offer (short stays through a booking site, long stays with a viewing) gives a question, not a hard sign.
//   (b) A commission is a hard sign only when it is asked in the name of a company on our list, otherwise it is a question.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkListing } from "../js/fit.js";

const [listed] = JSON.parse(readFileSync(new URL("../data/owners.json", import.meta.url), "utf8"));
const onList = { name: listed.name, onList: true, knows: null };

/** No sign, and exactly one question of this check that quotes the text. */
function onlyAsks(text, check, more = {}) {
  const r = checkListing({ text, ...more });
  assert.deepEqual([r.level, r.signs.map((s) => s.check)], ["none", []], text);
  assert.deepEqual(r.ask.map((a) => a.check), [check], text);
  const [ask] = r.ask;
  assert.ok(ask.quote && text.includes(ask.quote), `quote is not from the text: ${ask.quote}`);
  assert.ok(ask.question.endsWith("?"), ask.question);
  return ask;
}
const isHard = (text, check, more = {}) => {
  const r = checkListing({ text, ...more });
  assert.equal(r.level, "hard", text);
  assert.ok(r.signs.some((s) => s.check === check && s.kind === "hard"), `no hard sign "${check}": ${text}`);
};

// (a) The mixed offer

const MIXED = {
  "English, one sentence": "Short stays are paid through Booking.com, long stays with a viewing.",
  "English, long-term": "For short stays you pay through Booking.com; for long-term rentals we arrange a viewing first.",
  "English, two sentences": "Short stays: please pay through Airbnb. Long stays: we arrange a viewing.",
  "German, one sentence": "Kurzaufenthalte zahlen Sie über Booking.com, bei Langzeitmiete vereinbaren wir eine Besichtigung.",
  "German, two sentences": "Für Kurzzeitmiete zahlen Sie bitte über Airbnb. Bei Langzeitmiete vereinbaren wir eine Besichtigung.",
};

for (const [name, text] of Object.entries(MIXED)) {
  // BH-035
  test(`CO-08 a mixed offer is a question, not a hard sign: ${name}`, () => {
    onlyAsks(`2 Zimmer in Pankow\n${text}`, "booking_payment");
  });
}

test("CO-08 the visitor's answer to a mixed offer decides: yes makes a hard sign, no removes it", () => {
  const text = MIXED["English, one sentence"];
  const { id } = onlyAsks(text, "booking_payment");
  isHard(text, "booking_payment", { confirmed: [id] });
  const no = checkListing({ text, dismissed: [id] });
  assert.deepEqual([no.level, no.signs, no.ask], ["none", [], []]);
});

test("CO-08 payment through a booking site with no long stay beside it stays hard", () => {
  isHard("Short stays are paid through Booking.com.", "booking_payment");
  isHard("Kurzaufenthalte zahlen Sie über Booking.com.", "booking_payment");
});

test("CO-08 a mixed offer does not clear another demand", () => {
  isHard(`${MIXED["English, one sentence"]}\nPlease transfer the deposit before the viewing.`, "money_before_viewing");
  isHard(`${MIXED["German, one sentence"]}\nBitte überweisen Sie die Kaution vor der Besichtigung.`, "money_before_viewing");
});

// (b) The commission

const COMMISSIONS = {
  German: "Ich vermittle die Wohnung, die Provision beträgt 900 €.",
  English: "I act as agent and you pay me a commission of 900 euros.",
  "German, a company not on our list": "Ich vermittle für Sonnenhof Immobilien, die Provision beträgt 900 €.",
  "English, a company not on our list": "I act for Sunyard Estates and you pay me a commission of 900 euros.",
};

for (const [name, text] of Object.entries(COMMISSIONS)) {
  // BH-035
  test(`CO-08 a commission with no company of our list is a question: ${name}`, () => {
    const { id } = onlyAsks(text, "commission");
    const no = checkListing({ text, dismissed: [id] });
    assert.deepEqual([no.signs, no.ask], [[], []], text);
  });
}

test("CO-08 a commission in a pasted reply is a question too", () => {
  for (const reply of [COMMISSIONS.German, COMMISSIONS.English]) {
    const r = checkListing({ text: "2 Zimmer in Pankow", replies: [reply] });
    assert.deepEqual([r.level, r.signs, r.ask.map((a) => [a.check, a.from])], ["none", [], [["commission", "reply"]]], reply);
  }
});

test("CO-08 a commission asked in the name of a company on our list stays hard", () => {
  isHard(`Ich vermittle für ${listed.name}, die Provision beträgt 900 €.`, "commission", { company: onList });
  isHard(`I act for ${listed.name} and you pay me a commission of 900 euros.`, "commission", { company: onList });
});

// BH-043
test("CO-08 without a listed company, no commission and a warning about one give nothing", () => {
  for (const text of ["Provisionsfrei.", "Eine Provision fällt bei uns nicht an.", "No commission.", "Commission: none", "Provision: 0 €", "Some landlords ask for a commission."]) {
    const r = checkListing({ text });
    assert.deepEqual([r.signs, r.ask], [[], []], text);
  }
});
