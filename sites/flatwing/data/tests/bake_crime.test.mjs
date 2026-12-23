// The bake of the police table (DA-02), run on a small workbook that the test builds. All figures in it
// are made up. The script writes beside itself, so the test runs a copy and never touches the real crime.json.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SCRIPT = new URL("../../scripts/bake_crime.mjs", import.meta.url);
const YEARS = ["2016", "2017", "2018", "2019", "2020", "2021", "2022", "2023", "2024", "2025"];
const COLUMNS = [..."CDEFGHIJKLMNOPQRS"];
const made = [];
after(() => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

// The headings as the workbook holds them (XML), and as crime.json must give them.
const HEADINGS = [
  ["Straßen-&#10;raub", "Straßenraub"],
  ["Wohnraum-&#13;&#10;einbruch", "Wohnraumeinbruch"],
  ["Diebstahl  von&#10;Fahrr&#xE4;dern", "Diebstahl von Fahrrädern"],
  ["Kfz-&#10;Diebstahl", "Kfz- Diebstahl"],
  ["Raub &amp; &quot;Erpressung&quot; &lt;mit&gt; Waffe&apos;n", "Raub & \"Erpressung\" <mit> Waffe'n"],
  ...Array.from({ length: 12 }, (_, i) => [`Gruppe ${i + 6}`, `Gruppe ${i + 6}`]),
];

// 143 police areas. The first two have names that need decoding.
const AREAS = Array.from({ length: 143 }, (_, i) => ({
  code: String(10101 + i).padStart(6, "0"),
  written: [" S&#252;d &amp; Ost ", "M&#xE4;rkisches Viertel"][i] ?? `Sample area ${i}`,
  name: ["Süd & Ost", "Märkisches Viertel"][i] ?? `Sample area ${i}`,
}));
// A different figure for each year, row and column. Every second one must be rounded up.
const cell = (y, row, c) => (y - 2015) * 10000 + row * 20 + c + (c % 2 ? 0.6 : 0.4);
const rounded = (y, row) => COLUMNS.map((_, c) => (y - 2015) * 10000 + row * 20 + c + (c % 2));
const BERLIN_ROW = 400;

/** Writes the workbook and a copy of the script into a new folder. `change` may alter one year's rows. */
function workbook(change = () => {}) {
  const dir = mkdtempSync(join(tmpdir(), "flatwing-bake-"));
  made.push(dir);
  const shared = [];
  const text = (xml, rich) => {
    // Rich text: Excel splits one cell into several runs.
    const half = Math.max(1, xml.indexOf(" "));
    shared.push(rich ? `<si><r><t>${xml.slice(0, half)}</t></r><r><rPr><b/></rPr><t xml:space="preserve">${xml.slice(half)}</t></r></si>` : `<si><t>${xml}</t></si>`);
    return { shared: shared.length - 1 };
  };
  const row = (n, cells) => `<row r="${n}" spans="1:20">${Object.entries(cells).map(([column, v]) =>
    typeof v === "object" ? `<c r="${column}${n}" s="1" t="s"><v>${v.shared}</v></c>` : `<c r="${column}${n}" s="2"><v>${v}</v></c>`).join("")}<c r="T${n}" s="3"/></row>`;
  const figures = (y, n) => Object.fromEntries(COLUMNS.map((c, i) => [c, cell(y, n, i)]));

  mkdirSync(join(dir, "xl/_rels"), { recursive: true });
  mkdirSync(join(dir, "xl/worksheets"));
  const sheets = ["<sheet name=\"Inhalt\" sheetId=\"1\" r:id=\"rId1\"/>"];
  const rels = ["<Relationship Id=\"rId1\" Type=\"worksheet\" Target=\"worksheets/sheet1.xml\"/>"];
  writeFileSync(join(dir, "xl/worksheets/sheet1.xml"), "<worksheet><sheetData/></worksheet>");

  YEARS.forEach((name, k) => {
    const y = Number(name);
    const sheet = {
      headings: HEADINGS.map(([xml]) => xml),
      areas: AREAS.map((a, i) => ({ A: a.code, B: a.written, row: i })),
    };
    change(y, sheet);
    const head = { A: text("LOR-Schlüssel (Bezirksregion)", true), B: text("Bezeichnung") };
    sheet.headings.forEach((h, i) => (head[COLUMNS[i]] = text(h, i % 2 === 0)));
    const lines = [{ A: text(`Sample table ${y}`) }, head];
    // Sums and "not assignable" rows are not police areas.
    for (const code of ["010000", "019900", "019999"]) lines.push({ A: code, B: text("Sample sum"), ...figures(y, 300) });
    for (const a of sheet.areas) lines.push({ A: a.A, B: text(a.B), ...figures(y, a.row), ...a.cells });
    // In 2023 the Berlin row has no area code.
    lines.push({ ...(y === 2023 ? {} : { A: "999999" }), B: text("Berlin (PKS gesamt), sample"), ...figures(y, BERLIN_ROW) });
    // The sheet files are numbered backwards, so only the relationship id leads to the right one.
    const file = `worksheets/sheet${11 - k}.xml`;
    writeFileSync(join(dir, "xl", file), `<worksheet><sheetData><row r="1" spans="1:20"/>${lines.map((cells, i) => row(i + 2, cells)).join("")}</sheetData></worksheet>`);
    sheets.push(`<sheet name="HZ_${y}" sheetId="${k + 2}" r:id="rId${20 + k}"/>`);
    rels.unshift(`<Relationship Id="rId${20 + k}" Type="worksheet" Target="${file}"/>`);
  });

  writeFileSync(join(dir, "xl/workbook.xml"), `<workbook><sheets>${sheets.join("")}</sheets></workbook>`);
  writeFileSync(join(dir, "xl/_rels/workbook.xml.rels"), `<Relationships>${rels.join("")}</Relationships>`);
  writeFileSync(join(dir, "xl/sharedStrings.xml"), `<sst>${shared.join("")}</sst>`);
  execFileSync("zip", ["-q", "-r", "table.xlsx", "xl"], { cwd: dir });
  mkdirSync(join(dir, "scripts"));
  copyFileSync(SCRIPT, join(dir, "scripts/bake_crime.mjs"));
  return dir;
}

const bake = (dir) => spawnSync(process.execPath, ["scripts/bake_crime.mjs", "table.xlsx"], { cwd: dir, encoding: "utf8" });
const json = (dir) => join(dir, "data/baked/crime.json");

// BH-003
test("the bake writes the headings, every police area and Berlin for the ten years", () => {
  const dir = workbook();
  const today = () => new Date().toISOString().slice(0, 10);
  const before = today();
  const run = bake(dir);
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stdout.trim(), "143 police areas, 17 groups, 10 years");
  const out = JSON.parse(readFileSync(json(dir), "utf8"));

  assert.match(out.source, /Police Berlin.*per 100,000 residents/);
  assert.equal(out.url, "https://www.berlin.de/polizei/_assets/dienststellen/lka/fallzahlen_hz-2016-2025.xlsx");
  assert.ok([before, today()].includes(out.baked), out.baked);
  assert.deepEqual(out.groups, HEADINGS.map(([, name]) => name));
  assert.deepEqual(out.berlin, Object.fromEntries(YEARS.map((y) => [y, rounded(Number(y), BERLIN_ROW)])));
  assert.deepEqual(Object.keys(out.areas).sort(), AREAS.map((a) => a.code));
  for (const [i, a] of AREAS.entries()) {
    assert.deepEqual(out.areas[a.code], { name: a.name, years: Object.fromEntries(YEARS.map((y) => [y, rounded(Number(y), i)])) }, a.code);
  }
});

/** The bake stops with this message and writes nothing. */
function refuses(change, message) {
  const dir = workbook(change);
  const run = bake(dir);
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, message);
  assert.ok(!existsSync(json(dir)), "nothing is written");
}

test("a figure that is missing or no number stops the bake, it is never made up", () => {
  refuses((y, sheet) => y === 2019 && (sheet.areas[4].cells = { E: "" }), /HZ_2019, Sample area 4: "" is not a number/);
  refuses((y, sheet) => y === 2021 && (sheet.areas[7].cells = { S: "-" }), /HZ_2021, Sample area 7: "-" is not a number/);
});

test("a year without all 143 police areas stops the bake", () => {
  refuses((y, sheet) => y === 2017 && sheet.areas.pop(), /HZ_2017 has 142 police areas, not 143/);
});

test("headings that differ between the years stop the bake", () => {
  refuses((y, sheet) => y === 2016 && sheet.headings.reverse(), /the headings differ between the years/);
});
