// The official table of the Berliner Mietspiegel 2026, as baked by scripts/bake_mietspiegel.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { bake, lines, main, readBrochure, readOnePage } from "../../../scripts/bake_mietspiegel.mjs";

const table = JSON.parse(readFileSync(new URL("../data/baked/mietspiegel2026.json", import.meta.url), "utf8"));
const at = (row) => table.rows.find((r) => r.row === row);

// BH-057
test("189 rows, numbered without a gap, 67, 62 and 60 per location class", () => {
  assert.deepEqual(table.rows.map((r) => r.row), Array.from({ length: 189 }, (_, i) => i + 1));
  const count = (name) => table.rows.filter((r) => r.wohnlage === name).length;
  assert.deepEqual([count("einfach"), count("mittel"), count("gut")], [67, 62, 60]);
});

// BH-057
test("the header names the edition, its dates, both files and what the values hold for", () => {
  assert.equal(table.edition, "Berliner Mietspiegel 2026");
  assert.deepEqual([table.data_date, table.in_force], ["2025-09-01", "2026-05-28"]);
  assert.match(table.read, /^2026-\d\d-\d\d$/);
  assert.deepEqual(table.sources, [
    "https://mietspiegel.berlin.de/wp-content/uploads/2026/05/mietspiegel2026.pdf",
    "https://mietspiegel.berlin.de/wp-content/uploads/2026/05/mietspiegeltabelle2026.pdf",
  ]);
  assert.match(table.note, /only for fully equipped flats/);
  assert.match(table.unit, /EUR per m² a month, net cold/);
});

// BH-057
test("inside one year class the size bands start open, end open and leave no gap and no overlap", () => {
  const classes = Map.groupBy(table.rows, (r) => [r.wohnlage, r.built_from, r.built_to, r.part].join());
  assert.equal(classes.size, 36, "12 year classes in each of 3 location classes");
  for (const [name, rows] of classes) {
    assert.equal(rows[0].area_from, null, name);
    assert.equal(rows.at(-1).area_to, null, name);
    rows.slice(1).forEach((r, i) => assert.equal(r.area_from, rows[i].area_to, `${name}, row ${r.row}`));
    for (const r of rows.slice(0, -1)) assert.ok(r.area_to > (r.area_from ?? 0), `row ${r.row}`);
  }
});

// BH-057
test("the year classes of each location class follow each other up to 2024, in the west and in the east", () => {
  for (const wohnlage of ["einfach", "mittel", "gut"]) for (const part of ["West", "Ost"]) {
    const years = [...new Set(table.rows.filter((r) => r.wohnlage === wohnlage && [null, part].includes(r.part)).map((r) => `${r.built_from}-${r.built_to}`))];
    const middle = part === "West" ? ["1973-1985", "1986-1990"] : ["1973-1990"];
    assert.deepEqual(years, ["null-1918", "1919-1949", "1950-1964", "1965-1972", ...middle, "1991-2001", "2002-2009", "2010-2015", "2016-2019", "2020-2024"]);
  }
});

// BH-057
test("low, middle and high rise in every row, and each row names its printed page", () => {
  for (const r of table.rows) assert.ok(r.low > 0 && r.low <= r.mid && r.mid <= r.high, `row ${r.row}`);
  const pages = Object.fromEntries([15, 16, 17, 18, 19].map((p) => { const on = table.rows.filter((r) => r.page === p).map((r) => r.row); return [p, [on[0], on.at(-1), on.length]]; }));
  assert.deepEqual(pages, { 15: [1, 42, 42], 16: [43, 77, 35], 17: [78, 122, 45], 18: [123, 157, 35], 19: [158, 189, 32] });
});

// BH-057
test("cells read by eye on the printed pages", () => {
  const cell = (n) => { const { row, ...r } = at(n); return Object.values(r); };
  assert.deepEqual(cell(1), ["einfach", null, 1918, null, null, 35, 6.53, 9.58, 13.43, 15]);
  assert.deepEqual(cell(81), ["mittel", 1919, 1949, null, 60, null, 5.9, 7.3, 9.55, 17]);
  assert.deepEqual(cell(161), ["gut", 1986, 1990, "West", 65, 75, 7.52, 11.06, 13.21, 19]);
  assert.deepEqual(cell(10), ["einfach", null, 1918, null, 75, 85, 5.91, 7.56, 10.76, 15]);
  assert.deepEqual(cell(45), ["einfach", 1973, 1990, "Ost", 60, 100, 5.2, 5.77, 6.36, 16]);
  assert.deepEqual(cell(63), ["einfach", 2010, 2015, null, null, null, 7.5, 10.38, 15.91, 16]);
});

