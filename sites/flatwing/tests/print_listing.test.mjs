// The lane "real print" (Quân's additions of 1 January 2027), lane read: a portal's print as PDF, the portal's address
// forms, the dates of a new building, a landlord's fact sheet. The fixtures are invented and drawn by
// packages/plan-reader/tests/print/make.mjs; their words stand here as plain data (fixtures/print/*.pages.json).
// A test without an id in its name holds today and has to go on holding.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "../../../scripts/waiting.mjs";
import { DISTRICTS, elsewhere } from "../js/berlin.js";
import { readListing } from "../js/listing_pdf.js";
import { readInput } from "../js/read_input.js";
import * as berlin from "../js/berlin.js";

const pages = (name) => JSON.parse(readFileSync(new URL("fixtures/print/" + name + ".pages.json", import.meta.url), "utf8"))
  .map((page) => ({ ...page, image: null, words: page.words.map(([text, ...box]) => ({ text, box, confidence: 100 })) }));
/** A word at x with its top at y; its height is the type size. */
const w = (text, x, y, size = 20) => ({ text, box: [x, y, x + Math.round(text.length * size * 0.5), y + size], confidence: 100 });
const sheet = (words) => [{ width: 1800, height: 7900, text: true, words, image: null }];
const TITLE = w("Helle Wohnung mit zwei Zimmern", 80, 300, 44);
const only = (object, keys) => Object.fromEntries(keys.map((key) => [key, object[key]]));

const FACTS = { rent: 1000, service: 219, warm: 1219, heatingIn: "inside", size: 72, rooms: 2, floor: 3, floors: 4, year: 1962 };
const ADDRESS = { street: "Wiener Straße", number: 12, suffix: null, plz: "10999", text: "Wiener Straße 12, 10999 Berlin" };

test("BH-380 a portal print gives this flat's address and its nine facts, exactly", () => {
  const got = readListing(pages("portal_print"));
  assert.deepEqual(got.suggestedAddresses, [ADDRESS], "the one address of this flat, written twice on the page");
  assert.deepEqual(only(got.flat, Object.keys(FACTS)), FACTS);
  assert.equal(got.flat.heat, undefined, "the heating is in the service charges: no figure");
  assert.deepEqual(got.both, {}, "nothing competes: the big figures on top and the pairs say the same");
});

// BH-380
test("real print: nothing of the other flats, not the office address, no chip and never the Nutzfläche", () => {
  const got = readListing(pages("portal_print"));
  // the house's four floors are this flat's (see the test above): every other 4 is the other flat's rooms
  const { floors, ...own } = got.flat;
  assert.equal(floors, 4);
  const values = [...Object.values(own), ...Object.values(got.both).flat()];
  for (const foreign of [1450, 95, 640, 33, 1780, 88, 1998, 2004, 4, 5, 9, 3000]) assert.ok(!values.includes(foreign), foreign + " is another flat's, the deposit or the Nutzfläche");
  for (const street of got.suggestedAddresses.map((a) => a.text)) assert.doesNotMatch(street, /Reichenberger|Lindenstraße|Hauptstraße|Wiener Straße 14/);
});

test("BH-380 the words of one line that a print cut apart are joined before they are read", () => {
  const got = readListing(sheet([TITLE, w("Wiener Straße 12, 10999 Berlin", 80, 380, 26),
    w("Kaltmiete:", 80, 710, 22), w("1.000", 360, 710, 22), w("€", 426, 710, 22),
    w("Nebenkosten:", 80, 758, 22), w("+ 219", 360, 758, 22), w("€", 426, 758, 22),
    w("Wohnfläche ca.:", 80, 806, 22), w("72 m", 360, 806, 22), w("²", 408, 806, 22),
    w("Gesamtmiete:", 80, 854, 22), w("1.219", 360, 854, 22), w("\u{e900}", 340, 854, 22), w("€", 426, 854, 22)]));
  assert.deepEqual(only(got.flat, ["rent", "service", "size", "warm"]), { rent: 1000, service: 219, size: 72, warm: 1219 });
});

