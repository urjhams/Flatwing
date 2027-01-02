// The lane "real print" (Quân's additions of 1 January 2027), the rows of the start page: honest words, Search that is
// never silent, the row on a phone, several files of one flat. The readers are stand-ins; every flat is invented.
// A test without an id in its name holds today and has to go on holding.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "../../../scripts/waiting.mjs";
import { readInput, readyDate } from "../js/read_input.js";
import { createState } from "../js/ui/store.js";
import { readFlatFile } from "../js/ui/read_file.js";
import * as rows from "../js/ui/rows.js";
import { rowView } from "../js/ui/views/rows.js";
import { buttons, LISTING, PORTAL_LINK, words } from "./bh_26_page.mjs";

const { fileRow, pickPlan, putInBox, search } = rows;
const directory = JSON.parse(readFileSync(new URL("../data/directory.json", import.meta.url), "utf8"));
const picture = (width = 3) => ({ width, height: 2, data: new Uint8ClampedArray(width * 8).fill(255) });
const result = (more = {}) => ({ facts: {}, unsure: {}, streets: [], plan: null, why: null, ...more });
const add = (state, name, more) => fileRow(state, name, result(more));
const said = (row) => words(rowView(row));
/** The buttons of a row but the one that removes it. */
const offered = (row) => buttons(rowView(row)).filter((b) => !/data-action="remove-row"/.test(b.attrs)).map((b) => b.text);
const ADDRESS = "Gartenstraße 9A, 10115 Berlin";

// ---------------------------------------------------------------- section 4: honest words

test("BH-383 a flat outside Berlin says its town, and never that no address was read", async () => {
  const [row] = add(createState(), "expose.pdf", { text: "x", elsewhere: { plz: "14467", town: "Potsdam" } }).rows;
  assert.equal(row.line, "This flat is in Potsdam. I only know Berlin.");
  assert.equal(row.opens, false);
  // the reader of the file hands on what the reader of the listing found
  const pages = [{ width: 595, height: 842, text: true, words: [{ text: "x", box: [0, 0, 9, 9], confidence: 100 }], image: null, no: null }];
  const read = await readFlatFile(new File(["x"], "expose.pdf", { type: "application/pdf" }), {
    readPdf: async () => ({ no: null, pages }),
    readListing: async () => ({ place: {}, flat: {}, from: {}, both: {}, suggestedAddresses: [], elsewhere: { plz: "14467", town: "Potsdam" } }),
  });
  assert.deepEqual(read.elsewhere, { plz: "14467", town: "Potsdam" });
});

test('BH-383 a picture that opened is never "This file could not be read."', () => {
  for (const why of ["plan", "size", "levels", "photo"]) {
    const [row] = add(createState(), "IMG_0412.jpeg", { pictures: [picture()], why }).rows;
    assert.ok(said(row).includes("I can see the picture, but not its walls."), why + ": " + row.line);
    assert.ok(!said(row).includes("This file could not be read."), why);
  }
});

test('BH-383 one picture is shown with "Is this the floor plan?", Yes and No; only two or more ask which', () => {
  const [one] = add(createState(), "expose.pdf", { facts: { address: ADDRESS }, pictures: [picture()], text: "x" }).rows;
  assert.ok(said(one).includes("Is this the floor plan?"), one.line);
  assert.ok(!said(one).includes("Which picture"), one.line);
  assert.deepEqual(offered(one), ["Yes", "No"]);
  assert.match(rowView(one), /<canvas\b[^>]*data-pic="0"/, "the picture is shown");
  const [two] = add(createState(), "expose.pdf", { facts: { address: ADDRESS }, pictures: [picture(), picture(4)], text: "x" }).rows;
  assert.ok(said(two).includes("Which picture is the floor plan?"));
  // the last answer of his own; after it stands the button of part E (flows/ai_look.test.mjs)
  assert.deepEqual(offered(two).slice(-2), ["None of these", "Let AI look at these pictures"]);
});

