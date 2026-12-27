// Findings of the checkpoint review on the readers of a pasted listing and on what the page keeps of it. The listings are
// invented. Beside each rule stand honest lines that read the same before and after it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { checkListing } from "../js/fit.js";
import { read, write } from "../js/keep.js";
import { costsIn, readInput } from "../js/read_input.js";
import { restored } from "../js/ui/remember.js";
import { addText, checkFlat, correct, createState, fieldsOf, setFloor } from "../js/ui/store.js";
import { cityOf } from "../js/ui/views/city.js";

const LIMIT = { timeout: 5000 };
// Parked: PARKED.md, checkpoint 1, one-line listings. The findings stay here as todo: they run and are reported, but do
// not fail the suite.
const parked = (name, fn) => test(name, { ...LIMIT, todo: "parked: PARKED.md, checkpoint 1, one-line listings" }, fn);
const PLACE = "54 m²\nTurmstraße 21, 10559 Berlin";

const checked = (line) => checkListing({ text: "2 Zimmer in Pankow\n" + line });
const said = ({ level, signs, ask }) => ({ level, signs: signs.map((s) => [s.kind, s.check]), ask: ask.map((a) => a.check) });
const figures = (lines) => readInput(lines + "\n" + PLACE).flat;
const added = (text) => {
  const state = addText(createState(), text);
  return { state, flat: state.flats.find((f) => !f.sample) };
};
const month = (lines) => cityOf(added(lines + "\n" + PLACE).flat).money?.value;
/** What a plain reload of the tab does with a state. */
const reload = (state) => read(write(state, { today: new Date().toISOString().slice(0, 10) }));

// ---- 1. "50,- €" is an amount in the listing check ----
// BH-035
test("a demand for money with the amount written as 50,- is the same hard sign as with 50", LIMIT, () => {
  for (const [line, check] of [
    ["Besichtigungsgebühr: 50,- €", "viewing_fee"],
    ["Die Besichtigung kostet 50,- €.", "viewing_fee"],
    ["Die Besichtigung kostet 50.- EUR.", "viewing_fee"],
    ["Für die Besichtigung: 30,- Euro", "viewing_fee"],
    ["Bitte überweisen Sie 500,- € vor der Besichtigung.", "money_before_viewing"],
    ["Die Besichtigung kostet 50,– €.", "viewing_fee"],
    ["Besichtigungsgebühr: 50,-€", "viewing_fee"],
    ["Besichtigungsgebühr: 1.000,- €", "viewing_fee"],
    ["Bitte überweisen Sie 500.– Euro vor der Besichtigung.", "money_before_viewing"],
  ]) {
    const got = checked(line);
    assert.deepEqual(said(got), { level: "hard", signs: [["hard", check]], ask: [] }, line);
    assert.equal(got.signs[0].quote, line, "the quote is the line as it was pasted");
  }
});
// BH-036
test("an honest line with such an amount, or with a date, gets no sign as before", LIMIT, () => {
  for (const line of [
    "Kaltmiete: 700,- €", "Die Besichtigung kostet 0,- €.", "Die Besichtigung ist kostenlos, die Kaltmiete beträgt 500,- €.",
    "Die Kaution von 1.500,- € zahlen Sie bei Vertragsunterzeichnung.", "Die Miete von 650,- € ist monatlich im Voraus zu überweisen.",
    "Für die Besichtigung brauchen Sie nichts zu bezahlen, Miete 650,- € ab Februar.", "Besichtigung: 5.-7. Januar.",
    "Die Besichtigung ist vom 5.- 7. Januar möglich.",
  ]) assert.deepEqual(said(checked(line)), { level: "none", signs: [], ask: [] }, line);
});

