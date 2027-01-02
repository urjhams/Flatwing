// The floor plan order, part 3: a listing as PDF. js/listing_pdf.js joins each label of the text layer with its own value
// by the positions of the words, and keeps the facts of this flat only. Every flat, street and name here is invented.
//
// What js/listing_pdf.js has to export, and nothing else:
//   readListing(pages) -> { place, flat, from, both }
//     pages   what readPdf of packages/plan-reader/pdf/read_pdf.js gives as `pages`, plain data:
//             { width, height, text, words: [{ text, box: [x0, y0, x1, y1], confidence }], image }, boxes from the top left.
//     place   as readInput gives it: { address: { street, number, suffix, plz }, plz }, {} where nothing was read.
//     flat    as readInput gives it (rent, service, heat, warm, size, rooms, floor, floors), and:
//             year       the year built, by listedYear
//             parking    euros a month for a garage or a parking space, a cost of its own
//             heatingIn  "inside" where the heating is in the service charges, as heatingIn() of js/cost.js says it
//             A fact that was not read is absent.
//     from    for each fact read, under its key (the address under "address"): { page, text, box, how }:
//             the page (from 1) and the word the value was read from, as it was given, and how label and value were joined.
//     both    { key: [the values] } where two values of this flat compete for one fact; the fact is then not in flat.
//     `kind` and `level` of readInput may be there too. Nothing else is: no other word of the page leaves the module.
//
// The words of the own PDFs (tests/sheets/list.mjs of the plan reader) are held below as plain data, printed once by
// tests/fixtures/make_listing_pdf_items.mjs. p3 is a scanned page: it has no words.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { readInput } from "../js/read_input.js";
import { listedYear } from "../js/rent_agent.js";
import { rentCheck } from "../js/rent.js";
import { MIETSPIEGEL } from "../data/baked/mietspiegel2026.js";

const MODULE = new URL("../js/listing_pdf.js", import.meta.url);
// Ruling of 28 December 09:46: the register of streets is an argument of the reader; here it holds the pages' streets.
const register = (rows) => ({ districts: ["Mitte"], streets: rows.map(([name, ...postcodes], i) => [name, String(i), [0], postcodes]) });
const REGISTER = register([
  ["Papierweg", 10999], ["Amtsweg", 10623], ["Musterhofstieg", 10999], ["Beispielzeile", 10999],
  ["Erfundene Allee", 10999], ["Erfundene Straße", 10999], ["Erfundener Damm", 10999],
  ["Am Friedrichshain", 10407], ["Alt-Moabit", 10555, 10559], ["An der Urania", 10787], ["Am Treptower Park", 12435],
  ["Unter den Linden", 10117], ["Straße des 17. Juni", 10623], ["Am Volkspark", 10715], ["Straße 12", 13086], ["Straße 178", 13086],
]);
async function read(pages, streets = REGISTER) {
  assert.ok(existsSync(MODULE), "js/listing_pdf.js is missing: a listing PDF cannot be read");
  const got = (await import(MODULE)).readListing(pages, streets);
  onlySuggested(got, streets);
  return got;
}

// Ruling of 28 December 10:02: no address is a fact. What there is of one is a suggestion for the page to confirm: a street
// of the register, a plain house number (a letter only glued, a range only with "-" or "+"), a postcode of that street.
function onlySuggested(got, streets) {
  assert.deepEqual([got.place, got.from.address, got.both["address"]], [{}, undefined, undefined], "an address fact");
  assert.ok(got.suggestedAddresses.length <= 3, "more than three suggestions");
  for (const a of got.suggestedAddresses) {
    const [, , , postcodes] = streets.streets.find(([name]) => name === a.street) ?? [];
    assert.ok(postcodes, `not a street of the register: ${a.street}`);
    assert.ok(a.plz === null || postcodes.includes(+a.plz), `not a postcode of ${a.street}: ${a.plz}`);
    assert.ok(Number.isInteger(a.number) && /^[A-Z]?$/.test(a.suffix ?? "") && /^(?:[-+]\d+[a-z]?)?$/i.test(a.range ?? ""), JSON.stringify(a));
    const written = a.text.slice(a.street.length + 1).replace(a.plz ? `, ${a.plz} Berlin` : "", "");
    assert.ok(a.text.startsWith(`${a.street} `) && /^\d{1,4}[a-z]?(?:[-+]\d{1,4}[a-z]?)?$/i.test(written), a.text);
    assert.deepEqual(Object.keys(a).filter((key) => !["street", "number", "suffix", "plz", "range", "text"].includes(key)), []);
  }
}

// ---------------------------------------------------------------- pages as plain data

const sheet = (words, { width = 595, height = 842 } = {}) => ({ width, height, text: words.length > 0, words, image: null });
const held = (rows) => rows.map(([text, ...box]) => ({ text, box, confidence: 100 }));
/** A word at x with its top at y; its height is the type size. */
const w = (text, x, y, size = 11) => ({ text, box: [x, y, x + Math.round(text.length * size * 0.5), y + size], confidence: 100 });
/** Label and value on one line each: [label, value]. */
const table = (rows, top = 120, x = 60, valueX = 300, size = 11) => rows.flatMap(([label, value], i) => [
  w(label, x, top + i * 22, size), ...(value === undefined ? [] : [w(value, valueX, top + i * 22, size)]),
]);
/** The title in large type and the address under it: the start of this flat's block. */
const head = (address = "Papierweg 8, 10999 Berlin") => [w("Helle Wohnung mit zwei Zimmern", 60, 50, 18), w(address, 60, 84)];

const LISTING = held([
  ["Helle Wohnung mit zwei Zimmern", 60, 53.2, 224.4, 64.2], ["Papierweg 8, 10999 Berlin", 60, 81.2, 189, 92.2],
  ["Kaltmiete:", 60, 123.2, 108.9, 134.2], ["1.150 €", 300, 123.2, 336.7, 134.2],
  ["Nebenkosten:", 60, 145.2, 127.9, 156.2], ["210 €", 300, 145.2, 327.5, 156.2],
  ["Gesamtmiete:", 60, 167.2, 128.5, 178.2], ["1.360 €", 300, 167.2, 336.7, 178.2],
  ["Heizkosten:", 60, 189.2, 117.5, 200.2], ["in Nebenkosten enthalten", 300, 189.2, 424.7, 200.2],
  ["Garage/Stellplatz:", 60, 211.2, 147.4, 222.2], ["95 €", 300, 211.2, 321.4, 222.2],
  ["Wohnfläche:", 60, 233.2, 121.1, 244.2], ["64,5 m²", 300, 233.2, 337.3, 244.2],
  ["Zimmer:", 60, 255.2, 100.3, 266.2], ["2", 300, 255.2, 306.1, 266.2],
  ["Etage:", 60, 277.2, 91.8, 288.2], ["3 von 5", 300, 277.2, 336.1, 288.2],
  ["Baujahr:", 60, 299.2, 101, 310.2], ["2016", 300, 299.2, 324.5, 310.2],
]);
const OTHERS = held([
  ["Angemeldet als Erika Beispiel", 60, 23.2, 205.5, 34.2], ["Erfundene Allee 17, 10999 Berlin", 60, 63.2, 221.4, 74.2],
  ["Kaltmiete:", 60, 103.2, 108.9, 114.2], ["890 €", 300, 103.2, 327.5, 114.2],
  ["Wohnfläche:", 60, 125.2, 121.1, 136.2], ["52 m²", 300, 125.2, 328.1, 136.2],
  ["Zimmer:", 60, 147.2, 100.3, 158.2], ["2", 300, 147.2, 306.1, 158.2],
  ["Anzeige: Umzugskartons jetzt günstig mieten", 60, 213.2, 280.1, 224.2],
  ["Ähnliche Wohnungen in der Nähe", 60, 273.2, 224.5, 284.2],
  ["Musterhofstieg 1: 81,5 m² für 1.420 €", 60, 303.2, 240.4, 314.2],
  ["Beispielzeile 30: 33 m² für 640 €", 60, 328.2, 217.1, 339.2],
]);

const labels = (words) => words.filter((x) => x.text.endsWith(":"));
const values = (words) => words.filter((x) => !x.text.endsWith(":"));
const swap = (words, a, b) => words.map((x) => (x.text === a ? words.find((y) => y.text === b) : x.text === b ? words.find((y) => y.text === a) : x));
/** The same words at the same places, listed in another order: what differs between two PDF writers. */
const ORDERS = {
  "line by line": (words) => words,
  "all labels, then all values": (words) => [...labels(words), ...values(words)],
  "all values, then all labels": (words) => [...values(words), ...labels(words)],
  "from the last word to the first": (words) => [...words].reverse(),
  "every seventh word": (words) => words.map((_, i) => words[(i * 7) % words.length]),
  "the total's figure listed where the cold rent's belongs": (words) => swap(words, "1.150 €", "1.360 €"),
  "the garage's figure listed right after the heating label": (words) => {
    const garage = words.find((x) => x.text === "95 €"), rest = words.filter((x) => x !== garage);
    const at = rest.findIndex((x) => x.text === "Heizkosten:") + 1;
    return [...rest.slice(0, at), garage, ...rest.slice(at)];
  },
};

const ADDRESS = { street: "Papierweg", number: 8, plz: "10999" };
const addressOf = ({ place }) => place.address && { street: place.address.street, number: place.address.number, plz: place.address.plz };
// Ruling of 28 December 10:02: what was "read" or "asked" in the names and notes below is now only suggested.
const askedStreets = (got) => got.suggestedAddresses.map((a) => a.street);
const fields = ({ text, ...address }) => address;
const first = ({ suggestedAddresses: [a] }) => a && fields(a);
/** The suggestion, where there is exactly one. */
const suggestionOf = ({ suggestedAddresses: [a, ...more] }) => (a && !more.length ? { street: a.street, number: a.number, plz: a.plz } : undefined);
const FACTS = { rent: 1150, service: 210, warm: 1360, size: 64.5, rooms: 2, floor: 3, floors: 5, year: 2016, parking: 95, heatingIn: "inside" };
const facts = (got, expected, note) => {
  for (const [key, value] of Object.entries(expected)) assert.equal(got.flat[key], value, `${note ?? ""} ${key}`);
};

// ---------------------------------------------------------------- the own listing, in every reading order

// The order: "One order took the total rent for the cold rent and lost the address. The other took the garage rent
// for the heating cost and lost the year built. Use the positions of the words to join a label with its own value."
for (const [name, order] of Object.entries(ORDERS)) {
  test(`own listing PDF, ${name}: every fact is this flat's, joined by position`, async () => {
    const got = await read([sheet(order(LISTING))]);
    facts(got, FACTS, name);
    assert.deepEqual(suggestionOf(got), ADDRESS, `${name}: address`);
    assert.equal(got.flat.heat, undefined, "no figure for heating: it is in the service charges");
    assert.deepEqual(got.both, {}, "nothing competes");
  });
}

test("each fact comes with the word it was read from, and how it was joined", async () => {
  const got = await read([sheet(ORDERS["all labels, then all values"](LISTING))]);
  const word = (text) => LISTING.find((x) => x.text === text);
  for (const [key, text] of [["rent", "1.150 €"], ["service", "210 €"], ["warm", "1.360 €"], ["size", "64,5 m²"], ["rooms", "2"],
    ["floor", "3 von 5"], ["year", "2016"], ["parking", "95 €"], ["heatingIn", "in Nebenkosten enthalten"]]) {
    const from = got.from[key];
    assert.ok(from, `${key}: no word named`);
    assert.equal(from.page, 1, key);
    assert.equal(from.text, text, key);
    assert.deepEqual(from.box, word(text).box, key);
    assert.ok(typeof from.how === "string" && from.how.length > 0, `${key}: how it was joined is not said`);
  }
  assert.deepEqual(got.suggestedAddresses.map((a) => a.text), ["Papierweg 8, 10999 Berlin"]);
});

// The value in the label's column: a row of labels with the values under them.
const COLUMNS = [
  ...head(),
  w("Kaltmiete", 60, 130), w("Nebenkosten", 220, 130), w("Gesamtmiete", 380, 130),
  w("1.150 €", 60, 148), w("210 €", 220, 148), w("1.360 €", 380, 148),
  w("Wohnfläche", 60, 190), w("Zimmer", 220, 190), w("Baujahr", 380, 190),
  w("64,5 m²", 60, 208), w("2", 220, 208), w("2016", 380, 208),
];
for (const [name, order] of Object.entries({
  "row by row": (x) => x,
  "column by column": (x) => [...x].sort((a, b) => a.box[0] - b.box[0] || a.box[1] - b.box[1]),
  "from the last word to the first": (x) => [...x].reverse(),
})) {
  test(`values under their labels, listed ${name}`, async () => {
    const got = await read([sheet(order(COLUMNS))]);
    facts(got, { rent: 1150, service: 210, warm: 1360, size: 64.5, rooms: 2, year: 2016 }, name);
    assert.deepEqual(suggestionOf(got), ADDRESS);
    const line = await read([sheet(LISTING)]);
    assert.notEqual(got.from.rent.how, line.from.rent.how, "a column join and a line join are told apart");
  });
}

