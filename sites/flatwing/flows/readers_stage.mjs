// What readers_host.test.mjs and readers_host_cases_test.mjs share: the site staged by the real scripts/deploy/site.sh
// --stage-only in a temporary copy of the repository, and the _headers file read as Cloudflare applies it.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { after } from "node:test";
import { fileURLToPath } from "node:url";

export const SITE = fileURLToPath(new URL("..", import.meta.url));
export const REPO = join(SITE, "../..");
export const MODULES = join(REPO, "packages/plan-reader/node_modules");
export const KIT = [process.env.FLATWING_KIT, process.env.AGENTIC_WEB_KIT, join(REPO, "../agentic-web")].find((p) => p && existsSync(p));
export const LIMIT = { timeout: 180_000 };
export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

const temporary = [];
after(() => temporary.forEach((folder) => rmSync(folder, { recursive: true, force: true })));
export function folder() {
  temporary.push(mkdtempSync(join(tmpdir(), "flatwing-readers-")));
  return temporary.at(-1);
}
export const files = (root) => readdirSync(root, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => relative(root, join(e.parentPath, e.name)).split(sep).join("/")).sort();
export function put(root, path, text = "") {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}

const made = new Map();
/**
 * The folder a deploy of Flatwing would upload, and the copy of the repository it was made in. licence: the copy has
 * licences/readers/libtiff.txt (a stand-in while the repository lacks it), so the OCR engine is published.
 */
export function staged(licence = true) {
  if (made.has(licence)) return made.get(licence);
  const root = folder(), site = join(root, "sites/flatwing"), temp = join(root, "tmp");
  const skip = (from) => !/[\\/](node_modules|flows|tests|runtime|plan-reader|vendor)$/.test(from);
  cpSync(SITE, site, { recursive: true, filter: (from) => from === SITE || skip(from) || /scripts$/.test(from) });
  cpSync(join(REPO, "packages/plan-reader"), join(root, "packages/plan-reader"), { recursive: true, filter: (from) => !/[\\/](node_modules|tests)$/.test(from) });
  cpSync(join(REPO, "scripts/deploy/site.sh"), join(root, "scripts/deploy/site.sh"));
  const libtiff = join(site, "licences/readers/libtiff.txt");
  if (!licence) rmSync(libtiff, { force: true });
  else if (!existsSync(libtiff)) put(site, "licences/readers/libtiff.txt", "a stand-in of a test, not the licence\n");
  symlinkSync(join(SITE, "node_modules"), join(site, "node_modules"));
  symlinkSync(MODULES, join(root, "packages/plan-reader/node_modules"));
  // without the kit only its runtime is stood in for: what is staged of the readers is the same
  if (!KIT) writeFileSync(join(site, "copy-runtime.mjs"), 'import { mkdirSync, writeFileSync } from "node:fs";\nmkdirSync("runtime", { recursive: true });\nwriteFileSync("runtime/action-transport.js", "export {};\\n");\n');
  mkdirSync(temp);
  const run = spawnSync("sh", [join(root, "scripts/deploy/site.sh"), "flatwing", "--stage-only"], { encoding: "utf8", timeout: 120_000, env: { ...process.env, TMPDIR: temp, KIT: KIT ?? root } });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  made.set(licence, { root, site, out: run.stdout.trim().split("\n").at(-1) });
  return made.get(licence);
}

/** The blocks of a _headers file: [path, { header: value }]. */
export const blocks = (text) => text.split(/^(?=\/)/m).filter((b) => b.startsWith("/")).map((b) => {
  const [path, ...lines] = b.split("\n");
  return [path.trim(), Object.fromEntries(lines.filter((l) => /^\s+[^\s#]/.test(l)).map((l) => [l.slice(0, l.indexOf(":")).trim(), l.slice(l.indexOf(":") + 1).trim()]))];
});
/** The blocks Cloudflare applies to a path: the exact one and every one whose * covers it. */
export const applying = (text, path) => blocks(text).filter(([rule]) => rule === path || (rule.endsWith("*") && path.startsWith(rule.slice(0, -1))));
export const directives = (csp) => Object.fromEntries(csp.split(";").map((p) => p.trim().split(/\s+/)).map(([name, ...sources]) => [name, sources]));
export const policies = (text) => blocks(text).filter(([, h]) => h["Content-Security-Policy"]).map(([path, h]) => [path, directives(h["Content-Security-Policy"])]);
export const HEADERS = () => readFileSync(join(SITE, "_headers"), "utf8");
