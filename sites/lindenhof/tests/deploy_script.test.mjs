// Holds scripts/deploy/site.sh: what a deploy of a site holds, and what it leaves out.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const script = root + "scripts/deploy/site.sh";
const kit = process.env.KIT || root + "../agentic-web";

test("the deploy script refuses a site it does not know, and says which it knows", () => {
  const run = spawnSync("sh", [script, "nope"], { encoding: "utf8" });
  assert.equal(run.status, 2);
  assert.match(run.stderr, /flatwing\|lindenhof\|spree-heat\|answers/);
});

test("a staged Lindenhof holds the page, its agent files and the kit's runtime, and no tests or tools", { skip: !existsSync(kit) && "the challenge kit is not beside the repository" }, () => {
  const out = execFileSync("sh", [script, "lindenhof", "--stage-only"], { encoding: "utf8", env: { ...process.env, KIT: kit } }).trim().split("\n").pop();
  const files = readdirSync(out);
  for (const name of ["index.html", "agent-manifest.json", "_headers", "bridge", "runtime", ".well-known"]) assert.ok(files.includes(name), name);
  for (const name of ["tests", "package.json", "copy-runtime.mjs", "node_modules"]) assert.ok(!files.includes(name), name);
});