// Three rows as pdftotext -layout gives them, two pages of the brochure and one line of the one-page table.
const PAGES = `9.1 Mietspiegeltabelle 2026 – einfache Wohnlage
     1                                bis 1918            bis unter   35 m²          6,53 €        9,58 €               13,43 €
     2                                          35 m²   bis unter   40 m²          7,06 €       10,04 €               14,21 €
                                                                                          15
\f9.1 Mietspiegeltabelle 2026 – einfache Wohnlage (Fortsetzung)
     43                         1973 bis 1990 Ost*         alle Wohnflächen          6,82 €        7,78 €                9,01 €
16
`;
const ROWS = [
  { row: 1, wohnlage: "einfach", built_from: null, built_to: 1918, part: null, area_from: null, area_to: 35, low: 6.53, mid: 9.58, high: 13.43, page: 15 },
  { row: 2, wohnlage: "einfach", built_from: null, built_to: 1918, part: null, area_from: 35, area_to: 40, low: 7.06, mid: 10.04, high: 14.21, page: 15 },
  { row: 43, wohnlage: "einfach", built_from: 1973, built_to: 1990, part: "Ost", area_from: null, area_to: null, low: 6.82, mid: 7.78, high: 9.01, page: 16 },
];

// BH-057
test("the brochure's pages are read with class, years, part, band and page", () => {
  assert.deepEqual(readBrochure(PAGES), ROWS);
});

// BH-057
test("the one-page table, three tables side by side, is read into the same cells", () => {
  const side = "  1   bis 1918   bis unter   35 m²   6,53 €   9,58 €   13,43 €    43   1973 bis 1990 Ost*   alle Wohnflächen   6,82 €   7,78 €   9,01 €   Text\n  2    35 m²   bis unter   40 m²   7,06 €   10,04 €   14,21 €";
  assert.deepEqual(readOnePage(side).map((r) => [r.row, r.built_to, r.part, r.area_from, r.low]), [[1, 1918, null, null, 6.53], [2, 1918, null, 35, 7.06], [43, 1990, "Ost", null, 6.82]]);
});

// BH-057
test("a bake with a missing row, or with two files that differ, is stopped", () => {
  assert.throws(() => bake(ROWS, ROWS, "2026-12-25"), /189 rows/);
  assert.equal(bake(table.rows, table.rows, "2026-12-25").rows.length, 189);
  const other = table.rows.map((r) => (r.row === 81 ? { ...r, high: 9.56 } : r));
  assert.throws(() => bake(table.rows, other, "2026-12-25"), /row 81/);
});

// BH-057
test("the table prints as plain lines for a second reader", () => {
  assert.deepEqual(lines({ rows: ROWS }), ["1;einfach;until 1918;;under 35;6.53;9.58;13.43;15", "2;einfach;until 1918;;35 to under 40;7.06;10.04;14.21;15", "43;einfach;1973-1990;Ost;all;6.82;7.78;9.01;16"]);
  assert.equal(lines({ rows: [at(81)] })[0], "81;mittel;1919-1949;;from 60;5.90;7.30;9.55;17");
});

// BH-057
test("the script prints the file that is there, and bakes the same file again from the two texts", (t) => {
  assert.equal(main(["--print"]).split("\n").length, 190);
  // The brochure's text again from the baked rows, so that no copy of the brochure has to live here.
  const euro = (n) => `${n.toFixed(2).replace(".", ",")} €`;
  const years = (r) => (r.built_from ? `${r.built_from} bis ${r.built_to}${r.part ? ` ${r.part}` : ""}` : `bis ${r.built_to}`);
  const band = (r) => (r.area_from === null && r.area_to === null ? "alle Wohnflächen" : r.area_to === null ? `ab ${r.area_from} m²` : `${r.area_from === null ? "" : `${r.area_from} m² `}bis unter ${r.area_to} m²`);
  const line = (r) => `  ${r.row}   ${years(r)}   ${band(r)}   ${euro(r.low)}   ${euro(r.mid)}   ${euro(r.high)}`;
  const word = { einfach: "einfache", mittel: "mittlere", gut: "gute" };
  const text = [15, 16, 17, 18, 19].map((page) => {
    const rows = table.rows.filter((r) => r.page === page);
    return rows.map((r, i) => (r.wohnlage === rows[i - 1]?.wohnlage ? "" : `9 Mietspiegeltabelle 2026 – ${word[r.wohnlage]} Wohnlage\n`) + line(r)).join("\n") + `\n${page}\n`;
  }).join("\f");
  const folder = mkdtempSync(join(tmpdir(), "rent-")), target = join(folder, "out.json");
  assert.match(main(["brochure", "table"], { target, read: (name) => (name === "brochure" ? text : table.rows.map(line).join("\n")), today: table.read }), /189 rows/);
  assert.equal(readFileSync(target, "utf8"), readFileSync(new URL("../data/baked/mietspiegel2026.json", import.meta.url), "utf8"));

  // With pdftotext itself: a stand-in on the path that prints the file it is given.
  const [tool, brochure, onePage] = ["pdftotext", "brochure.pdf", "table.pdf"].map((name) => join(folder, name)), path = process.env.PATH;
  writeFileSync(tool, "#!/bin/sh\n[ \"$1\" = -layout ] && [ \"$3\" = - ] && cat \"$2\"\n");
  chmodSync(tool, 0o755);
  writeFileSync(brochure, text);
  writeFileSync(onePage, table.rows.map(line).join("\n"));
  t.after(() => { process.env.PATH = path; });
  process.env.PATH = `${folder}${delimiter}${path}`;
  assert.match(main([brochure, onePage], { target, today: table.read }), /189 rows/);
});
