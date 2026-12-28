// The floor plan order, lane A3-ocr: the words of a sheet, read on the device by sheet/ocr.js.
//
// What sheet/ocr.js has to export:
//   loadOcr({ paths?, engine? } = {}) -> Promise<{ ok, ocr(image, rect), close() }>
//     ocr is the function of sheet/shapes.js: words [{ text, box, confidence }], boxes in pixels of image.
//     It never rejects for a reading that cannot be made: ok is false, or the words are [].
//     paths: { lib, worker, core, lang }. lib is the address of tesseract.js's browser module (a default export with
//       createWorker); a page passes all four, from its own host. Without paths, Node reads from node_modules.
//     engine: stands in for tesseract.js in these tests: async () => ({ read(image), close() }), where image is
//       { data, width, height } (RGBA) and read resolves to words in the pixels of that image. Whatever the module does
//       to a picture (cut out, enlarge, mask, turn) it does before read.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { SHEETS } from "./sheets/list.mjs";
import { draw } from "./sheets/draw.mjs";
import { createCanvas } from "@napi-rs/canvas";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const OCR_URL = new URL("../sheet/ocr.js", import.meta.url);
const loadOcr = async (options) => {
  assert.ok(existsSync(OCR_URL), "sheet/ocr.js is missing");
  return (await import(OCR_URL)).loadOcr(options);
};
const SLOW = { timeout: 600000 };
const require = createRequire(import.meta.url);

// ---------------------------------------------------------------- no other host is asked

// Every fetch that leaves this machine is written down and refused, here and inside every worker thread.
const seen = mkdtempSync(join(tmpdir(), "ocr-net-"));
const LOG = join(seen, "asked.txt");
const GUARD = "data:text/javascript," + encodeURIComponent(`
import { appendFileSync } from "node:fs";
appendFileSync(${JSON.stringify(LOG)}, "guarded\\n");
const real = globalThis.fetch;
globalThis.fetch = async (url, ...rest) => {
  const to = String(url?.url ?? url);
  if (/^(data|blob|file):/.test(to)) return real(url, ...rest);
  appendFileSync(${JSON.stringify(LOG)}, to + "\\n");
  throw new Error("no network in this test: " + to);
};`);
await import(GUARD);
const threads = require("node:worker_threads"), Thread = threads.Worker;
threads.Worker = class extends Thread { constructor(file, options = {}) { super(file, { ...options, execArgv: ["--import", GUARD] }); } };
const askedElsewhere = () => readFileSync(LOG, "utf8").split("\n").filter((l) => l && l !== "guarded");
after(() => rmSync(seen, { recursive: true, force: true }));

// ---------------------------------------------------------------- loaded only when called

test("importing the module loads no OCR: it is loaded when loadOcr is called, not before a file is chosen", async () => {
  assert.ok(existsSync(OCR_URL), "sheet/ocr.js is missing");
  await import(OCR_URL);
  assert.deepEqual(Object.keys(require.cache).filter((k) => /tesseract/.test(k)), []);
  const source = readFileSync(OCR_URL, "utf8");
  // a page cannot resolve a package name, and copy-plan-reader.mjs follows static imports
  assert.doesNotMatch(source, /^\s*(import|export)\s[^;]*?from\s*["'][^."']/m);
  assert.doesNotMatch(source, /^\s*import\s*["'][^."']/m);
  assert.doesNotMatch(source, /jsdelivr|unpkg|cdnjs|tessdata\.projectnaptha/);
});

// ---------------------------------------------------------------- the real reading, on the drawn sheets

let shared = null;
const real = () => (shared ??= loadOcr());
after(async () => { if (shared) await (await shared.catch(() => null))?.close(); });

const sheets = new Map();
const readings = new Map();
const sheet = async (id) => {
  if (!sheets.has(id)) sheets.set(id, await draw(SHEETS.find((s) => s.id === id)));
  return sheets.get(id);
};
async function reading(id) {
  const reader = await real();
  assert.equal(reader.ok, true, "OCR did not load from node_modules");
  if (!readings.has(id)) readings.set(id, reader.ocr((await sheet(id)).image));
  return { ...(await sheet(id)), read: await readings.get(id) };
}

const squash = (s) => s.toLowerCase().replace(/\s/g, "");
const centre = ([x0, y0, x1, y1]) => [(x0 + x1) / 2, (y0 + y1) / 2];
const within = (box, [x0, y0, x1, y1], by = 6) => { const [x, y] = centre(box); return x >= x0 - by && x <= x1 + by && y >= y0 - by && y <= y1 + by; };
const union = (boxes) => [Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1])), Math.max(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3]))];
const textAt = (read, box) => squash(read.filter((w) => within(w.box, box)).sort((a, b) => a.box[0] - b.box[0]).map((w) => w.text).join(""));
const inside = (box, frame) => within(box, frame, 0);