test("BH-380 Nutzfläche is never the size", () => {
  for (const label of ["Nutzfläche ca.:", "Nutzfläche:"]) {
    const alone = readListing(sheet([TITLE, w("Kaltmiete:", 80, 710, 22), w("1.000 €", 360, 710, 22), w(label, 80, 758, 22), w("9 m²", 360, 758, 22)]));
    assert.deepEqual([alone.flat.rent, alone.flat.size, alone.both.size], [1000, undefined, undefined], label);
    const beside = readListing(sheet([TITLE, w("Wohnfläche ca.:", 80, 710, 22), w("72 m²", 360, 710, 22), w(label, 80, 758, 22), w("9 m²", 360, 758, 22)]));
    assert.deepEqual([beside.flat.size, beside.both.size], [72, undefined], label + " beside the Wohnfläche");
  }
});

test("BH-380 the words above the first fact do not end the reading", () => {
  const menu = ["Suchen", "Merkzettel", "Nachrichten", "Anbieten", "Hilfe", "Zurück zur Ergebnisliste"].map((text, i) => w(text, 80, 40 + i * 40));
  const got = readListing(sheet([...menu, TITLE, w("Wiener Straße 12, 10999 Berlin", 80, 380, 26), w("Kaltmiete:", 80, 710, 22), w("1.000 €", 360, 710, 22)]));
  assert.equal(got.flat.rent, 1000, "six lines of a portal's menu stand above the title");
  assert.deepEqual(got.suggestedAddresses.map((a) => a.text), ["Wiener Straße 12, 10999 Berlin"]);
});

// BH-380
test("real print: Weitere Einheiten and Weiteres vom Anbietenden end this flat's part", () => {
  for (const heading of ["Weitere Einheiten", "Weiteres vom Anbietenden"]) {
    const got = readListing(sheet([TITLE, w("Kaltmiete:", 80, 710, 22), w("1.000 €", 360, 710, 22), w(heading, 80, 800, 34),
      w("Reichenberger Straße 80, 10999 Berlin", 80, 860), w("Wohnfläche:", 80, 900, 22), w("95 m²", 360, 900, 22), w("Baujahr:", 80, 948, 22), w("1998", 360, 948, 22)]));
    assert.deepEqual([got.flat.rent, got.flat.size, got.flat.year, got.suggestedAddresses], [1000, undefined, undefined, []], heading);
  }
});

test("BH-380 in pasted text too, Weitere Einheiten and Weiteres vom Anbietenden end this flat's part", () => {
  for (const heading of ["Weitere Einheiten", "Weiteres vom Anbietenden"]) {
    const got = readInput(["Helle Wohnung", "Wiener Straße 12, 10999 Berlin", "Kaltmiete: 700 €", heading, "Reichenberger Straße 80, 10999 Berlin", "Kaltmiete: 1.450 €", "Wohnfläche: 95 m²"].join("\n"));
    assert.deepEqual([got.place.address?.street, got.place.choices, got.flat.rent, got.flat.size], ["Wiener Straße", undefined, 700, undefined], heading);
  }
});

// Section 1: the end of this flat's part is handed on, for the step that picks the plan picture.
test("real print: the place where the other flats begin is given, and nothing where none begin", () => {
  assert.equal(readListing(pages("portal_print")).end, 3502, "the top of Weitere Einheiten, in the page's units");
  assert.equal("end" in readListing(pages("loft_factsheet")), false);
});

// ---------------------------------------------------------------- the portal's address forms (addition 2, B; addition 3, H)

const place = (text) => readInput(text).place.address;
const HOUSE = { street: "Wiener Straße", number: 12, suffix: null, plz: "10999" };
const listing = (line) => ["Helle Wohnung", line, "Kaltmiete: 700 €", "Wohnfläche: 60 m²", "Zimmer: 2"].join("\n");
/** The district names with which the line gives no address, in one message. */
const unread = (line) => DISTRICTS.filter((d) => { try { assert.deepEqual(place(line(d)), HOUSE); return false; } catch { return true; } });

test("BH-386 street, number, district, postcode, Berlin is an address, with every district name", () => {
  assert.ok(DISTRICTS.length > 90, "the city's district names");
  assert.deepEqual(unread((d) => "Wiener Straße 12, " + d + ", 10999 Berlin"), [], "as one pasted line");
  assert.deepEqual(unread((d) => listing("Wiener Straße 12, " + d + ", 10999 Berlin")), [], "as the address line of a pasted listing");
});