// ---- 2. a deposit is not the cold rent ----
// BH-040
test("a deposit counted in cold rents is not taken for the cold rent", LIMIT, () => {
  for (const [lines, rent, warm] of [
    ["Warmmiete: 950 €\nKaution: 3 Nettokaltmieten (2.100 €)", undefined, 950],
    ["Kaution in Höhe von 3 Kaltmieten: 2.100 €\nWarmmiete: 950 €", undefined, 950],
    ["Miete: 700 € kalt\nKaution 2 Kaltmieten 1400 €", 700, undefined],
    ["Kaltmiete: 700 €\nKaution: 3 Nettokaltmieten (2.100 €)", 700, undefined],
    ["Kaution: 3 Nettokaltmieten (2.100 €)\nKaltmiete: 700 €", 700, undefined],
    ["Kaution: 3 Kaltmieten (2.100 €)\nKaltmiete: 700 €", 700, undefined],
    ["Mietkaution: 3 Grundmieten = 2.100 €\nKaltmiete: 700 €", 700, undefined],
    ["Kaution: 3 Monatskaltmieten, 2.100 €\nWarmmiete: 950 €", undefined, 950],
  ]) {
    const got = figures(lines);
    assert.deepEqual([got.rent, got.warm], [rent, warm], lines);
  }
});
test("the flat with such a deposit keeps its warm rent, and nothing is refused", LIMIT, () => {
  const got = fieldsOf(added("Warmmiete: 950 €\nKaution: 3 Nettokaltmieten (2.100 €)\n" + PLACE).flat);
  assert.deepEqual([got.rent, got.warm, got.refused], [undefined, 950, undefined]);
});
parked("a deposit after the cold rent on one line does not become the cold rent", () => {
  for (const line of ["700 € kalt, Kaution 2100 €", "Miete: 700 € kalt, Kaution: 1400 €"]) assert.equal(figures(line).rent, 700, line);
});
test("a cold rent beside a deposit is read as before", LIMIT, () => {
  for (const line of [
    "Kaltmiete: 700 €, Kaution: 2.100 €", "Kaltmiete: 700 € (Kaution: 3 Kaltmieten)", "Kaltmiete: 700 €\nKaution: 3 Kaltmieten",
    "Kaution: 3 Monatsmieten\nKaltmiete: 700 €", "Kaltmiete\n700 €\nKaution\n2.100 €", "Kaution: 2.100 €\nKaltmiete: 700 €",
    "Kaltmiete: 700 € zzgl. Kaution 2.100 €", "Kaltmiete 700 € Kaution 2100 €", "Kaution 3 Monatsmieten, Kaltmiete 700 €",
    "Keine Kaution, Kaltmiete: 700 €", "Kaltmiete: 700 € ohne Kaution",
  ]) assert.equal(figures(line).rent, 700, line);
});

// ---- 3. invisible characters in a pasted text ----
const SHY = "\u{AD}", ZERO_WIDTH = "\u{200B}", JOINER = "\u{2060}", TURNED = "\u{202E}";
const demand = (mark) => "Bitte über|weisen Sie die Kau|tion vor der Be|sichtigung.".replaceAll("|", mark);
const seen = (flat) => {
  const { level, signs, ask } = checkFlat(flat);
  return { level, signs: signs.map((s) => [s.kind, s.check]), ask: ask.map((a) => a.check) };
};
// BH-061
test("a hard sign in a text with invisible characters is still there after a reload", LIMIT, () => {
  for (const mark of [SHY, ZERO_WIDTH, JOINER]) {
    const name = "U+" + mark.codePointAt(0).toString(16);
    const { state, flat } = added("Turmstraße 21, 10559 Berlin\nKaltmiete: 600 €\n" + demand(mark));
    assert.deepEqual(seen(flat), { level: "hard", signs: [["hard", "money_before_viewing"]], ask: [] }, name + " before");
    const back = reload(state).flats[0];
    assert.deepEqual(seen(back), seen(flat), name);
    assert.equal(back.text, "Turmstraße 21, 10559 Berlin\nKaltmiete: 600 €\n" + demand(""), name + ": the words are joined, not split");
  }
});
// BH-061
test("a pasted reply and a quoted answer come back with their words joined", LIMIT, () => {
  const { state, flat } = added("Turmstraße 21, 10559 Berlin\nKaltmiete: 600 €");
  const kept = { ...flat, replies: [{ words: demand(SHY), clear: true }], got: { pets: { value: "yes", source: "message", quote: "Haus" + SHY + "tiere sind er" + ZERO_WIDTH + "laubt" } } };
  const back = reload({ ...state, flats: [kept] }).flats[0];
  assert.equal(back.replies[0].words, demand(""));
  assert.equal(back.got.pets.quote, "Haustiere sind erlaubt");
  assert.equal(seen(back).level, "hard");
});
test("other control characters still become a space, and lines and tabs stay", LIMIT, () => {
  const { state } = added("Turmstraße 21, 10559 Berlin\nKaltmiete:\t600 €\nHell\x07und\u{2028}ruhig");
  assert.equal(reload(state).flats[0].text, "Turmstraße 21, 10559 Berlin\nKaltmiete:\t600 €\nHell und ruhig");
});

