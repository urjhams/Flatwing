// The floor plan order of 28 December, part "B0-host": the site serves the files that read a sheet and a PDF itself.
//   "Host every file ourselves, no CDN. Load it only after a file is chosen."
//   "add only 'wasm-unsafe-eval' to script-src, never 'unsafe-eval'. Check the licences and name them."
// The site is staged by the real scripts/deploy/site.sh --stage-only in a temporary copy of the repository: nothing
// is written into this one, nothing is deployed, nothing is downloaded. The last tests serve that folder with its own
// _headers to headless Chrome on this machine; they skip without Chrome, the challenge kit or a local port.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, extname, join, posix, relative, sep } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromePath, startChrome } from "../scripts/check_view.mjs";
import { READERS } from "./reader_files.mjs";

const SITE = fileURLToPath(new URL("..", import.meta.url));
const REPO = join(SITE, "../..");
const MODULES = join(REPO, "packages/plan-reader/node_modules");
const KIT = [process.env.FLATWING_KIT, process.env.AGENTIC_WEB_KIT, join(REPO, "../agentic-web")].find((p) => p && existsSync(p));
const LIMIT = { timeout: 180_000 };
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

const temporary = [];
after(() => temporary.forEach((folder) => rmSync(folder, { recursive: true, force: true })));
function folder() {
  temporary.push(mkdtempSync(join(tmpdir(), "flatwing-readers-")));
  return temporary.at(-1);
}
const files = (root) => readdirSync(root, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => relative(root, join(e.parentPath, e.name)).split(sep).join("/")).sort();
function put(root, path, text = "") {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}

let made;
/** The folder a deploy of Flatwing would upload, and the copy of the repository it was made in. */
function staged() {
  if (made) return made;
  const root = folder(), site = join(root, "sites/flatwing"), temp = join(root, "tmp");
  const skip = (from) => !/[\\/](node_modules|flows|tests|runtime|plan-reader|vendor)$/.test(from);
  cpSync(SITE, site, { recursive: true, filter: (from) => from === SITE || skip(from) || /scripts$/.test(from) });
  cpSync(join(REPO, "packages/plan-reader"), join(root, "packages/plan-reader"), { recursive: true, filter: (from) => !/[\\/](node_modules|tests)$/.test(from) });
  cpSync(join(REPO, "scripts/deploy/site.sh"), join(root, "scripts/deploy/site.sh"));
  symlinkSync(join(SITE, "node_modules"), join(site, "node_modules"));
  symlinkSync(MODULES, join(root, "packages/plan-reader/node_modules"));
  // without the kit only its runtime is stood in for: what is staged of the readers is the same
  if (!KIT) writeFileSync(join(site, "copy-runtime.mjs"), 'import { mkdirSync, writeFileSync } from "node:fs";\nmkdirSync("runtime", { recursive: true });\nwriteFileSync("runtime/action-transport.js", "export {};\\n");\n');
  mkdirSync(temp);
  const run = spawnSync("sh", [join(root, "scripts/deploy/site.sh"), "flatwing", "--stage-only"], { encoding: "utf8", timeout: 120_000, env: { ...process.env, TMPDIR: temp, KIT: KIT ?? root } });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  return (made = { root, site, out: run.stdout.trim().split("\n").at(-1) });
}

// ---------------------------------------------------------------- "Host every file ourselves"

// BH-006
test("the staged site holds the OCR library, its worker, the German data and pdf.js with its worker, byte for byte as installed", LIMIT, () => {
  const { out } = staged();
  for (const { from, to } of READERS) {
    assert.ok(existsSync(join(out, to)), `${to} is not in the staged site`);
    assert.ok(readFileSync(join(out, to)).equals(readFileSync(join(MODULES, from))), `${to} differs from ${from}`);
  }
});

