// The ways visitors write an address: the register is asked in its own spelling, and a refusal says what was read.
import test from "node:test";
import assert from "node:assert/strict";
import { findAddress, lookupAddress, parseAddress } from "../js/berlin.js";
import { addText, createState, found } from "../js/ui/store.js";

/** What the page does with a typed text: the new flat, if one was added, and the sentence it shows. */
const typed = (text) => {
  const state = addText(createState(), text);
  return { flat: state.flats[3], notice: state.notice };
};

const house = (str_name, hnr, plz) => ({ properties: { adressid: str_name + hnr, str_name, hnr, plz, ort_name: "Sample district", plr_nr: "01200625" }, geometry: { coordinates: [1, 2] } });
const HOUSES = [house("Karl-Marx-Straße", 90, "12043"), house("Karl-Marx-Allee", 90, "10243"), house("Frankfurter Allee", 5, "10247"), house("Turmstraße", 21, "10559"), house("Schloßstraße", 7, "12163"), house("Berliner Straße", 3, "13189"), house("Berliner Neue Straße", 3, "13189"), house("Marienplatz", 1, "12207")];

/** A register that answers as the city's does: ILIKE with % and _, terms joined by OR, then the number and the postcode. */
function register() {
  const asked = [];
  const get = async (address) => {
    const filter = new URL(address).searchParams.get("cql_filter");
    asked.push(filter);
    const names = [...filter.matchAll(/str_name ILIKE '((?:[^']|'')*)'/g)].map(([, p]) => new RegExp("^" + p.replaceAll("''", "'").replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replaceAll("%", ".*").replaceAll("_", ".") + "$", "iu"));
    const hnr = +/hnr=(\d+)/.exec(filter)[1], plz = /plz='(\d+)'/.exec(filter)?.[1];
    return { features: HOUSES.filter(({ properties: p }) => names.some((n) => n.test(p.str_name)) && p.hnr === hnr && (!plz || p.plz === plz)) };
  };
  return Object.assign(get, { asked });
}
const labels = async (text) => (await findAddress(text, register())).map((m) => m.label.split(",")[0]);

// BH-003
test("common ways of writing a street find the house in the register", async () => {
  const cases = {
    "Karl-Marx-Str. 90, 12043 Berlin": "Karl-Marx-Straße 90", "Karl-Marx-Str.90, 12043 Berlin": "Karl-Marx-Straße 90",
    "karl marx str 90": "Karl-Marx-Straße 90", "KARL-MARX-STRASSE 90": "Karl-Marx-Straße 90",
    "Karl Marx Allee 90, Berlin": "Karl-Marx-Allee 90", "karl-marx allee 90": "Karl-Marx-Allee 90",
    "Frankfurterallee 5": "Frankfurter Allee 5", "Turm Straße 21": "Turmstraße 21", "Turm-Str. 21": "Turmstraße 21",
    "Schlossstr. 7": "Schloßstraße 7", "Schloss Strasse 7": "Schloßstraße 7",
  };
  for (const [typed, found] of Object.entries(cases)) assert.deepEqual(await labels(typed), [found], typed);
});

test("asking loosely never takes another street", async () => {
  // Asked loosely, "Berliner%stra%e" also matches "Berliner Neue Straße".
  assert.deepEqual(await labels("Berlinerstraße 3"), ["Berliner Straße 3"]);
});

test("a house number stuck to Str. is read", () => {
  assert.deepEqual(parseAddress("Turmstr.21, 10559 Berlin"), { street: "Turmstraße", number: 21, suffix: null, plz: "10559" });
});

// The town is named (ANSWERS-7 section 4); a postcode alone names none, so the older sentence stays for it.
const BERLIN_ONLY = /^(?:This flat is in (?:München|Potsdam|Schönefeld)\. I only know Berlin\.|I read: Marienplatz 1, 80331\. Flatwing knows Berlin only for now\.)$/;

// BH-017
test("an address in another city is refused before any lookup, and the refusal says what was read", async () => {
  for (const text of ["Marienplatz 1, 80331 München", "Marienplatz 1\n80331 München", "Marienplatz 1 80331 München", "Marienplatz 1, München", "Hauptstr. 5, 14467 Potsdam", "Am Markt 2, 12529 Schönefeld", "80331 München", "Marienplatz 1, 80331"]) {
    const get = register();
    assert.deepEqual(await findAddress(text, get), [], text);
    assert.match((await lookupAddress(text, get)).reason, BERLIN_ONLY, text);
    assert.deepEqual(get.asked, [], text);
    const { flat, notice } = typed(text);
    assert.equal(flat, undefined, text);
    assert.match(notice, BERLIN_ONLY, text);
  }
  assert.equal(typed("Marienplatz 1, 80331 München").notice, "This flat is in München. I only know Berlin.");
});