test("BH-386 the house number may carry a letter, with a space or without", () => {
  for (const number of ["9 A", "9A", "9 a", "9a"]) {
    for (const text of ["Gartenstraße " + number + ", Mitte, 10115 Berlin", listing("Gartenstraße " + number + ", Mitte, 10115 Berlin")]) {
      assert.deepEqual(place(text), { street: "Gartenstraße", number: 9, suffix: "A", plz: "10115" }, text);
    }
  }
});

test("BH-386 the same line in a PDF is the suggested address, with every district name", () => {
  const read = (line) => readListing(sheet([TITLE, w(line, 80, 380, 26), w("Kaltmiete:", 80, 710, 22), w("1.000 €", 360, 710, 22)])).suggestedAddresses.map((a) => a.text);
  const missed = DISTRICTS.filter((d) => String(read("Wiener Straße 12, " + d + ", 10999 Berlin")) !== "Wiener Straße 12, 10999 Berlin");
  assert.deepEqual(missed, []);
  for (const number of ["9 A", "9A"]) assert.deepEqual(read("Gartenstraße " + number + ", Mitte, 10115 Berlin"), ["Gartenstraße 9A, 10115 Berlin"], number);
  const loft = readListing(pages("loft_print"));
  assert.deepEqual(loft.suggestedAddresses.map((a) => [a.street, a.number, a.suffix, a.plz]), [["Gartenstraße", 9, "A", "10115"]], "the print of the loft");
  assert.equal(loft.flat.year, 2027);
});

test("BH-386 two pairs of one printed line are two pairs: Etage 3 von 4 and Zimmer 2", () => {
  assert.deepEqual(only(readInput("Etage: 3 von 4 Zimmer: 2").flat, ["floor", "floors", "rooms"]), { floor: 3, floors: 4, rooms: 2 });
  assert.deepEqual(only(readInput(listing("Wiener Straße 12, 10999 Berlin") + "\nEtage: 3 von 4 Zimmer: 2").flat, ["floor", "floors", "rooms"]), { floor: 3, floors: 4, rooms: 2 });
});

test("BH-393 (Ortsteil) and (Bezirk) may stand after every district name", () => {
  for (const mark of ["(Ortsteil)", "(Bezirk)"]) {
    assert.deepEqual(unread((d) => "Wiener Straße 12, " + d + " " + mark + ", 10999 Berlin"), [], mark + " in one pasted line");
    assert.deepEqual(unread((d) => listing("Wiener Straße 12, " + d + " " + mark + ", 10999 Berlin")), [], mark + " in a pasted listing");
    const inPdf = readListing(sheet([TITLE, w("Wiener Straße 2, Mitte " + mark + ", 10999 Berlin", 80, 380, 26), w("Kaltmiete:", 80, 710, 22), w("1.000 €", 360, 710, 22)]));
    assert.deepEqual(inPdf.suggestedAddresses.map((a) => a.text), ["Wiener Straße 2, 10999 Berlin"], mark + " in a PDF");
  }
});

// ---------------------------------------------------------------- a flat outside Berlin (section 4)

test("BH-383 a print of a flat in another town says the town, and suggests no Berlin street of the same name", () => {
  const got = readListing(sheet([TITLE, w("Hauptstraße 12, 14467 Potsdam", 80, 380, 26), w("Kaltmiete:", 80, 710, 22), w("1.000 €", 360, 710, 22)]));
  assert.deepEqual(got.suggestedAddresses, [], "Berlin has a Hauptstraße too: it is not this one");
  assert.deepEqual(got.elsewhere, { plz: "14467", town: "Potsdam" });
  assert.equal(readListing(pages("portal_print")).elsewhere, undefined, "the office in Potsdam does not move a Berlin flat");
});

test("BH-383 whether a postcode is Berlin's is read from the register's postcodes, not from a range of numbers", () => {
  // 12529 lies inside 10115 to 14199 and belongs to Brandenburg; no street of the register has it.
  assert.equal(elsewhere("Dorfstraße 4, 12529 Selchow"), "12529 Selchow");
  assert.equal(elsewhere("Wiener Straße 12, 10999 Berlin"), null);
});

