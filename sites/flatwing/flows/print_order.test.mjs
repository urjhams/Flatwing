// The lane "real print 2" (Quân's addition 4 of 1 January 2027, part A): a portal's print stores its text in another
// order than the page shows it, and sets widgets between this flat's facts. The print is invented and drawn by
// packages/plan-reader/tests/print/make.mjs (portal_print_2); its words stand here in the order of the file.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "../../../scripts/waiting.mjs";
import { thisFlat } from "../js/read_input.js";
import { createState } from "../js/ui/store.js";
import { readFlatFile } from "../js/ui/read_file.js";
import { fileRow } from "../js/ui/rows.js";

const PAGES = JSON.parse(readFileSync(new URL("../tests/fixtures/print/portal_print_2.pages.json", import.meta.url), "utf8"))
  .map((page) => ({ ...page, image: null, no: null, words: page.words.map(([text, ...box]) => ({ text, box, confidence: 100 })) }));
const read = (pages = PAGES, readers = {}) => readFlatFile(new File(["x"], "print.pdf", { type: "application/pdf" }), { readPdf: async () => ({ no: null, pages }), ...readers });
/** The print with some of its lines changed: { old text: new text }. */
const changed = (to) => PAGES.map((page) => ({ ...page, words: page.words.map((w) => ({ ...w, text: to[w.text] ?? w.text })) }));

const ADDRESS = "Wiener Straße 12, 10999 Berlin";
const ADDRESS_LINE = "Wiener Straße 12, Kreuzberg, 10999 Berlin";
const FACTS = { address: ADDRESS, rent: 1000, service: 219, heat: 90, warm: 1309, size: 72, rooms: 2, floor: 3, floors: 4, year: 1962, ready: "2027-03-01" };

test("real print 2: the fixture holds its words in the file's order, not the page's", () => {
  const at = (text) => PAGES[0].words.findIndex((w) => w.text === text);
  const order = ["Impressum", "Suchen", "Beschreibung", "Lage", "Wiener Straße 12, Kreuzberg, 10999 Berlin", "Kaltmiete:", "Gesamtmiete:", "Kosten", "Weitere Einheiten", "Typ:", "Wohnfläche ca.:", "Objektzustand:", "Bonitätscheck starten", "Hauptstraße 12, 14467 Potsdam", "Weiteres vom Anbietenden"].map(at);
  assert.ok(order.every((n) => n >= 0), String(order));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
});

test("real print 2: the text of the file stands in the page's order, one pair on a line, and ends where the other flats begin", async () => {
  const { text } = await read();
  const own = thisFlat(text), lines = own.split("\n");
  for (const line of ["Etage: 3 von 4", "Zimmer: 2", "Baujahr: 1962", "Kaltmiete: 1.000 €", "Nebenkosten: + 219 €", "Heizkosten: + 90 €", "Gesamtmiete: 1.309 €", "Wohnfläche ca.: 72 m²", "Kaution o. Genossenschaftsanteile: 3.000 €", "Lage"]) {
    assert.ok(lines.includes(line), line + " is a line of this flat's text");
  }
  const at = (line) => lines.findIndex((l) => l.startsWith(line));
  const order = ["Suchen", "Helle 2-Zimmer", "Wiener Straße 12", "Typ:", "Zimmer:", "Bonitätsauskunft", "Kosten", "Kaltmiete:", "Baujahr:", "Beschreibung", "Lage"].map(at);
  assert.deepEqual(order, [...order].sort((a, b) => a - b), "top to bottom");
  assert.ok(order[0] >= 0);
  assert.doesNotMatch(own, /Reichenberger|Lindenstraße|Potsdam|Impressum|1\.450/, "no other flat, not the office, not the footer");
});

test("real print 2: this flat's address and its ten facts are read, and nothing is left unsure", async () => {
  const got = await read();
  assert.deepEqual(got.facts, FACTS);
  assert.deepEqual(got.unsure, {});
  assert.deepEqual(got.streets, []);
  assert.equal(got.elsewhere, undefined, "the office in Potsdam does not move a Berlin flat");
});

