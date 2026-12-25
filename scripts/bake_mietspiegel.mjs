// node scripts/bake_mietspiegel.mjs <mietspiegel2026.pdf> <mietspiegeltabelle2026.pdf>: turns the official table of the
// Berliner Mietspiegel 2026 into sites/flatwing/data/baked/mietspiegel2026.json. It reads the brochure (printed pages 15
// to 19, which give each row its page) and compares every cell with the one-page table. It needs pdftotext (poppler).
// node scripts/bake_mietspiegel.mjs --print: the baked table as lines "row;wohnlage;years;part;area;low;mid;high;page".
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const TARGET = new URL("../sites/flatwing/data/baked/mietspiegel2026.json", import.meta.url);
const SOURCES = [
  "https://mietspiegel.berlin.de/wp-content/uploads/2026/05/mietspiegel2026.pdf",
  "https://mietspiegel.berlin.de/wp-content/uploads/2026/05/mietspiegeltabelle2026.pdf",
];
// The Senate's press release of 28 May 2026: the table "tritt mit dem heutigen Tag in Kraft". The brochure names no date.
const IN_FORCE_SOURCE = "https://www.berlin.de/sen/stadt/presse/pressemeldungen/pressemitteilung.1674998.php";
// The marks * and ** under the tables (printed pages 16, 18 and 19) with their explanation on printed page 7 to 8.
// built_from and part name the rows that carry the mark.
const FOOTNOTES = [
  { mark: "*", built_from: 1973, part: "Ost", page: 16, says: "The rows for 1973 to 1990 in the former east include flats begun before 3 October 1990 with GDR money and finished later (Wendewohnungen). West-Staaken counts as east. East and west follow the districts as they were on 31 December 2000." },
  { mark: "**", built_from: 1991, part: null, page: 16, says: "The rows for 1991 to 2001 are without flats begun before 3 October 1990 with GDR money (Wendewohnungen)." },
];
const DEDUCTION = { eur_m2: 0.33, page: 19, qualified: false, says: "Flats built until 1949 without central heating or without a bath, with the WC inside: 0.33 EUR per m² a month less. This rests on few rents and is not part of the qualified table." };
const CLASS = { einfache: "einfach", mittlere: "mittel", gute: "gut" };
// Number, years (only where a year class begins), size band, three amounts.
const EURO = "(\\d{1,2},\\d{2}) €";
const ROW = new RegExp(`(?<![\\d,])(\\d{1,3})\\s+(?:([Bb]is|\\d{4} bis) (\\d{4})(?: (West|Ost))?\\*{0,2}\\s+)?(?:(alle Wohnflächen)|ab\\s+(\\d+) m²|(?:(\\d+) m²\\s+)?bis unter\\s+(\\d+) m²)\\s+${EURO}\\s+${EURO}\\s+${EURO}`, "g");

const number = (text) => (text === undefined ? null : Number(text.replace(",", ".")));

/** The rows of a text in the order of their numbers, each with the years of its class. */
function rowsOf(text) {
  let years;
  return [...text.matchAll(ROW)].sort((a, b) => a[1] - b[1]).map(([, row, from, to, part, , open, low, high, ...euros]) => {
    if (to) years = { built_from: /^\d/.test(from) ? parseInt(from, 10) : null, built_to: +to, part: part ?? null };
    const [least, middle, most] = euros.map(number);
    return { row: +row, ...years, area_from: number(open ?? low), area_to: number(high), low: least, mid: middle, high: most };
  });
}

/** The rows of the brochure's text, one page after the other: with the location class and the printed page. */
export function readBrochure(text) {
  let wohnlage;
  const found = new Map();
  for (const page of text.split("\f")) {
    const printed = Number(/^\s*(\d{2})\s*$/m.exec(page)?.[1]);
    for (const line of page.split("\n")) {
      wohnlage = CLASS[/Mietspiegeltabelle 2026 . (\p{L}+) Wohnlage/u.exec(line)?.[1]] ?? wohnlage;
      for (const m of line.matchAll(ROW)) found.set(+m[1], { wohnlage, page: printed });
    }
  }
  return rowsOf(text).map(({ row, ...cells }) => ({ row, wohnlage: found.get(row).wohnlage, ...cells, page: found.get(row).page }));
}