// BH-006
test("of the engine only the three builds a browser can pick are served, and no other language and no script runner", LIMIT, () => {
  const served = files(join(staged().out, "js/vendor"));
  assert.deepEqual(served.filter((f) => /tesseract-core/.test(f) && !/licen/i.test(f)), READERS.filter((r) => /core/.test(r.to)).map((r) => r.to.slice("js/vendor/".length)).sort());
  assert.deepEqual(served.filter((f) => /traineddata/.test(f)), ["ocr/deu.traineddata.gz"]);
  assert.deepEqual(served.filter((f) => /quickjs-eval\.|\.map$|sandbox|(^|\/)node_modules\//.test(f)), []);
});

// BH-006
test("the code of the page that calls the two readers is served with the plan step", LIMIT, () => {
  const { out } = staged();
  for (const file of ["sheet/ocr.js", "pdf/read_pdf.js"]) {
    assert.ok(existsSync(join(out, "plan-reader", file)), `plan-reader/${file} is not in the staged site`);
  }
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
  const measured = READERS.filter((r) => !r.to.includes("/wasm/"));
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

// ---------------------------------------------------------------- "add only 'wasm-unsafe-eval'"

/** The blocks of a _headers file: [path, { header: value }]. */
const blocks = (text) => text.split(/^(?=\/)/m).filter((b) => b.startsWith("/")).map((b) => {
  const [path, ...lines] = b.split("\n");
  return [path.trim(), Object.fromEntries(lines.filter((l) => /^\s+[^\s#]/.test(l)).map((l) => [l.slice(0, l.indexOf(":")).trim(), l.slice(l.indexOf(":") + 1).trim()]))];
});
/** The blocks Cloudflare applies to a path: the exact one and every one whose * covers it. */
const applying = (text, path) => blocks(text).filter(([rule]) => rule === path || (rule.endsWith("*") && path.startsWith(rule.slice(0, -1))));
const directives = (csp) => Object.fromEntries(csp.split(";").map((p) => p.trim().split(/\s+/)).map(([name, ...sources]) => [name, sources]));
const policies = (text) => blocks(text).filter(([, h]) => h["Content-Security-Policy"]).map(([path, h]) => [path, directives(h["Content-Security-Policy"])]);
const HEADERS = () => readFileSync(join(SITE, "_headers"), "utf8");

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
  for (const { to } of READERS) if (!existsSync(join(root, to))) put(root, to);
  return root;
}
const check = (root) => spawnSync(process.execPath, [join(SITE, "scripts/check_deploy.mjs"), root], { encoding: "utf8", timeout: 20_000 });
function stops(root, about) {
  const run = check(root), said = (run.stdout + run.stderr).trim();
  assert.equal(run.status, 1, `the folder passed the check: ${said}`);
  assert.equal(said.split("\n").length, 1, `one sentence, not: ${said}`);
  assert.match(said, about);
}

test("as today: the staged site with every file passes the deploy check", LIMIT, () => {
  const run = check(ready());
  assert.equal(run.status, 0, run.stdout + run.stderr);
});

// BH-044
test("a staged site without one of the readers' files is stopped, and the sentence names the copy script", LIMIT, async (t) => {
  const root = ready();
  for (const { to } of READERS) {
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

// ---------------------------------------------------------------- in Chrome, with the real headers

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".wasm": "application/wasm" };

/** The staged folder in headless Chrome on a port of this machine, with the headers its _headers file gives each path. */
async function browser(t) {
  if (!chromePath() || !KIT) return t.skip("Chrome or the challenge kit is not on this machine");
  const { out } = staged(), headers = readFileSync(join(out, "_headers"), "utf8"), asked = [];
  const server = createServer((request, reply) => {
    const path = new URL(request.url, "http://x").pathname, file = join(out, path === "/" ? "index.html" : path);
    asked.push(path);
    if (!existsSync(file) || statSync(file).isDirectory()) return reply.writeHead(404).end("no");
    reply.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", ...Object.assign({}, ...applying(headers, path).map(([, h]) => h)) });
    reply.end(readFileSync(file));
  });
  const refused = await new Promise((done) => server.once("error", done).listen(0, "127.0.0.1", () => done(null)));
  if (refused) return t.skip("no local port here: " + refused.code);
  t.after(() => { server.closeAllConnections(); server.close(); });
  const chrome = await startChrome().catch((error) => error);
  if (chrome instanceof Error) return t.skip("Chrome cannot start here: " + chrome.message);
  t.after(() => chrome.stop());
  const { targetId } = await chrome.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await chrome.send("Target.attachToTarget", { targetId, flatten: true });
  const send = (method, params) => chrome.send(method, params, sessionId);
  const run = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result.value;
  const until = async (expression, ms) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) {
      const value = await run(expression).catch(() => null);
      if (value) return value;
    }
    throw new Error("the page did not get there: " + expression);
  };
  await send("Page.enable");
  await send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/` });
  await until("document.readyState === 'complete' && !!document.querySelector('#q')", 60_000);
  /** Runs an async function's text in the page and waits for what it gives, however long a slow machine takes. */
  const call = async (source) => {
    await run(`window.__done = undefined; (${source})().then((value) => { window.__done = { value }; }, (e) => { window.__done = { error: String(e) }; }); true`);
    const done = await until("window.__done", 120_000);
    assert.equal(done.error, undefined);
    return done.value;
  };
  return { asked, call };
}

test("as today: the start page asks for none of the readers' files", LIMIT, async (t) => {
  const page = await browser(t);
  if (!page) return;
  await sleep(4000);
  assert.ok(page.asked.includes("/"));
  assert.deepEqual(page.asked.filter((path) => HEAVY.test(path) || /tesseract|traineddata|pdf\.(worker\.)?min/.test(path)), []);
});

// invented: no such street
const SHEET = `async () => {
  const { loadOcr } = await import("/plan-reader/sheet/ocr.js");
  const canvas = Object.assign(document.createElement("canvas"), { width: 900, height: 420 }), g = canvas.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, 900, 420);
  g.fillStyle = "#000"; g.font = "48px Arial, sans-serif";
  ["Musterweg 12", "Wohnfläche 61,5 m²", "Zimmer 3"].forEach((line, i) => g.fillText(line, 60, 100 + i * 110));
  const at = "/js/vendor/ocr";
  const reader = await loadOcr({ paths: { lib: at + "/tesseract.esm.min.js", worker: at + "/worker.min.js", core: at, lang: at } });
  const words = await reader.ocr(g.getImageData(0, 0, 900, 420));
  await reader.close();
  return { ok: reader.ok, text: words.map((w) => w.text).join(" ") };
}`;

// BH-006
test("in Chrome, with the real headers, the OCR worker starts from our own site and reads a sheet", LIMIT, async (t) => {
  const page = await browser(t);
  if (!page) return;
  const read = await page.call(SHEET);
  assert.equal(read.ok, true, "OCR did not load");
  for (const word of [/Musterweg/, /Wohnfl/, /61,5/, /Zimmer/]) assert.match(read.text, word);
  for (const name of ["worker.min.js", "deu.traineddata.gz"]) assert.ok(page.asked.includes("/js/vendor/ocr/" + name), name);
  assert.ok(page.asked.some((path) => /\/js\/vendor\/ocr\/tesseract-core-.*lstm\.wasm\.js$/.test(path)), "the engine came from our site");
});

/** A one page PDF with one line of text, written by hand: no file of anybody. */
function pdfText(line) {
  const stream = `BT /F1 18 Tf 40 700 Td (${line}) Tj ET`;
  const objects = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", "<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>", `<</Length ${stream.length}>>stream\n${stream}\nendstream`, "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"];
  let text = "%PDF-1.4\n";
  const at = objects.map((object, i) => { const here = text.length; text += `${i + 1} 0 obj\n${object}\nendobj\n`; return here; });
  return text + `xref\n0 6\n0000000000 65535 f \n${at.map((n) => String(n).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${text.length}\n%%EOF\n`;
}

// BH-006
test("in Chrome, with the real headers, pdf.js and its worker come from our own site and read a PDF", LIMIT, async (t) => {
  const page = await browser(t);
  if (!page) return;
  const read = await page.call(`async () => {
    const { readPdf } = await import("/plan-reader/pdf/read_pdf.js");
    const at = "/js/vendor/pdf";
    return JSON.stringify(await readPdf(new TextEncoder().encode(${JSON.stringify(pdfText("Musterweg 12 Kaltmiete 900"))}), { lib: at + "/pdf.min.mjs", worker: at + "/pdf.worker.min.mjs", wasm: at + "/wasm/" }));
  }`);
  assert.equal(JSON.parse(read).no, null, read);
  assert.match(read, /Musterweg/);
  for (const name of ["pdf.min.mjs", "pdf.worker.min.mjs"]) assert.ok(page.asked.includes("/js/vendor/pdf/" + name), name);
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

/** A one page scan in the fax compression of scanners: a white 64 by 64 picture, one bit "1" for each line. */
function pdfScan() {
  const data = "FF".repeat(8) + ">", draw = "q 595 0 0 842 0 0 cm /I Do Q";
  const objects = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", "<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</XObject<</I 5 0 R>>>>>>", `<</Length ${draw.length}>>stream\n${draw}\nendstream`,
    `<</Type/XObject/Subtype/Image/Width 64/Height 64/ColorSpace/DeviceGray/BitsPerComponent 1/Filter[/ASCIIHexDecode/CCITTFaxDecode]/DecodeParms[null<</K -1/Columns 64/Rows 64>>]/Length ${data.length}>>stream\n${data}\nendstream`];
  let text = "%PDF-1.4\n";
  const at = objects.map((object, i) => { const here = text.length; text += `${i + 1} 0 obj\n${object}\nendobj\n`; return here; });
  return text + `xref\n0 6\n0000000000 65535 f \n${at.map((n) => String(n).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${text.length}\n%%EOF\n`;
}

// BH-006
test("in Chrome, with the real headers, a scanned PDF page is still decoded, without WebAssembly", LIMIT, async (t) => {
  const page = await browser(t);
  if (!page) return;
  const read = await page.call(`async () => {
    const { readPdf } = await import("/plan-reader/pdf/read_pdf.js");
    const at = "/js/vendor/pdf";
    const { no, pages } = await readPdf(new TextEncoder().encode(${JSON.stringify(pdfScan())}), { lib: at + "/pdf.min.mjs", worker: at + "/pdf.worker.min.mjs", wasm: at + "/wasm/", deadline: 60000 });
    return { no, page: pages[0]?.no, white: pages[0]?.image?.data.every((v) => v === 255) };
  }`);
  assert.deepEqual(read, { no: null, page: null, white: true });
  assert.ok(page.asked.includes("/js/vendor/pdf/wasm/jbig2_nowasm_fallback.js"), "decoded by the script our site serves");
});