test("real print 2: nothing of the other flats, no widget, not the deposit and not the price of a square metre", async () => {
  const got = await read();
  const { floors, ...own } = got.facts;
  const values = [...Object.values(own), ...Object.values(got.unsure).flat()];
  for (const foreign of [1450, 95, 640, 33, 1780, 88, 1998, 2004, 4, 5, 3000, 13.89, 214]) assert.ok(!values.includes(foreign), foreign + " is not a fact of this flat");
});

test("real print 2: the row hands every fact on to Search as a short listing", async () => {
  const [row] = fileRow(createState(), "print.pdf", await read()).rows;
  for (const line of [ADDRESS, "Kaltmiete: 1000 €", "Nebenkosten: 219 €", "Heizkosten: 90 €", "Warmmiete: 1309 €", "Wohnfläche: 72 m²", "Zimmer: 2", "Etage: 3 von 4", "Baujahr: 1962"]) {
    assert.ok(row.listing.split("\n").includes(line), line + " in:\n" + row.listing);
  }
});

test("real print 2: where the strict reader and the text say two values, the fact is not sure and both are shown", async () => {
  const strict = { place: {}, flat: { rooms: 3, size: 72 }, from: {}, both: {}, suggestedAddresses: [] };
  const got = await read(PAGES, { readListing: async () => strict });
  assert.deepEqual([got.facts.rooms, got.unsure.rooms], [undefined, [3, 2]]);
  assert.equal(got.facts.size, 72, "the same value twice is one fact");
  assert.equal(got.facts.rent, 1000, "what only the text says is a fact");
});

test("real print 2: heating that is in the service charges is said so, with no figure", async () => {
  const to = { "+ 90": "in Nebenkosten enthalten", "1.309": "1.219" };
  // the unit that stood behind the heating's figure goes with it
  const pages = PAGES.map((page) => ({ ...page, words: page.words.filter((w, i) => page.words[i - 1]?.text !== "+ 90").map((w) => ({ ...w, text: to[w.text] ?? w.text })) }));
  const got = await read(pages);
  assert.deepEqual([got.facts.heatingIn, got.facts.heat, got.facts.warm, got.unsure], ["inside", undefined, 1219, {}]);
  const [row] = fileRow(createState(), "print.pdf", got).rows;
  assert.ok(row.listing.split("\n").includes("Heizkosten: in den Nebenkosten enthalten"), row.listing);
  assert.equal((await read()).facts.heatingIn, undefined, "a figure of its own is no such line");
});

test("real print 2: a town outside Berlin comes from the line under the title, never from the office's line", async () => {
  const away = await read(changed({ "Wiener Straße 12, Kreuzberg, 10999 Berlin": "Hauptstraße 12, 14467 Potsdam", "Hauptstraße 12, 14467 Potsdam": "Lindenstraße 7, 10969 Berlin" }));
  assert.deepEqual(away.elsewhere, { plz: "14467", town: "Potsdam" });
  assert.deepEqual([away.facts.address, away.streets], [undefined, []], "the office in Berlin is not the flat's address");
});

test("real print 2: a flat of another town says its town, on a street that Berlin has or not", async () => {
  // Berlin's register has no Beispielweg: the line under the title says the town by itself
  for (const line of ["Beispielweg 12, Babelsberg, 14482 Potsdam", "14482 Potsdam, Babelsberg", "Hauptstraße 12, 14482 Potsdam"]) {
    const [row] = fileRow(createState(), "print.pdf", await read(changed({ [ADDRESS_LINE]: line }))).rows;
    assert.equal(row.line, "This flat is in Potsdam. I only know Berlin.", line);
  }
  const home = await read(changed({ [ADDRESS_LINE]: "Beispielweg 12, Kreuzberg, 10999 Berlin" }));
  assert.equal(home.elsewhere, undefined, "the office in Potsdam does not move a Berlin flat");
  assert.doesNotMatch(fileRow(createState(), "print.pdf", home).rows[0].line, /Potsdam|only know Berlin/);
});
