// Checkpoint 0, question 7. Throwaway. Reads every .txt in tests/fixtures/private (never committed) with read_input.js
// and prints address, rent, size and floor. With expected.json beside the pages it also says PASS or FAIL per field:
// { "page1.txt": { "street": "…", "number": 21, "plz": "10245", "rent": 890, "size": 58, "floor": 3 } }
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { readInput } from "../../sites/flatwing/js/read_input.js";
const dir = new URL("../../tests/fixtures/private/", import.meta.url);
if (!existsSync(dir)) { console.log("No pages yet: save five real listings as .txt in tests/fixtures/private/"); process.exit(1); }
const want = existsSync(new URL("expected.json", dir)) ? JSON.parse(readFileSync(new URL("expected.json", dir), "utf8")) : {};
let pages = 0, good = 0;
for (const name of readdirSync(dir).filter((f) => f.endsWith(".txt")).sort()) {
  const r = readInput(readFileSync(new URL(name, dir), "utf8")), a = r.place?.address || {}, f = r.flat || {};
  const got = { street: a.street ?? null, number: a.number ?? null, plz: r.place?.plz ?? null, rent: f.rent ?? null, size: f.size ?? null, floor: f.floor ?? null };
  const w = want[name], bad = w ? Object.keys(w).filter((k) => String(w[k]) !== String(got[k])) : null;
  pages++; if (bad && !bad.length) good++;
  console.log(name, JSON.stringify(got), bad ? (bad.length ? "FAIL " + bad.map((k) => k + ": want " + w[k]).join(", ") : "PASS") : "(no expected values: check by eye)");
}
console.log(pages + " pages, " + good + " fully right. Rule: 5 of 5.");
