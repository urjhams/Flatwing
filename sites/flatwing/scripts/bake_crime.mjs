// Bakes the police crime table into data/baked/crime.json. The browser may not read the file from the police site.
// Run: node sites/flatwing/scripts/bake_crime.mjs <path to fallzahlen_hz-2016-2025.xlsx>
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const URL_OF_TABLE = "https://www.berlin.de/polizei/_assets/dienststellen/lka/fallzahlen_hz-2016-2025.xlsx";
const YEARS = Array.from({ length: 10 }, (_, i) => String(2016 + i));

const file = resolve(process.argv[2] ?? "");
// An xlsx is a zip of XML files.
const xml = (entry) => execFileSync("unzip", ["-p", file, entry], { encoding: "utf8", maxBuffer: 1 << 26 });
const ENTITY = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const plain = (s) => s.replace(/&(#x?)?(\w+);/g, (all, hash, x) => (hash ? String.fromCodePoint(parseInt(x, hash === "#x" ? 16 : 10)) : ENTITY[x] ?? all));
const attribute = (tag, name) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];

const shared = [...xml("xl/sharedStrings.xml").matchAll(/<si>(.*?)<\/si>/gs)].map(([, si]) => plain([...si.matchAll(/<t(?:\s[^>]*)?>(.*?)<\/t>/gs)].map((t) => t[1]).join("")));
const targets = new Map([...xml("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\s[^>]*>/g)].map(([tag]) => [attribute(tag, "Id"), attribute(tag, "Target")]));
const sheets = new Map([...xml("xl/workbook.xml").matchAll(/<sheet\s[^>]*>/g)].map(([tag]) => [attribute(tag, "name"), `xl/${targets.get(attribute(tag, "r:id"))}`]));

/** The rows of a sheet, each as { column letter: text }. */
const rows = (name) => [...xml(sheets.get(name)).matchAll(/<row\s[^>]*?(?<!\/)>(.*?)<\/row>/gs)].map(([, row]) =>
  Object.fromEntries([...row.matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>(.*?)<\/c>)/gs)].map(([, column, attributes, body = ""]) => {
    const value = /<v>(.*?)<\/v>/s.exec(body)?.[1];
    return [column, attributes.includes('t="s"') ? shared[value] : value];
  })));

const COLUMNS = [..."CDEFGHIJKLMNOPQRS"];
/** One year: the 17 headings, the police areas and the Berlin row. */
function year(y) {
  const all = rows(`HZ_${y}`);
  const head = all.find((r) => r.A?.startsWith("LOR-Schlüssel"));
  // A heading breaks a word over two lines with a hyphen.
  const groups = COLUMNS.map((c) => head[c].replace(/(\p{L})-\r?\n(?=\p{Ll})/gu, "$1").replace(/\s+/g, " ").trim());
  const numbers = (r) => COLUMNS.map((c) => {
    const n = Number(r[c]);
    if (!r[c] || !Number.isFinite(n)) throw new Error(`HZ_${y}, ${r.B}: "${r[c]}" is not a number`);
    return Math.round(n);
  });
  // Codes ending 0000 are district sums, 9900 is "not assignable". The Berlin row has no code in 2023, so find it by name.
  const areas = new Map(all.filter((r) => /^\d{6}$/.test(r.A) && !/(0000|9900|9999)$/.test(r.A)).map((r) => [r.A, { name: r.B.trim(), numbers: numbers(r) }]));
  const berlin = numbers(all.find((r) => r.B?.startsWith("Berlin (PKS gesamt)")));
  if (areas.size !== 143) throw new Error(`HZ_${y} has ${areas.size} police areas, not 143`);
  return { groups, areas, berlin };
}

const table = YEARS.map(year);
const latest = table.at(-1);
if (table.some((t) => t.groups.join() !== latest.groups.join())) throw new Error("the headings differ between the years");

const out = {
  source: "Police Berlin, Kriminalitätsatlas, cases per 100,000 residents",
  url: URL_OF_TABLE,
  baked: new Date().toISOString().slice(0, 10),
  groups: latest.groups,
  berlin: Object.fromEntries(YEARS.map((y, i) => [y, table[i].berlin])),
  areas: Object.fromEntries([...latest.areas].map(([code, { name }]) => [code, { name, years: Object.fromEntries(YEARS.map((y, i) => [y, table[i].areas.get(code).numbers])) }])),
};
mkdirSync(new URL("../data/baked/", import.meta.url), { recursive: true });
writeFileSync(new URL("../data/baked/crime.json", import.meta.url), JSON.stringify(out) + "\n");
console.log(`${latest.areas.size} police areas, ${latest.groups.length} groups, ${YEARS.length} years`);