test("a Berlin postcode with Berlin, a district or nothing after it is not refused", () => {
  for (const text of ["Turmstr. 21, 10559 Berlin", "Turmstr. 21, 10559 Berlin-Moabit", "Turmstr. 21, 10559 Moabit", "Turmstr. 21 10559 berlin", "Turmstr. 21, 10559", "Turmstr. 21, 10559 Berlin, Deutschland", "Turmstr. 21, D-10559 Berlin"]) {
    assert.equal(typed(text).notice, null, text);
    assert.ok(typed(text).flat, text);
  }
});

const listing = (...address) => ["Schöne Wohnung", ...address, "Kaltmiete: 700 €", "Wohnfläche: 60 m²", "Zimmer: 2"].join("\n");

test("a pasted listing of a flat in another city is not placed in Berlin", () => {
  for (const lines of [["Marienplatz 1", "80331 München"], ["Marienplatz 1, 80331 München"], ["Hauptstr. 5, 14467 Potsdam"]]) {
    const { flat, notice } = typed(listing(...lines));
    assert.equal(flat, undefined, lines.join("/"));
    assert.match(notice, BERLIN_ONLY, lines.join("/"));
  }
});

test("a company's address in another city does not refuse a Berlin listing", () => {
  for (const lines of [["Turmstr. 21, 10559 Berlin", "Sample Wohnen AG", "Am Markt 2, 44803 Bochum"], ["10559 Berlin", "Sample Wohnen AG", "Am Markt 2", "44803 Bochum"]]) {
    const { flat, notice } = typed(listing(...lines));
    assert.ok(flat, lines.join("/"));
    assert.equal(/Berlin only|only know Berlin/.test(notice ?? ""), false, lines.join("/"));
  }
});

const NO_NUMBER = "The listing gives no house number, so the house cannot be shown yet: ask the owner for it, or type it if you know it.";
const NO_STREET = "The listing gives no street and house number, so the house cannot be shown yet: ask the owner for them, or type them if you know them.";

// BH-017
test("a street without a house number says so and what to do, and no house is made up", () => {
  for (const text of ["Karl-Marx-Allee, 10243 Berlin", "Karl-Marx-Allee", "karl marx allee, Berlin", "Frankfurter Allee\n10247 Berlin, Friedrichshain", "Turmstr., 10559 Berlin"]) {
    const { flat, notice } = typed(text);
    assert.equal(flat, undefined, text);
    assert.equal(notice, `I read: ${text.replace("\n", ", ").replace(/\.$/, "")}. There is no house number: type it after the street name.`, text);
  }
});

test("a postcode with a district only says that street and number are missing", () => {
  for (const text of ["10243 Berlin, Friedrichshain", "10243 Berlin, Friedrichshain (Friedrichshain)", "10243"]) {
    const { flat, notice } = typed(text);
    assert.equal(flat, undefined, text);
    assert.equal(notice, `I read: ${text}. There is no street and house number: type both, the street first.`, text);
  }
});

test("words that are no address are not taken for one", () => {
  for (const text of ["Wie ist der Weg", "Is there a Spielplatz?", "Quiet flat in 10243", "hello", "Berlin"])
    assert.match(typed(text).notice, /^I can't find an address or a listing in that\./, text);
});

test("a pasted listing with a street but no house number is added and says what is missing", () => {
  const { flat, notice } = typed(listing("Karl-Marx-Allee, 10243 Berlin"));
  assert.ok(flat && !flat.looking);
  assert.equal(notice, `I read: Karl-Marx-Allee, 10243 Berlin. ${NO_NUMBER}`);
  assert.equal(typed(listing("10243 Berlin")).notice, null, "an area alone keeps the flat as before (flows/store.test.mjs)");
  assert.equal(typed(listing("Turmstr. 21, 10559 Berlin")).notice, null);
  assert.equal(typed(listing()).notice, null, "a listing that names no place says nothing");
});

// BH-017
test("an address the register does not know is named as it was read", () => {
  for (const [text, read] of [["Nirgendweg 999", "Nirgendweg 999"], ["Gibtesnicht Str. 4, 10559 Berlin", "Gibtesnicht Straße 4, 10559"], [listing("Nirgendweg 9, 10559 Berlin"), "Nirgendweg 9, 10559"]]) {
    const state = addText(createState(), text);
    // A bare address with a postcode is told that no postcode has it: the register was asked without it too.
    const plz = text.includes("\n") ? null : /, (1\d{4})$/.exec(read)?.[1];
    const why = plz ? "this street and number under any postcode. Check both." : "this address. Check the street and the number.";
    assert.equal(found(state, "added-1", []).notice, `I read: ${read}. The city's register does not know ${why}`, text);
  }
});

test("a map pin without a house nearby, or outside Berlin, is named too", () => {
  const near = addText(createState(), "https://www.google.com/maps/@52.5262,13.3425,17z");
  assert.match(found(near, "added-1", []).notice, /^I read: the map pin 52\.5262, 13\.3425\. The city's register does not know/);
  assert.equal(typed("https://www.google.com/maps/@48.137,11.575,17z").notice, "I read: the map pin 48.137, 11.575. That place is outside Berlin. Flatwing only knows Berlin.");
});