/** Each of these printed words is read where it is printed (in the table, with "in"). */
function assertRead({ words, read, truth }, expected, inFrame) {
  for (const text of expected) {
    const printed = words.filter((w) => w.text === text && (!inFrame || inside(w.box, truth.frames[inFrame])));
    assert.ok(printed.length, `the sheet prints no ${text}`);
    for (const p of printed) assert.equal(textAt(read, p.box), squash(text), `${text} at ${p.box}`);
  }
}
/** The floor, "4. OG", as one cell: right, and said once. */
function assertFloor({ words, read }, number) {
  const i = words.findIndex((w, n) => w.text === "OG" && words[n - 1].text === `${number}.`);
  assert.ok(i > 0, "the sheet prints no floor");
  assert.equal(textAt(read, union([words[i - 1].box, words[i].box])), `${number}.og`);
}
function assertContract({ image, read }) {
  assert.ok(Array.isArray(read) && read.length, "no words");
  for (const w of read) {
    assert.match(w.text, /^\S+(\s\S+)?$/, "a word, not a line");
    assert.ok(Number.isFinite(w.confidence) && w.confidence >= 0 && w.confidence <= 100, `confidence ${w.confidence}`);
    const [x0, y0, x1, y1] = w.box;
    assert.ok(x0 >= 0 && y0 >= 0 && x1 > x0 && y1 > y0 && x1 <= image.width && y1 <= image.height, `box ${w.box} of ${w.text}`);
  }
}

test("a sheet with a table: the address is read, with boxes and a confidence", SLOW, async () => {
  const r = await reading("s1-everything");
  assertContract(r);
  for (const text of ["Nirgendwogasse", "12,", "10999", "Berlin"]) {
    const p = r.words.find((w) => w.text === text);
    const hit = r.read.find((w) => w.text === text && within(w.box, p.box));
    assert.ok(hit && hit.confidence >= 70, `${text} is not read surely in the heading`);
  }
});

// BH-006
test("\"4. OG\" in a table cell is right after the second reading, never \"4.06\"", SLOW, async () => {
  assertFloor(await reading("s1-everything"), 4);
});

test("size and room count in the table cells are read", SLOW, async () => {
  assertRead(await reading("s1-everything"), ["Wohnfläche", "54", "Zimmer", "2"], "table");
});

test("the room names inside the drawing are read", SLOW, async () => {
  const r = await reading("s1-everything");
  for (const name of ["Wohnen", "Schlafen", "Küche", "Flur", "Bad"]) assertRead(r, [name]);
});

test("the floor and size on another sheet with thin walls: \"3. OG\", 51", SLOW, async () => {
  const r = await reading("s5-thin-walls");
  assertFloor(r, 3);
  assertRead(r, ["51"], "table");
});

test("a German and English sheet is read with the German data", SLOW, async () => {
  const r = await reading("s2-two-languages");
  for (const name of ["Living", "Schlafen", "Kitchen", "Hall", "Bath"]) assertRead(r, [name]);
});

test("a coloured, furnished plan: the room names come from the near-black ink", SLOW, async () => {
  const r = await reading("s9-coloured");
  for (const name of ["Wohnen", "Schlafen", "Küche"]) assertRead(r, [name]);
});

test("as today on the coloured sheet: the heading is read once, not once more for every pass", SLOW, async () => {
  const r = await reading("s9-coloured");
  assertRead(r, ["Zeichenbrettgasse", "Wohnfläche", "58", "Zimmer"]);
});