test("BH-383 Yes to a picture whose walls cannot be read keeps it with the flat as a picture", () => {
  const shown = picture();
  const state = add(createState(), "expose.pdf", { facts: { address: ADDRESS }, pictures: [shown], text: "x" });
  const [row] = pickPlan(state, state.rows[0].id, 0).rows;
  assert.ok(said(row).includes("I keep this plan as a picture. I cannot build it in 3D."), row.line);
  assert.deepEqual(row.plan, shown);
  assert.equal(row.opens, true, "the flat still opens with its address");
});

// ---------------------------------------------------------------- section 5: Search is never silent

test('BH-384 when no row can open, Search moves to the first row that needs something and says "Add a Berlin address here."', async () => {
  let state = putInBox(createState(), PORTAL_LINK, { directory });
  state = add(state, "expose.pdf", { facts: { rent: 1000, size: 72 }, plan: picture(), text: "x" });
  state = add(state, "grundriss.png", { plan: picture() });
  const after = await search(state);
  assert.ok(!after.flying, "nothing can open");
  const needs = after.rows[1];
  assert.equal(after.focus, needs.id, "the first row that an address would open, not the portal link");
  assert.ok(said(needs).includes("Add a Berlin address here."), needs.line);
  assert.match(rowView(needs), new RegExp('<input\\b[^>]*data-id="' + needs.id + '"'), "the row has its own address box for the cursor");
  assert.ok(!said(after.rows[2]).includes("Add a Berlin address here."), "one row at a time");
  assert.equal(after.rows.length, 3, "every row stays");
});

// BH-384
test("real print: the rows that can open do, and the others keep their reason", async () => {
  let state = add(createState(), "expose.pdf", { facts: { rent: 1000 }, text: "x" });
  const reason = state.rows[0].line;
  state = putInBox(state, PORTAL_LINK, { directory });
  state = putInBox(state, LISTING, { directory });
  const after = await search(state);
  assert.ok(after.flying, "the pasted listing opens");
  assert.deepEqual(after.rows.map((row) => row.line), [reason, state.rows[1].line]);
  assert.ok(!after.focus, "Search did something: no row is pointed at");
});

// ---------------------------------------------------------------- section 6: the row on a phone (its words; its sizes are in print_row.1of1.spec.mjs)

test('BH-385 a file name that is only an id is shown as "Picture" or "PDF"', () => {
  for (const [name, shown] of [
    ["0A1B2C3D-4E5F-4A6B-8C7D-9E0F1A2B3C4D.png", "Picture"], ["a3f9c2e17b604d5f9e8a41c0.jpeg", "Picture"], ["1735732800123.jpg", "Picture"],
    ["7f2b9d04e6a14c3f8b1d.pdf", "PDF"], ["98431207755.pdf", "PDF"],
  ]) {
    const [row] = add(createState(), name, { plan: picture() }).rows;
    assert.ok(said(row).startsWith(shown + " "), name + ": " + said(row).slice(0, 40));
    assert.ok(!rowView(row).includes(name.split(".")[0]), name + " is not shown, nor read out");
  }
  for (const name of ["Expose Wiener Strasse 12.pdf", "grundriss.png", "IMG_0412.jpeg"]) assert.ok(said(add(createState(), name, { plan: picture() }).rows[0]).startsWith(name), name);
});

// ---------------------------------------------------------------- addition 2, B: one pair per line for the reader of pasted text

test("BH-386 the words of a PDF reach the reader of pasted text one pair per line", async () => {
  const [page] = JSON.parse(readFileSync(new URL("../tests/fixtures/print/portal_print.pages.json", import.meta.url), "utf8"));
  // listed line by line, as a browser's print lists them
  const listed = page.words.map(([text, ...box]) => ({ text, box, confidence: 100 })).sort((a, b) => a.box[1] - b.box[1] || a.box[0] - b.box[0]);
  const pages = [{ ...page, image: null, no: null, words: listed }];
  const read = await readFlatFile(new File(["x"], "expose.pdf", { type: "application/pdf" }), { readPdf: async () => ({ no: null, pages }) });
  const LABEL = /(?:Kaltmiete|Nebenkosten|Heizkosten|Gesamtmiete|Kaution|Etage|Wohnfläche ca\.|Nutzfläche ca\.|Bezugsfrei ab|Objektzustand|Haustiere|Zimmer):/g;
  const joined = read.text.split("\n").filter((line) => (line.match(LABEL) ?? []).length > 1);
  assert.deepEqual(joined, [], '"Etage: 3 von 4" and "Zimmer: 2" stand in two columns of one printed line');
  const { floor, floors, rooms, size } = readInput(read.text).flat;
  assert.deepEqual({ floor, floors, rooms, size }, { floor: 3, floors: 4, rooms: 2, size: 72 });
});

