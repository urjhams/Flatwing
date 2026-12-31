// The site is staged by the real scripts/deploy/site.sh --stage-only in a temporary copy of the repository: nothing
// is written into this one, nothing is deployed, nothing is downloaded. In Chrome: readers_host_cases_test.mjs.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, posix } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { ALL_READERS, READERS as PUBLISHED } from "./reader_files.mjs";
import { HEADERS, LIMIT, MODULES, REPO, SITE, applying, directives, files, folder, policies, put, staged } from "./readers_stage.mjs";

// ---------------------------------------------------------------- "Host every file ourselves"

// BH-006
test("the staged site holds the OCR library, its worker, the German data and pdf.js with its worker, byte for byte as installed", LIMIT, () => {
  const { out } = staged();
  for (const { from, to } of ALL_READERS) {
    assert.ok(existsSync(join(out, to)), `${to} is not in the staged site`);
    assert.ok(readFileSync(join(out, to)).equals(readFileSync(join(MODULES, from))), `${to} differs from ${from}`);
  }
});

// BH-006
test("of the engine only the three builds a browser can pick are served, and no other language and no script runner", LIMIT, () => {
  const served = files(join(staged().out, "js/vendor"));
  assert.deepEqual(served.filter((f) => /tesseract-core/.test(f) && !/licen/i.test(f)), ALL_READERS.filter((r) => /core/.test(r.to)).map((r) => r.to.slice("js/vendor/".length)).sort());
  assert.deepEqual(served.filter((f) => /traineddata/.test(f)), ["ocr/deu.traineddata.gz"]);
  assert.deepEqual(served.filter((f) => /quickjs-eval\.|\.map$|sandbox|(^|\/)node_modules\//.test(f)), []);
});

// BH-006
test("the code of the page that calls the two readers is served with the plan step", LIMIT, () => {
  const { out } = staged();
  for (const file of ["sheet/read_sheet.js", "sheet/ocr.js", "pdf/read_pdf.js"]) {
    assert.ok(existsSync(join(out, "plan-reader", file)), `plan-reader/${file} is not in the staged site`);
  }
});

test("the sheet reader loads from the staged site, so everything it imports is there", LIMIT, async () => {
  const { readSheet } = await import(pathToFileURL(join(staged().out, "plan-reader/sheet/read_sheet.js")).href);
  assert.equal(typeof readSheet, "function");
});

// BH-006
test("the licence files lie beside the files they cover", LIMIT, () => {
  const { out } = staged();
  const beside = (to, from) => {
    const want = readFileSync(join(MODULES, from)), at = join(out, "js/vendor", to);
    assert.ok(existsSync(at) && files(at).some((f) => /licen/i.test(f) && readFileSync(join(at, f)).equals(want)), `js/vendor/${to} lacks ${from}`);
  };
  beside("ocr", "tesseract.js/LICENSE.md");
  beside("ocr", "tesseract.js/dist/worker.min.js.LICENSE.txt");
  beside("ocr", "tesseract.js-core/LICENSE");
  beside("pdf", "pdfjs-dist/LICENSE");
  for (const name of ["JBIG2", "OPENJPEG", "PDFJS_JBIG2", "PDFJS_OPENJPEG", "QCMS", "PDFJS_QCMS"]) beside("pdf", "pdfjs-dist/wasm/LICENSE_" + name);
});

// BH-006
test("a NOTICE in the staged site names each package with its version and licence, and where the German data comes from", LIMIT, () => {
  const vendor = join(staged().out, "js/vendor");
  const notices = existsSync(vendor) ? files(vendor).filter((f) => /(^|\/)NOTICE/i.test(f)) : [];
  const said = notices.map((f) => readFileSync(join(vendor, f), "utf8")).join("\n");
  for (const [name, version] of [["tesseract.js", "7.0.0"], ["tesseract.js-core", "7.0.0"], ["@tesseract.js-data/deu", "1.0.0"], ["pdfjs-dist", "6.5.438"]]) {
    assert.ok(said.includes(name) && said.includes(version), `no NOTICE names ${name} ${version}`);
  }
  assert.match(said, /Apache/);
  assert.match(said, /MIT/);
  assert.match(said, /tessdata/);
  assert.ok(!said.includes(String.fromCharCode(8212)), "no em dash");
});

// SOURCES.md: | file | library | version | URL | date | sha256 |
const LICENCE_DIR = join(SITE, "licences/readers");
const sources = () => readFileSync(join(LICENCE_DIR, "SOURCES.md"), "utf8").split("\n").filter((l) => /^\| \S+\.txt \|/.test(l)).map((l) => {
  const [, file, library, , url, , sha] = l.split("|").map((cell) => cell.trim());
  return { file, library, url, sha };
});

// BH-006
test("every library of SOURCES.md has its licence file in the staged site, unchanged, and a line in the NOTICE that names it", LIMIT, () => {
  const vendor = join(staged().out, "js/vendor"), said = readFileSync(join(vendor, "NOTICE-readers.txt"), "utf8");
  const rows = sources();
  assert.deepEqual(rows.map((r) => r.file).sort(), files(LICENCE_DIR).filter((f) => f.endsWith(".txt")), "SOURCES.md and the folder differ");
  for (const name of ["tesseract", "leptonica", "libjpeg", "giflib", "libpng", "libwebp", "zlib", "openlibm", "emscripten", "musl"]) assert.ok(rows.some((r) => r.file === name + ".txt"), name);
  for (const { file, library, url, sha } of rows) {
    assert.match(url, /^https:\/\//);
    const at = join(vendor, "ocr/licences", file);
    assert.ok(existsSync(at), file + " is not in the staged site");
    assert.equal(createHash("sha256").update(readFileSync(at)).digest("hex"), sha, file);
    assert.ok(said.split("\n").some((line) => line.startsWith(library + ", ") && line.endsWith("ocr/licences/" + file)), `no NOTICE line for ${library}`);
  }
  assert.match(said, /This software is based in part on the work of the Independent JPEG Group\./);
  assert.match(said, /libtiff/);
  assert.ok(!said.includes(String.fromCharCode(8212)), "no em dash");
});

// BH-006
test("the copy script holds no licence text of its own", () => {
  assert.doesNotMatch(readFileSync(join(SITE, "copy-readers.mjs"), "utf8"), /Permission is hereby granted|Permission to use|Redistribution|WARRANT|Copyright \(/i);
});

// BH-006
test("libtiff's licence file holds the University of California notice", { todo: "libtiff.txt is missing: the network rule refuses gitlab.com" }, () => {
  assert.match(readFileSync(join(LICENCE_DIR, "libtiff.txt"), "utf8"), /University of California/);
});

// BH-006
test("the copy script takes the files from the installed packages alone: no network, and it fails when a package is not there", LIMIT, () => {
  const script = join(SITE, "copy-readers.mjs");
  assert.ok(existsSync(script), "sites/flatwing/copy-readers.mjs is missing");
  assert.doesNotMatch(readFileSync(script, "utf8"), /\bfetch\s*\(|node:(https?|net|child_process)|https?:\/\/[^\s"']*(jsdelivr|unpkg|cdnjs|projectnaptha|registry)/);
  const root = folder();
  cpSync(script, join(root, "sites/flatwing/copy-readers.mjs"), { recursive: true });
  mkdirSync(join(root, "packages/plan-reader"), { recursive: true });
  const run = spawnSync(process.execPath, [join(root, "sites/flatwing/copy-readers.mjs")], { encoding: "utf8", timeout: 20_000 });
  assert.notEqual(run.status, 0, "a copy without the packages must not pass");
});

// BH-006
test("a second copy removes what an earlier one left, and leaves three.js alone", LIMIT, () => {
  const { site } = staged();
  put(site, "js/vendor/ocr/stale.traineddata.gz");
  put(site, "js/vendor/pdf/wasm/stale.wasm");
  assert.ok(existsSync(join(site, "copy-readers.mjs")), "sites/flatwing/copy-readers.mjs is missing");
  const run = spawnSync(process.execPath, ["copy-readers.mjs"], { cwd: site, encoding: "utf8", timeout: 60_000 });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.ok(!existsSync(join(site, "js/vendor/ocr/stale.traineddata.gz")) && !existsSync(join(site, "js/vendor/pdf/wasm/stale.wasm")));
  assert.ok(existsSync(join(site, "js/vendor/three.module.js")), "as today: three.js stays");
});

test("as today: no file of the staged site is over the 25 MiB that Cloudflare Pages takes, and the repository tracks none of the copies", LIMIT, () => {
  const { out } = staged();
  for (const file of files(out)) assert.ok(statSync(join(out, file)).size < 25 * 1024 * 1024, file);
  const tracked = spawnSync("git", ["-C", REPO, "ls-files", "--", "sites/flatwing/js/vendor", "sites/flatwing/plan-reader", "*node_modules*"], { encoding: "utf8" });
  assert.equal(tracked.status, 0, tracked.stderr);
  assert.equal(tracked.stdout, "");
});

// BH-006
test("the size of every file the readers add is written down, raw and gzipped, with the engine builds and the 25 MiB limit", () => {
  const texts = ["docs/agent/MODEL_BUDGET.md", "packages/plan-reader/README.md", "README.md"].map((f) => readFileSync(join(REPO, f), "utf8"));
  const measured = ALL_READERS.filter((r) => !r.to.includes("/wasm/"));
  const said = texts.find((text) => measured.every((r) => text.includes(posix.basename(r.to))));
  assert.ok(said, "no one text names every file with its size");
  const plain = said.replace(/(?<=\d)[,. ](?=\d{3})/g, "");
  for (const { from } of measured) {
    const bytes = statSync(join(MODULES, from)).size;
    assert.ok(plain.includes(String(bytes)), `${from}: ${bytes} bytes is not written down`);
  }
  assert.match(said, /gzip/i);
  assert.match(said, /25 MiB/);
});

// BH-044
test("the deploy steps of the package and of the readme copy the readers where they copy the plan step", () => {
  const { scripts } = JSON.parse(readFileSync(join(SITE, "package.json"), "utf8"));
  assert.match(scripts["prepare-deploy"], /copy-plan-reader\.mjs && node copy-readers\.mjs &&.*check_deploy/);
  assert.match(readFileSync(join(REPO, "README.md"), "utf8"), /node sites\/flatwing\/copy-readers\.mjs/);
});

// ---------------------------------------------------------------- "Load it only after a file is chosen"

const HEAVY = /(^|\/)js\/vendor\/(ocr|pdf)\/|(^|\/)plan-reader\/(sheet|pdf)\//;

test("as today: nothing the start page imports or preloads is one of the readers' files", () => {
  const html = readFileSync(join(SITE, "index.html"), "utf8");
  assert.doesNotMatch(html, /vendor\/(ocr|pdf)|plan-reader\/(sheet|pdf)|tesseract|pdf\.(worker\.)?min/);
  const seen = new Set([...html.matchAll(/<script[^>]+src="\.?\/?([^"]+)"/g)].map((m) => m[1]));
  assert.ok(seen.size, "the page has a script");
  for (const file of seen) {
    assert.doesNotMatch(file, HEAVY);
    if (!existsSync(join(SITE, file))) continue; // a copied or generated file
    for (const [, path] of readFileSync(join(SITE, file), "utf8").matchAll(/^\s*(?:import|export)\s(?:[^;'"]*?\sfrom\s*)?["'](\.[^"']+)["']/gm)) seen.add(posix.join(posix.dirname(file), path));
  }
});

// BH-006
test("the OCR worker's own response has one policy that lets WebAssembly run and nothing wider", () => {
  const found = applying(HEADERS(), "/js/vendor/ocr/worker.min.js").filter(([, h]) => h["Content-Security-Policy"]);
  assert.equal(found.length, 1, "a worker takes the policy of its own response: exactly one must apply to it");
  const csp = directives(found[0][1]["Content-Security-Policy"]);
  assert.deepEqual([...csp["script-src"]].sort(), ["'self'", "'wasm-unsafe-eval'"]);
  assert.ok(["'none'", "'self'"].includes(csp["default-src"]?.join(" ")));
  assert.deepEqual(csp["connect-src"], ["'self'"], "the worker asks our own site only, so no CDN");
  if (csp["worker-src"]) assert.ok(["'self'", "'none'"].includes(csp["worker-src"].join(" ")));
});

// BH-031
test("as today: no policy anywhere allows 'unsafe-eval', and 'wasm-unsafe-eval' stands only where the readers are", () => {
  for (const [path, csp] of policies(HEADERS())) {
    const all = Object.values(csp).flat();
    assert.ok(!all.includes("'unsafe-eval'"), `${path} allows 'unsafe-eval'`);
    if (all.includes("'wasm-unsafe-eval'")) assert.match(path, /^\/js\/vendor\/(ocr|pdf)\//, `${path} does not need WebAssembly`);
  }
});

test("as today: the page's policy and the sandbox worker's are not loosened", () => {
  const hash = "'sha256-n26A3Y8/SJD7c8ZfEyl8kkEHPWh08J9GzdHivPcVvOE='";
  const all = Object.fromEntries(policies(HEADERS()));
  for (const path of ["/", "/index.html"]) {
    const csp = all[path];
    assert.deepEqual(csp["script-src"], ["'self'", hash], path);
    assert.deepEqual(csp["worker-src"], ["'self'"]);
    assert.deepEqual(csp["default-src"], ["'self'"]);
    assert.deepEqual(csp["object-src"], ["'none'"]);
    assert.deepEqual(csp["base-uri"], ["'self'"]);
    assert.deepEqual(csp["style-src"], ["'self'", "'unsafe-inline'"]);
    assert.deepEqual(csp["img-src"], ["'self'", "data:", "blob:"]);
    assert.ok(!csp["connect-src"].some((s) => /^(\*|blob:|data:|https:)$|jsdelivr|unpkg|projectnaptha/.test(s)));
  }
  assert.deepEqual(all["/runtime/sandbox-worker.js"], { "default-src": ["'none'"], "script-src": ["blob:"], "connect-src": ["'none'"], "worker-src": ["'none'"] });
});

// ---------------------------------------------------------------- the deploy check

/** A staged folder with every reader file in its place. */
function ready() {
  const root = folder();
  cpSync(staged().out, root, { recursive: true });
  for (const { to } of ALL_READERS) if (!existsSync(join(root, to))) put(root, to);
  return root;
}
// the check of the staged copy: it looks for libtiff.txt beside itself
const check = (root, licence = true) => spawnSync(process.execPath, [join(staged(licence).site, "scripts/check_deploy.mjs"), root], { encoding: "utf8", timeout: 20_000 });
function stops(root, about, licence) {
  const run = check(root, licence), said = (run.stdout + run.stderr).trim();
  assert.equal(run.status, 1, `the folder passed the check: ${said}`);
  assert.equal(said.split("\n").length, 1, `one sentence, not: ${said}`);
  assert.match(said, about);
}

test("as today: the staged site with every file passes the deploy check", LIMIT, () => {
  const run = check(ready());
  assert.equal(run.status, 0, run.stdout + run.stderr);
});

test("without libtiff.txt the staged site holds no OCR file, passes the check, and is stopped with one inside", LIMIT, () => {
  const { out } = staged(false);
  assert.deepEqual(files(join(out, "js/vendor")).filter((f) => /ocr|tesseract|traineddata/i.test(f)), []);
  for (const { to } of ALL_READERS) assert.equal(existsSync(join(out, to)), !to.startsWith("js/vendor/ocr/"), to);
  assert.doesNotMatch(readFileSync(join(out, "js/vendor/NOTICE-readers.txt"), "utf8"), /tesseract|libtiff/);
  const run = check(out, false);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  const root = folder();
  cpSync(out, root, { recursive: true });
  put(root, "js/vendor/ocr/worker.min.js");
  stops(root, /libtiff\.txt.*copy-readers\.mjs/, false);
});

test("the list of published files holds the OCR engine only with libtiff's licence text", async () => {
  const { OCR, READERS } = await import("../copy-readers.mjs");
  assert.equal(OCR, existsSync(join(LICENCE_DIR, "libtiff.txt")));
  assert.deepEqual([...READERS].sort(), PUBLISHED.map((r) => r.to).sort());
});

// BH-044
test("a staged site without one of the readers' files is stopped, and the sentence names the copy script", LIMIT, async (t) => {
  const root = ready();
  for (const { to } of ALL_READERS) {
    await t.test(to, () => {
      const was = readFileSync(join(root, to));
      rmSync(join(root, to));
      try {
        stops(root, /js\/vendor\/(ocr|pdf).*copy-readers\.mjs/);
      } finally {
        put(root, to, was);
      }
    });
  }
});

// BH-031
test("a staged site whose headers allow 'unsafe-eval', or give the OCR worker no 'wasm-unsafe-eval', is stopped", LIMIT, async (t) => {
  const root = ready(), headers = readFileSync(join(root, "_headers"), "utf8");
  const cases = {
    "'unsafe-eval' on the page": headers.replaceAll("script-src 'self' ", "script-src 'self' 'unsafe-eval' "),
    "'unsafe-eval' on the pdf files": headers + "\n/js/vendor/pdf/*\n  Content-Security-Policy: script-src 'self' 'unsafe-eval'\n",
    "no 'wasm-unsafe-eval' for the worker": headers.replaceAll(" 'wasm-unsafe-eval'", ""),
  };
  for (const [name, text] of Object.entries(cases)) {
    await t.test(name, () => {
      writeFileSync(join(root, "_headers"), text);
      stops(root, /_headers/);
    });
  }
});

// ---------------------------------------------------------------- the workers that open a visitor's PDF

// BH-031
test("each script of the PDF reading has one policy of its own, which lets no WebAssembly, eval or other site in", () => {
  for (const path of ["/plan-reader/pdf/read_pdf.js", "/js/vendor/pdf/pdf.worker.min.mjs"]) {
    const found = applying(HEADERS(), path).filter(([, h]) => h["Content-Security-Policy"]);
    assert.equal(found.length, 1, `${path}: a worker takes the policy of its own response, so exactly one must apply`);
    const csp = directives(found[0][1]["Content-Security-Policy"]);
    assert.deepEqual(csp["default-src"], ["'none'"], path);
    assert.deepEqual(csp["script-src"], ["'self'"], path);
    assert.deepEqual(csp["connect-src"], ["'self'"], path);
    if (csp["worker-src"]) assert.ok(["'self'", "'none'"].includes(csp["worker-src"].join(" ")), path);
  }
});