test("upright numbers on a coloured plan are read by turning it, and keep their upright box", SLOW, async () => {
  const r = await reading("s10-coloured-bare");
  assertRead(r, ["4.70", "3.10"]);
  const up = r.words.find((w) => w.text === "6.20" && w.upright);
  const hit = r.read.find((w) => w.text.replace(",", ".") === "6.20" && within(w.box, up.box));
  assert.ok(hit, "6.20, written upright, is not read");
  assert.ok(hit.box[3] - hit.box[1] > hit.box[2] - hit.box[0], `the box ${hit.box} is not upright`);
});

test("a rect reads only that part, and its boxes are still in pixels of the whole picture", SLOW, async () => {
  const { image, words } = await sheet("s1-everything");
  const { ocr } = await real();
  const street = words.find((w) => w.text === "Nirgendwogasse"), rect = [0, street.box[1] - 15, 800, street.box[3] + 15];
  const read = await ocr(image, rect);
  assert.ok(read.some((w) => w.text === "Nirgendwogasse" && within(w.box, street.box)), "the street is not read in its place");
  for (const w of read) assert.ok(inside(w.box, rect), `${w.text} at ${w.box} is outside the rect`);
});

test("reading in Node asks no other host and leaves no language file behind", SLOW, async () => {
  await reading("s1-everything");
  assert.ok(readFileSync(LOG, "utf8").split("\n").filter((l) => l === "guarded").length >= 2, "the worker thread is not guarded");
  assert.deepEqual(askedElsewhere(), []);
  for (const folder of [process.cwd(), ROOT, join(ROOT, "tests"), join(ROOT, "sheet")])
    assert.deepEqual(readdirSync(folder).filter((f) => /traineddata/.test(f)), [], folder);
});

// ---------------------------------------------------------------- every file from our own host

const PATHS = { worker: "/js/vendor/ocr/worker.min.js", core: "/js/vendor/ocr/core", lang: "/js/vendor/ocr/lang" };
let libs = 0;
/** A stand-in for tesseract.esm.min.js: only a default export. What it is asked is kept in globalThis[name]. */
function fakeLib(body) {
  const name = `__ocrLib${++libs}`;
  globalThis[name] = { calls: [], closed: 0 };
  const code = `const log = globalThis.${name}; export default { createWorker: async (langs, oem, options) => { log.calls.push({ langs, oem, options }); ${body} } };`;
  return { lib: "data:text/javascript," + encodeURIComponent(code), log: globalThis[name] };
}
const WORKS = `return { setParameters: async () => {}, reinitialize: async () => {}, terminate: async () => { log.closed++; },
  recognize: async () => ({ data: { blocks: [{ paragraphs: [{ lines: [{ words: [{ text: "Flur", confidence: 93, bbox: { x0: 10, y0: 12, x1: 50, y1: 30 } }] }] }] }] } }) };`;
const blank = (width, height, rgb = [255, 255, 255]) => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) data.set([...rgb, 255], i);
  return { data, width, height };
};

test("a page's paths reach the worker: German data, no blob worker, no cache, nothing from a CDN", SLOW, async () => {
  const { lib, log } = fakeLib(WORKS);
  const reader = await loadOcr({ paths: { lib, ...PATHS } });
  assert.equal(reader.ok, true);
  assert.ok(log.calls.length >= 1, "the lib at paths.lib was not used");
  for (const { langs, options } of log.calls) {
    assert.deepEqual([langs].flat(), ["deu"]);
    assert.equal(options.workerPath, PATHS.worker);
    assert.equal(options.corePath, PATHS.core);
    assert.equal(options.langPath, PATHS.lang);
    assert.equal(options.workerBlobURL, false);
    assert.equal(options.cacheMethod, "none");
    assert.notEqual(options.gzip, false);
    assert.equal(typeof options.errorHandler, "function", "without it tesseract.js throws on the page");
  }
  const words = await reader.ocr(blank(100, 60));
  assert.deepEqual(words, [{ text: "Flur", box: [10, 12, 50, 30], confidence: 93 }]);
  await reader.close();
  assert.ok(log.closed >= 1, "close() leaves the worker running");
});