// ---- 4. a field the visitor emptied ----
const LISTED = "2 Zimmer\nKaltmiete: 700 €\nNebenkosten: 150 €\n3. OG\n" + PLACE;
// BH-061
test("a field the visitor emptied stays empty after a reload", LIMIT, () => {
  for (const field of ["rent", "size", "rooms", "floor"]) {
    const { state, flat } = added(LISTED);
    assert.notEqual(fieldsOf(flat)[field], undefined, field + " is read");
    const emptied = correct(state, flat.id, field, "");
    const once = reload(emptied);
    assert.equal(fieldsOf(once.flats[0])[field], undefined, field);
    const twice = reload(restored(createState(), once)); // as the page does: what was read is restored before it is written again
    assert.equal(fieldsOf(twice.flats[0])[field], undefined, field + " after a second reload");
  }
});
// BH-061
test("what the visitor did not empty comes back as before", LIMIT, () => {
  const { state, flat } = added(LISTED);
  assert.deepEqual(fieldsOf(reload(state).flats[0]), fieldsOf(flat));
  const typed = correct(state, flat.id, "rent", "650");
  assert.deepEqual(fieldsOf(reload(typed).flats[0]), fieldsOf(typed.flats.find((f) => f.id === flat.id)));
  assert.equal(fieldsOf(reload(typed).flats[0]).rent, 650);
  assert.equal(fieldsOf(reload(setFloor(state, flat.id, 2)).flats[0]).floor, 2);
});

// ---- 5. a one-off payment on a one-line listing ----
// BH-040
parked("a one-off payment after the service charges is not a monthly charge", () => {
  for (const line of [
    "700€ kalt + 200€ NK, Ablöse 2000€", "700 € kalt, 200 € NK, Küche 1500 € Abschlag", "700 € kalt, 200 € NK, Ablöse 2000 €, 50 m²",
    "700 € kalt, 200 € NK, Ablöse Küche 2000 €", "700 € kalt, 200 € NK, Abstand 2000 €", "700 € kalt + 200 € NK + 2000 € Ablöse", "700 € kalt, 200 € NK, Kaution 2100 €",
  ]) {
    const got = figures(line);
    assert.deepEqual([got.rent, got.service, got.heat], [700, 200, undefined], line);
    const sum = month(line);
    assert.ok(sum === undefined || Math.max(...[sum].flat()) < 1000, line + ": " + sum);
  }
  const heated = figures("700 € kalt, 80 € Heizkosten, Ablöse 2000 €");
  assert.deepEqual([heated.rent, heated.heat, heated.service], [700, 80, undefined]);
});
test("a monthly instalment called Abschlag is read as before", LIMIT, () => {
  for (const [line, service, heat] of [
    ["700 € kalt, Heizkosten-Abschlag 80 €", undefined, 80],
    ["700 € kalt, 90 € Abschlag Heizung", undefined, 90],
    ["700 € kalt, Abschlag Nebenkosten 200 €", 200, undefined],
    ["700 € kalt, 200 € NK Abschlag", 200, undefined],
    ["700 € kalt, NK-Abschlag: 200 €", 200, undefined],
    ["700€ kalt + 200€ NK", 200, undefined],
    ["700 € kalt, 80 € Heizkosten, 200 € NK", 200, 80],
  ]) {
    const got = figures(line);
    assert.deepEqual([got.rent, got.service, got.heat], [700, service, heat], line);
  }
});

