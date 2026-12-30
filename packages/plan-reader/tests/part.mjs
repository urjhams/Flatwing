// One long file of cases, run as eight test files side by side: node --test runs files in parallel, never the cases of one file.
// The file that was started names its share, "sheet_find.3of8.test.mjs": every eighth case, counted in the order they are
// registered. Every eighth rather than eight blocks, as the slow cases stand together in loops.
import assert from "node:assert/strict";
import nodeTest from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { basename } from "node:path";

const [, k, of] = /\.(\d+)of(\d+)\.test\.mjs$/.exec(basename(process.argv[1])) ?? [];
if (!(+k >= 1 && +k <= +of)) throw new Error(`run a part, such as sheet_find.1of8.test.mjs, not ${process.argv[1]}`);

let n = 0;
const mine = () => n++ % of === k - 1;
export default function test(name, fn) { if (mine()) nodeTest(name, fn); }
test.todo = (name, fn) => { if (mine()) nodeTest.todo(name, fn); };

// in every part, so that it still runs when any one of the eight files is gone
nodeTest("all eight parts of sheet_find are there, so every case is run once", () => {
  const here = new URL(".", import.meta.url), found = readdirSync(here).filter((f) => /^sheet_find\..*test\.mjs$/.test(f)).sort();
  assert.deepEqual(found, [1, 2, 3, 4, 5, 6, 7, 8].map((i) => `sheet_find.${i}of8.test.mjs`));
  for (const f of found) assert.match(readFileSync(new URL(f, here), "utf8"), /^import "\.\/sheet_find_cases\.mjs";$/m, f);
});