for (const missing of ["worker", "core", "lang"]) test(`a page that gives no ${missing} path gets no OCR, rather than a file from a CDN`, SLOW, async () => {
  const { lib, log } = fakeLib(WORKS), paths = { lib, ...PATHS };
  delete paths[missing];
  const reader = await loadOcr({ paths });
  assert.equal(reader.ok, false);
  assert.equal(log.calls.length, 0);
});

// ---------------------------------------------------------------- if OCR cannot load

async function assertQuietlyOff(reader) {
  assert.equal(reader.ok, false);
  assert.deepEqual(await reader.ocr(blank(40, 30)), []);
  assert.deepEqual(await reader.ocr(blank(40, 30), [0, 0, 10, 10]), []);
  await reader.close();
}
const CANNOT = {
  "the engine does not start": () => ({ engine: async () => { throw new Error("no WebAssembly"); } }),
  "the library file is not there": () => ({ paths: { lib: "file:///nowhere/tesseract.esm.min.js", ...PATHS } }),
  "the library is not what was expected": () => ({ paths: { lib: "data:text/javascript,export default {}", ...PATHS } }),
  "the worker cannot be made": () => ({ paths: { lib: fakeLib(`throw new Error("blocked by the policy");`).lib, ...PATHS } }),
  // tesseract.js reports a language file that does not load to errorHandler, and its promise never settles
  "the language data does not arrive": () => ({ paths: { lib: fakeLib(`options.errorHandler("Network error"); return new Promise(() => {});`).lib, ...PATHS } }),
};
for (const [why, options] of Object.entries(CANNOT)) test(`OCR cannot load, ${why}: the result says so, and nothing is thrown`, { timeout: 60000 }, async () => {
  await assertQuietlyOff(await loadOcr(options()));
});

test("with the real tesseract.js and no language data where it should be: the result says so, without a crash or a CDN", SLOW, async () => {
  assert.ok(existsSync(OCR_URL), "sheet/ocr.js is missing");
  // its own process: tesseract.js keeps a thread alive that nothing can reach after such a failure
  const code = `
    import { createRequire } from "node:module";
    const threads = createRequire(${JSON.stringify(import.meta.url)})("node:worker_threads"), Thread = threads.Worker;
    threads.Worker = class extends Thread { constructor(f, o = {}) { super(f, { ...o, execArgv: ["--import", ${JSON.stringify(GUARD)}] }); } };
    const { loadOcr } = await import(${JSON.stringify(OCR_URL.href)});
    const reader = await loadOcr({ paths: { lang: "/nowhere/at/all" } });
    const words = await reader.ocr({ data: new Uint8ClampedArray(40 * 30 * 4).fill(255), width: 40, height: 30 });
    process.stdout.write(JSON.stringify({ ok: reader.ok, words }), () => process.exit(0));`;
  const { stdout } = await promisify(execFile)(process.execPath, ["--import", GUARD, "--input-type=module", "-e", code], { cwd: seen, timeout: 120000 });
  assert.deepEqual(JSON.parse(stdout.slice(stdout.lastIndexOf('{"ok"'))), { ok: false, words: [] });
  assert.deepEqual(askedElsewhere(), []);
});

test("a reading that fails gives no words and throws nothing", async () => {
  const reader = await loadOcr({ engine: async () => ({ read: async () => { throw new Error("the worker died"); }, close: async () => {} }) });
  assert.equal(reader.ok, true);
  assert.deepEqual(await reader.ocr(blank(200, 100)), []);
  assert.deepEqual(await reader.ocr(blank(200, 100), [0, 0, 50, 50]), []);
});

// ---------------------------------------------------------------- what the module does to a picture, seen by a stand-in engine