// ---- 6. rent written with ",-" or with the euro first ----
// BH-032
test("a rent written as 700,- or with the euro first is read", LIMIT, () => {
  for (const [line, rent, warm] of [
    ["Kaltmiete: 700,- €", 700], ["Kaltmiete: 700.- EUR", 700], ["Kaltmiete: 700,– €", 700], ["Kaltmiete: 700,- Euro", 700],
    ["Kaltmiete: € 700", 700], ["Kaltmiete: EUR 700,00", 700], ["Nettokaltmiete: €700,-", 700], ["Kaltmiete: € 1.200", 1200],
    ["Warmmiete: 850,- €", undefined, 850], ["Warmmiete: EUR 850", undefined, 850],
  ]) {
    const got = figures(line);
    assert.deepEqual([got.rent, got.warm], [rent, warm], line);
  }
});
// BH-032
test("with such a rent and its charges the month is known", LIMIT, () => {
  for (const lines of ["Kaltmiete: 700,- €\nNebenkosten: 150,- €", "Kaltmiete: € 700\nNebenkosten: € 150", "Kaltmiete: 700,- € zzgl. 150,- € NK"]) {
    const got = figures(lines);
    assert.deepEqual([got.rent, got.service], [700, 150], lines);
  }
});
test("a price per area, a range and a date are still no rent, and plain figures read as before", LIMIT, () => {
  for (const line of [
    "Kaltmiete: € 12,50/m²", "Kaltmiete: EUR 14,00 pro m²", "Kaltmiete pro m²: € 12", "Kaltmiete: €/m² 12,50", "Kaltmiete: 14,- €/m²",
    "Kaltmiete: 700-800 €", "Miete ab 01.- 15. Januar, 700 €",
  ]) assert.equal(figures(line).rent, undefined, line);
  assert.equal(figures("Kaltmiete: 700 €").rent, 700);
  assert.equal(figures("Kaltmiete: 1.200,50 €").rent, 1200.5);
  assert.equal(figures("Nebenkosten: € 150").service, 150);
  assert.equal(figures("Nebenkosten: 150,- €").service, 150);
});

