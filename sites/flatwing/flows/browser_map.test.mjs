// A browser file that no slow.files pattern of profile.testing.areas picks is never run, and a cases file without its parts
// runs nothing. A picked file runs its whole subject (scripts/browser.sh), so the pick is compared by subject.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { globSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "sites"], { cwd: root, encoding: "utf8" }).split("\n");
const specs = files.filter((f) => f.endsWith(".spec.mjs"));
const subject = (f) => f.replace(/\.[^/]*$/, "");

test("every browser file is run by some area, and every cases file has all its parts", () => {
  const { areas } = JSON.parse(readFileSync(root + ".product-studio/project.json", "utf8")).profile.testing;
  const run = new Set(areas.flatMap((a) => a.slow?.files ?? []).flatMap((p) => globSync(p, { cwd: root })).map(subject));
  assert.deepEqual(specs.filter((f) => !run.has(subject(f))), [], "in no slow.files pattern");

  for (const cases of files.filter((f) => f.startsWith("sites/flatwing/flows/") && f.endsWith("_cases_test.mjs"))) {
    const name = cases.slice(0, -"_cases_test.mjs".length);
    const parts = specs.filter((f) => subject(f) === name);
    const of = Number(parts[0]?.match(/of(\d+)\.spec\.mjs$/)?.[1]);
    assert.ok(of, `${cases} has no part`);
    assert.deepEqual(parts.sort(), Array.from({ length: of }, (_, i) => `${name}.${i + 1}of${of}.spec.mjs`).sort(), cases);
  }
});