test("the nearest value on the line is the label's, not one that stands further on", async () => {
  const got = await read([sheet([...head(),
    w("Kaltmiete:", 60, 130), w("1.150 €", 150, 130), w("Kaution:", 320, 130), w("3.450 €", 420, 130),
    w("Wohnfläche:", 60, 152), w("64,5 m²", 150, 152), w("Grundstück:", 320, 152), w("480 m²", 420, 152),
  ])]);
  // Ruling of 28 December 10:20: an unknown label behind the value is more words: that value is not read.
  facts(got, { rent: 1150 });
  assert.deepEqual([got.flat.warm, got.flat.size], [undefined, undefined]);
});

test("a label without a value of its own takes no number that only comes next in the reading order", async () => {
  for (const words of [
    // empty field, then the parking label and its figure on the same line
    [...head(), ...table([["Kaltmiete:", "700 €"]]), w("Heizkosten:", 60, 160), w("Stellplatz:", 200, 160), w("130 €", 300, 160)],
    // empty field, the next line's figure belongs to the next label
    [...head(), ...table([["Kaltmiete:", "700 €"], ["Heizkosten:"], ["Stellplatz:", "130 €"]])],
    // empty field, a figure far down the page in another column
    [...head(), ...table([["Kaltmiete:", "700 €"], ["Heizkosten:"]]), w("130 €", 450, 600)],
  ]) {
    const got = await read([sheet(words)]);
    assert.equal(got.flat.rent, 700);
    assert.equal(got.flat.heat, undefined, "130 € is not the heating's");
  }
});

// "lost the address": a PDF cuts one printed line into several words, in any order.
for (const [name, words] of [
  ["one line cut into three words", [w("Papierweg", 60, 84), w("8,", 112, 84), w("10999 Berlin", 126, 84)]],
  ["the same three words listed from the right", [w("10999 Berlin", 126, 84), w("8,", 112, 84), w("Papierweg", 60, 84)]],
  ["street and city on two lines", [w("Papierweg 8", 60, 84), w("10999 Berlin", 60, 98)]],
  ["a labelled address", [w("Adresse:", 60, 98), w("Papierweg 8, 10999 Berlin", 300, 98)]],
]) {
  test(`the address is kept: ${name}`, async () => {
    const [first, ...rest] = words;
    const got = await read([sheet([w("Helle Wohnung mit zwei Zimmern", 60, 50, 18), first, ...table([["Kaltmiete:", "1.150 €"]]), ...rest])]);
    assert.deepEqual(suggestionOf(got), ADDRESS);
    assert.equal(got.flat.rent, 1150);
  });
}

// ---------------------------------------------------------------- "in Nebenkosten enthalten": included, not a figure

for (const [label, value] of [
  ["Heizkosten:", "in Nebenkosten enthalten"], ["Heizkosten:", "in den Nebenkosten enthalten"],
  ["Heizkosten:", "sind in den Nebenkosten enthalten"], ["Heating costs:", "included in service charges"],
]) {
  test(`"${label} ${value}": the heating is included and has no figure`, async () => {
    const got = await read([sheet([...head(), ...table([["Kaltmiete:", "1.150 €"], ["Nebenkosten:", "210 €"], [label, value], ["Stellplatz:", "130 €"]])])]);
    facts(got, { rent: 1150, service: 210, parking: 130, heatingIn: "inside" });
    assert.equal(got.flat.heat, undefined);
  });
}

test("heating with a figure of its own, or said to be apart, is not included", async () => {
  const paid = await read([sheet([...head(), ...table([["Kaltmiete:", "1.150 €"], ["Nebenkosten:", "210 €"], ["Heizkosten:", "90 €"]])])]);
  facts(paid, { rent: 1150, service: 210, heat: 90 });
  assert.notEqual(paid.flat.heatingIn, "inside");
  const apart = await read([sheet([...head(), ...table([["Kaltmiete:", "1.150 €"], ["Heizkosten:", "nicht in den Nebenkosten enthalten"]])])]);
  assert.equal(apart.flat.heatingIn, "apart");
  assert.equal(apart.flat.heat, undefined);
  const silent = await read([sheet([...head(), ...table([["Kaltmiete:", "1.150 €"]])])]);
  assert.equal(silent.flat.heatingIn, undefined);
});

// ---------------------------------------------------------------- garage or parking: its own cost

for (const label of ["Garage/Stellplatz:", "Stellplatz:", "Tiefgaragenstellplatz:", "Garagenmiete:", "Parking space:"]) {
  test(`"${label}" is a cost of its own: not the heating, not the cold rent`, async () => {
    const got = await read([sheet([...head(), ...table([["Kaltmiete:", "1.150 €"], ["Gesamtmiete:", "1.360 €"], ["Heizkosten:", "in Nebenkosten enthalten"], [label, "130 €"], ["Baujahr:", "2016"]])])]);
    facts(got, { rent: 1150, warm: 1360, parking: 130, year: 2016 });
    assert.equal(got.flat.heat, undefined);
    assert.equal(got.flat.service, undefined);
  });
}

test("a garage figure alone on the page is never the rent", async () => {
  const got = await read([sheet([...head(), ...table([["Stellplatz:", "130 €"], ["Wohnfläche:", "64,5 m²"]])])]);
  assert.equal(got.flat.rent, undefined);
  assert.equal(got.flat.price, undefined);
  assert.equal(got.flat.parking, 130);
});

test("real heating beside a garage stays the heating, and a space without a figure costs no figure", async () => {
  const both = await read([sheet([...head(), ...table([["Kaltmiete:", "700 €"], ["Heizkosten:", "130 €"], ["Garage:", "60 €"]])])]);
  facts(both, { rent: 700, heat: 130, parking: 60 });
  const none = await read([sheet([...head(), ...table([["Kaltmiete:", "700 €"], ["Stellplatz:", "vorhanden"], ["Heizkosten:", "90 €"]])])]);
  facts(none, { rent: 700, heat: 90 });
  assert.equal(none.flat.parking, undefined);
});

// ---------------------------------------------------------------- a total or warm rent is never the cold rent

for (const label of ["Gesamtmiete:", "Warmmiete:", "Total rent:"]) {
  test(`"${label}" without a cold rent: no cold rent is made of it`, async () => {
    const got = await read([sheet([...head(), ...table([[label, "1.360 €"], ["Wohnfläche:", "64,5 m²"]])])]);
    assert.equal(got.flat.warm, 1360);
    assert.equal(got.flat.rent, undefined);
    assert.equal(got.flat.price, undefined);
  });
}

test("the total above the cold rent is still the total", async () => {
  const got = await read([sheet([...head(), ...table([["Gesamtmiete:", "1.360 €"], ["Kaltmiete:", "1.150 €"]])])]);
  facts(got, { rent: 1150, warm: 1360 });
});

// ---------------------------------------------------------------- two values for one fact

// Ruling of 28 December 10:20: two labels of one fact, and it is not read; nothing below the second is.
for (const [key, label, first, second, expected] of [
  ["rent", "Kaltmiete:", "890 €", "950 €", [890, 950]],
  ["size", "Wohnfläche:", "52 m²", "58 m²", [52, 58]],
  ["year", "Baujahr:", "1912", "2016", [1912, 2016]],
  ["parking", "Stellplatz:", "60 €", "90 €", [60, 90]],
]) {
  test(`a second "${label}": "${key}" is not read, both are candidates`, async () => {
    const got = await read([sheet([...head(), ...table([[label, first], ["Zimmer:", "2"], [label, second], ["Etage:", "3"]])])]);
    assert.equal(got.flat[key], undefined);
    assert.deepEqual(got.both, { [key]: expected });
    assert.deepEqual([got.flat.rooms, got.flat.floor], [2, undefined]);
  });
}

test("the same value printed twice is not read either", async () => {
  const got = await read([sheet([...head(), ...table([["Kaltmiete:", "890 €"], ["Baujahr:", "1912"], ["Kaltmiete:", "890 €"]])])]);
  assert.deepEqual([got.flat, got.both], [{ year: 1912 }, { rent: [890, 890] }]);
});

// ---------------------------------------------------------------- year built, by listedYear

// BH-075
for (const year of [2014, 2016, 2024]) {
  test(`a year built of ${year} reaches the rent check's first-use sentence`, async () => {
    const got = await read([sheet([...head(), ...table([["Kaltmiete:", "1.150 €"], ["Wohnfläche:", "64,5 m²"], ["Baujahr:", String(year)]])])]);
    assert.equal(got.flat.year, year);
    const check = rentCheck({ cold_rent: got.flat.rent, area: got.flat.size }, MIETSPIEGEL, got.flat.year);
    assert.equal(check.first_use?.year, year);
    assert.match(check.first_use.says, /probably does not apply/);
  });
}

// BH-075
test("an old house gets no first-use sentence, and the year of the heating is not the house's", async () => {
  const old = await read([sheet([...head(), ...table([["Kaltmiete:", "1.150 €"], ["Baujahr:", "1912"], ["Baujahr Heizung:", "2019"]])])]);
  // Ruling of 28 December 10:20: both labels mention the year, so neither is read.
  assert.deepEqual([old.flat.year, old.both.year], [undefined, [1912]]);
  const heating = await read([sheet([...head(), ...table([["Kaltmiete:", "1.150 €"], ["Baujahr Heizung:", "2019"]])])]);
  assert.equal(heating.flat.year, undefined);
});

// ---------------------------------------------------------------- a listing in English labels

const ENGLISH = [
  w("Bright two-room flat", 60, 50, 18), w("Papierweg 8, 10999 Berlin", 60, 84),
  ...table([["Cold rent:", "€1,150"], ["Service charges:", "€210"], ["Total rent:", "€1,360"], ["Heating:", "included in service charges"],
    ["Parking space:", "€130"], ["Living space:", "64.5 m²"], ["Rooms:", "2"], ["Year built:", "2016"]]),
];
for (const name of ["line by line", "all labels, then all values", "from the last word to the first"]) {
  test(`English labels, ${name}: the same facts`, async () => {
    const got = await read([sheet(ORDERS[name](ENGLISH))]);
    facts(got, { rent: 1150, service: 210, warm: 1360, size: 64.5, rooms: 2, year: 2016, parking: 130, heatingIn: "inside" }, name);
    assert.equal(got.flat.heat, undefined);
    assert.deepEqual(suggestionOf(got), ADDRESS);
  });
}

// ---------------------------------------------------------------- "A printed page also holds other flats..."

/** No word of another flat, of an advert or of the person, anywhere in what the module gives back. */
function nothingElse(got, words) {
  const all = JSON.stringify(got);
  for (const no of words) assert.ok(!all.includes(no), `given back: ${no}`);
  for (const key of Object.keys(got)) assert.ok(["place", "flat", "from", "both", "suggestedAddresses", "kind", "level"].includes(key), `given back: ${key}`);
}
const FOREIGN = ["Erika", "Beispiel", "Anzeige", "Umzugskartons", "Ähnliche", "Musterhofstieg", "Beispielzeile", "1420", "1.420", "640", "81.5", "81,5"];

for (const name of ["line by line", "all labels, then all values", "from the last word to the first"]) {
  test(`page with other flats below, ${name}: this flat's facts and nothing of the rest`, async () => {
    const got = await read([sheet(ORDERS[name](OTHERS))]);
    facts(got, { rent: 890, size: 52, rooms: 2 }, name);
    // Ruling of 28 December 09:36: the other flats' addresses are in the file, so this one is asked, not read.
    assert.equal(got.place.address, undefined);
    assert.deepEqual(askedStreets(got), ["Erfundene Allee"]);
    assert.deepEqual(got.both, {}, "another flat's figure does not compete");
    nothingElse(got, FOREIGN);
  });
}

const MINE = [...head(), ...table([["Kaltmiete:", "890 €"], ["Wohnfläche:", "52 m²"], ["Zimmer:", "2"]])];
const elsewhereRows = [["Kaltmiete:", "1.420 €"], ["Wohnfläche:", "81,5 m²"], ["Baujahr:", "2022"], ["Stellplatz:", "75 €"]];
const ELSEWHERE = ["1420", "1.420", "81.5", "81,5", "2022", "Musterhofstieg", "Erika"];
function onlyMine(got) {
  facts(got, { rent: 890, size: 52, rooms: 2 });
  assert.equal(got.flat.year, undefined);
  assert.equal(got.flat.parking, undefined);
  // Ruling of 28 December 09:36: a second address is in the file, past the block: asked, and it is no candidate.
  assert.equal(got.place.address, undefined);
  assert.deepEqual(askedStreets(got), ["Papierweg"]);
  assert.deepEqual(got.both, {});
  nothingElse(got, ELSEWHERE);
}
// Ruling of 28 December 09:22: a second address inside the first block, and no label of the flat: it is asked.
function mineButAsked(got) {
  facts(got, { rent: 890, size: 52, rooms: 2 });
  assert.equal(got.flat.year, undefined);
  assert.equal(got.flat.parking, undefined);
  assert.equal(got.place.address, undefined);
  assert.deepEqual(askedStreets(got).sort(), ["Musterhofstieg", "Papierweg"]);
  assert.deepEqual(got.both, {});
  nothingElse(got, ELSEWHERE.filter((x) => x !== "Musterhofstieg"));
}