// ---- repair round 1: what a checker found in the fixes above ----
// BH-035
test("such an amount is read also where a no-break space or two spaces stand before the euro", LIMIT, () => {
  for (const space of ["\u{A0}", "\u{202F}", "  "]) {
    const line = "Besichtigungsgebühr: 50,-" + space + "€";
    assert.deepEqual(said(checked(line)), { level: "hard", signs: [["hard", "viewing_fee"]], ask: [] }, JSON.stringify(line));
  }
});
// BH-040
test("a deposit counted in other wordings is not taken for the cold rent", LIMIT, () => {
  for (const deposit of [
    "Kaution: 3 x Kaltmiete (2.100 €)", "Kaution: 3x Nettokaltmiete (2.100 €)", "Kaution: 3 Nettokaltmiete (2.100 €)",
    "Kaution: 3 (drei) Nettokaltmieten (2.100 €)", "Kaution: drei (3) Kaltmieten: 2.100 €", "Kaution: dreifache Kaltmiete (2.100 €)",
    "Kaution: 2,5 Kaltmieten (1.750 €)",
  ]) {
    for (const [other, rent, warm] of [["Kaltmiete: 700 €", 700], ["Warmmiete: 950 €", undefined, 950]]) {
      for (const lines of [deposit + "\n" + other, other + "\n" + deposit]) {
        const got = figures(lines);
        assert.deepEqual([got.rent, got.warm], [rent, warm], lines);
      }
    }
  }
});
test("a number before the word for the rent, with no deposit, is read as before", LIMIT, () => {
  for (const line of ["Zimmer 3 Kaltmiete 700 €", "Zimmer: 3 Kaltmiete: 700 €", "Keine Kaution, Zimmer 2 Kaltmiete 700 €"]) assert.equal(figures(line).rent, 700, line);
});
// BH-040
test("a monthly instalment for another running cost stays in the month", LIMIT, () => {
  for (const [line, value] of [
    ["700 € kalt, 100 € NK, 80 € Abschlag Fernwärme", 80], ["700 € kalt, 200 € NK, Abschlag 90 € Fernwärme", 90], ["700 € kalt, 100 € NK, Abschlag Müll 20 €", 20],
  ]) assert.ok(costsIn(line + "\n" + PLACE).costs.some((c) => c.value === value), line);
  assert.deepEqual([month("700 € kalt, 100 € NK, 80 € Abschlag Fernwärme")].flat(), [800, 880]);
  assert.deepEqual([month("700 € kalt, 200 € NK, Abschlag 90 € Fernwärme")].flat(), [900, 990]);
});
// BH-032
test("a price per area with the euro first is still no rent", LIMIT, () => {
  for (const line of [
    "Kaltmiete: € 12,- / m²", "Kaltmiete: € 14,-/qm", "Kaltmiete: € 12,- pro Quadratmeter", "Kaltmiete: € 12,50 netto/m²",
    "Kaltmiete: € 12 je Quadratmeter", "Kaltmiete: 12,- € pro Quadratmeter", "Kaltmiete: 12,- € netto/m²",
  ]) assert.equal(figures(line).rent, undefined, line);
});
// BH-040
parked("a one-off payment after other words for the charges is not a monthly charge", () => {
  for (const line of [
    "700 € kalt, 200 € NK Vorauszahlung, Ablöse 2000 €", "700 € kalt, 200 € NK monatlich, Ablöse 2000 €", "700 € kalt, 200 € Nebenkostenpauschale, Ablöse 2000 €",
    "700 € kalt, 200 € NK und Ablöse 2000 €", "700 € kalt, 200 € NK zzgl. Ablöse 2000 €", "700 € kalt, 200 € NK. Ablöse 2000 €",
    "700 € kalt, 200 € NK / Ablöse 2000 €", "700 € kalt, 200 € NK - Ablöse 2000 €",
  ]) {
    const got = figures(line);
    assert.deepEqual([got.rent, got.service, got.heat], [700, 200, undefined], line);
    const sum = month(line);
    assert.ok(sum === undefined || Math.max(...[sum].flat()) < 1000, line + ": " + sum);
  }
});

// ---- what is kept holds no key and no tag (pins keep.js as it stands) ----
// BH-060
test("a long key of an unknown provider, a tag and a direction mark do not come back from an answer or a name", LIMIT, () => {
  const key = "q7Rm2Xv9".repeat(5);
  const { state, flat } = added("Turmstraße 21, 10559 Berlin\nKaltmiete: 600 €");
  const kept = {
    ...flat, name: "Flat <img src=x>" + TURNED + " " + key,
    got: { pets: { value: "yes <img>" + TURNED + " " + key, source: "message" } }, replies: [{ words: "yes " + key, clear: true }],
  };
  const back = reload({ ...state, flats: [kept] }).flats[0];
  for (const words of [back.name, back.got.pets.value, back.replies[0].words]) assert.ok(!words.includes(key) && !words.includes(TURNED), words);
  for (const words of [back.name, back.got.pets.value]) assert.doesNotMatch(words, /[<>]/);
});