const paint = (image, [x0, y0, x1, y1], rgb = [0, 0, 0]) => {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) image.data.set([...rgb, 255], (y * image.width + x) * 4);
};
/** The dark pieces of a picture, as boxes. */
function blobs({ data, width, height }) {
  const dark = (i) => 0.3 * data[i * 4] + 0.59 * data[i * 4 + 1] + 0.11 * data[i * 4 + 2] < 70;
  const done = new Uint8Array(width * height), out = [];
  for (let start = 0; start < width * height; start++) {
    if (done[start] || !dark(start)) continue;
    const box = [width, height, 0, 0], todo = [start];
    done[start] = 1;
    while (todo.length) {
      const i = todo.pop(), x = i % width, y = (i - x) / width;
      box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x + 1); box[3] = Math.max(box[3], y + 1);
      for (const n of [x > 0 && i - 1, x < width - 1 && i + 1, y > 0 && i - width, y < height - 1 && i + width])
        if (n !== false && !done[n] && dark(n)) { done[n] = 1; todo.push(n); }
    }
    out.push(box);
  }
  return out;
}
// Two "words" of the picture: A is 3 times as long as high, B 6 times.
const A = [60, 50, 90, 60], B = [500, 300, 548, 308];
const long = ([x0, y0, x1, y1]) => Math.max(x1 - x0, y1 - y0) / Math.min(x1 - x0, y1 - y0);
const isA = (b) => long(b) < 4.5, lying = ([x0, y0, x1, y1]) => x1 - x0 > y1 - y0;
/** An engine that reads lying words only. say(blob, seesBoth) gives the words for one of them. */
function standIn(say) {
  const calls = [];
  return {
    calls,
    engine: async () => ({
      close: async () => {},
      read: async (image) => {
        const found = blobs(image), call = { image, found };
        calls.push(call);
        return found.filter(lying).flatMap((b) => say(b, found.length > 1));
      },
    }),
  };
}
const near = (box, want, by = 4) => box.every((v, i) => Math.abs(v - want[i]) <= by);
const twoWords = () => { const image = blank(640, 400); paint(image, A); paint(image, B); return image; };

async function readWeak(first, second) {
  const s = standIn((box, both) => {
    if (!isA(box)) return [{ text: "Berlin", box, confidence: 96 }];
    if (both) return [{ text: first, box, confidence: 40 }];
    return second(box);
  });
  const reader = await loadOcr({ engine: s.engine }), image = twoWords();
  const read = await reader.ocr(image);
  return { ...s, read, image, atA: read.filter((w) => within(w.box, A)), atB: read.filter((w) => within(w.box, B)) };
}

for (const [first, better] of [["4.06", "4. OG"], ["5l", "51"], ["2,S", "2,5"]]) test(`a weak "${first}" is read again, cut out and enlarged, and "${better}" is what comes back`, async () => {
  const two = better.split(" ");
  const r = await readWeak(first, ([x0, y0, x1, y1]) => two.map((text, i) => ({
    text, confidence: 95, box: [x0 + ((x1 - x0) * i) / two.length, y0, x0 + ((x1 - x0) * (i + 1)) / two.length, y1],
  })));
  const again = r.calls.filter((c) => c.found.length === 1 && isA(c.found[0]));
  assert.ok(again.length >= 1, "the weak word was not read again on its own");
  const { image, found: [b] } = again[0], enlarged = (b[2] - b[0]) / (A[2] - A[0]);
  assert.ok(enlarged > 1.5, `enlarged only ${enlarged.toFixed(2)} times`);
  assert.ok(image.width / enlarged < 320 && image.height / enlarged < 200, "not cut out");
  assert.equal(textAt(r.atA, A), squash(better));
  assert.ok(r.atA.every((w) => w.confidence >= 90));
  assert.ok(near(union(r.atA.map((w) => w.box)), A), `box ${JSON.stringify(r.atA)} is not in pixels of the picture`);
  assert.deepEqual(r.atB.map((w) => w.text), ["Berlin"]);
});

const NO_BETTER = {
  "is surer of nothing": (box) => [{ text: "##", box, confidence: 8 }],
  "finds nothing": () => [],
  "fails": () => { throw new Error("out of memory"); },
};
for (const [how, second] of Object.entries(NO_BETTER)) test(`when the second reading ${how}, the first one stays, as weak as it was`, async () => {
  const r = await readWeak("4.06", second);
  assert.equal(r.atA.length, 1);
  assert.equal(r.atA[0].text, "4.06");
  assert.ok(r.atA[0].confidence <= 40, "a weak reading must not become a sure one");
  assert.deepEqual(r.atB.map((w) => w.text), ["Berlin"]);
});