/** The rows of the one-page table, whose three tables stand side by side: no location class and no page. */
export const readOnePage = (text) => rowsOf(text);

/** The file's content. A row that is missing, or that is not the same in both files, stops the bake. */
export function bake(brochure, onePage, read) {
  if (brochure.length !== 189 || onePage.length !== 189 || brochure.some((r, i) => r.row !== i + 1)) throw new Error(`The table has 189 rows, read were ${brochure.length} and ${onePage.length}`);
  brochure.forEach((r, i) => {
    const differs = ["row", "built_from", "built_to", "part", "area_from", "area_to", "low", "mid", "high"].filter((key) => r[key] !== onePage[i][key]);
    if (differs.length) throw new Error(`The two files differ in row ${r.row}: ${differs.join(", ")}`);
  });
  return {
    edition: "Berliner Mietspiegel 2026",
    data_date: "2025-09-01",
    in_force: "2026-05-28",
    in_force_source: IN_FORCE_SOURCE,
    read,
    sources: SOURCES,
    unit: "EUR per m² a month, net cold",
    note: "The values hold only for fully equipped flats: central heating, bath and WC inside the flat, provided by the landlord (brochure, page 14).",
    footnotes: FOOTNOTES,
    deduction: DEDUCTION,
    fields: "area_from is included, area_to is not. null is an open end. part is set where the years 1973 to 1990 have rows of their own for the west and the east. page is the printed page of the brochure, the first of the two sources.",
    rows: brochure,
  };
}

/** The table as plain lines, for a person or another reader who compares it with the PDF. */
export const lines = ({ rows }) => rows.map((r) => [
  r.row, r.wohnlage, r.built_from ? `${r.built_from}-${r.built_to}` : `until ${r.built_to}`, r.part ?? "",
  r.area_to === null ? (r.area_from === null ? "all" : `from ${r.area_from}`) : r.area_from === null ? `under ${r.area_to}` : `${r.area_from} to under ${r.area_to}`,
  r.low.toFixed(2), r.mid.toFixed(2), r.high.toFixed(2), r.page,
].join(";"));

const textOf = (pdf) => execFileSync("pdftotext", ["-layout", pdf, "-"], { encoding: "utf8", maxBuffer: 2 ** 26 });

/** Prints the baked file, or bakes it from the two PDFs and returns a line that says so. */
export function main(argv, { target = TARGET, read = textOf, today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" }) } = {}) {
  if (argv[0] === "--print") return ["row;wohnlage;years;part;area;low;mid;high;page", ...lines(JSON.parse(readFileSync(target, "utf8")))].join("\n");
  if (argv.length !== 2) throw new Error("Name the brochure and the one-page table, or --print");
  const out = bake(readBrochure(read(argv[0])), readOnePage(read(argv[1])), today);
  // One row on one line, so that a new bake reads well in a diff.
  const { rows, ...header } = out;
  const text = `${JSON.stringify(header, null, 1).slice(0, -2)},\n "rows": [\n${rows.map((r) => JSON.stringify(r)).join(",\n")}\n]}`;
  writeFileSync(target, `${text}\n`);
  // The same as a module, so that the page has the table without a request of its own.
  writeFileSync(String(target.pathname ?? target).replace(/\.json$/, ".js"), `// Written by scripts/bake_mietspiegel.mjs beside mietspiegel2026.json: the same table, for the page.\nexport const MIETSPIEGEL = ${text};\n`);
  return `${rows.length} rows, the same in both files`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) console.log(main(process.argv.slice(2)));
