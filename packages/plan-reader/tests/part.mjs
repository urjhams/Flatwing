// One long file of cases, run as several test files side by side: node --test runs files in parallel, never the cases of one
// file. The file that was started names its set and share. In tests/ it is the quick set, in tests/full/ the full one (the
// grids, the hard finds, the todos): "test" registers a quick case, "full" and "test.todo" a full one. "x.2of6.test.mjs"
// takes every sixth case of its set, counted in the order they are registered. Every sixth rather than six blocks, as the
// slow cases stand together in loops.
import assert from "node:assert/strict";
import nodeTest from "node:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, dirname } from "node:path";

const path = process.argv[1];
const [, stem, k, of] = /([^/]+)\.(\d+)of(\d+)\.test\.mjs$/.exec(path) ?? [];
if (!(+k >= 1 && +k <= +of)) throw new Error(`run a part, such as sheet_find.1of2.test.mjs, not ${path}`);
for (let i = 1; i <= +of; i++) if (!existsSync(`${dirname(path)}/${stem}.${i}of${of}.test.mjs`)) throw new Error(`part ${i} of ${of} of ${stem} is missing`);
const inFull = basename(dirname(path)) === "full";

let n = 0;
const mine = () => n++ % of === k - 1;
export default function test(name, fn) { if (!inFull && mine()) nodeTest(name, fn); }
export function full(name, fn) { if (inFull && mine()) nodeTest(name, fn); }
test.todo = (name, fn) => { if (inFull && mine()) nodeTest.todo(name, fn); };

// in eight of the ten parts of sheet_find (eight runs, as before the sets), so that it still runs when any one file is gone
if (stem === "sheet_find" && (!inFull || +k <= 6)) nodeTest("all parts of sheet_find are there, so every case is run once", () => {
  for (const [dir, count, cases] of [["./", 2, "./"], ["full/", 8, "../"]]) {
    const here = new URL(dir, import.meta.url), found = readdirSync(here).filter((f) => /^sheet_find\..*test\.mjs$/.test(f)).sort();
    assert.deepEqual(found, Array.from({ length: count }, (_, i) => `sheet_find.${i + 1}of${count}.test.mjs`));
    for (const f of found) assert.ok(readFileSync(new URL(f, here), "utf8").split("\n").includes(`import "${cases}sheet_find_cases.mjs";`), f);
  }
});
