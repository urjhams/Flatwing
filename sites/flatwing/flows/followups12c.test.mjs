// Fixes after the review of the follow-ups to the page review. No network and no browser.
import test from "node:test";
import assert from "node:assert/strict";
import { elsewhere } from "../js/berlin.js";
import { addText, createState, failed, open } from "../js/ui/store.js";

const LIMIT = { timeout: 5000 };
const listing = (...lines) => ["Schöne Wohnung", ...lines, "Kaltmiete: 700 €", "Wohnfläche: 60 m²", "Zimmer: 2"].join("\n");

// BH-017
test("a listing line built to make a pattern backtrack is read at once", { timeout: 200_000 }, () => {
  const lines = {
    "hyphens before a number": "80331 " + "A-".repeat(26) + "A 1",
    "a long hyphenated town": "Hauptstr. 3, 80331 " + "Unter-".repeat(30) + "x 1",
    "a long run of capitalised words": "80331 " + "Ab ".repeat(3000) + "1",
    "a long run of districts behind a large city": "Zeil 5, 60313 Frankfurt" + "-Innenstadt".repeat(30) + " x 1",
    "a long run of digits and spaces": "Hauptstr. 1" + " ".repeat(20000) + "1 ".repeat(3000) + "x" + " ".repeat(20000) + "y, 80331 München",
  };
  for (const [name, line] of Object.entries(lines)) {
    for (const [way, read] of [["elsewhere", () => elsewhere(line)], ["addText", () => addText(createState(), listing(line))]]) {
      const start = performance.now();
      read();
      const ms = performance.now() - start;
      assert.ok(ms < 1000, `${name}, ${way}: ${Math.round(ms)} ms`);
    }
  }
});

// BH-017 (D-009)
test("a flat's own address outside Berlin refuses the listing, whatever else names Berlin or a district", LIMIT, () => {
  for (const [address, line] of [
    ["Hauptstraße 5, 14467 Potsdam", "In 30 Minuten nach Berlin"],
    ["Leopoldstraße 5, 80802 München", "Frei ab Mitte Januar"],
  ]) {
    for (const text of [listing(address, line), [address, line].join("\n")]) {
      const state = addText(createState(), text);
      assert.match(state.notice ?? "", /only know Berlin|Berlin only/, text);
      assert.equal(state.flats.length, 3, text);
    }
  }
});

// BH-017 (D-009)
test("another town named in a sentence refuses nothing, with a Berlin address or with none", LIMIT, () => {
  for (const text of [listing("Karl-Marx-Allee 90, 10243 Berlin", "Blick bis Potsdam"), listing("Vom Balkon sieht man bis nach Potsdam.")]) {
    const state = addText(createState(), text);
    assert.equal(state.flats.length, 4, text);
    assert.doesNotMatch(state.notice ?? "", /only know Berlin|Berlin only/, text);
  }
});

// BH-017 (D-009)
test("an office's address elsewhere refuses nothing in a text that names Berlin", LIMIT, () => {
  for (const label of ["Büro", "Office", "Hausverwaltung", "Kontakt"]) {
    const state = addText(createState(), listing("Wohnen in Berlin", `${label}: Hauptstr. 3, 80331 München`));
    assert.equal(state.flats.length, 4, label);
    assert.doesNotMatch(state.notice ?? "", /only know Berlin|Berlin only/, label);
  }
});

const added = (state) => state.flats.filter((f) => !f.sample);

// BH-016
test("a pasted listing the visitor left stays, and says so, when the register cannot be asked", LIMIT, () => {
  const first = addText(createState(), listing("Karl-Marx-Allee 90, 10243 Berlin"));
  const [flat] = added(first);
  const state = failed(open(first, "marzahn"), flat.id);
  assert.equal(added(state).length, 1);
  assert.equal(added(state)[0].offline, true);
});

// BH-004 (D-012)
test("only the same bare address is waited for: another pin, or a listing, adds a flat of its own", LIMIT, () => {
  const pins = addText(open(addText(createState(), "https://www.google.com/maps?q=52.5170,13.4540"), "marzahn"), "https://www.google.com/maps?q=52.4990,13.4180");
  assert.equal(added(pins).length, 2, "two pins");
  const bare = "Karl-Marx-Allee 90, 10243 Berlin", full = listing(bare);
  for (const [name, one, two] of [["a listing after the address", bare, full], ["the address after a listing", full, bare]]) {
    const state = addText(open(addText(createState(), one), "marzahn"), two);
    assert.equal(added(state).length, 2, name);
  }
});

// BH-017
test("a town with hyphens and small words is still read as a town outside Berlin", LIMIT, () => {
  for (const address of ["76530 Baden-Baden", "92224 Amberg-Sulzbach", "79576 Weil am Rhein", "83043 Bad Aibling / Mietraching", "61348 Bad Homburg vor der Höhe", "06108 Halle - Saale"]) {
    assert.equal(elsewhere(address), address, address);
  }
});