test("as today: sure words are not read again, come back unchanged, once, and the picture is not touched", async () => {
  const s = standIn((box) => [{ text: isA(box) ? "4." : "Berlin", box, confidence: 96 }]);
  const reader = await loadOcr({ engine: s.engine }), image = twoWords(), before = Buffer.from(image.data.slice());
  const read = await reader.ocr(image);
  assert.deepEqual(read.map((w) => w.text).sort(), ["4.", "Berlin"]);
  for (const w of read) assert.ok(w.confidence === 96 && near(w.box, w.text === "4." ? A : B, 2), JSON.stringify(w));
  assert.ok(s.calls.every((c) => c.found.length === 2), "a sure word was cut out and read again");
  assert.ok(before.equals(Buffer.from(image.data)), "the caller's picture was changed");
});

test("a rect with the stand-in: only that part is read, in pixels of the whole picture", async () => {
  const s = standIn((box) => [{ text: isA(box) ? "4." : "Berlin", box, confidence: 96 }]);
  const reader = await loadOcr({ engine: s.engine });
  const read = await reader.ocr(twoWords(), [460, 270, 600, 340]);
  assert.deepEqual(read.map((w) => w.text), ["Berlin"]);
  assert.ok(near(read[0].box, B, 2), `box ${read[0].box}`);
});

test("a coloured plan is also read from a mask of near-black ink, enlarged, and once turned by 90 degrees", async () => {
  // wood floor, a coloured wall, grey furniture; "A" lies, "6.20" stands upright
  const image = blank(640, 400, [208, 166, 112]), up = [300, 200, 308, 248];
  paint(image, [0, 0, 640, 30], [150, 62, 48]);
  paint(image, [0, 30, 30, 400], [150, 62, 48]);
  paint(image, [400, 100, 560, 103], [120, 120, 120]);
  paint(image, A, [20, 20, 20]);
  paint(image, up, [20, 20, 20]);
  const s = standIn((box) => [{ text: isA(box) ? "Bad" : "6.20", box, confidence: 95 }]);
  const reader = await loadOcr({ engine: s.engine });
  const read = await reader.ocr(image);

  const isMask = ({ data }) => { for (let i = 0; i < data.length; i += 4) if (Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]) > 8) return false; return true; };
  const masks = s.calls.filter((c) => isMask(c.image) && c.found.length === 2);
  assert.ok(masks.length >= 2, "no mask of the ink alone, straight and turned");
  const a = (c) => c.found.find(isA);
  const straight = masks.find((c) => lying(a(c))), turned = masks.find((c) => !lying(a(c)));
  assert.ok(straight && turned, "the mask is not read both straight and turned by 90 degrees");
  assert.ok(Math.max(a(straight)[2] - a(straight)[0]) > 1.5 * (A[2] - A[0]), "the mask is not enlarged");

  assert.deepEqual(read.map((w) => w.text).sort(), ["6.20", "Bad"], "each word once");
  assert.ok(near(read.find((w) => w.text === "Bad").box, A), "Bad is out of place");
  assert.ok(near(read.find((w) => w.text === "6.20").box, up), "the upright number is out of place");
});

// ---------------------------------------------------------------- a white sheet with coloured print on it

/** A 900x600 white sheet; the colour of a 220x70 logo (or a band) covers more than 2 % of it. */
function colouredPrint({ ink, band }) {
  const ctx = createCanvas(900, 600).getContext("2d");
  const fill = (color, ...box) => { ctx.fillStyle = color; ctx.fillRect(...box); };
  fill("white", 0, 0, 900, 600);
  fill("#c81e1e", ...(band ? [0, 30, 900, 70] : [620, 30, 220, 70]));
  ctx.font = '26px "Sheet Sans"';
  const lines = ["Nirgendwogasse 12, 10999 Berlin", "Etage 4. OG", "Wohnfläche 54 m²", "Zimmer 2"];
  lines.forEach((line, i) => { ctx.fillStyle = band && !i ? "white" : ink; ctx.fillText(line, 60, i ? 180 + i * 60 : 75); });
  const { data } = ctx.getImageData(0, 0, 900, 600);
  return { data, width: 900, height: 600 };
}
const PRINT = {
  "navy text beside a red logo": { ink: "#14306e" },
  "grey text beside a red logo": { ink: "#777777" },
  "a white address on a red band": { ink: "#141414", band: true },
};
for (const [what, style] of Object.entries(PRINT)) test(`a white sheet with ${what} is read: ink that is not near-black is not erased`, SLOW, async () => {
  const reader = await real();
  const read = await reader.ocr(colouredPrint(style)), texts = read.map((w) => w.text);
  for (const text of ["Nirgendwogasse", "10999", "Berlin", "Wohnfläche", "54", "Zimmer"])
    assert.equal(texts.filter((t) => t === text).length, 1, `${text} is not read once: ${texts.join(" ")}`);
});