test("other flats far below, under a heading no site list knows", async () => {
  onlyMine(await read([sheet([...MINE, w("Noch mehr für dich", 60, 420, 13), w("Musterhofstieg 1, 10999 Berlin", 60, 450, 8), ...table(elsewhereRows, 470, 60, 200, 8)])]));
});

test("other flats in small type beside this one, on the same lines", async () => {
  const side = [w("Musterhofstieg 1", 450, 98, 8), ...table(elsewhereRows, 120, 450, 525, 8)];
  // Ruling of 28 December 09:22: the second "Kaltmiete" is on the first line of facts, so the block ends there.
  // Ruling of 28 December 10:33: that line repeats a label, so nothing on it is this flat's fact, whatever the type size.
  for (const words of [[...MINE, ...side], [...side, ...MINE]]) {
    const got = await read([sheet(words)]);
    // Ruling of 28 December 10:20: the two rents on one line are candidates, neither is this flat's fact.
    assert.deepEqual([got.flat, got.both], [{}, { rent: [890, 1420] }]);
    assert.deepEqual(askedStreets(got).sort(), ["Musterhofstieg", "Papierweg"]);
  }
});

test("another flat in small type above the title: the block under the large title is this flat's", async () => {
  mineButAsked(await read([sheet([
    w("Angemeldet als Erika Beispiel", 420, 8, 8), w("Musterhofstieg 1, 10999 Berlin", 60, 14, 8), w("81,5 m² für 1.420 €", 60, 26, 8),
    w("Helle Wohnung mit zwei Zimmern", 60, 90, 18), w("Papierweg 8, 10999 Berlin", 60, 124),
    ...table([["Kaltmiete:", "890 €"], ["Wohnfläche:", "52 m²"], ["Zimmer:", "2"]], 160),
  ])]));
});

test("other flats on a second page", async () => {
  onlyMine(await read([sheet(MINE), sheet([w("Weitere Angebote", 60, 40, 13), w("Musterhofstieg 1, 10999 Berlin", 60, 70, 8), ...table(elsewhereRows, 90, 60, 200, 8)])]));
});

test("only the first page is read", async () => {
  const got = await read([sheet([...head(), ...table([["Kaltmiete:", "890 €"], ["Wohnfläche:", "52 m²"]], 790)]), sheet(table([["Zimmer:", "2"], ["Baujahr:", "2016"]], 40))]);
  assert.deepEqual(got.flat, { rent: 890, size: 52 });
});

test("the person who is logged in stays out, wherever the name is printed", async () => {
  const got = await read([sheet([w("Erika Beispiel", 500, 20, 9), ...MINE, w("Hallo Erika Beispiel, schreib jetzt dem Anbieter", 60, 220)])]);
  facts(got, { rent: 890, size: 52, rooms: 2 });
  nothingElse(got, ["Erika", "Beispiel", "Anbieter", "Hallo", "Helle Wohnung"]);
});

test("a page without words, a scan, gives no fact", async () => {
  const got = await read([{ width: 800, height: 600, text: false, words: [], image: null }]);
  assert.deepEqual([got.place, got.flat, got.from, got.both], [{}, {}, {}, {}]);
});