// ---------------------------------------------------------------- new buildings (addition 3, G) and the fact sheet (addition 2, E)

test("BH-392 the date a new building is ready is read: Bezugsfrei ab, Fertigstellung, Erstbezug, Neubau", () => {
  for (const [line, ready] of [
    ["Bezugsfrei ab: 01.03.2027", "2027-03-01"], ["Bezugsfrei ab 1.9.2027", "2027-09-01"], ["Fertigstellung: 2027", "2027"], ["Fertigstellung: 09/2027", "2027-09"],
    ["Erstbezug: Oktober 2027", "2027-10"], ["Neubau, Fertigstellung 2028", "2028"], ["Bezugsfrei ab: sofort", undefined], ["Erstbezug nach Sanierung", undefined],
  ]) assert.equal(readInput(listing("Quartiersweg 3, 10829 Berlin") + "\n" + line).flat.ready, ready, line);
  assert.equal(readListing(pages("loft_print")).flat.ready, "2027-09-01", "in the print of the loft");
  assert.equal(readListing(pages("portal_print")).flat.ready, "2027-03-01", "an old house that is free later");
});

test("BH-389 a fact sheet whose plan is drawn as lines still gives its address, size, floor and rooms", () => {
  const got = readListing(pages("loft_factsheet"));
  assert.deepEqual(got.suggestedAddresses.map((a) => [a.street, a.number, a.range, a.plz]), [["Gartenstraße", 9, "-10", "10115"]]);
  assert.deepEqual(only(got.flat, ["size", "floor", "rooms"]), { size: 119.85, floor: 4, rooms: 1 }, '"Gesamt: 119,85m2", "4.OG", "1-Zimmer-Wohnung"');
});

// ---------------------------------------------------------------- a house the city does not know yet (addition 2, C)

const feature = (hnr, zusatz) => ({ properties: { adressid: "g" + hnr + (zusatz ?? ""), str_name: "Gartenstraße", hnr, hnr_zusatz: zusatz, plz: "10115", ort_name: "Mitte", plr_nr: "01100101" }, geometry: { coordinates: [390000, 5821000] } });
/** The city's register as it answers: houses 8, 9 and 10 of Gartenstraße, none with a letter. */
const register = async (address) => {
  const filter = new URL(address).searchParams.get("cql_filter"), hnr = +/hnr=(\d+)/.exec(filter)[1], letter = /hnr_zusatz ILIKE '(\w)'/.exec(filter)?.[1];
  return { features: /Gartenstra/i.test(filter) && [8, 9, 10].includes(hnr) && !letter ? [feature(hnr)] : [] };
};

test("BH-387 for a lettered house the register lacks, the house of the same number is found as the one next door", async () => {
  assert.deepEqual(await berlin.findAddress("Gartenstraße 9 A, 10115 Berlin", register), [], "the register has no 9 A: no house is made up");
  assert.equal(typeof berlin.nextDoor, "function", "berlin.js exports nextDoor(text, get)");
  const next = await berlin.nextDoor("Gartenstraße 9 A, 10115 Berlin", register);
  assert.equal(next?.label, "Gartenstraße 9, 10115 Mitte");
  assert.equal(await berlin.nextDoor("Gartenstraße 77 A, 10115 Berlin", register), null, "no number 77 either");
  assert.equal(await berlin.nextDoor("Gartenstraße 9, 10115 Berlin", register), null, "a house the register has needs no neighbour");
});

// Addition 2, C: "with the nearest number of that street".
test("real print: for a number the register lacks, the nearest house of the street within two numbers is the one next door", async () => {
  assert.equal((await berlin.nextDoor("Gartenstraße 11, 10115 Berlin", register))?.label, "Gartenstraße 10, 10115 Mitte");
  assert.equal((await berlin.nextDoor("Gartenstraße 12 B, 10115 Berlin", register))?.label, "Gartenstraße 10, 10115 Mitte");
  assert.equal(await berlin.nextDoor("Gartenstraße 13, 10115 Berlin", register), null);
  assert.equal(await berlin.nextDoor("Hauptstraße 12, 14467 Potsdam", register), null, "another town");
});