// ---------------------------------------------------------------- addition 2, E: several files of one flat are one flat

const asking = (state, sentence) => state.rows.filter((row) => said(row).includes(sentence));

test('BH-389 a print and a fact sheet of the same street and an overlapping number ask once "Are these the same flat?"', () => {
  assert.equal(typeof rows.sameFlat, "function", "rows.js exports sameFlat(state, rowId, yes)");
  let state = add(createState(), "loft_print.pdf", { facts: { address: ADDRESS, size: 124, year: 2027 }, text: "x" });
  state = add(state, "loft_factsheet.pdf", { facts: { address: "Gartenstraße 9-10, 10115 Berlin", size: 119.85, floor: 4, rooms: 1 }, text: "x" });
  const [ask, ...more] = asking(state, "Are these the same flat?");
  assert.ok(ask && !more.length, "asked once");
  assert.deepEqual(offered(ask).slice(-2), ["Yes", "No"]);
  const one = rows.sameFlat(state, ask.id, true);
  assert.equal(one.rows.length, 1, "one flat");
  const text = said(one.rows[0]);
  for (const part of ["124 m²", "loft_print.pdf", "119,85 m²", "loft_factsheet.pdf"]) assert.ok(text.includes(part), part + ": both sizes stand with their file");
  assert.doesNotMatch(text, /mistake|wrong|error|not sure/i, "two sizes are never called a mistake: the balcony may be counted differently");
  assert.deepEqual([one.rows[0].facts.floor, one.rows[0].facts.year], [4, 2027], "what only one file says is kept");
  const two = rows.sameFlat(state, ask.id, false);
  assert.equal(two.rows.length, 2);
  assert.equal(asking(two, "Are these the same flat?").length, 0, "No is remembered");
  // another house of the same street is another flat, and nothing is asked
  const apart = add(add(createState(), "a.pdf", { facts: { address: ADDRESS }, text: "x" }), "b.pdf", { facts: { address: "Gartenstraße 12, 10115 Berlin" }, text: "x" });
  assert.equal(asking(apart, "Are these the same flat?").length, 0);
});

test('BH-389 a plan picture without an address, beside one flat, asks "Is this the plan of <address>?"', () => {
  const drawn = picture(5);
  let state = add(createState(), "loft_print.pdf", { facts: { address: ADDRESS }, text: "x" });
  state = add(state, "loft_plan.png", { plan: drawn });
  const [ask] = asking(state, "Is this the plan of " + ADDRESS + "?");
  assert.ok(ask, state.rows.map((row) => row.line).join(" / "));
  assert.deepEqual(offered(ask).slice(-2), ["Yes", "No"]);
  assert.doesNotMatch(said(ask), /could not read|needs a look/i, "while the question stands, the row says only the question");
  assert.match(said(rows.sameFlat(state, ask.id, false).rows[1]), /could not read an address/, "after No the row says why again");
  const one = rows.sameFlat(state, ask.id, true);
  assert.equal(one.rows.length, 1);
  assert.deepEqual([one.rows[0].address, one.rows[0].plan], [ADDRESS, drawn], "the flat of the print with the plan of the picture");
  // beside two flats the picture belongs to neither by itself
  const two = add(add(add(createState(), "a.pdf", { facts: { address: ADDRESS }, text: "x" }), "b.pdf", { facts: { address: "Wiener Straße 12, 10999 Berlin" }, text: "x" }), "plan.png", { plan: drawn });
  assert.equal(two.rows.filter((row) => /Is this the plan of/.test(said(row))).length, 0);
});

test("BH-392 a file's ready date goes along to its flat: the row's listing says it so that it is read back", () => {
  for (const ready of ["2027-09-01", "2027-09", "2027"]) {
    const [row] = add(createState(), "loft.pdf", { facts: { address: ADDRESS, ready }, text: "x" }).rows;
    assert.equal(readyDate(row.listing), ready);
  }
});