// "Never show, store or send the rest, and never give the text of the PDF to a model."
test("one argument, one export, and nothing is sent, stored or printed", async (t) => {
  assert.ok(existsSync(MODULE), "js/listing_pdf.js is missing: a listing PDF cannot be read");
  const module_ = await import(MODULE);
  assert.deepEqual(Object.keys(module_), ["readListing"]);
  assert.equal(module_.readListing.length, 1, "the pages are all it takes: no model, no sink, no callback");
  const source = readFileSync(MODULE, "utf8");
  assert.doesNotMatch(source, /\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|localStorage|sessionStorage|indexedDB|\bimport\s*\(|console\./);
  const out = [];
  t.mock.method(globalThis, "fetch", async (...a) => { out.push(a); throw new Error("no network"); });
  for (const name of ["log", "info", "warn", "error", "debug"]) t.mock.method(console, name, (...a) => out.push(a));
  const before = JSON.stringify([sheet(OTHERS)]), pages = JSON.parse(before);
  module_.readListing(pages);
  assert.deepEqual(out, []);
  assert.equal(JSON.stringify(pages), before, "the pages are left as they were");
});

// ---------------------------------------------------------------- as today: pasted text through readInput and listedYear

const PASTED = ["Papierweg 8, 10999 Berlin", "Kaltmiete: 1.150 €", "Nebenkosten: 210 €", "Gesamtmiete: 1.360 €",
  "Heizkosten: in Nebenkosten enthalten", "Garage/Stellplatz: 130 €", "Wohnfläche: 64,5 m²", "Zimmer: 2", "Etage: 3 von 5", "Baujahr: 2016"].join("\n");

test("as today: a pasted listing with garage and included heating reads as it did", () => {
  const { place, flat } = readInput(PASTED);
  assert.deepEqual(addressOf({ place }), ADDRESS);
  assert.deepEqual(flat, { rent: 1150, service: 210, warm: 1360, size: 64.5, rooms: 2, floor: 3, floors: 5 });
  assert.equal(listedYear(PASTED), 2016);
});

test("as today: pasted garage, total, heating and price lines", () => {
  const flat = (text) => readInput(text).flat;
  assert.deepEqual(flat("Kaltmiete 700 €\nHeizkosten 90 €\nGarage 60 €"), { rent: 700, heat: 90 });
  assert.deepEqual(flat("Warmmiete: 1.360 €\nHeizkosten in den Nebenkosten enthalten\nStellplatz: 130 €"), { warm: 1360 });
  assert.deepEqual(flat("Cold rent: €1,150\nTotal rent: €1,360\nHeating: included in service charges\nParking space: €130"), { rent: 1150, warm: 1360 });
  assert.deepEqual(flat("Gesamtmiete\n1.360 €\nKaltmiete\n1.150 €"), { rent: 1150, warm: 1360 });
  assert.equal(flat("Schöne Wohnung\n890 €").price, 890);
});

test("as today: a pasted page is cut at its other flats, and the year of the heating is not the house's", () => {
  const text = "Kaltmiete: 890 €\nWohnfläche: 52 m²\nÄhnliche Wohnungen in der Nähe\nKaltmiete: 1.420 €\nBaujahr: 2022";
  assert.deepEqual(readInput(text).flat, { rent: 890, size: 52 });
  assert.equal(listedYear(text), undefined);
  assert.equal(listedYear("Baujahr: 1912\nBaujahr Heizung: 2019"), 1912);
});

// ---------------------------------------------------------------- a larger heading further down

const OWN = [...head(), ...table([["Kaltmiete:", "890 €"], ["Wohnfläche:", "52 m²"], ["Zimmer:", "2"]])];
const ownOnly = async (words, note, asked) => {
  const got = await read([sheet(words)]);
  facts(got, { rent: 890, size: 52, rooms: 2 }, note);
  assert.deepEqual(suggestionOf(got), asked ? undefined : ADDRESS, note);
  if (asked) assert.deepEqual(askedStreets(got), ["Papierweg", "Musterhofstieg"], note);
  assert.equal(got.flat.year, undefined, note);
  assert.deepEqual(got.both, {}, note);
};

test("a larger heading further down does not take the title's place", async () => {
  await ownOnly([...OWN, w("Noch mehr für dich", 60, 300, 22), w("Musterhofstieg 1, 10999 Berlin", 60, 340),
    ...table([["Kaltmiete:", "1.420 €"], ["Wohnfläche:", "81,5 m²"], ["Baujahr:", "2022"]], 370)], "another flat below");
  await ownOnly([...OWN, w("Jetzt Umzug planen", 60, 300, 22), w("Kartons günstig mieten", 60, 340)], "an advert below");
  await ownOnly([...OWN, w("Lage und Umgebung", 60, 300, 20), w("Ruhig und nah am Park", 60, 340)], "a section heading below");
});

test("a large teaser above the title is not the title", async () => {
  await ownOnly([w("Jetzt Umzug planen", 60, 10, 22), ...OWN], "teaser above");
});

// ---------------------------------------------------------------- only a parking label gives a parking figure

for (const [label, value] of [
  ["Stellplatz Kaufpreis:", "25.000 €"], ["Kaufpreis Stellplatz:", "18.000 €"], ["Warmmiete mit Garage:", "1.200 €"],
  ["Miete inkl Stellplatz:", "990 €"], ["Miete ohne Garage:", "800 €"],
]) {
  test(`"${label}" is not the parking's figure`, async () => {
    const got = await read([sheet([...head(), ...table([[label, value], ["Zimmer:", "2"]])])]);
    assert.equal(got.flat.parking, undefined);
    assert.equal(got.flat.rent, undefined);
  });
}

for (const label of ["Garage:", "Tiefgarage:", "Stellplatzmiete:", "Tiefgaragenmiete:", "Miete Stellplatz:"]) {
  test(`"${label}" is a parking label`, async () => {
    const got = await read([sheet([...head(), ...table([[label, "60 €"]])])]);
    assert.equal(got.flat.parking, 60);
  });
}

// ---------------------------------------------------------------- an empty field takes nothing from across the page

test("an empty field does not take an amount far across the page", async () => {
  for (const words of [
    [...head(), ...table([["Kaltmiete:", "700 €"], ["Heizkosten:"]]), w("1.150 €", 500, 142)],
    [...head(), w("Heizkosten:", 60, 142), w("1.150 €", 500, 142)],
    [...head(), ...table([["Kaltmiete:", "700 €"], ["Heizkosten:"]]), w("1.150 €", 400, 142)],
    [...head(), ...table([["Kaltmiete:", "700 €"], ["Zimmer:", "2"], ["Heizkosten:"], ["Nebenkosten:"]]), w("1.150 €", 500, 164), w("990 €", 500, 186)],
  ]) {
    const got = await read([sheet(words)]);
    assert.equal(got.flat.heat, undefined);
    assert.equal(got.flat.service, undefined);
  }
});

// ---------------------------------------------------------------- the provider's address is not the flat's

const DISTRICT_ONLY = [w("Helle Wohnung mit zwei Zimmern", 60, 50, 18), w("Kreuzberg, Berlin", 60, 84), ...table([["Kaltmiete:", "890 €"], ["Zimmer:", "2"]])];
// Ruling of 28 December 10:20: reading stops at a line of other words, so an address below one is not suggested.
for (const [name, words] of [
  ["under the provider", [w("Anbieter: Muster Immobilien GmbH", 60, 200), w("Amtsweg 5, 10623 Berlin", 60, 216)]],
  ["under the contact and the manager", [w("Ihr Ansprechpartner", 60, 200), w("Muster Hausverwaltung GmbH", 60, 216), w("Amtsweg 5, 10623 Berlin", 60, 232)]],
  ["beside the provider", [w("Muster Wohnen AG", 60, 200), w("Amtsweg 5, 10623 Berlin", 300, 200)]],
  ["far below the facts", [w("Amtsweg 5, 10623 Berlin", 60, 500)]],
]) {
  // Ruling of 28 December 09:36: the only address of the file is read, wherever it stands.
  test(`the one address of the file, ${name}: ${name === "far below the facts" ? "suggested" : "not reached"}`, async () => {
    const got = await read([sheet([...DISTRICT_ONLY, ...words])]);
    assert.deepEqual(suggestionOf(got), name === "far below the facts" ? { street: "Amtsweg", number: 5, plz: "10623" } : undefined);
    assert.equal(got.flat.rent, 890);
  });
}

// ---------------------------------------------------------------- a value printed above its label

const stack = (words) => words.map((text, i) => w(text, 60, 130 + i * 15));

// BH-082
test("a stack of values over their labels is not one of the three shapes: not read", async () => {
  const got = await read([sheet([...head(), ...stack(["890 €", "Kaltmiete", "90 €", "Heizkosten", "130 €", "Stellplatz", "2016", "Baujahr"])])]);
  assert.deepEqual([got.flat, got.both], [{}, {}]);
});

// BH-082
test("a key-figure grid with the values over the labels", async () => {
  const got = await read([sheet([...head(),
    w("890 €", 60, 130), w("2", 220, 130), w("52 m²", 380, 130),
    w("Kaltmiete", 60, 145), w("Zimmer", 220, 145), w("Wohnfläche", 380, 145),
    w("1.100 €", 60, 185), w("210 €", 220, 185),
    w("Warmmiete", 60, 200), w("Nebenkosten", 220, 200),
  ])]);
  facts(got, { rent: 890, rooms: 2, size: 52, warm: 1100, service: 210 });
});

// BH-082
test("a column of values over labels is not one of the three shapes: not read", async () => {
  const got = await read([sheet([...head(), ...stack(["890 €", "Kaltmiete", "210 €", "Nebenkosten", "90 €", "Heizkosten", "1.190 €", "Gesamtmiete"])])]);
  assert.deepEqual(got.flat, {});
});

// BH-082
test("where a column does not say if its values stand above or below, nothing is read", async () => {
  for (const words of [
    ["890 €", "Kaltmiete", "950 €"],
    // the word above the first value may be that value's label
    ["Kaution", "3.000 €", "Kaltmiete", "890 €", "Heizkosten"],
  ]) {
    const got = await read([sheet([...head(), ...stack(words)])]);
    assert.equal(got.flat.rent, undefined, words.join(" / "));
  }
});

// ---------------------------------------------------------------- the flat's own address stays

for (const [name, extra] of [
  ["a contact button in a sidebar", w("Anbieter kontaktieren", 420, 78)],
  ["a line of copy with an office just above it", w("Ideal auch mit Büro", 60, 70)],
]) {
  // BH-082
  test(`the address under the title is kept beside ${name}`, async () => {
    const got = await read([sheet([...head(), extra, ...table([["Kaltmiete:", "890 €"]])])]);
    assert.deepEqual(suggestionOf(got), ADDRESS);
  });
}

// BH-082
// Ruling of 28 December 09:22: a line with any other word on it is no address line.
// Ruling of 28 December 09:36: it is the only address, so it is read, cut to the address.
test("the address line with a company in a sidebar on its row is suggested, cut to the address", async () => {
  const got = await read([sheet([...head(), w("Muster Immobilien GmbH", 420, 84), ...table([["Kaltmiete:", "890 €"]])])]);
  assert.deepEqual(suggestionOf(got), ADDRESS);
  assert.ok(!JSON.stringify(got).includes("Muster"));
  assert.equal(got.suggestedAddresses.length, 1);
});

// BH-082
// Ruling of 28 December 09:36: the only address of the file is read, wherever it stands.
test("further down, an address under a line of other words is not reached", async () => {
  for (const extra of [w("Ideal auch mit Büro", 60, 186)]) {
    const got = await read([sheet([...DISTRICT_ONLY, w("Papierweg 8, 10999 Berlin", 60, 200), extra])]);
    assert.deepEqual(got.suggestedAddresses, [], extra.text);
  }
});

// BH-082
// Ruling of 28 December 09:36: no label decides, and it is the only address.
test("an address under a line labelled Büro: is not reached", async () => {
  const got = await read([sheet([...DISTRICT_ONLY, w("Büro:", 60, 200), w("Amtsweg 5, 10623 Berlin", 60, 216)])]);
  assert.deepEqual(got.suggestedAddresses, []);
});

// ---------------------------------------------------------------- ruling of 28 December 09:15: the page settles it, or it is not read

const AMT = { street: "Amtsweg", number: 5, suffix: null, plz: "10623" };
const AMTSWEG = "Amtsweg 5, 10623 Berlin";
const RENT = () => table([["Kaltmiete:", "890 €"], ["Zimmer:", "2"]]);
const TITLE = () => w("Helle Wohnung mit zwei Zimmern", 60, 50, 18);
// Ruling of 28 December 09:36: the only address of the file is read, cut to the address.
const onlyOne = async (words, note) => {
  const got = await read([sheet(words)]);
  assert.deepEqual(got.suggestedAddresses, [{ ...AMT, text: AMTSWEG }], note);
  assert.deepEqual(got.both, {}, note);
  assert.equal(got.flat.rent, 890, note);
  for (const word of ["Muster", "Anbieter", "Büro", "GmbH"]) assert.ok(!JSON.stringify(got).includes(word), `${note}: ${word}`);
};

// BH-082
for (const line of [`Anbieter: Muster Immobilien GmbH, ${AMTSWEG}`, `Muster Immobilien GmbH, ${AMTSWEG}`, `Anbieter: Muster, ${AMTSWEG}`,
  `Kontakt: ${AMTSWEG}`, `Muster e.K. | ${AMTSWEG}`]) {
  test(`"${line}" under the title, the only address, is suggested, cut to the address`, async () => {
    await onlyOne([TITLE(), w(line, 60, 84), ...RENT()], line);
  });
}

// BH-082
for (const name of ["Immobilienbüro Muster", "Maklerbüro Muster e.K.", "Büroanschrift:", "Unser Büro", "Büro Mitte", "Muster & Partner"]) {
  test(`an address further down under "${name}" is not reached`, async () => {
    const got = await read([sheet([TITLE(), w("Kreuzberg, Berlin", 60, 84), ...RENT(), w(name, 60, 200), w(AMTSWEG, 60, 216)])]);
    assert.deepEqual([got.suggestedAddresses, got.flat.rent], [[], 890]);
  });
}

// BH-082
test("an address under a company's name is not reached", async () => {
  const got = await read([sheet([...head(), ...RENT(), w("Muster Immobilien GmbH", 60, 200), w(AMTSWEG, 60, 216)])]);
  assert.equal(got.place.address, undefined);
  assert.deepEqual(askedStreets(got), ["Papierweg"]);
  assert.equal(got.flat.rent, 890);
});

// BH-082
for (const [name, words, asked] of [
  ["left of it", [w("Objektadresse:", 60, 200), w("Papierweg 8, 10999 Berlin", 300, 200)], ["Papierweg"]],
  ["in the same words", [w("Anschrift der Wohnung: Papierweg 8, 10999 Berlin", 60, 200)], []],
  ["in English", [w("Location:", 60, 200), w("Papierweg 8, 10999 Berlin", 300, 200)], []],
]) {
  // Ruling of 28 December 10:20: only the known address labels keep a line an address place.
  test(`an address joined to an address label ${name}, a company's below it`, async () => {
    const got = await read([sheet([TITLE(), ...RENT(), ...words, w("Muster Immobilien GmbH", 60, 300), w(AMTSWEG, 60, 316)])]);
    assert.equal(got.place.address, undefined);
    assert.equal(got.from.address, undefined);
    assert.deepEqual(askedStreets(got), asked);
  });
}

// BH-082
// Ruling of 28 December 09:22: a label over an address does not join it.
test("an address under its label is not joined to it: beside another, both are asked", async () => {
  const got = await read([sheet([TITLE(), ...RENT(), w("Lage", 60, 200), w("Papierweg 8, 10999 Berlin", 60, 214), w(AMTSWEG, 60, 316)])]);
  assert.equal(got.place.address, undefined);
  assert.deepEqual(askedStreets(got), ["Papierweg", "Amtsweg"]);
});

// BH-082
test("a column whose values stand over their labels, with an unread top value, gives no other fact's value", async () => {
  for (const words of [
    ["1.190 € / Monat", "Warmmiete", "890 €", "Kaltmiete", "3.000 €", "Kaution"],
    ["890 € *", "Kaltmiete", "210 €", "Nebenkosten", "3.000 €", "Kaution"],
    ["auf Anfrage", "Warmmiete", "890 €", "Kaltmiete", "3.000 €", "Kaution"],
    ["ab 890", "Kaltmiete", "3.000 €", "Kaution"],
  ]) {
    const got = await read([sheet([...head(), ...stack(words)])]);
    assert.deepEqual(got.flat, {}, words.join(" / "));
  }
  const under = await read([sheet([...head(), ...stack(["Kosten", "Kaltmiete", "890 €", "Heizkosten", "90 €"])])]);
  assert.deepEqual(under.flat, {}, "a column under a heading is a stack too");
});

// BH-082
test("a row of values left of their labels gives no other fact's value", async () => {
  const got = await read([sheet([...head(), w("890 €", 60, 130), w("Kaltmiete", 100, 130), w("210 €", 165, 130), w("Nebenkosten", 205, 130)])]);
  assert.deepEqual(got.flat, {});
});

// ---------------------------------------------------------------- repair: a row that does not show its side

const row = (...words) => { let x = 60; return words.map((text) => { const word = w(text, x, 130); x = word.box[2] + 12; return word; }); };

// BH-082
test("a row whose first value stands left of its label and is unread gives no other fact's value", async () => {
  for (const first of ["ab 890 €", "890 €*", "1.190 €/Monat", "auf Anfrage"]) {
    for (const words of [
      row(first, "Kaltmiete", "210 €", "Nebenkosten"),
      row(first, "Kaltmiete", "210 €", "Nebenkosten", "90 €", "Heizkosten"),
      row(first, "Kaltmiete:", "210 €", "Nebenkosten:"),
    ]) {
      const got = await read([sheet([...head(), ...words])]);
      assert.deepEqual(got.flat, {}, words.map((x) => x.text).join(" | "));
    }
  }
  const short = await read([sheet([...head(), ...row("Kaltmiete", "210 €", "Nebenkosten")])]);
  assert.deepEqual(short.flat, {}, "a row that ends in a label without a value");
});

// BH-082
test("a label whose own value on its line is unread takes nothing from its column", async () => {
  for (const unread of ["auf Anfrage", "890 €*", "ab 890 €"]) {
    for (const [name, words] of [
      ["right of it", [w("Kaltmiete:", 60, 130), w(unread, 160, 130), w("3.450 €", 60, 145), w("Kaution", 60, 160)]],
      ["left of it", [w(unread, 60, 130), w("Kaltmiete", 160, 130), w("3.450 €", 160, 145), w("Kaution", 160, 160)]],
    ]) {
      const got = await read([sheet([...head(), ...words])]);
      assert.equal(got.flat.rent, undefined, `${unread} ${name}`);
    }
  }
});

// BH-082
test("an unread word over a column that ends in a value: the column is not read", async () => {
  for (const words of [
    ["auf Anfrage", "Warmmiete", "890 €", "Kaltmiete", "3.000 €"],
    ["auf Anfrage", "Nebenkosten", "890 €", "Kaltmiete", "3.000 €"],
    ["ab sofort", "Heizkosten", "130 €", "Stellplatz", "2016"],
  ]) {
    const got = await read([sheet([...head(), ...stack(words)])]);
    assert.deepEqual(got.flat, {}, words.join(" / "));
    const small = await read([sheet([...head(), ...stack(words), w("Kaution", 60, 130 + words.length * 15, 8)])]);
    assert.deepEqual(small.flat, {}, `${words.join(" / ")} with the last label in small type`);
  }
});

// ---------------------------------------------------------------- repair: words before the street without a separator

// BH-082
// Ruling of 28 December 09:36: such a line is a place. Alone it is read, beside another both are asked. Where the
// words and the street are one run of text, no list says where the street starts.
test("an address with other words before the street on its line is a place like any other", async () => {
  for (const line of [
    `Besichtigung mit Erika Beispiel ${AMTSWEG}`,
    `Muster Immobilien GmbH ${AMTSWEG}`,
    `Frau Erika Beispiel ${AMTSWEG}`,
    `Muster GmbH ${AMTSWEG}`,
  ]) {
    const under = await read([sheet([TITLE(), w(line, 60, 84), ...RENT()])]);
    const below = await read([sheet([...head(), ...RENT(), w(line, 60, 200)])]);
    assert.ok(first(under)?.street.endsWith("Amtsweg"), line);
    assert.equal(under.flat.rent, 890, line);
    assert.equal(below.place.address, undefined, line);
    // Ruling of 28 December 10:20: below the facts a line with other words stops the reading.
    assert.deepEqual(askedStreets(below), ["Papierweg"], line);
  }
});

// ---------------------------------------------------------------- repair: the generic label "Adresse"

// BH-082
test("a bare 'Adresse:' further down does not override another address that stands alone above the facts", async () => {
  for (const label of ["Adresse:", "Adresse", "Address:"]) {
    for (const extra of [
      [w("Anbieter", 60, 200), w("Muster Immobilien GmbH", 60, 216), w(label, 60, 232), w(AMTSWEG, 60, 248)],
      [w(label, 60, 232), w(AMTSWEG, 300, 232)],
      [w(`${label.replace(/:$/, "")}: ${AMTSWEG}`, 60, 232)],
    ]) {
      const got = await read([sheet([...head(), ...RENT(), ...extra])]);
      assert.equal(got.place.address, undefined, label);
      assert.equal(got.from.address, undefined, label);
      // Ruling of 28 December 10:20: a line of other words, or a label standing alone, stops the reading.
      assert.deepEqual(askedStreets(got), extra.length === 4 ? ["Papierweg"] : ["Papierweg", "Amtsweg"], label);
      assert.equal(got.flat.rent, 890);
    }
  }
  const same = await read([sheet([...head(), ...RENT(), w("Adresse:", 60, 200), w("Papierweg 8, 10999 Berlin", 300, 200)])]);
  assert.deepEqual(suggestionOf(same), ADDRESS, "the same address twice competes with nothing");
});

// ---------------------------------------------------------------- ruling of 28 December 09:22: three shapes, nothing else

// BH-082
test("a pair on one line may have a colon of its own between", async () => {
  const got = await read([sheet([...head(), w("Kaltmiete", 60, 130), w(":", 120, 130), w("890 €", 160, 130)])]);
  assert.equal(got.flat.rent, 890);
});

// BH-082
test("a tile row is read whole or not at all", async () => {
  const L = (...words) => words.map(([text, x]) => w(text, x, 130)), V = (...words) => words.map(([text, x]) => w(text, x, 145));
  const labels = L(["Kaltmiete", 60], ["Nebenkosten", 220]), values = V(["890 €", 60], ["210 €", 220]);
  facts(await read([sheet([...head(), ...labels, ...values])]), { rent: 890, service: 210 });
  for (const [note, words] of [
    ["a value too few", [...labels, ...V(["890 €", 60])]],
    ["a value too many", [...labels, ...values, ...V(["90 €", 400])]],
    ["an unknown label", [...L(["Kaltmiete", 60], ["Kaution", 220]), ...values]],
    ["an unread value", [...labels, ...V(["890 €", 60], ["auf Anfrage", 220])]],
    ["a value of another kind", [...labels, ...V(["890 €", 60], ["2016", 220])]],
    ["no overlap", [...labels, ...V(["890 €", 60], ["210 €", 400])]],
    ["one value under two labels", [...L(["Kaltmiete", 60], ["Nebenkosten", 112]), ...V(["1.150,00 Euro", 60], ["210 €", 300])]],
    ["one label and one value", [w("Kaltmiete", 60, 130), w("890 €", 60, 145)]],
    ["an unread line over it", [w("ab sofort", 60, 115), ...labels, ...values]],
    ["values over and under the labels", [w("1.100 €", 60, 115), w("90 €", 220, 115), ...labels, ...values]],
    ["two rows with no space between", [...labels, ...values, w("Zimmer", 60, 160), w("Baujahr", 220, 160), w("2", 60, 175), w("2016", 220, 175)]],
  ]) {
    const got = await read([sheet([...head(), ...words])]);
    assert.equal(got.flat.rent, undefined, note);
    assert.equal(got.flat.service, undefined, note);
  }
});

// BH-082
test("a second tile row of the same labels: those facts are not read, and nothing below", async () => {
  const tiles = (top, rent, service) => [w("Kaltmiete", 60, top), w("Nebenkosten", 220, top), w(rent, 60, top + 15), w(service, 220, top + 15)];
  const got = await read([sheet([...head(), ...tiles(130, "890 €", "210 €"), ...tiles(300, "1.420 €", "300 €"), ...table([["Baujahr:", "2022"]], 360)])]);
  assert.deepEqual([got.flat, got.both], [{}, { rent: [890, 1420], service: [210, 300] }]);
});

// BH-082
test("two labels of one fact with two values: not read, both given", async () => {
  const got = await read([sheet([...head(), ...table([["Zimmer:", "2"], ["Kaltmiete:", "890 €"], ["Grundmiete:", "950 €"]])])]);
  assert.equal(got.flat.rent, undefined);
  assert.deepEqual(got.both.rent, [890, 950]);
  assert.equal(got.flat.rooms, 2);
});

// BH-082
test("an address line may name its district, and nothing else", async () => {
  for (const line of ["Papierweg 8, 10999 Berlin-Kreuzberg", "Papierweg 8, 10999 Berlin (Kreuzberg)", "Papierweg 8, Kreuzberg, 10999 Berlin"]) {
    const got = await read([sheet([w(line, 60, 84), ...table([["Kaltmiete:", "890 €"]])])]);
    assert.deepEqual(suggestionOf(got), ADDRESS, line);
  }
  // Ruling of 28 December 09:36: the only place is read if it is whole, cut to the address; else it is asked.
  for (const [line, whole] of [["Papierweg 8, 10999 Berlin frei", true], ["Erika Papierweg 8, 10999 Berlin, Muster", true],
    ["Muster GmbH Papierweg 8, 10999 Berlin", true], ["Papierweg 8", false]]) {
    for (const words of [[w(line, 60, 84)], [w("Adresse:", 60, 84), w(line, 300, 84)]]) {
      const got = await read([sheet([...words, ...table([["Kaltmiete:", "890 €"]])])]);
      if (whole) assert.ok(first(got).street.endsWith("Papierweg"), line);
      else assert.deepEqual([got.place, got.from.address, got.suggestedAddresses.length], [{}, undefined, 1], line);
    }
  }
});

// ---------------------------------------------------------------- repair: words that stand apart on the address line

// BH-082
test("a word standing apart from an address line is never in the suggestion", async () => {
  for (const word of ["Kontakt", "Büro", "Anbieter", "Exposé", "Erika", "Makler", "Wohnung", "Vermieter"]) {
    for (const words of [
      [w(word, 20, 84), w(AMTSWEG, 300, 84)],
      [w(AMTSWEG, 60, 84), w(word, 400, 84)],
      [w("Objektadresse:", 20, 84), w(word, 130, 84), w(AMTSWEG, 300, 84)],
      [w(word, 20, 84), w("Amtsweg 5", 300, 84), w("10623 Berlin", 300, 97)],
      [w("Amtsweg 5", 60, 84), w("10623 Berlin", 60, 97), w(word, 400, 97)],
    ]) {
      const got = await read([sheet([TITLE(), ...words, ...RENT()])]);
      // Ruling of 28 December 09:36: the only address is read, cut to it; beside another, both are asked.
      assert.deepEqual(first(got), AMT, words.map((x) => x.text).join(" | "));
      assert.ok(!JSON.stringify(got).includes(word), word);
      assert.equal(got.flat.rent, 890, word);
      const beside = await read([sheet([...head(), ...RENT(), ...words.map((x) => ({ ...x, box: [x.box[0], x.box[1] + 160, x.box[2], x.box[3] + 160] }))])]);
      // Ruling of 28 December 10:20: below the facts only a whole address line is still a place.
      assert.equal(askedStreets(beside)[0], "Papierweg", word);
      assert.ok(!JSON.stringify(beside).includes(word), word);
    }
  }
  const split = await read([sheet([TITLE(), w("Papierweg 8,", 60, 84), w("10999 Berlin", 130, 84), ...RENT()])]);
  assert.deepEqual(suggestionOf(split), ADDRESS, "words a space apart are one line");
});

// BH-082
// Ruling of 28 December 09:36: see "other words before the street" above. A word in the same run of text cannot be
// told from the street.
test("a word in front of a one-word street, in the same text, leaves the address a place", async () => {
  for (const word of ["Kontakt", "Büro", "Anbieter", "Exposé", "Erika", "Makler", "Wohnung", "Vermieter"]) {
    for (const words of [
      [w(`${word} ${AMTSWEG}`, 60, 84)],
      [w(word, 60, 84), w(AMTSWEG, 60 + word.length * 5.5 + 4, 84)],
      [w("Objektadresse:", 60, 84), w(`${word} ${AMTSWEG}`, 300, 84)],
      [w(`${word} Amtsweg 5`, 60, 84), w("10623 Berlin", 60, 97)],
    ]) {
      const got = await read([sheet([TITLE(), ...words, ...RENT()])]);
      assert.ok(first(got)?.street.endsWith("Amtsweg"), words.map((x) => x.text).join(" | "));
    }
    const beside = await read([sheet([...head(), ...RENT(), w(`${word} ${AMTSWEG}`, 60, 260)])]);
    assert.equal(beside.place.address, undefined, word);
    // Ruling of 28 December 10:20: below the facts a line with another word stops the reading.
    assert.equal(beside.suggestedAddresses.length, 1, word);
  }
  for (const street of ["Erfundene Allee", "Erfundene Straße", "Erfundene Str.", "Erfundener Damm"]) {
    const got = await read([sheet([TITLE(), w(`${street} 17, 10999 Berlin`, 60, 84), ...RENT()])]);
    assert.equal(first(got)?.street.split(" ").length, 2, street);
  }
});

// BH-082
test("another labelled address after the block's end: only the one above is suggested", async () => {
  const tileRow = [w("Kaltmiete", 60, 130), w("Zimmer", 220, 130), w("890 €", 60, 145), w("2", 220, 145)];
  const letterhead = [w("Muster Immobilien GmbH", 60, 14), w(AMTSWEG, 60, 30)];
  for (const [note, after] of [
    ["a repeated label", [w("Kosten", 60, 200), ...table([["Kaltmiete:", "890 €"], ["Objektadresse:", "Papierweg 8, 10999 Berlin"]], 220)]],
    ["a heading for other flats", [w("Das könnte Sie interessieren", 60, 200), w("Objektadresse: Papierweg 8, 10999 Berlin", 60, 230)]],
    ["a second page", [w("Kaltmiete:", 60, 200), w("890 €", 300, 200), w("Lage: Papierweg 8, 10999 Berlin", 60, 230)]],
  ]) {
    const got = await read([sheet([...letterhead, TITLE(), ...tileRow, ...after])]);
    // Ruling of 28 December 09:36: two addresses, so neither is read; only the first block's is a candidate.
    assert.deepEqual([got.place, got.from.address, askedStreets(got)], [{}, undefined, ["Amtsweg"]], note);
    assert.equal(got.flat.rent, note === "a heading for other flats" ? 890 : undefined, note);
  }
  const same = await read([sheet([...head(), ...tileRow, w("Kaltmiete:", 60, 200), w("890 €", 300, 200), w("Objektadresse: Papierweg 8, 10999 Berlin", 60, 230)])]);
  assert.deepEqual(suggestionOf(same), ADDRESS, "the same address after the end competes with nothing");
  const own = await read([sheet([TITLE(), w("Objektadresse: Papierweg 8, 10999 Berlin", 60, 84), ...tileRow, w("Kaltmiete:", 60, 200), w("890 €", 300, 200), w(`Objektadresse: ${AMTSWEG}`, 60, 230)])]);
  assert.deepEqual([own.place, askedStreets(own)], [{}, ["Papierweg"]], "a label of the flat does not choose");
});

// ---------------------------------------------------------------- repair: an address-like line that is not read still counts

const LETTERHEAD = () => w(AMTSWEG, 60, 20);
const none = async (words, note) => {
  const got = await read([sheet(words)]);
  // Ruling of 28 December 09:36: neither is read, and the letterhead's is one of the candidates.
  assert.deepEqual([got.place, got.from.address], [{}, undefined], note);
  assert.ok(askedStreets(got).includes("Amtsweg"), note);
  assert.equal(got.flat.rent, 890, note);
};
/** The flat's own line, in ways that are not read. */
const UNREAD = {
  "a street of two words that names no kind": [w("Am Friedrichshain 5, 10407 Berlin", 60, 84)],
  "another one": [w("Alt Moabit 8, 10559 Berlin", 60, 84)],
  "a street of three words": [w("Am Treptower Park 5, 12435 Berlin", 60, 84)],
  "one cut into words": [w("Am", 60, 84), w("Volkspark", 76, 84), w("5, 10715 Berlin", 131, 84)],
  "one over two lines": [w("Am Treptower Park 5", 60, 84), w("12435 Berlin", 60, 97)],
  "a number range": [w("Papierweg 8-10, 10999 Berlin", 60, 84)],
  "a sidebar word on the line": [w("Papierweg 8, 10999 Berlin", 60, 84), w("Kontakt", 450, 84)],
  "wide gaps": [w("Papierweg", 60, 84), w("8,", 160, 84), w("10999 Berlin", 260, 84)],
  "a flat label, three words": [w("Objektadresse: Am Treptower Park 5, 12435 Berlin", 60, 84)],
  "a bare label": [w("Adresse:", 60, 84), w("Am Friedrichshain 5, 10407 Berlin", 300, 84)],
};

// BH-082
for (const [name, lines] of Object.entries(UNREAD)) {
  test(`the flat's line is not read (${name}): the other unlabelled address stays suggested, neither is a fact`, async () => {
    await none([LETTERHEAD(), TITLE(), ...lines, ...RENT()], "under the title");
    const below = lines.map((x) => ({ ...x, box: [x.box[0], x.box[1] + 160, x.box[2], x.box[3] + 160] }));
    await none([LETTERHEAD(), TITLE(), ...RENT(), ...below], "below the facts");
    await none([LETTERHEAD(), ...RENT(), ...below], "no title");
  });
}

// BH-082
// Ruling of 28 December 09:36: a label with no address behind it is no place, so the other address is the only one.
test("a flat label whose value is no address withholds nothing; a street behind it does", async () => {
  for (const words of [[w("Objektadresse:", 60, 200), w("auf Anfrage", 300, 200)], [w("Zimmer:", 60, 200), w("2", 150, 200), w("Lage:", 300, 200), w("auf Anfrage", 360, 200)]]) {
    const got = await read([sheet([LETTERHEAD(), TITLE(), ...RENT(), ...words])]);
    assert.deepEqual(suggestionOf(got), { street: "Amtsweg", number: 5, plz: "10623" });
  }
  for (const words of [
    [w("Lage", 60, 200), w("Papierweg 8-10", 60, 214)],
    [w("Objektadresse: Am Treptower Park 5", 60, 200)],
  ]) await none([LETTERHEAD(), TITLE(), ...RENT(), ...words], words.map((x) => x.text).join(" | "));
});

// BH-082
test("any other address past the block's end: the unlabelled one above is still only suggested", async () => {
  const end = [w("Ähnliche Wohnungen in der Nähe", 60, 200)];
  for (const [note, after] of [
    ["unlabelled", [w("Papierweg 8, 10999 Berlin", 60, 230)]],
    ["a bare label", [w("Adresse: Papierweg 8, 10999 Berlin", 60, 230)]],
    ["a label over its value", [w("Lage", 60, 230), w("Papierweg 8, 10999 Berlin", 60, 244)]],
    ["a line that is not read", [w("Am Treptower Park 5, 12435 Berlin", 60, 230)]],
  ]) await none([LETTERHEAD(), TITLE(), ...RENT(), ...end, ...after], note);
  const same = await read([sheet([...head(), ...RENT(), ...end, w("Papierweg 8, 10999 Berlin", 60, 230)])]);
  assert.deepEqual(suggestionOf(same), ADDRESS, "the same address again competes with nothing");
});

// BH-082
// Ruling of 28 December 09:36: two addresses in the file, so this flat's is asked; theirs is no candidate.
test("under a heading for other flats an address is theirs, and no candidate", async () => {
  for (const after of [w("Musterhofstieg 1, 10999 Berlin", 60, 230), w("Musterhofstieg 1: 81,5 m², 10999 Berlin", 60, 230)]) {
    const got = await read([sheet([...head(), ...RENT(), w("Ähnliche Wohnungen in der Nähe", 60, 200), after])]);
    assert.deepEqual([got.place, askedStreets(got)], [{}, ["Papierweg"]]);
  }
});

// ---------------------------------------------------------------- ruling of 28 December 09:36: the reader never decides between two addresses

const streetsOf = (got) => got.suggestedAddresses.map((a) => [a.street, a.number].filter((x) => x != null).join(" ") || a.plz);
const asks = async (words, expected, note) => {
  const got = await read([sheet(words)]);
  assert.deepEqual([got.place, got.from.address], [{}, undefined], note);
  assert.deepEqual(streetsOf(got), expected, note);
  assert.equal(got.flat.rent, 890, note);
};

// BH-082
for (const line of ["Am Friedrichshain 5, 10407 Berlin", "Alt Moabit 8, 10555 Berlin", "An der Urania 4, 10787 Berlin", "Am Treptower Park 5, 12435 Berlin",
  "Unter den Linden 5, 10117 Berlin", "Straße des 17. Juni 135, 10623 Berlin", "Papierweg 8-10, 10999 Berlin", "Papierweg 8/10, 10999 Berlin", "Wo: Papierweg 8",
  "Papierweg 8, Kreuzberg", "Papierweg 8, Berlin", "Papierweg 8, 10999", "Papierweg 8", "Am Friedrichshain 5", "Papierweg Nr. 8", "Papierweg8", "Erfundene Str.8", "papierweg 8",
  "Ihr Zuhause: Papierweg 8 a, ruhig"]) {
  test(`"${line}" beside another address: neither is a fact, what is reached is suggested`, async () => {
    const found = /Am Friedrichshain|Alt-Moabit|An der Urania|Am Treptower Park|Unter den Linden|Straße des 17\. Juni/.exec(line)?.[0];
    for (const [note, words] of [
      ["under the title, a letterhead above", [w(AMTSWEG, 60, 20), TITLE(), w(line, 60, 84), ...RENT()]],
      ["below the facts, another under the title", [TITLE(), w(AMTSWEG, 60, 84), ...RENT(), w(line, 60, 260)]],
    ]) {
      const got = await read([sheet(words)]);
      assert.deepEqual([got.place, got.from.address], [{}, undefined], note);
      // Ruling of 28 December 10:20: below the facts a line with other words is no place and stops the reading.
      const stops = note.startsWith("below") && /^(?:Wo:|Ihr Zuhause)|Kreuzberg/.test(line);
      assert.equal(got.suggestedAddresses.length, stops ? 1 : 2, note);
      assert.ok(streetsOf(got).includes("Amtsweg 5"), note);
      if (found && !stops) assert.ok(streetsOf(got).some((s) => s.startsWith(found)), `${note}: ${streetsOf(got)}`);
    }
  });
}

// BH-082
test("a label, the type size or the place under the title does not choose", async () => {
  for (const words of [
    [TITLE(), w(AMTSWEG, 60, 84), ...RENT(), w("Objektadresse:", 60, 200), w("Papierweg 8, 10999 Berlin", 300, 200)],
    [TITLE(), w("Papierweg 8, 10999 Berlin", 60, 84, 16), ...RENT(), w(AMTSWEG, 60, 600, 7)],
    [TITLE(), w("Papierweg 8, 10999 Berlin", 60, 84), ...RENT(), w(AMTSWEG, 420, 84)],
  ]) {
    const got = await read([sheet(words)]);
    assert.deepEqual([got.place, got.from.address], [{}, undefined]);
    assert.deepEqual(streetsOf(got).sort(), ["Amtsweg 5", "Papierweg 8"]);
  }
});

// BH-082
test("the only address of the file is suggested, cut to the address, where reading reaches it", async () => {
  for (const [line, street, number] of [
    ["Am Friedrichshain 5, 10407 Berlin", "Am Friedrichshain", 5], ["Alt-Moabit 8, 10555 Berlin", "Alt-Moabit", 8], ["Unter den Linden 5, 10117 Berlin", "Unter den Linden", 5],
    ["Anbieter: Muster GmbH, Amtsweg 5, 10623 Berlin, Hinterhaus", "Amtsweg", 5], ["Hier wohnen Sie: Amtsweg 5, 10623 Berlin ab sofort", "Amtsweg", 5],
  ]) {
    for (const words of [[TITLE(), w(line, 60, 84), ...RENT()], [TITLE(), ...RENT(), w(line, 60, 500)]]) {
      const got = await read([sheet(words)]);
      // Ruling of 28 December 10:20: below the facts a line with other words is no place.
      const stops = words.at(-1).text === line && /Muster|sofort/.test(line);
      assert.deepEqual([first(got)?.street, first(got)?.number], stops ? [undefined, undefined] : [street, number], line);
      assert.ok(!JSON.stringify(got).includes("Muster"), line);
    }
  }
});

// BH-082
test("one address that is not whole is suggested by its street and number", async () => {
  for (const [line, expected] of [["Papierweg 8", ["Papierweg 8"]], ["Papierweg 8-10, 10999 Berlin", ["Papierweg 8"]]]) {
    await asks([TITLE(), w(line, 60, 84), ...RENT()], expected, line);
  }
  // Quân's addition of 1 January 2027, section 4 (BH-383): a house under another town's postcode is not Berlin's street
  // of the same name. Before it: suggested as "Papierweg 8".
  const away = await read([sheet([TITLE(), w("Papierweg 8, 80331 München", 60, 84), ...RENT()])]);
  assert.deepEqual([away.suggestedAddresses, away.elsewhere, away.flat.rent], [[], { plz: "80331", town: "München" }, 890]);
});

// BH-082
test("another flat's address past the block is no candidate: only this flat's is suggested", async () => {
  await asks([...head(), ...RENT(), w("Ähnliche Wohnungen in der Nähe", 60, 200), w("Musterhofstieg 1, 10999 Berlin", 60, 230)], ["Papierweg 8"], "under a heading");
});

// BH-082
test("a phone's area code is no house number", async () => {
  const got = await read([sheet([...head(), ...RENT(), w("Tel. 030 1234567", 60, 250)])]);
  assert.deepEqual(suggestionOf(got), ADDRESS);
});

// BH-082
test("figures of a listing are no house numbers", async () => {
  const got = await read([sheet([...head(), ...table([["Kaltmiete:", "890 €"], ["Schlafzimmer", "2"], ["Etage", "3 von 5"]]),
    w("Schöne 2 Zimmer im 3. OG, ca. 52 m², nur 5 Minuten zur U6, frei ab 01.03.2027", 60, 250), w("Miete EUR 890 und Kaution 3 Nettokaltmieten", 60, 270)])]);
  assert.deepEqual(suggestionOf(got), ADDRESS);
});

// ---------------------------------------------------------------- repair: the flat's own line stays in the net

// The flat's line is in the net with exactly this suggestion, beside the other address, in the order they stand.
const beside = async (lines, mine, note) => {
  for (const [where, other] of [["letterhead", LETTERHEAD()], ["footer", w(AMTSWEG, 60, 800, 8)]]) {
    const got = await read([sheet([other, TITLE(), ...lines, ...RENT()])]);
    const texts = where === "letterhead" ? [AMTSWEG, mine] : [mine, AMTSWEG];
    assert.deepEqual(got.suggestedAddresses.map((a) => a.text), texts, `${note}, ${where}`);
  }
};

// BH-082
test("a word behind the house number that is not its unit does not drop the flat's address", async () => {
  for (const line of ["Objektadresse: Papierweg 8, Miete 890 €", "Papierweg 8, Zimmer: 2", "Papierweg 8 Zimmer: 2", "Papierweg 8 Zimmer 2",
    "Papierweg 8 Kaltmiete 890 €", "Papierweg 8, Mindestmietdauer 1 Jahr", "Papierweg 8 Mindestmietdauer 1 Jahr", "Papierweg 8 Minol",
    "Papierweg 8 Sekretariat", "Papierweg 8, m", "Papierweg 8, x", "Papierweg 8, km", "Papierweg 8, Jahreswagen", "Papierweg 8 Zimmerei"]) {
    await beside([w(line, 60, 84)], "Papierweg 8", line);
    const got = await read([sheet([LETTERHEAD(), TITLE(), w(line, 60, 84), ...RENT()])]);
    assert.ok(askedStreets(got).includes("Papierweg") && askedStreets(got).includes("Amtsweg"), line);
  }
  for (const column of ["Kaltmiete:", "Zimmer: 2", "Miete", "m", "Zimmer"]) await beside([w("Papierweg 8", 60, 84), w(column, 300, 84)], "Papierweg 8", column);
  for (const line of ["Wohnung 2 Zimmer", "Nur 5 Minuten", "Nur 5 Gehminuten", "Haus 200 m", "Kaution 3 Nettokaltmieten", "Wohnung 2 Zimmer-Wohnung"]) {
    const got = await read([sheet([...head(), ...RENT(), w(line, 60, 260)])]);
    assert.deepEqual(suggestionOf(got), ADDRESS, line);
  }
});

// BH-082
test("each spelling of the flat's address is suggested beside the other one", async () => {
  for (const [note, mine, lines] of [
    ["comma before the number", "Papierweg 8", [w("Papierweg, 8", 60, 84)]],
    ["plus range", "Papierweg 8+10", [w("Papierweg 8+10", 60, 84)]],
    ["and range", "Papierweg 8", [w("Papierweg 8&10", 60, 84)]],
    ["leading zero", "Papierweg 08", [w("Papierweg 08", 60, 84)]],
    ["a number set apart behind a label", "Papierweg 8", [w("Adresse:", 60, 84), w("Papierweg", 200, 84), w("8", 300, 84)]],
    ["a number set apart", "Papierweg 8", [w("Papierweg", 60, 84), w("8", 300, 84)]],
    ["on the line below", "Papierweg 8", [w("Papierweg", 60, 84), w("8", 60, 98)]],
    ["on the line below, behind a label", "Papierweg 8a", [w("Adresse:", 60, 84), w("Papierweg", 200, 84), w("8a", 200, 98)]],
    ["on the line below with the postcode", "Papierweg 8, 10999 Berlin", [w("Papierweg", 60, 84), w("8, 10999 Berlin", 60, 98)]],
  ]) await beside(lines, mine, note);
});

// BH-082
test("a street over its number and postcode is one address", async () => {
  const got = await read([sheet([TITLE(), w("Papierweg", 60, 84), w("8, 10999 Berlin", 60, 98), ...RENT()])]);
  assert.deepEqual(suggestionOf(got), ADDRESS);
});

// BH-082
test("a phone's area code and a comma before a figure are no house numbers", async () => {
  for (const line of ["Tel. 030 1234567", "Frei ab sofort, 2 Zimmer", "Ruhig, 5 Minuten zur U6", "Schön, 2 Balkone"]) {
    const got = await read([sheet([...head(), ...RENT(), w(line, 60, 260)])]);
    assert.deepEqual(suggestionOf(got), ADDRESS, line);
  }
});

// ---------------------------------------------------------------- ruling of 28 December 09:46: the net is the register of streets

const onTheLine = (words) => [LETTERHEAD(), TITLE(), ...words, ...RENT()];
const PAPIER = { street: "Papierweg", number: 8, suffix: null, plz: "10999" };

// BH-082
test("with no register passed, the site's own is used, in its own spelling", async () => {
  const { readListing } = await import(MODULE);
  for (const line of ["Alt Moabit 8, 10555 Berlin", "alt-moabit 8, 10555 Berlin"]) {
    const got = readListing([sheet([TITLE(), w(line, 60, 84), ...RENT()])]);
    assert.deepEqual(first(got), { street: "Alt-Moabit", number: 8, suffix: null, plz: "10555" }, line);
  }
});

// BH-082
test("the flat's street, however its line goes on, is found beside another address", async () => {
  for (const [line, mine] of [["Objektadresse: Papierweg 8, Miete 890 €"], ["Papierweg 8 Kaltmiete 890 €"], ["Papierweg, 8"], ["Papierweg 8+10", "Papierweg 8+10"],
    ["Papierweg 8 - 10"], ["Papierweg 8&10"], ["Papierweg 08", "Papierweg 08"], ["Papierweg Hausnr. 8"], ["Wo:Papierweg 8"], ["(Papierweg 8)"]]) {
    await beside([w(line, 60, 84)], mine ?? "Papierweg 8", line);
    const got = await read([sheet(onTheLine([w(line, 60, 84)]))]);
    assert.deepEqual(askedStreets(got), ["Amtsweg", "Papierweg"], line);
  }
});

// BH-082
test("a name, a company or any other word is never in an address or a candidate", async () => {
  for (const line of ["Angemeldet als Erika Beispiel 3", "Hallo Erika 2", "Ansprechpartner: Max Mustermann 30", "Muster GmbH 12",
    "Erika Beispiel 3, 10999 Berlin", "Tannenfantasie 4, 10999 Berlin"]) {
    const got = await read([sheet([w(line, 400, 20), ...head(), ...RENT()])]);
    assert.deepEqual(suggestionOf(got), ADDRESS, line);
    assert.doesNotMatch(JSON.stringify(got), /Erika|Beispiel|Mustermann|Muster|Tannen/, line);
  }
  const both = await read([sheet([w(`Erika Beispiel ${AMTSWEG}, Frau Muster`, 60, 20), ...head(), ...RENT()])]);
  assert.deepEqual(both.suggestedAddresses.map(fields), [AMT, PAPIER]);
  assert.doesNotMatch(JSON.stringify(both), /Erika|Beispiel|Muster/);
});

// BH-082
test("a street that is not in the register gives no address and no candidate", async () => {
  const got = await read([sheet([TITLE(), w("Luftschlossgasse 3, 10999 Berlin", 60, 84), ...RENT()])]);
  assert.deepEqual([got.place, got.from.address, got.both], [{}, undefined, {}]);
});

// BH-082
test("a postcode alone, or another town's, is no place", async () => {
  for (const line of ["10999 Berlin", "Kreuzberg 10999", "D-10999 Berlin", "80331 München"]) {
    await onlyOne([w(AMTSWEG, 60, 20), TITLE(), w(line, 60, 84), ...RENT()], line);
  }
});

// BH-082
test("a postcode that is not the street's is left off the suggestion", async () => {
  // "Papierweg 8, 80331 München" stood here too: since BH-383 it is another town's (see "one address that is not whole").
  for (const words of [[w("Papierweg 8, 10623 Berlin", 60, 84)], [w("Papierweg 8", 60, 84), w("10623 Berlin", 60, 97)]]) {
    const got = await read([sheet([TITLE(), ...words, ...RENT()])]);
    assert.deepEqual([got.place, got.from.address], [{}, undefined]);
    assert.deepEqual(got.suggestedAddresses.map(fields), [{ ...PAPIER, plz: null }]);
  }
});

// BH-082
test("a numbered street is read from the register's names", async () => {
  for (const [line, street, number] of [["Straße 12 Nr. 5, 13086 Berlin", "Straße 12", 5], ["Straße 178 Nr. 4, 13086 Berlin", "Straße 178", 4], ["Straße 178 4, 13086 Berlin", "Straße 178", 4]]) {
    const got = await read([sheet([TITLE(), w(line, 60, 84), ...RENT()])]);
    assert.deepEqual(first(got), { street, number, suffix: null, plz: "13086" }, line);
    assert.deepEqual(got.both, {}, line);
  }
  const bare = await read([sheet([...head(), ...RENT(), w("Straße 178", 60, 250)])], register([["Papierweg", 10999], ["Straße", 10999], ["Straße 178", 13086]]));
  assert.deepEqual(suggestionOf(bare), ADDRESS, "a numbered street's own number is no house number");
});

// BH-082
test("what leaves is written from the register: its spelling, the number as printed, its postcode", async () => {
  const got = await read([sheet([TITLE(), w("Erika am treptower park 05a in 12435 Treptow", 60, 84), ...RENT()])]);
  assert.equal(got.suggestedAddresses[0].text, "Am Treptower Park 05a, 12435 Berlin");
  assert.deepEqual(first(got), { street: "Am Treptower Park", number: 5, suffix: "A", plz: "12435" });
});

// ---------------------------------------------------------------- repair: other hyphens and other house-number forms

const KMA = register([["Karl-Marx-Allee", 10243], ["Papierweg", 10999], ["Amtsweg", 10623], ["Straße des 17. Juni", 10623]]);
const FOOTER = () => w(AMTSWEG, 60, 800, 8);
const flatLine = (line) => read([sheet([TITLE(), ...(Array.isArray(line) ? line : [w(line, 60, 84)]), ...RENT(), FOOTER()])], KMA);

// BH-082
test("a registered street written with another hyphen character is found: the other address is not taken", async () => {
  for (const code of [0x2010, 0x2011, 0x2012, 0x2013, 0x2014, 0x2212, 0x00ad, 0xfe63, 0xff0d]) {
    const c = String.fromCodePoint(code), name = "U+" + code.toString(16);
    for (const line of [`Karl${c}Marx${c}Allee 8, 10243 Berlin`, `Papier${c}weg 8`, `Papierweg 8${code === 0xad ? c : ""}, 10999 Berlin`]) {
      const got = await flatLine(line);
      assert.deepEqual([got.place, got.from.address], [{}, undefined], name);
      assert.equal(got.suggestedAddresses.length, 2, `${name} ${line}`);
    }
    const alone = await read([sheet([TITLE(), w(`Karl${c}Marx${c}Allee 8, 10243 Berlin`, 60, 84), ...RENT()])], KMA);
    assert.deepEqual(first(alone), { street: "Karl-Marx-Allee", number: 8, suffix: null, plz: "10243" }, name);
  }
});

// BH-082
test("a house number with a letter range, a joiner, a footnote mark or a word before it is a place", async () => {
  for (const line of ["Karl-Marx-Allee 8a-c, 10243 Berlin", "Karl-Marx-Allee 8 a - c, 10243 Berlin", "Papierweg 8A/B", "Papierweg 8u.10", "Papierweg 8 u. 10", "Papierweg 8 und 10", "Papierweg 8u. 10",
    "Karl-Marx-Allee Hausnummer 8", "Papierweg Nummer 8", "Papierweg Haus-Nr. 8", "Papierweg Hs.-Nr. 8", "Papierweg Hs.-Nr.8", "Papierweg Haus Nummer 8", "Karl-Marx-Allee 8*", "Karl-Marx-Allee 8*)",
    "Karl-Marx-Allee 8¹", "Karl-Marx-Allee 8†", "Karl-Marx-Allee | 8", "Karl-Marx-Allee|8"]) {
    const got = await flatLine(line);
    assert.deepEqual([got.place, got.from.address], [{}, undefined], line);
    assert.equal(got.suggestedAddresses.length, 2, line);
    assert.equal(got.suggestedAddresses[0].number, 8, line);
  }
  for (const [line, plz] of [["Karl-Marx-Allee 8*, 10243 Berlin", "10243"], ["Papierweg Hausnummer 8, 10999 Berlin", "10999"]]) {
    const got = await read([sheet([TITLE(), w(line, 60, 84), ...RENT()])], KMA);
    assert.equal(first(got)?.plz, plz, line);
    assert.equal(first(got).number, 8, line);
  }
  for (const line of ["Papierweg 8a-c, 10999 Berlin", "Papierweg 8u.10, 10999 Berlin"]) {
    const got = await read([sheet([TITLE(), w(line, 60, 84), ...RENT()])], KMA);
    assert.deepEqual([got.place, got.suggestedAddresses.length], [{}, 1], line);
  }
});

// BH-082
test("a registered street is suggested only with a plain house number; what follows the number is left off", async () => {
  // Ruling of 28 December 10:02: the plain number rule. What follows the number is left off; a figure behind another word is none.
  for (const [line, numbers] of [["Papierweg 8.1, 10999 Berlin", [8]], ["Papierweg 8-10-12", [8]], ["Papierweg Haus 8", []], ["Papierweg # 8", []], ["Papierweg #8", []],
    ["Papierweg (Eingang 2), 10999 Berlin", []], ["Karl-Marx-Allee, Block C, 8", []], [[w("Papierweg", 60, 84), w("8.1", 60, 98)], [8]]]) {
    const note = typeof line === "string" ? line : "number below";
    const got = await flatLine(line);
    assert.deepEqual([got.place, got.from.address], [{}, undefined], note);
    assert.equal(got.suggestedAddresses.length, numbers.length + 1, note);
    const alone = await read([sheet([TITLE(), ...(Array.isArray(line) ? line : [w(line, 60, 84)]), ...RENT()])], KMA);
    assert.deepEqual(alone.suggestedAddresses.map((a) => a.number), numbers, note);
  }
  // A postcode is no house number, and a figure inside a street's name is none.
  for (const line of ["Papierweg, 10999 Berlin", "Nahe Papierweg"]) {
    const got = await flatLine(line);
    assert.equal(first(got)?.street, "Amtsweg", line);
  }
  const june = await read([sheet([TITLE(), w("Straße des 17. Juni 135, 10623 Berlin", 60, 84), ...RENT()])], KMA);
  assert.deepEqual([first(june)?.number, june.both], [135, {}]);
});

// ---------------------------------------------------------------- repair: glued house words, sentences, joiners

/** The line as one item per word, as a text layer may give it. */
const inWords = (line, y) => line.split(" ").reduce((out, t) => [...out, w(t, out.length ? out.at(-1).box[2] + 4 : 60, y)], []);

// BH-082
test("a house number glued to a house word, or written in words, keeps the flat's own line in the net", async () => {
  for (const [line, number] of [["Papierweg Nr8", 8], ["Papierweg NR8", 8], ["Papierweg nr8", 8], ["Papierweg N°8", 8], ["Papierweg Nº8", 8], ["Papierweg №8", 8], ["Papierweg No8", 8], ["Papierweg No.8", 8],
    ["Papierweg Hnr8", 8], ["PapierwegNr. 8", 8], ["PapierwegNr.8", 8], ["PapierwegNr8", 8], ["PapierwegNo8", 8], ["PapierwegN°8", 8], ["PapierwegHnr. 8", 8], ["Papierwegnr. 8", 8],
    ["Papierweg Nr. VIII", null], ["Papierweg VIII", null], ["Papierweg acht", null], ["Papierweg Nr. acht", null], ["Papierweg Hausnummer zwölf", null],
    ["Karl·Marx·Allee 8", 8], ["Karl⁃Marx⁃Allee 8", 8], ["Karl‧Marx‧Allee 8", 8]]) {
    for (const town of ["", line.startsWith("Karl") ? ", 10243 Berlin" : ", 10999 Berlin"]) {
      const got = await flatLine(line + town);
      assert.deepEqual([got.place, got.from.address], [{}, undefined], line + town);
      // Ruling of 28 December 10:02: a number in words or roman figures is none.
      assert.deepEqual([got.suggestedAddresses.length, got.suggestedAddresses[0].number], number === null ? [1, 5] : [2, number], line + town);
    }
  }
});

// BH-082
test("a figure further along a sentence is no house number: only the flat's own address is suggested", async () => {
  const streets = register([["Papierweg", 10999], ["Frankfurter Allee", 10247], ["Karl-Marx-Allee", 10243]]);
  for (const line of ["Die Frankfurter Allee ist 5 Minuten entfernt.", "Zur Frankfurter Allee sind es nur 200 m.", "Der Papierweg liegt 5 Minuten vom Park.",
    "Einkaufen an der Frankfurter Allee, Baujahr 1998", "Ruhige Seitenstraße der Karl-Marx-Allee mit 2 Balkonen", "2 Zimmer an der Frankfurter Allee mit 64 m²"]) {
    for (const words of [[w(line, 60, 260)], inWords(line, 260)]) {
      const got = await read([sheet([...head(), ...RENT(), ...words])], streets);
      assert.deepEqual(suggestionOf(got), ADDRESS, line);
    }
  }
  for (const [above, under] of [["Ruhig an der Frankfurter Allee", "Nur 5 Minuten zur U5"], ["Nahe der Frankfurter Allee", "Baujahr 1998"]]) {
    for (const words of [[w(above, 60, 260), w(under, 60, 273)], [...inWords(above, 260), ...inWords(under, 273)]]) {
      const got = await read([sheet([...head(), ...RENT(), ...words])], streets);
      assert.deepEqual(suggestionOf(got), ADDRESS, above);
    }
  }
});

// BH-082
test("a joiner or a floor after the number is no house suffix", async () => {
  for (const line of ["Papierweg 8 u 10, 10999 Berlin", "Papierweg 8 o. 10, 10999 Berlin", "Papierweg 8 o 10, 10999 Berlin", "Papierweg 8u 10, 10999 Berlin",
    "Papierweg 8o.10, 10999 Berlin", "Papierweg 8 oder 10, 10999 Berlin"]) {
    const got = await read([sheet([TITLE(), w(line, 60, 84), ...RENT()])]);
    // Ruling of 28 December 10:02: a letter glued to the digits is printed as the suffix; one that stands apart is none.
    assert.deepEqual([got.place, got.suggestedAddresses[0].number, got.suggestedAddresses[0].suffix], [{}, 8, /8[uo]/.test(line) ? line.match(/8([uo])/)[1].toUpperCase() : null], line);
  }
  for (const line of ["Papierweg 8 I. OG, 10999 Berlin", "Papierweg 8 I OG, 10999 Berlin", "Papierweg 8 V. Etage, 10999 Berlin", "Papierweg 8 I. Stock, 10999 Berlin"]) {
    const got = await read([sheet([TITLE(), w(line, 60, 84), ...RENT()])]);
    const place = first(got);
    assert.deepEqual([place?.number, place?.suffix], [8, null], line);
  }
  for (const [line, suffix] of [["Papierweg 8 u, 10999 Berlin", null], ["Papierweg 8u 10999 Berlin", "U"], ["Papierweg 8 I, 10999 Berlin", null]]) {
    const got = await read([sheet([TITLE(), w(line, 60, 84), ...RENT()])]);
    assert.equal(first(got)?.suffix, suffix, line);
  }
});

// ---------------------------------------------------------------- ruling of 28 December 10:02: an address is only suggested

const FA = register([["Frankfurter Allee", 10247], ["Am Friedrichshain", 10407], ["Papierweg", 10999], ["Amtsweg", 10623]]);
const short = (got) => got.suggestedAddresses.map((a) => a.text);

// BH-082
test("the only address of the file is a suggestion, not a fact", async () => {
  const got = await read([sheet([...head(), ...table([["Kaltmiete:", "890 €"]])])]);
  assert.deepEqual(got.suggestedAddresses, [{ street: "Papierweg", number: 8, suffix: null, plz: "10999", text: "Papierweg 8, 10999 Berlin" }]);
});

// BH-082: the checker's round 11. A letter that stands apart is no suffix; no spelling gives an address as a fact.
test("a letter apart from the house number is left off", async () => {
  for (const tail of ["r. 2. OG", "l. 3. OG", "u. Hinterhaus", "u. DG", "m. Balkon", "v. links", "i. Hof", "o. ä.", "z. Zt. frei", "I. Etg.", "I. Obergesch."]) {
    const got = await read([sheet([...head(`Frankfurter Allee 8 ${tail}, 10247 Berlin`), ...table([["Kaltmiete:", "890 €"]])])], FA);
    assert.deepEqual(short(got), ["Frankfurter Allee 8, 10247 Berlin"], tail);
  }
});

// BH-082
test("another house word on the flat's line: no address is a fact, and the other one is only suggested", async () => {
  for (const word of ["AlleeHausnr.", "AlleeNummer", "AlleeHaus", "Allee Nro.", "Allee H.Nr.", "AlleeHsNr.", "AlleeHaus-Nr.", "AlleeNO."]) {
    const got = await read([sheet([...head(`Frankfurter ${word} 8, 10247 Berlin`), ...table([["Kaltmiete:", "890 €"]]),
      w("Am Friedrichshain 5, 10407 Berlin", 60, 800, 8)])], FA);
    assert.ok(short(got).includes("Am Friedrichshain 5, 10407 Berlin"), word);
  }
});

// BH-082
test("the number is digits, a glued letter and a range written with - or +; the rest is left off", async () => {
  for (const [line, text] of [["Papierweg 8a", "Papierweg 8a"], ["Papierweg 8 a", "Papierweg 8"], ["Papierweg 8-10", "Papierweg 8-10"],
    ["Papierweg 8+10", "Papierweg 8+10"], ["Papierweg 8a-c", "Papierweg 8a"], ["Papierweg 8/10", "Papierweg 8"], ["Papierweg 8&10", "Papierweg 8"],
    ["Papierweg 8 und 10", "Papierweg 8"], ["Papierweg 8 - 2 Zimmer", "Papierweg 8"], ["Papierweg 8.1", "Papierweg 8"], ["Papierweg 8am", "Papierweg 8"],
    ["Papierweg 8,10999 Berlin", "Papierweg 8, 10999 Berlin"], ["Papierweg 8, 10623 Berlin", "Papierweg 8"]]) {
    assert.deepEqual(short(await read([sheet([TITLE(), w(line, 60, 84), ...RENT()])])), [text], line);
  }
});

// BH-082
test("at most three suggestions, in the order they stand, each once", async () => {
  const lines = ["Papierweg 1", "Papierweg 2", "Papierweg 1, 10999 Berlin", "Papierweg 3", "Papierweg 4"];
  const got = await read([sheet([TITLE(), ...lines.map((line, i) => w(line, 60, 84 + i * 40)), ...table([["Kaltmiete:", "890 €"]], 320)])]);
  assert.deepEqual(short(got), ["Papierweg 1, 10999 Berlin", "Papierweg 2", "Papierweg 3"]);
});

// ---------------------------------------------------------------- review round 1, ruling of 28 December 10:20

const pairsOf = (rows, ...more) => sheet([...head(), ...table(rows), ...more]);

// BH-082
test("reading stops at the first line that is no shape of the reader and no heading of this flat", async () => {
  for (const line of ["Ähnliche Inserate", "Mehr Angebote dieses Anbieters", "Weitere Immobilien", "Das hier könnte auch passen", "Unsere Empfehlung für dich"]) {
    const got = await read([pairsOf([["Warmmiete:", "1.000 €"]], w(line, 60, 170), ...table([["Kaltmiete:", "500 €"], ["Wohnfläche:", "30 m²"]], 200))]);
    assert.deepEqual([got.flat.warm, got.flat.rent, got.flat.size, got.both], [1000, undefined, undefined, {}], line);
  }
  const later = await read([pairsOf([["Warmmiete:", "1.000 €"]]), sheet(table([["Kaltmiete:", "500 €"]]))]);
  assert.equal(later.flat.rent, undefined, "a later page");
});

// BH-082
test("a heading of the flat's own sections does not stop the reading", async () => {
  for (const heading of ["Kosten", "Mietkosten:", "Ausstattung", "Weitere Daten", "Energieausweis", "Features"]) {
    const got = await read([pairsOf([["Kaltmiete:", "890 €"]], w(heading, 60, 160), ...table([["Wohnfläche:", "52 m²"]], 190))]);
    assert.deepEqual([got.flat.rent, got.flat.size], [890, 52], heading);
  }
});

// BH-082
test("two labels of one fact, however spelled: the fact is not read, both values are candidates", async () => {
  for (const [key, one, two, expected] of [
    ["rent", ["Kaltmiete:", "890 €"], ["Nettokaltmiete:", "500 €"], [890, 500]],
    ["rent", ["Kaltmiete (netto)", "1.200 €"], ["Kaltmiete", "400 €"], [400]],
    ["size", ["Wohnfläche ca.", "80 m²"], ["Wohnfläche", "30 m²"], [30]],
    ["size", ["Wohnfläche:", "80 m²"], ["Grundstücksfläche:", "480 m²"], [80]],
    ["year", ["Baujahr:", "1912"], ["Baujahr Heizung:", "2019"], [1912]],
  ]) {
    const got = await read([pairsOf([one, two])]);
    assert.deepEqual([got.flat[key], got.both[key]], [undefined, expected], two[0]);
  }
});

// BH-082
test("a value with something beside or under it that changes it is not read", async () => {
  const at = (text, x = 360, y = 120) => w(text, x, y);
  for (const [key, label, value, more] of [
    ["rent", "Kaltmiete:", "14,50 €", at("/m²")],
    ["rent", "Kaltmiete:", "14,50 €", at("870 €", 420)],
    ["rent", "Kaltmiete:", "14,50 €", at("pro m²", 300, 107)],
    ["size", "Wohnfläche:", "54 m²", at("- 72 m²")],
    ["heat", "Heizkosten:", "90 €", at("(in Nebenkosten enthalten)")],
    ["heat", "Heizkosten:", "90 €", at("(in Nebenkosten enthalten)", 300, 133)],
  ]) {
    const got = await read([pairsOf([[label, value]], more)]);
    assert.equal(got.flat[key], undefined, `${value} ${more.text}`);
  }
  const gross = await read([pairsOf([["Bruttomiete:", "900 €"]])]);
  assert.deepEqual([gross.flat.warm, gross.flat.rent], [undefined, undefined]);
});

// BH-082
test("no run of characters holds the reader for long", async () => {
  const { readListing } = await import(MODULE);
  const long = [",".repeat(4000) + "a 1", "1".repeat(4000), "a-".repeat(2000) + "1", "Papierweg " + ", ".repeat(2000) + "8"];
  for (const text of long) {
    // As one word, and cut into one word per space.
    for (const words of [[w(text, 60, 84, 0.1)], [...head(), w(text, 60, 130, 0.1)], text.split(" ").map((t, i) => w(t, 60 + i, 130, 0.1))]) {
      const start = performance.now();
      readListing([sheet(words)], REGISTER);
      const took = Math.round(performance.now() - start);
      assert.ok(took < 200, `${took} ms for ${text.slice(0, 12)}`);
    }
  }
});

// BH-082
test("a value or a label of another shape is not read", async () => {
  for (const [key, label, value] of [
    ...["3.000 m²", "52-60 m²", "64 m² + 8 m² Balkon", "12 €/m²", "8 m²", "64"].map((v) => ["size", "Wohnfläche:", v]),
    ["warm", "Warmmiete pro m²:", "14 €"],
    ["rent", "Kaltmiete pro m²:", "14 €"], ["rent", "Kaltmiete Stellplatz:", "60 €"], ["rent", "bisherige Kaltmiete:", "700 €"],
    ["heat", "Heizkostenvorauszahlung inkl. Warmwasser:", "90 €"], ["heat", "Baujahr Heizkosten:", "90 €"],
    ...["2-3", "12", "2,25", "2 Bäder"].map((v) => ["rooms", "Zimmer:", v]),
    ["rooms", "Schlafzimmer:", "1"], ["rooms", "Zimmer frei:", "1"],
    ...["2016/2019", "2016, saniert 2020", "2016 (Erstbezug)", "16"].map((v) => ["year", "Baujahr:", v]),
    ["year", "Baujahr Heizung:", "2016"],
    ...["3-5", "3 Etagen", "im 3. OG links", "123"].map((v) => ["floor", "Etage:", v]),
    ["floor", "Anzahl Etagen:", "5"],
  ]) {
    const got = await read([sheet([...head(), ...table([[label, value]])])]);
    assert.equal(got.flat[key], undefined, `${label} ${value}`);
  }
});

// ---------------------------------------------------------------- review round 3: a line that repeats a label

// BH-082. Ruling of 28 December 10:33: such a line may be another flat's, so nothing on it is this flat's fact.
test("nothing on a pair line or tile row that repeats a label is a fact: only the repeated values are candidates", async () => {
  const own = [["Kaltmiete", "890 €"], ["Wohnfläche", "54 m²"]];
  const columns = (texts, y) => texts.map((text, i) => w(text, 60 + i * 110, y));
  const tileRow = [...columns(["Kaltmiete", "Wohnfläche", "Zimmer", "Baujahr"], 200), ...columns(["400 €", "30 m²", "1", "1995"], 215)];
  const pairLine = ["Kaltmiete", "400 €", "Zimmer", "1", "Baujahr", "1995"].reduce((out, t) => [...out, w(t, out.length ? out.at(-1).box[2] + 12 : 60, 160)], []);
  for (const [note, teaser, flat, both] of [
    ["a tile row", tileRow, {}, { rent: [890, 400], size: [54, 30] }],
    ["a line of pairs", pairLine, { size: 54 }, { rent: [890, 400] }],
  ]) {
    const got = await read([pairsOf(own, ...teaser)]);
    assert.deepEqual([got.flat, got.both], [flat, both], note);
  }
});

// ---------------------------------------------------------------- review round 3: the limits, at their edges

// BH-082
test("a line is read at 300 characters and not at 301, a word at 60 and not at 61", async () => {
  const [start, end] = ["Papierweg 8,", "10999 Berlin"];
  for (const [line, read_] of [
    [start + " ".repeat(300 - start.length - end.length) + end, true],
    [start + " ".repeat(301 - start.length - end.length) + end, false],
    [`${start} ${end}-${"a".repeat(60 - "Berlin-".length)}`, true],
    [`${start} ${end}-${"a".repeat(61 - "Berlin-".length)}`, false],
  ]) {
    const got = await read([sheet([w(line, 60, 84, 1), ...table([["Kaltmiete:", "890 €"]])])]);
    assert.deepEqual([got.flat.rent, got.suggestedAddresses.length], [890, read_ ? 1 : 0], `${line.length}: ${line.slice(-70)}`);
  }
});

// BH-082
// Quân's addition of 1 January 2027, section 1 (BH-380): "Words above the first fact must not end the reading. Today
// HEAD_LINES = 3 does." Before it: three lines may stand there, not four.
test("unknown lines above the first fact do not end the reading, three or four", async () => {
  const above = ["Zeile eins", "Zeile zwei", "Zeile drei", "Zeile vier"].map((text, i) => w(text, 60, 20 + i * 20));
  for (const [count, flat] of [[3, { rent: 890 }], [4, { rent: 890 }]]) {
    const got = await read([sheet([...above.slice(0, count), ...table([["Kaltmiete:", "890 €"]])])]);
    assert.deepEqual(got.flat, flat, `${count} lines`);
  }
});