// ---------------------------------------------------------------- upright numbers on a coloured sheet

const colouredSheet = () => {
  const image = blank(640, 400, [208, 166, 112]);
  paint(image, [0, 0, 640, 30], [150, 62, 48]);
  return image;
};

test("upright numbers are not blocked by the junk the straight reading makes of them, and are not read again sideways", async () => {
  const values = { 4: "2.60", 5: "3.06", 6: "6.06", 7: "3.85" }, image = colouredSheet();
  Object.keys(values).forEach((n, i) => paint(image, [100 + i * 120, 100, 108 + i * 120, 100 + 8 * n], [20, 20, 20]));
  const reader = await loadOcr({ engine: async () => ({
    close: async () => {},
    read: async (picture) => blobs(picture).map((box) => (lying(box)
      ? { text: values[Math.round(long(box))], box, confidence: 90 }
      : { text: "©", box, confidence: 95 })),
  }) });
  assert.deepEqual((await reader.ocr(image)).map((w) => w.text).sort(), ["2.60", "3.06", "3.85", "6.06"]);
});

test("a lying word is not replaced by a less sure number that the turned reading sees in it", async () => {
  const image = colouredSheet();
  paint(image, A, [20, 20, 20]);
  const reader = await loadOcr({ engine: async () => ({
    close: async () => {},
    read: async (picture) => blobs(picture).map((box) => (lying(box)
      ? { text: "Bad", box, confidence: 96 }
      : { text: "88", box, confidence: 80 })),
  }) });
  assert.deepEqual((await reader.ocr(image)).map((w) => w.text), ["Bad"]);
});

test("small upright numbers on a drawn coloured plan are read", SLOW, async () => {
  const values = ["5.20", "3.06", "6.06", "3.85", "4.12", "2.60"];
  const ctx = createCanvas(900, 600).getContext("2d");
  const fill = (color, ...box) => { ctx.fillStyle = color; ctx.fillRect(...box); };
  fill("white", 0, 0, 900, 600);
  fill("rgb(208,166,112)", 40, 40, 820, 520);
  fill("rgb(150,62,48)", 40, 40, 820, 14);
  ctx.font = '15px "Sheet Sans"';
  ctx.fillStyle = "#141414";
  values.forEach((text, i) => { ctx.save(); ctx.translate(80 + i * 140, i % 2 ? 520 : 380); ctx.rotate(-Math.PI / 2); ctx.fillText(text, 0, 0); ctx.restore(); });
  const read = await (await real()).ocr({ data: ctx.getImageData(0, 0, 900, 600).data, width: 900, height: 600 });
  const texts = read.map((w) => w.text.replace(",", "."));
  for (const text of values) assert.ok(texts.includes(text), `${text} is lost: ${texts.join(" ")}`);
});

test("a worker script that never arrives: after 60 seconds the result says so", { timeout: 30000 }, async (t) => {
  // neither createWorker nor errorHandler ever answers
  const { lib, log } = fakeLib(`return new Promise(() => {});`);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let reader = null;
  loadOcr({ paths: { lib, ...PATHS } }).then((r) => (reader = r));
  const turns = async (until) => { for (let i = 0; i < 1000 && !until(); i++) await new Promise(setImmediate); };
  await turns(() => log.calls.length);
  assert.equal(log.calls.length, 1, "createWorker was not called");
  t.mock.timers.tick(60000);
  await turns(() => reader);
  assert.ok(reader, "loadOcr has not settled");
  await assertQuietlyOff(reader);
});