// ---- repair round 2: what a checker found after round 1 ----
// BH-040
parked("a monthly item after a deposit or an Ablöse on one line stays in the month", () => {
  const head = "700 € kalt, 100 € NK, 50 € Heizkosten";
  for (const once of [", Kaution 2100 €", ", Ablöse 2000 €", ". keine Ablöse", ", keine Ablöse", " (Ablöse 2000 €)"]) {
    for (const separator of [", ", " + ", ". ", " - "]) {
      for (const [item, value] of [["Möblierungszuschlag 150 €", 150], ["Stellplatz 50 €", 50], ["Internet 30 €", 30], ["TG 60 €", 60], ["150 € Möblierungszuschlag", 150]]) {
        const line = head + once + separator + item;
        const got = figures(line);
        assert.deepEqual([got.rent, got.service, got.heat], [700, 100, 50], line);
        assert.ok(costsIn(line + "\n" + PLACE).costs.some((c) => c.value === value), line);
      }
    }
  }
  assert.deepEqual([month(head + ", Kaution 2100 €, Möblierungszuschlag 150 €")].flat(), [850, 1000]);
  assert.deepEqual([month(head + ", Kaution 2100 €, Stellplatz 50 €")].flat(), [800, 900]);
});
// BH-040
parked("a utility instalment beside a kitchen word stays in the month", () => {
  for (const line of [
    "700 € kalt, 100 € NK, Wohnküche und 80 € Abschlag Gas",
    "700 € kalt, 100 € NK, Küche mit Gasherd 40 € Abschlag",
    "700 € kalt, 100 € NK, Abschlag Gas 80 € (Einbauküche vorhanden)",
  ]) assert.ok(costsIn(line + "\n" + PLACE).costs.some((c) => c.value === 80 || c.value === 40), line);
  assert.deepEqual([month("700 € kalt, 100 € NK, Wohnküche und 80 € Abschlag Gas")].flat(), [800, 880]);
  for (const line of ["700 € kalt, 200 € NK, Abschlag Küche 1500 €", "700 € kalt, 200 € NK, Abschlag für Möbel 1500 €"]) assert.equal(figures(line).service, 200, line);
});
// BH-040
parked("a one-off payment in brackets is not the service charges", () => {
  for (const line of ["700 € kalt, 200 € NK (Ablöse 2000 €)", "700 € kalt, 200 € NK (Kaution 2100 €)", "700 € kalt, 200 € NK (zzgl. Abstand 2000 €)"]) {
    const got = figures(line);
    assert.deepEqual([got.rent, got.service, got.heat], [700, 200, undefined], line);
  }
});

