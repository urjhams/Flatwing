// Fix round 1 of the product page: the deploy folder must hold the floor plan step and three.js.
// The folders are small ones built here; the repository itself is never written to.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { READERS } from "./reader_files.mjs";

const SITE = fileURLToPath(new URL("..", import.meta.url));
const PACKAGE = fileURLToPath(new URL("../../../packages/plan-reader", import.meta.url));
const CHECK = join(SITE, "scripts/check_deploy.mjs");
const REACHED = ["flatten.js", "pdf/read_pdf.js", "read_plan.js", "sheet/checks.js", "sheet/facts.js", "sheet/find_flat.js", "sheet/lines.js", "sheet/marks.js", "sheet/ocr.js", "sheet/read_sheet.js", "sheet/table.js", "sheet/thin_walls.js", "sheet/words.js", "slant.js", "square.js", "to_flat.js", "ui/corner_math.js", "ui/corners.js", "ui/plan_math.js", "ui/plan_step.css", "ui/plan_step.js"];
const VENDOR = ["js/vendor/three.module.js", "js/vendor/three.core.js"];

function temporary(t) {
  const root = mkdtempSync(join(tmpdir(), "flatwing-fix1-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

function put(root, path, text = "export {};\n") {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}

const files = (root) => readdirSync(root, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => relative(root, join(e.parentPath, e.name)).split(sep).join("/")).sort();

/** The script in a small tree shaped like the repository, run as the deploy runs it. */
function copied(t) {
  const root = temporary(t);
  cpSync(PACKAGE, join(root, "packages/plan-reader"), { recursive: true, filter: (from) => !from.endsWith("node_modules") });
  const site = join(root, "sites/flatwing");
  mkdirSync(site, { recursive: true });
  cpSync(join(SITE, "copy-plan-reader.mjs"), join(site, "copy-plan-reader.mjs"));
  put(site, "plan-reader/stale.js");
  const run = spawnSync(process.execPath, [join(site, "copy-plan-reader.mjs")], { encoding: "utf8", timeout: 20_000 });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  return site;
}

/** A folder that passes the deploy check. */
function ready(t) {
  const root = temporary(t);
  put(root, "runtime/action-transport.js");
  for (const file of ["data/directory.json", "agent-manifest.json", "_headers"]) put(root, file, readFileSync(join(SITE, file), "utf8"));
  for (const path of [...VENDOR, ...READERS.map((r) => r.to)]) put(root, path);
  put(root, "404.html", "");
  cpSync(join(copied(t), "plan-reader"), join(root, "plan-reader"), { recursive: true });
  return root;
}

const check = (root) => spawnSync(process.execPath, [CHECK, root], { encoding: "utf8", timeout: 20_000 });

function stops(root, about) {
  const run = check(root);
  const said = (run.stdout + run.stderr).trim();
  assert.equal(run.status, 1, said);
  assert.equal(said.split("\n").length, 1, `one sentence, not: ${said}`);
  assert.match(said, /^[A-Z].*\.$/);
  assert.match(said, about);
}

// BH-044
test("the copy holds exactly the files the page can reach, and they load from there", async (t) => {
  const site = copied(t);
  assert.deepEqual(files(join(site, "plan-reader")), REACHED);
  for (const file of REACHED) assert.equal(readFileSync(join(site, "plan-reader", file), "utf8"), readFileSync(join(PACKAGE, file), "utf8"), file);
  writeFileSync(join(site, "package.json"), '{"type":"module"}');
  const step = await import(pathToFileURL(join(site, "plan-reader/ui/plan_step.js")).href);
  assert.equal(typeof step.mountPlanStep, "function");
});

// BH-044
test("a folder with the copied plan step and three.js passes the deploy check", (t) => {
  const run = check(ready(t));
  assert.equal(run.status, 0, run.stdout + run.stderr);
});

// BH-006
test("a folder without the plan step, or without a file it imports, is stopped", async (t) => {
  for (const gone of ["plan-reader", "plan-reader/ui/plan_step.js", "plan-reader/ui/plan_step.css", "plan-reader/read_plan.js"]) {
    await t.test(gone, (t) => {
      const root = ready(t);
      rmSync(join(root, gone), { recursive: true });
      stops(root, /plan-reader\/.*copy-plan-reader\.mjs/);
    });
  }
});

// BH-044
test("a folder without one of the two three.js files is stopped", async (t) => {
  for (const gone of VENDOR) {
    await t.test(gone, (t) => {
      const root = ready(t);
      rmSync(join(root, gone));
      assert.ok(!existsSync(join(root, gone)));
      stops(root, new RegExp(`${gone.replaceAll(".", "\\.")}.*copy-three\\.mjs`));
    });
  }
});

// BH-044
test("prepare-deploy copies three.js, the plan step and the readers, then checks the site folder", () => {
  const { scripts } = JSON.parse(readFileSync(join(SITE, "package.json"), "utf8"));
  assert.equal(scripts["prepare-deploy"], "node copy-three.mjs && node copy-plan-reader.mjs && node copy-readers.mjs && node scripts/check_deploy.mjs .");
});