test("second readings are capped per sheet: the first 150 weak words, the others keep their first reading", async () => {
  const words = Array.from({ length: 200 }, (_, i) => ({ text: `w${i}`, confidence: 40, box: [(i % 20) * 30, Math.floor(i / 20) * 30, (i % 20) * 30 + 20, Math.floor(i / 20) * 30 + 10] }));
  let calls = 0;
  const reader = await loadOcr({ engine: async () => ({ close: async () => {}, read: async () => (calls++ ? [] : words) }) });
  for (const sheetNumber of [1, 2]) {
    calls = 0;
    const read = await reader.ocr(blank(640, 400));
    assert.equal(calls, 151, `sheet ${sheetNumber}: one reading of the sheet and 150 second readings`);
    assert.deepEqual(read.map((w) => w.text), words.map((w) => w.text));
  }
});

test("close() during a reading: ocr() settles with no words and nothing more is read; after close() it gives none", { timeout: 30000 }, async () => {
  let calls = 0, begun;
  const started = new Promise((resolve) => (begun = resolve));
  const reader = await loadOcr({ engine: async () => ({ close: async () => {}, read: () => { calls++; begun(); return new Promise(() => {}); } }) });
  const reading = reader.ocr(blank(200, 100));
  await started;
  await reader.close();
  assert.deepEqual(await reading, []);
  assert.deepEqual(await reader.ocr(blank(200, 100)), []);
  assert.equal(calls, 1);
  await reader.close();
});

// an unhandled rejection from tesseract.js fails the test by itself
for (const [when, wait] of [["at once", null], ["100 ms into the reading", 100]]) test(`with the real tesseract.js, close() ${when} leaves nothing unhandled and nothing waiting`, SLOW, async () => {
  const reader = await loadOcr();
  assert.equal(reader.ok, true);
  const image = (await sheet("s1-everything")).image, reading = reader.ocr(image);
  if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
  await reader.close();
  assert.deepEqual(await reading, []);
  assert.deepEqual(await reader.ocr(image), []);
  await new Promise((resolve) => setTimeout(resolve, 500));
});

const half = ([x0, y0, x1, y1]) => [x0, y0, x0 + (x1 - x0) * 0.45, y1];
test("a second reading of only a part of the weak word does not replace the whole of it", async () => {
  const r = await readWeak("57,81", (box) => [{ text: "57", box: half(box), confidence: 91 }]);
  assert.deepEqual(r.atA.map((w) => [w.text, w.confidence]), [["57,81", 40]]);
});

async function readSure(first, confidence, second) {
  const s = standIn((box, both) => {
    if (!isA(box)) return [{ text: "Berlin", box, confidence: 96 }];
    return [both ? { text: first, box, confidence } : { text: second[0], box, confidence: second[1] }];
  });
  const read = await (await loadOcr({ engine: s.engine })).ocr(twoWords());
  return read.filter((w) => within(w.box, A)).map((w) => w.text);
}

test("a surely read \"3.06\" is not replaced by a different number", async () => {
  assert.deepEqual(await readSure("3.06", 95, ["8.05", 61]), ["3.06"]);
});

test("a second reading replaces the first only with confidence 60 and no less than the first had", async () => {
  assert.deepEqual(await readSure("5l", 40, ["51", 55]), ["5l"]);
  assert.deepEqual(await readSure("5l", 68, ["51", 65]), ["5l"]);
  assert.deepEqual(await readSure("5l", 40, ["51", 65]), ["51"]);
});

test("a neighbour in the margin of the cut is not added by the second reading", async () => {
  const r = await readWeak("4.06", ([x0, y0, x1, y1]) => [
    { text: "4.OG", box: [x0, y0, x1, y1], confidence: 95 },
    { text: "next", box: [x1 + 4, y0, x1 + 24, y1], confidence: 95 },
  ]);
  assert.deepEqual(r.read.map((w) => w.text).sort(), ["4.OG", "Berlin"]);
});

for (const [what, text, confidence] of [["no number", "Ba", 99], ["a weak number", "88", 69]]) test(`from the turned reading, ${what} does not come in`, async () => {
  const image = colouredSheet(), up = [300, 200, 308, 248];
  paint(image, up, [20, 20, 20]);
  const reader = await loadOcr({ engine: async () => ({ close: async () => {}, read: async (picture) => blobs(picture).filter(lying).map((box) => ({ text, box, confidence })) }) });
  assert.deepEqual(await reader.ocr(image), []);
});
