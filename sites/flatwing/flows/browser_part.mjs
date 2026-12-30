// The cases of one long browser file, run as several parts side by side (as packages/plan-reader/tests/part.mjs does).
// The cases stand in <subject>_cases.mjs; the file that was started, "<subject>.2of6.browser.mjs", names its share: every
// sixth case, in the order they are registered. together() keeps cases that share what one of them made in one part.
import assert from "node:assert/strict";
import nodeTest from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { basename } from "node:path";

const [, subject, k, of] = /^(\w+)\.(\d+)of(\d+)\.browser\.mjs$/.exec(basename(process.argv[1])) ?? [];
if (!(+k >= 1 && +k <= +of)) throw new Error(`run a part, such as capsule.1of6.browser.mjs, not ${process.argv[1]}`);

let n = 0, held;
const mine = () => n++ % of === k - 1;
export default function test(...args) { if (held ?? mine()) nodeTest(...args); }
export function together(work) { held = mine(); work(); held = undefined; }

// in every part, so that it still runs when any one of the files is gone
nodeTest(`all ${of} parts of ${subject} are there, so every case is run once`, () => {
  const here = new URL(".", import.meta.url), found = readdirSync(here).filter((f) => f.startsWith(subject + ".") && f.endsWith(".browser.mjs"));
  assert.deepEqual(found.sort(), Array.from({ length: +of }, (_, i) => `${subject}.${i + 1}of${of}.browser.mjs`).sort());
  for (const f of found) assert.equal(readFileSync(new URL(f, here), "utf8"), `import "./${subject}_cases.mjs";\n`, f);
});