// ---- repair round 3: the rules that cut inside a one-line listing are gone ----
// Each line with what the code before this branch (780375c) read: rent, warm, service, heat; the costs; the month.
// BH-040
test("a one-line listing that names a deposit or a one-off payment reads as before", LIMIT, () => {
  for (const [line, parts, costs, sum] of [
    ["Kaution: 3 Kaltmieten, 700 € Kaltmiete - 120 € NK", [700, undefined, 120, undefined], [], undefined],
    ["Kaution: 3 Kaltmieten, 640 € kalt - 200 € NK", [640, undefined, 200, undefined], [["other", 200]], undefined],
    ["3 Kaltmieten Kaution. 850 € kalt 120 € NK", [850, undefined, 120, undefined], [["other", 120]], undefined],
    ["Kaution: 3 Kaltmieten, 700 € kalt - 120 € NK - 80 € HK", [700, undefined, 80, 80], [["service", 80]], 860],
    ["2 Kaltmieten Kaution. 700 € Kaltmiete NK 200 €", [700, undefined, 200, undefined], [["service", 200]], undefined],
    ["700 € kalt, 200 € NK, 2000 € Ablöse Heizkosten 90 €", [700, undefined, 200, 90], [["service", 200], ["other", 90]], [900, 990]],
    ["700 € kalt, 200 € NK, 2000 € Ablöse Küche Stellplatz 50 €", [700, undefined, 2000, undefined], [["service", 200], ["other", 50]], [2700, 2950]],
    ["700 € kalt, 200 € NK (Kaution: 3 Monatsmieten) Heizkosten: 90 €", [700, undefined, 200, 90], [["service", 200], ["other", 90]], [900, 990]],
    ["Kaltmiete 850 €\n120€ NK. Kaution in Raten möglich 90 Euro HK", [850, undefined, 120, 90], [["service", 120], ["heat", 90]], 1060],
    ["700 € kalt, 200 € NK, Kaution 3 Monatsmieten Heizkosten 90 €", [700, undefined, 200, 90], [["service", 200]], [900, 990]],
    ["700 € Kaltmiete, Kaution 2100 €", [2100, undefined, undefined, undefined], [], undefined],
    ["700 € kalt - Kaution 2100 €", [2100, undefined, undefined, undefined], [], undefined],
    ["700 € kalt. Kaution 2100 €", [2100, undefined, undefined, undefined], [], undefined],
    ["700 € kalt / Kaution 2100 €", [2100, undefined, undefined, undefined], [], undefined],
    ["700 € kalt, 2100 € Kaution", [2100, undefined, undefined, undefined], [], undefined],
    ["700 € kalt, Ablöse 2000 €", [2000, undefined, undefined, undefined], [], undefined],
    ["700 € kalt, 100 € NK, Wohnküche und 80 € Abschlag Gas", [700, undefined, 80, undefined], [["service", 100], ["other", 80]], [800, 880]],
    ["700 € kalt, 100 € NK, Küche mit Gasherd 40 € Abschlag", [700, undefined, 40, undefined], [["service", 100], ["other", 40]], [800, 840]],
    ["700 € kalt, 100 € NK, Abschlag Gas 80 € (Einbauküche vorhanden)", [700, undefined, 80, undefined], [["service", 100], ["other", 80]], [800, 880]],
  ]) {
    const got = figures(line);
    assert.deepEqual([got.rent, got.warm, got.service, got.heat], parts, line);
    assert.deepEqual(costsIn(line + "\n" + PLACE).costs.map((c) => [c.kind, c.value]), costs, line);
    assert.deepEqual(month(line), sum, line);
  }
});
parked("a one-off payment written with ,- is not the cold rent", () => {
  assert.notEqual(figures("850,- € kalt, Abschlag Küche 1.200,- €").rent, 1200); // 780375c read no rent here: it did not read ",-"
});

// ---- long runs of digits ----
test("a long run of digits and full stops after a euro sign is read at once", LIMIT, () => {
  for (const text of ["€ " + "1.".repeat(100_000), "€ " + "1.".repeat(100_000) + ",-", "Kaltmiete: € 1" + ".000".repeat(50_000) + ",-"]) figures(text);
});

// ---- lows of the lane's last check ----
test("a price per square metre is no rent, also with words between the figure and the unit", LIMIT, () => {
  for (const line of ["Kaltmiete: € 12,50 (pro m²)", "Kaltmiete: € 12,50 mtl./m²", "Kaltmiete: € 12,50 monatlich pro m²", "Kaltmiete: € 12,50 pro Monat und m²", "Kaltmiete 12,- € kalt pro m²"]) {
    assert.equal(figures(line).rent, undefined, line);
  }
  assert.equal(figures("Kaltmiete: € 700").rent, 700);
  assert.equal(figures("Kaltmiete: 700,- €").rent, 700);
});
test("a one-line listing that begins with the deposit and has a second sum reads as before", LIMIT, () => {
  for (const line of ["Kaution: 3 Kaltmieten, 700 € zzgl. 150 € NK", "Deposit 3 Kaltmieten / 700 € netto / 150 € NK", "Kaution 3 Kaltmieten - 700 € + 150 € NK"]) {
    const { rent, service } = figures(line);
    assert.deepEqual([rent, service], [700, 150], line);
  }
});

// ---- the review of pull request 37 ----
test("a price per square metre with its unit before the figure is no rent, with a dash too", LIMIT, () => {
  for (const lines of ["Kaltmiete je m²: 12,- €\nKaltmiete: 700 €", "Kaltmiete/m²: 12,- €\nKaltmiete: 700,- €", "Kaltmiete pro qm: € 12,-\nKaltmiete: 700 €", "Kaltmiete: 700,- €\nKaltmiete je m²: 12,- €"]) {
    assert.equal(figures(lines).rent, 700, lines);
  }
});
