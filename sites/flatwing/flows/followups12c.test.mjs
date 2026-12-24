// Fixes after the review of the follow-ups to the page review. No network and no browser.
import test from "node:test";
import assert from "node:assert/strict";
import { elsewhere } from "../js/berlin.js";
import { addText, createState } from "../js/ui/store.js";

const LIMIT = { timeout: 5000 };
const listing = (...lines) => ["Schöne Wohnung", ...lines, "Kaltmiete: 700 €", "Wohnfläche: 60 m²", "Zimmer: 2"].join("\n");

// BH-017
test("a listing line built to make a pattern backtrack is read at once", { timeout: 200_000 }, () => {
  const lines = {
    "hyphens before a number": "80331 " + "A-".repeat(26) + "A 1",
    "a long hyphenated town": "Hauptstr. 3, 80331 " + "Unter-".repeat(30) + "x 1",
    "a long run of capitalised words": "80331 " + "Ab ".repeat(3000) + "1",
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

// BH-017
test("a town with hyphens and small words is still read as a town outside Berlin", LIMIT, () => {
  for (const address of ["76530 Baden-Baden", "92224 Amberg-Sulzbach", "79576 Weil am Rhein", "83043 Bad Aibling / Mietraching", "61348 Bad Homburg vor der Höhe", "06108 Halle - Saale"]) {
    assert.equal(elsewhere(address), address, address);
  }
});
