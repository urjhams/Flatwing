// The floor plan order, part 3: the text layer of a listing PDF, read on the device. Every flat here is invented.
//
// What pdf/read_pdf.js has to export:
//   readPdf(bytes, { lib, worker } = {}) -> Promise<{ no, pages }>
//     bytes   a Uint8Array with the file. It is left as it was.
//     lib     the URL of the pdf.js library on our own host, worker that of its worker. A browser passes both.
//             Left out (Node), the installed legacy build is used.
//     no      null, or why nothing was read: "not a PDF", "password", "pages" (too many), "library" (it cannot load).
//             With a reason pages is [], and nothing throws.
//     pages   in the file's order: { width, height, text, words, image }
//             width, height: the page as it is shown, in PDF points. Boxes are in the same unit, top left origin.
//             text: whether the page has a text layer. words: [{ text, box: [x0, y0, x1, y1], confidence }].
//             image: for a page without text, { data, width, height } (RGBA) of the drawn page; else null or absent.
import nodeTest from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createDeflate, deflateSync } from "node:zlib";
import { Readable } from "node:stream";
import { PDFS, SHEETS } from "./sheets/list.mjs";
import { makePdf } from "./sheets/pdf.mjs";
import { draw } from "./sheets/draw.mjs";
// only for its check at load: without its sibling file a half of these cases would not run and nothing would fail
import "./part.mjs";
import { test as waitingTest } from "../../../scripts/waiting.mjs";

// Two files side by side: pdf_read.1of2 what a PDF gives, pdf_read.2of2 what a hostile one may take. In two blocks, not every
// other case: the memory cases measure the growth after the cases before them.
const mine = process.argv[1].endsWith(".1of2.test.mjs") ? 1 : 2;
let part = 1;
const test = (name, fn) => { if (part === mine) nodeTest(name, fn); };
const MODULE = new URL("../pdf/read_pdf.js", import.meta.url);
const LEGACY = new URL("../node_modules/pdfjs-dist/legacy/build/", import.meta.url);
const [listing, others, scan] = ["listing", "others", "scan"].map((kind) => PDFS.find((p) => p.kind === kind));

// Nothing may leave the device or be kept: every way out is shut and noted, for every test of this file.
const outside = [];
const realFetch = globalThis.fetch;
globalThis.fetch = (url, ...rest) => {
  if (/^(data|file|blob):/i.test(String(url?.url ?? url))) return realFetch(url, ...rest);
  outside.push("fetch " + String(url?.url ?? url));
  return Promise.reject(new Error("no network in this test"));
};
for (const name of ["XMLHttpRequest", "WebSocket", "EventSource"]) globalThis[name] = class { constructor() { outside.push(name); throw new Error(name); } };
for (const name of ["localStorage", "sessionStorage", "indexedDB", "caches"]) Object.defineProperty(globalThis, name, { configurable: true, get() { outside.push(name); return undefined; } });

async function module_() {
  assert.ok(existsSync(MODULE), "pdf/read_pdf.js is missing: the text layer of a PDF cannot be read");
  return import(MODULE);
}
const read = async (bytes, options) => (await module_()).readPdf(bytes, options);
async function pagesOf(bytes, count, options) {
  const got = await read(bytes, options);
  assert.equal(got.no, null, "nothing was read: " + got.no);
  assert.equal(got.pages.length, count);
  return got.pages;
}
const refused = async (bytes, why, options) => assert.deepEqual(await read(bytes, options), { no: why, pages: [] });

// ---------------------------------------------------------------- small PDFs that tests/sheets does not write

const bytesOf = (s) => Buffer.from(s, "latin1");
const md5 = (...parts) => createHash("md5").update(Buffer.concat(parts)).digest();
function rc4(key, data) {
  const s = Array.from({ length: 256 }, (_, i) => i), out = Buffer.alloc(data.length);
  for (let i = 0, j = 0; i < 256; i++) { j = (j + s[i] + key[i % key.length]) & 255; [s[i], s[j]] = [s[j], s[i]]; }
  for (let n = 0, i = 0, j = 0; n < data.length; n++) {
    i = (i + 1) & 255; j = (j + s[i]) & 255; [s[i], s[j]] = [s[j], s[i]];
    out[n] = data[n] ^ s[(s[i] + s[j]) & 255];
  }
  return out;
}

/** pages: [{ box, rotate, text: [[x, y, line, size?]], picture: { width, height, rgb } }]. lock: "open" (only printing is
 *  restricted, no password to open it) or "password". */
function rawPdf(pages, { lock } = {}) {
  const PAD = Buffer.from("28bf4e5e4e758a4164004e56fffa01082e2e00b6d0683e802f0ca9fe6453697a", "hex");
  const id = md5(bytesOf("a test file")), owner = md5(bytesOf("owner")), O = Buffer.concat([owner, owner]), P = Buffer.from([0xc0, 0xff, 0xff, 0xff]);
  const key = md5(PAD, O, P, id).subarray(0, 5);
  const U = lock === "password" ? Buffer.concat([md5(bytesOf("another")), md5(bytesOf("word"))]) : rc4(key, PAD);
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", "", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"];
  const add = (body) => objects.push(body);
  const stream = (data, more = "") => {
    const n = objects.length + 1, body = lock ? rc4(md5(key, Buffer.from([n & 255, n >> 8, 0, 0, 0])).subarray(0, 10), data) : data;
    return add("<< /Length " + body.length + more + " >>\nstream\n" + body.toString("latin1") + "\nendstream");
  };
  const kids = pages.map(({ box = [0, 0, 595, 842], rotate = 0, text = [], picture }) => {
    let resources = "/Font << /F1 3 0 R >>", content = text.map(([x, y, line, size = 11]) => "BT /F1 " + size + " Tf 1 0 0 1 " + x + " " + y + " Tm (" + line.replace(/€/g, "\x80").replace(/[\\()]/g, "\\$&") + ") Tj ET").join("\n");
    if (picture) {
      const n = stream(deflateSync(picture.rgb), " /Type /XObject /Subtype /Image /Width " + picture.width + " /Height " + picture.height + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode");
      resources += " /XObject << /Pic " + n + " 0 R >>";
      content += "\nq " + (box[2] - box[0]) + " 0 0 " + (box[3] - box[1]) + " " + box[0] + " " + box[1] + " cm /Pic Do Q";
    }
    const c = stream(bytesOf(content));
    return add("<< /Type /Page /Parent 2 0 R /MediaBox [" + box.join(" ") + "] /Rotate " + rotate + " /Resources << " + resources + " >> /Contents " + c + " 0 R >>");
  });
  objects[1] = "<< /Type /Pages /Kids [" + kids.map((n) => n + " 0 R").join(" ") + "] /Count " + kids.length + " >>";
  const enc = lock ? add("<< /Filter /Standard /V 1 /R 2 /O <" + O.toString("hex") + "> /U <" + U.toString("hex") + "> /P -64 >>") : 0;
  let out = "%PDF-1.4\n";
  const at = objects.map((body, i) => { const here = out.length; out += (i + 1) + " 0 obj\n" + body + "\nendobj\n"; return here; });
  const xref = out.length;
  out += "xref\n0 " + (at.length + 1) + "\n0000000000 65535 f \n" + at.map((n) => String(n).padStart(10, "0") + " 00000 n \n").join("");
  out += "trailer\n<< /Size " + (at.length + 1) + " /Root 1 0 R" + (lock ? " /Encrypt " + enc + " 0 R /ID [<" + id.toString("hex") + "> <" + id.toString("hex") + ">]" : "") + " >>\nstartxref\n" + xref + "\n%%EOF\n";
  return new Uint8Array(bytesOf(out));
}

// ---------------------------------------------------------------- what "a position" means

const mid = ([x0, y0, x1, y1]) => [(x0 + x1) / 2, (y0 + y1) / 2];
const shown = (words) => words.map((w) => w.text + " @ " + w.box.map(Math.round).join(",")).sort();

/** The one word with this text. */
function word(words, text) {
  const hit = words.filter((w) => w.text === text);
  assert.equal(hit.length, 1, '"' + text + '" is read ' + hit.length + " times");
  return hit[0];
}

/** The word stands where the file prints it: baseline at (x, y) in PDF points from the lower left of a page. */
function stands(words, { text, x, y, size = 11 }, pageHeight = 842) {
  const w = word(words, text), [x0, y0, x1, y1] = w.box, base = pageHeight - y;
  assert.ok(Math.abs(x0 - x) <= 1.5, text + ": starts at " + x0 + ", printed at " + x);
  assert.ok(y0 >= base - 1.2 * size && y0 <= base - 0.55 * size, text + ": its top is " + y0 + " for a baseline at " + base);
  assert.ok(y1 >= base - 1 && y1 <= base + 0.45 * size, text + ": its bottom is " + y1 + " for a baseline at " + base);
  // Helvetica's signs are between 0.19 and 1.02 of the size wide
  assert.ok(x1 - x0 >= 0.3 * size * text.length && x1 - x0 <= 0.75 * size * text.length, text + ": " + (x1 - x0) + " wide");
  return w;
}

function shape(page) {
  assert.ok(page.width > 0 && page.height > 0);
  for (const w of page.words) {
    assert.ok(typeof w.text === "string" && w.text.trim() === w.text && w.text, "a blank or padded word: " + JSON.stringify(w.text));
    const [x0, y0, x1, y1] = w.box;
    assert.ok(w.box.length === 4 && x0 < x1 && y0 < y1 && x0 >= -1 && y0 >= -1 && x1 <= page.width + 1 && y1 <= page.height + 1, w.text + " is not on the page: " + w.box);
    assert.ok(w.confidence >= 0 && w.confidence <= 100, w.text + ": confidence " + w.confidence);
    // a single reading is never sure
    assert.ok(!("sure" in w), w.text);
  }
}

// ---------------------------------------------------------------- "Read the text layer of the PDF on the device"

for (const pdf of [listing, others]) for (const order of [undefined, "columns"]) {
  const how = order ? ", written in the other reading order" : "";
  // BH-006
  test("every text of the " + pdf.kind + " PDF is read where it is printed" + how, async () => {
    const pages = await pagesOf(await makePdf(pdf, { order }), 1);
    const [page] = pages;
    assert.deepEqual([page.width, page.height], [595, 842]);
    assert.equal(page.text, true);
    assert.ok(!page.image, "a page with text is not drawn");
    shape(page);
    for (const item of pdf.items) stands(page.words, item);
    assert.equal(page.words.length, pdf.items.length, "nothing is made up and nothing is left out");
  });

  // BH-006
  test("in the " + pdf.kind + " PDF each value is on its label's own line, right of it" + how, async () => {
    const [{ words }] = await pagesOf(await makePdf(pdf, { order }), 1);
    const labels = pdf.items.filter((i) => i.label).map((i) => word(words, i.label + ":"));
    for (const item of pdf.items.filter((i) => i.label)) {
      const value = word(words, item.text), label = word(words, item.label + ":");
      const nearest = labels.toSorted((a, b) => Math.abs(mid(a.box)[1] - mid(value.box)[1]) - Math.abs(mid(b.box)[1] - mid(value.box)[1]))[0];
      assert.equal(nearest.text, label.text, item.text + " is nearest to the line of " + nearest.text);
      assert.ok(Math.abs(mid(label.box)[1] - mid(value.box)[1]) < 2, item.text + " is not level with " + label.text);
      assert.ok(label.box[2] < value.box[0], label.text + " reaches into " + item.text);
    }
  });
}

// BH-006
test("the order in which the file writes its texts changes no position", async () => {
  const [a] = await pagesOf(await makePdf(listing), 1), [b] = await pagesOf(await makePdf(listing, { order: "columns" }), 1);
  assert.deepEqual(shown(b.words), shown(a.words));
});

// BH-006
test("a value printed under its label keeps its label's column", async () => {
  const heads = ["Wohnfläche", "Kaltmiete", "Baujahr"], values = ["64,5 m²", "1.150 €", "2016"];
  const text = [...heads.map((t, i) => [60 + i * 180, 700, t]), ...values.map((t, i) => [60 + i * 180, 680, t])];
  const [{ words }] = await pagesOf(rawPdf([{ text }]), 1);
  heads.forEach((head, i) => {
    const h = stands(words, { text: head, x: 60 + i * 180, y: 700 }), v = stands(words, { text: values[i], x: 60 + i * 180, y: 680 });
    assert.ok(Math.abs(h.box[0] - v.box[0]) < 1.5 && h.box[3] < v.box[1], values[i] + " is not under " + head);
  });
});

// BH-006
test("larger print, German letters and a page of another size keep their places", async () => {
  const text = [[72, 720, "Gärtnerstraße, schöne Küche", 24], [72, 680, "Kaltmiete (netto): 1.150 €", 14], [400, 40, "Seite 1 von 1", 8]];
  const [page] = await pagesOf(rawPdf([{ box: [0, 0, 612, 792], text }]), 1);
  assert.deepEqual([page.width, page.height], [612, 792]);
  shape(page);
  for (const [x, y, line, size] of text) stands(page.words, { text: line, x, y, size }, 792);
});

// BH-006
test("a page whose own corner is not at zero is still measured from its top left corner", async () => {
  const [page] = await pagesOf(rawPdf([{ box: [100, 200, 695, 1042], text: [[160, 910, "Wohnfläche: 52 m²"]] }]), 1);
  assert.deepEqual([page.width, page.height], [595, 842]);
  stands(page.words, { text: "Wohnfläche: 52 m²", x: 60, y: 710 });
});

// BH-006
test("a page that the file turns is given as it is shown", async () => {
  const [page] = await pagesOf(rawPdf([{ rotate: 90, text: [[60, 700, "Zimmer: 2"]] }]), 1);
  assert.deepEqual([page.width, page.height], [842, 595]);
  shape(page);
  // turned a quarter to the right, the line runs downwards, its baseline 700 from the left and its start 60 from the top
  const [x0, y0, x1, y1] = word(page.words, "Zimmer: 2").box;
  assert.ok(x0 >= 694 && x0 <= 701 && x1 >= 705 && x1 <= 714, "across: " + x0 + " to " + x1);
  assert.ok(Math.abs(y0 - 60) <= 1.5 && y1 > 90 && y1 < 120, "down: " + y0 + " to " + y1);
});

// BH-006
test("the pages keep their order and each has its own words", async () => {
  const pages = await pagesOf(rawPdf(Array.from({ length: 12 }, (_, n) => ({ text: [[60, 700, "Blatt " + (n + 1)]] }))), 12);
  pages.forEach((page, n) => { assert.equal(page.text, true); assert.deepEqual(page.words.map((w) => w.text), ["Blatt " + (n + 1)]); });
});

// BH-006
test("a file that only restricts printing opens without a password and is read", async () => {
  const [page] = await pagesOf(rawPdf([{ text: [[60, 700, "Kaltmiete: 890 €"]] }], { lock: "open" }), 1);
  stands(page.words, { text: "Kaltmiete: 890 €", x: 60, y: 700 });
});

// BH-006
test("the bytes stay as they were, so the same file can be read again", async () => {
  const bytes = await makePdf(listing), copy = bytes.slice();
  const first = await pagesOf(bytes, 1);
  assert.deepEqual(bytes, copy);
  assert.deepEqual(shown((await pagesOf(bytes, 1))[0].words), shown(first[0].words));
});

// ---------------------------------------------------------------- "A page without text is drawn as a picture"

const lum = (d, i) => 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
function picture(page) {
  assert.equal(page.text, false);
  assert.deepEqual(page.words, []);
  const { data, width, height } = page.image ?? assert.fail("a page without text is not given back as a picture");
  assert.equal(data.length, width * height * 4);
  assert.ok(Math.abs(width / height - page.width / page.height) < 0.01, "the picture has the shape of the page");
  return page.image;
}
const at = ({ data, width, height }, fx, fy) => lum(data, (Math.floor(fy * height) * width + Math.floor(fx * width)) * 4);

// BH-006
test("the page without text comes back as a picture of the sheet, at least as fine as the scan and at most 2200 px", async () => {
  const [page] = await pagesOf(await makePdf(scan), 1);
  const sheet = SHEETS.find((s) => s.id === scan.sheet), [w, h] = sheet.size;
  assert.deepEqual([page.width, page.height], [w / 2, h / 2]);
  const image = picture(page);
  assert.ok(Math.max(image.width, image.height) >= Math.max(w, h), "finer print is lost at " + image.width + " px");
  assert.ok(Math.max(image.width, image.height) <= 2200, image.width + " px");
  const { image: drawn } = await draw(sheet);
  let off = 0, n = 0;
  for (let y = 2; y < h; y += 5) for (let x = 2; x < w; x += 5, n++) {
    off += Math.abs(at(image, (x + 0.5) / w, (y + 0.5) / h) - lum(drawn.data, (y * w + x) * 4));
  }
  assert.ok(off / n < 8, "the picture is not that of the sheet: " + (off / n).toFixed(1) + " off on average");
});

const half = { width: 40, height: 20, rgb: Buffer.from(Array.from({ length: 40 * 20 * 3 }, (_, i) => ((Math.floor(i / 3) % 40) < 20 ? 0 : 255))) };

// BH-006
test("a file with a text page and a picture page says which is which", async () => {
  const [a, b] = await pagesOf(rawPdf([{ text: [[60, 700, "Zimmer: 2"]] }, { box: [0, 0, 400, 200], picture: half }]), 2);
  assert.equal(a.text, true);
  assert.ok(!a.image);
  stands(a.words, { text: "Zimmer: 2", x: 60, y: 700 });
  const image = picture(b);
  assert.deepEqual([b.width, b.height], [400, 200]);
  assert.ok(at(image, 0.25, 0.5) < 30 && at(image, 0.75, 0.5) > 225, "black on the left, white on the right");
});

// BH-006
test("an empty page and a page of blanks have no text layer", async () => {
  const [page] = await pagesOf(rawPdf([{}]), 1);
  const image = picture(page);
  assert.ok(at(image, 0.5, 0.5) > 250 && at(image, 0.1, 0.1) > 250, "white paper");
  assert.equal(image.data[3], 255, "paper, not glass");
  const [blanks] = await pagesOf(rawPdf([{ text: [[60, 700, "   "]] }]), 1);
  assert.deepEqual([blanks.text, blanks.words, blanks.image, blanks.no], [false, [], null, "not a plain scan"]);
});

// BH-006
test("a very large picture page is still drawn at most 2200 px long", async () => {
  const [page] = await pagesOf(rawPdf([{ box: [0, 0, 3370, 2384], picture: half }]), 1);
  const image = picture(page);
  assert.ok(image.width <= 2200 && image.width >= 1600, image.width + " px");
});

// ---------------------------------------------------------------- what is not read, and nothing throws

// BH-006
test("a broken file gives not a PDF", async () => {
  const png = [137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13];
  for (const bytes of [new Uint8Array(), new Uint8Array(png), ...["hello", "<!doctype html><p>Kaltmiete 900</p>", "%PDF-1.4\n", "%PDF-1.7\n1 0 obj\n<< /Type /Cat"].map((s) => new Uint8Array(bytesOf(s)))])
    await refused(bytes, "not a PDF");
});

/** A module that is the installed one, after `first`. */
const installed = (name, first = "") => "data:text/javascript," + encodeURIComponent(
  first + 'export * from "' + new URL(name, LEGACY).href + '";\n');
/** A library that is the installed one, but tells what is asked of it. The reading has its own thread, so it tells over
 *  a channel. brokenPage: the number of a page that fails to draw. */
const watchedLib = (brokenPage = 0) => installed("pdf.mjs",
  'import * as real from "' + new URL("pdf.mjs", LEGACY).href + '";\n' +
  'const tell = new BroadcastChannel("pdf-test");\n' +
  "const wrap = (o, over) => new Proxy(o, { get: (t, k) => { if (k in over) return over[k]; const v = Reflect.get(t, k); return typeof v === 'function' ? v.bind(t) : v; }, set: (t, k, v) => Reflect.set(t, k, v) });\n" +
  "const broken = () => ({ promise: Promise.reject(new Error('cannot draw')) });\n" +
  "export function getDocument(source) {\n" +
  "  tell.postMessage({ document: true, wasmUrl: source.wasmUrl, canvasMax: source.canvasMaxAreaInBytes, ownWorker: globalThis.givenWorker === true });\n" +
  "  const task = real.getDocument(source);\n" +
  "  const page = (p, n) => n === " + brokenPage + " ? wrap(p, { render: broken }) : p;\n" +
  "  return wrap(task, { promise: task.promise.then((doc) => wrap(doc, { getPage: (n) => { tell.postMessage({ page: n }); return doc.getPage(n).then((p) => page(p, n)); } })) });\n" +
  "}\n");
const watched = watchedLib();
const worker = installed("pdf.worker.mjs", "globalThis.givenWorker = true;\n");
async function heard(run) {
  const channel = new BroadcastChannel("pdf-test"), messages = [];
  channel.onmessage = (e) => messages.push(e.data);
  try {
    const got = await run();
    await new Promise((later) => setTimeout(later, 100));
    return { got, messages };
  } finally {
    channel.close();
  }
}
const counted = async (bytes, options) => {
  const { got, messages } = await heard(() => read(bytes, { lib: watched, worker, ...options }));
  const documents = messages.filter((m) => m.document);
  return { got, documents, seen: { documents: documents.length, pages: messages.filter((m) => m.page).length } };
};

test("the library and the worker are taken from the paths that are given", async () => {
  const { got, documents, seen } = await counted(await makePdf(listing));
  assert.equal(got.no, null);
  assert.deepEqual(seen, { documents: 1, pages: 1 });
  assert.equal(documents[0].ownWorker, true);
});

// BH-006
test("a PDF with 300 pages is refused before any page is opened", async () => {
  const { got, seen } = await counted(rawPdf(Array.from({ length: 300 }, () => ({ text: [[60, 700, "Seite"]] }))));
  assert.deepEqual(got, { no: "pages", pages: [] });
  assert.deepEqual(seen, { documents: 1, pages: 0 });
});

// BH-006
test("a PDF with a password is refused, and says that it is the password", async () => {
  await refused(rawPdf([{ text: [[60, 700, "Kaltmiete: 890 €"]] }], { lock: "password" }), "password");
});

// BH-006
test("if the library cannot load the result says so, nothing throws, and a later try can work", async () => {
  const bytes = await makePdf(listing);
  for (const lib of ["file:///nowhere/pdf.mjs", "data:text/javascript,throw new Error('too old')"]) await refused(bytes, "library", { lib, worker });
  await pagesOf(bytes, 1);
});

// BH-006
test("if the worker cannot load the result says so, and does not blame the file", async () => {
  await module_();
  // its own process: pdf.js sets its worker up once
  const code = [
    'import { readPdf } from "' + MODULE.href + '";',
    'import { makePdf } from "' + new URL("./sheets/pdf.mjs", import.meta.url).href + '";',
    'import { PDFS } from "' + new URL("./sheets/list.mjs", import.meta.url).href + '";',
    'const got = await readPdf(await makePdf(PDFS[0]), { lib: "' + new URL("pdf.mjs", LEGACY).href + '", worker: "file:///nowhere/pdf.worker.mjs" });',
    'process.stdout.write("\\n=" + JSON.stringify(got));',
  ].join("\n");
  const out = execFileSync(process.execPath, ["--input-type=module", "-e", code], { encoding: "utf8", timeout: 120000 });
  assert.deepEqual(JSON.parse(out.slice(out.lastIndexOf("\n=") + 2)), { no: "library", pages: [] });
});

// ---------------------------------------------------------------- on the device, stored nowhere, given to no model

test("reading sends nothing, keeps nothing and writes no text of the PDF to the console", async () => {
  await module_();
  const said = [], real = {};
  for (const k of ["log", "info", "warn", "error", "debug"]) { real[k] = console[k]; console[k] = (...a) => said.push(a.join(" ")); }
  try {
    for (const pdf of [listing, others, scan]) assert.equal((await read(await makePdf(pdf))).no, null);
  } finally {
    Object.assign(console, real);
  }
  assert.deepEqual(outside, []);
  for (const item of others.items) assert.ok(!said.join("\n").includes(item.text), "the console shows: " + item.text);
});

test("the reading's own thread reaches no network and no store either", async () => {
  const shut = installed("pdf.mjs",
    'const tell = new BroadcastChannel("pdf-test");\n' +
    "const realFetch = globalThis.fetch;\n" +
    "globalThis.fetch = (url, ...rest) => { if (/^(data|file|blob):/i.test(String(url?.url ?? url))) return realFetch(url, ...rest); tell.postMessage('fetch'); return Promise.reject(new Error('no network')); };\n" +
    "for (const name of ['XMLHttpRequest', 'WebSocket', 'EventSource']) globalThis[name] = class { constructor() { tell.postMessage(name); throw new Error(name); } };\n" +
    "for (const name of ['localStorage', 'sessionStorage', 'indexedDB', 'caches']) Object.defineProperty(globalThis, name, { configurable: true, get() { tell.postMessage(name); return undefined; } });\n");
  for (const pdf of [listing, scan]) {
    const { got, messages } = await heard(async () => read(await makePdf(pdf), { lib: shut }));
    assert.equal(got.no, null);
    assert.deepEqual(messages, []);
  }
});

test("the module reaches no network, no store and no model, and loads the library only when called", async () => {
  const api = await module_(), source = readFileSync(MODULE, "utf8");
  assert.deepEqual(Object.keys(api), ["readPdf"]);
  assert.doesNotMatch(source, /^\s*import\s+[\w{*"']/m, "a static import loads before anyone chose a PDF");
  assert.doesNotMatch(source, /\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|localStorage|sessionStorage|indexedDB|\bcaches\b|https?:\/\//);
});

// ---------------------------------------------------------------- the file is untrusted: nothing runs unbounded

part = 2; // from here on: what a hostile file may take
const DEADLINE = 8000, MOST_GROWTH = 1.5e9;
// for a case about a cap: on a loaded machine the 8 s of the default came before the cap ("took too long")
const FAR = 120000;

/** A PDF of these objects, the first its catalog. An object is a dictionary, or [entries, bytes] for a stream. */
function pdfOf(objects) {
  const out = [bytesOf("%PDF-1.4\n")], at = [];
  let length = out[0].length;
  objects.forEach((o, i) => {
    at.push(length);
    const parts = Array.isArray(o)
      ? [bytesOf(i + 1 + " 0 obj\n<< /Length " + o[1].length + " " + o[0] + " >>\nstream\n"), o[1], bytesOf("\nendstream\nendobj\n")]
      : [bytesOf(i + 1 + " 0 obj\n" + o + "\nendobj\n")];
    for (const part of parts) { out.push(part); length += part.length; }
  });
  out.push(bytesOf("xref\n0 " + (at.length + 1) + "\n0000000000 65535 f \n" + at.map((n) => String(n).padStart(10, "0") + " 00000 n \n").join("") +
    "trailer\n<< /Size " + (at.length + 1) + " /Root 1 0 R >>\nstartxref\n" + length + "\n%%EOF\n"));
  return new Uint8Array(Buffer.concat(out));
}
const onePage = (resources, content, ...more) => pdfOf(["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << " + resources + " >> /Contents 4 0 R >>", content, ...more]);

/** Forms that each draw the next one ten times: 10 to the power of `levels` - 1 runs of `leaf`. */
function nested(levels, leaf) {
  const forms = Array.from({ length: levels }, (_, i) => i === levels - 1
    ? ["/Type /XObject /Subtype /Form /BBox [0 0 595 842] /Resources << /Font << /F 5 0 R >> >>", bytesOf(leaf)]
    : ["/Type /XObject /Subtype /Form /BBox [0 0 595 842] /Resources << /XObject << /X " + (7 + i) + " 0 R >> >>", bytesOf("/X Do ".repeat(10))]);
  return onePage("/XObject << /X 6 0 R >>", ["", bytesOf("/X Do")], "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>", ...forms);
}

/** A content stream of `mb` MB of blanks, deflated twice, made piece by piece so that the test never holds it. */
async function deflatedTwice(mb) {
  const out = [];
  for await (const part of Readable.from(Array(mb).fill(Buffer.alloc(1 << 20, " "))).pipe(createDeflate({ level: 9 })).pipe(createDeflate({ level: 9 }))) out.push(part);
  return onePage("", ["/Filter [/FlateDecode /FlateDecode]", Buffer.concat(out)]);
}

/** Reads within the deadline (the default one when left out), and the process does not grow past most meanwhile. */
async function bounded(bytes, most = MOST_GROWTH, deadline) {
  const before = process.memoryUsage.rss(), began = Date.now();
  let peak = before;
  const watch = setInterval(() => { peak = Math.max(peak, process.memoryUsage.rss()); }, 20);
  try {
    const got = await read(bytes, { deadline });
    assert.ok(Date.now() - began < (deadline ?? DEADLINE) + 5000, "took " + (Date.now() - began) + " ms");
    assert.ok(peak - before < most, "grew by " + Math.round((peak - before) / 1e6) + " MB");
    return got;
  } finally {
    clearInterval(watch);
  }
}

test("forms inside forms that would write millions of words stop at the cap", async () => {
  assert.deepEqual(await bounded(nested(9, "BT /F 11 Tf 60 700 Td (word) Tj ET"), undefined, FAR), { no: "too much text", pages: [] });
});

test("forms inside forms that write nothing are ended", async () => {
  const got = await bounded(nested(9, ""));
  assert.ok(got.no === "too large" || got.no === "took too long", got.no);
  assert.deepEqual(got.pages, []);
});

test("a content stream deflated twice, 1 GB unpacked, is refused", async () => {
  assert.deepEqual(await bounded(await deflatedTwice(1024), undefined, FAR), { no: "too large", pages: [] });
});

test("the reading ends at its deadline, and says so", async () => {
  await refused(await makePdf(listing), "took too long", { deadline: 1 });
});

test("a file of more than 20 MB is refused before anything is parsed", async () => {
  const { got, seen } = await counted(new Uint8Array(20e6 + 1));
  assert.deepEqual(got, { no: "too large", pages: [] });
  assert.equal(seen.documents, 0);
  await refused(new Uint8Array(20e6), "not a PDF");
});

test("20000 pieces of text are read and one more is too much", async () => {
  const lines = (n) => rawPdf([{ text: Array.from({ length: n }, (_, i) => [60 + (i % 100) * 4, 40 + Math.floor(i / 100) * 3, "a", 2]) }]);
  const [page] = await pagesOf(lines(20000), 1);
  assert.equal(page.words.length, 20000);
  await refused(lines(20001), "too much text");
});

test("200000 characters are read and one more is too much", async () => {
  const long = (n) => rawPdf([{ text: [[1, 700, "i".repeat(Math.floor(n / 2)), 0.001]] }, { text: [[1, 700, "i".repeat(Math.ceil(n / 2)), 0.001]] }]);
  await pagesOf(long(200000), 2);
  await refused(long(200001), "too much text");
});

// ---------------------------------------------------------------- pictures

const WIDE = "/Type /XObject /Subtype /Image /ColorSpace /DeviceGray /BitsPerComponent 1 /Filter /FlateDecode /Width ";
/** A one-bit image of side by side pixels, all black, over the whole page. */
const onebit = (side) => ["/XObject << /P 5 0 R >>", ["", bytesOf("q 595 0 0 842 0 0 cm /P Do Q")], [WIDE + side + " /Height " + side, deflateSync(Buffer.alloc(Math.ceil(side / 8) * side))]];

test("a one-bit image of 30000 by 30000 pixels is refused and not unpacked", async () => {
  assert.deepEqual(await bounded(onePage(...onebit(30000))), { no: "too large", pages: [] });
});

test("an image of that size behind a small one is refused too", async () => {
  const [resources, content, [entries, data]] = onebit(30000);
  const bytes = onePage(resources, content, ["/Type /XObject /Subtype /Image /ColorSpace /DeviceGray /BitsPerComponent 8 /Width 8 /Height 8 /SMask 6 0 R", Buffer.alloc(64)], [entries, data]);
  assert.deepEqual(await bounded(bytes), { no: "too large", pages: [] });
});

test("a small image that unpacks to 1 GB does not fill the memory", async () => {
  const data = [];
  for await (const part of Readable.from(Array(1024).fill(Buffer.alloc(1 << 20))).pipe(createDeflate({ level: 9 })).pipe(createDeflate({ level: 9 }))) data.push(part);
  const bytes = onePage("/XObject << /P 5 0 R >>", ["", bytesOf("q 595 0 0 842 0 0 cm /P Do Q")],
    ["/Type /XObject /Subtype /Image /ColorSpace /DeviceGray /BitsPerComponent 8 /Width 8 /Height 8 /Filter [/FlateDecode /FlateDecode]", Buffer.concat(data)]);
  const before = process.memoryUsage.rss();
  let peak = before;
  const watch = setInterval(() => { peak = Math.max(peak, process.memoryUsage.rss()); }, 5);
  await read(bytes).finally(() => clearInterval(watch));
  assert.ok(peak - before < 0.7e9, "grew by " + Math.round((peak - before) / 1e6) + " MB");
});

test("an image that is left out costs its page the picture, not the file", async () => {
  const bytes = pdfOf(["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /P 7 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F 6 0 R >> >> /Contents 8 0 R >>",
    ["", bytesOf("q 595 0 0 842 0 0 cm /P Do Q")], "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    [WIDE + "7000 /Height 7000", deflateSync(Buffer.alloc(875 * 7000))], ["", bytesOf("BT /F 11 Tf 60 700 Td (Zimmer: 2) Tj ET")]]);
  const [big, textPage] = await pagesOf(bytes, 2);
  assert.equal(big.image, null);
  assert.equal(textPage.words[0].text, "Zimmer: 2");
});

test("a scan at 600 dpi is still drawn", async () => {
  const [page] = await pagesOf(onePage("/XObject << /P 5 0 R >>", ["", bytesOf("q 595 0 0 842 0 0 cm /P Do Q")], [WIDE + "4960 /Height 7016", deflateSync(Buffer.alloc(620 * 7016))]), 1);
  assert.ok(at(picture(page), 0.5, 0.5) < 30);
});

test("a page that cannot be drawn comes back without a picture", async () => {
  const bytes = rawPdf([{ text: [[60, 700, "Zimmer: 2"]] }, {}, {}]);
  const got = await read(bytes, { lib: watchedLib(2) });
  assert.equal(got.no, null);
  assert.deepEqual(got.pages.map((p) => !!p.image), [false, false, true]);
});

test("a page thinner than a pixel of the picture is drawn one pixel wide", async () => {
  const [a, b] = await pagesOf(rawPdf([{ text: [[60, 700, "Zimmer: 2"]] }, { box: [0, 0, 3, 14400] }]), 2);
  assert.equal(a.words.length, 1);
  assert.equal(b.image.width, 1);
});

test("a stamped scan is drawn and keeps its words; a letter with a small picture is not", async () => {
  const scanned = { picture: half, text: [[60, 20, "Scan 1 von 1"]] };
  const [page] = await pagesOf(rawPdf([scanned]), 1);
  assert.deepEqual([page.text, page.words.map((w) => w.text)], [true, ["Scan 1 von 1"]]);
  assert.ok(page.image, "the sheet under the stamp is not drawn");
  const logo = onePage("/Font << /F 6 0 R >> /XObject << /P 5 0 R >>", ["", bytesOf("BT /F 11 Tf 60 700 Td (Zimmer: 2) Tj ET q 100 0 0 50 0 0 cm /P Do Q")],
    ["/Type /XObject /Subtype /Image /ColorSpace /DeviceGray /BitsPerComponent 8 /Width 2 /Height 2", Buffer.alloc(4)], "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  assert.equal((await pagesOf(logo, 1))[0].image, null);
});

if (part === mine) waitingTest("BH-300 a page with much text and a half-page picture gives its picture", async () => {
  const full = { picture: half, text: Array.from({ length: 5 }, (_, i) => [60, 700 - i * 20, "Wohnung mit Balkon und Keller im zweiten Stock"]) };
  assert.ok((await pagesOf(rawPdf([full]), 1))[0].image);
});

test("only the first three picture pages are drawn", async () => {
  const pages = await pagesOf(rawPdf([{}, { text: [[60, 700, "Zimmer: 2"]] }, {}, {}, {}]), 5);
  assert.deepEqual(pages.map((p) => !!p.image), [true, false, true, true, false]);
});

// ---------------------------------------------------------------- guards of the first build

test("20 pages are read and 21 are refused before any page is opened", async () => {
  const pdf = (n) => rawPdf(Array.from({ length: n }, () => ({ text: [[60, 700, "Seite"]] })));
  await pagesOf(pdf(20), 20);
  const { got, seen } = await counted(pdf(21));
  assert.deepEqual(got, { no: "pages", pages: [] });
  assert.equal(seen.pages, 0);
});

test("text beside the page, on any side, is not on the sheet", async () => {
  const beside = [[-300, 400, "links"], [700, 400, "rechts"], [60, 900, "oben"], [60, -60, "unten"]];
  const [page] = await pagesOf(rawPdf([{ text: [...beside, [60, 700, "Zimmer: 2"]] }]), 1);
  assert.deepEqual(page.words.map((w) => w.text), ["Zimmer: 2"]);
  // pdf.js itself leaves out what starts off the page; these reach in a little and stand mostly outside
  const barely = [[-8, 400, "W"], [592, 400, "M"], [60, 841, "hoch", 40]];
  assert.deepEqual((await pagesOf(rawPdf([{ text: [...barely, [60, 700, "Zimmer: 2"]] }]), 1))[0].words.map((w) => w.text), ["Zimmer: 2"]);
  const [only] = await pagesOf(rawPdf([{ text: beside }]), 1);
  assert.deepEqual([only.text, only.words, only.image, only.no], [false, [], null, "not a plain scan"]);
});

test("no image is held finer than the picture needs", async () => {
  const { documents } = await counted(await makePdf(listing));
  assert.equal(documents[0].canvasMax, 2200 * 2200 * 4);
});

test("pdf.js is given the folder of its image decoders", async () => {
  const given = await counted(await makePdf(listing), { wasm: "/own/wasm/" });
  assert.equal(given.documents[0].wasmUrl, "/own/wasm/");
  const { got, messages } = await heard(async () => read(await makePdf(listing), { lib: watched }));
  assert.equal(got.no, null);
  // a browser names its own folder; with its own library and no folder, none is taken from here
  assert.equal(messages.find((m) => m.document).wasmUrl, undefined);
});

// a fax picture (CCITT group 4) of 8 by 8 black pixels, which pdf.js decodes with a file of its decoder folder
const fax = () => onePage("/XObject << /P 5 0 R >>", ["", bytesOf("q 595 0 0 842 0 0 cm /P Do Q")],
  ["/Type /XObject /Subtype /Image /ColorSpace /DeviceGray /BitsPerComponent 1 /Width 8 /Height 8 /Filter /CCITTFaxDecode /DecodeParms << /K -1 /Columns 8 /Rows 8 >>", Buffer.from("26a2fffe", "hex")]);

test("a fax picture is drawn with the installed decoders when no library is given", async () => {
  const [page] = await pagesOf(fax(), 1);
  assert.ok(at(picture(page), 0.5, 0.5) < 30, "the scan came back blank");
});

// ---------------------------------------------------------------- only our own worker reads and guards

/** Imports the module in its own process, on a global that is made to look like a browser's. */
function inBrowser(before, after) {
  const code = ["process.getBuiltinModule = undefined; globalThis.name = 'read-pdf';", before, "const own = Uint8Array;",
    "await import(" + JSON.stringify(MODULE.href) + ");", after].join("\n");
  return execFileSync(process.execPath, ["--input-type=module", "-e", code], { encoding: "utf8", timeout: 120000 });
}

test("a window or a frame named read-pdf gets no message handler", () => {
  const out = inBrowser("globalThis.window = globalThis;", "process.stdout.write(typeof globalThis.onmessage + ' ' + (Uint8Array === own));");
  assert.equal(out, "undefined true");
  // a page that defines the scope's name is still not a worker
  assert.equal(inBrowser("globalThis.WorkerGlobalScope = class {};", "process.stdout.write(typeof globalThis.onmessage);"), "undefined");
});

test("our own worker takes one job, and no library from a later message", () => {
  const out = inBrowser("globalThis.WorkerGlobalScope = class { static [Symbol.hasInstance](o) { return o === globalThis; } };\n" +
    "const said = []; globalThis.postMessage = (got) => said.push(got.no);", [
    "const take = globalThis.onmessage, job = (lib) => ({ data: { data: new own(1), lib } });",
    "await take(job('data:text/javascript,throw 1'));",
    "await globalThis.onmessage?.(job('data:text/javascript,globalThis.second = true'));",
    "process.stdout.write(JSON.stringify([said, !!globalThis.second]));"].join("\n"));
  assert.deepEqual(JSON.parse(out), [["library"], false]);
});

// ---------------------------------------------------------------- the sum of what one reading takes

test("a reading ends after 8 seconds unless told otherwise", async () => {
  const bytes = await makePdf(listing), real = globalThis.setTimeout, waits = [];
  globalThis.setTimeout = (run, ms, ...rest) => { waits.push(ms); return real(run, ms, ...rest); };
  try { await pagesOf(bytes, 1); } finally { globalThis.setTimeout = real; }
  assert.ok(waits.includes(8000) && !waits.includes(15000), waits.join(" "));
});

/** A page of `count` images of side by side grey pixels, each its own object. */
function images(count, side) {
  const data = deflateSync(deflateSync(Buffer.alloc(side * side)));
  const image = ["/Type /XObject /Subtype /Image /ColorSpace /DeviceGray /BitsPerComponent 8 /Width " + side + " /Height " + side + " /Filter [/FlateDecode /FlateDecode]", data];
  return onePage("/XObject << " + Array.from({ length: count }, (_, i) => "/P" + i + " " + (5 + i) + " 0 R").join(" ") + " >>",
    ["", bytesOf(Array.from({ length: count }, (_, i) => "q 595 0 0 842 0 0 cm /P" + i + " Do Q").join("\n"))], ...Array(count).fill(image));
}

test("300 images that each pass the limit of one image are too much together", async () => {
  assert.deepEqual(await bounded(images(300, 3000), undefined, FAR), { no: "too large", pages: [] });
});

test("forms inside forms that draw millions of paths stop at the cap of operators", async () => {
  assert.deepEqual(await bounded(nested(9, "0 0 m 9 9 l S ".repeat(20)), undefined, FAR), { no: "too large", pages: [] });
});

test("a page of 600000 painted paths is too much, one of 100000 is not", async () => {
  const paths = (n) => onePage("", ["/Filter /FlateDecode", deflateSync(bytesOf("0 0 m 9 9 l S\n".repeat(n)))]);
  await pagesOf(paths(100000), 1);
  assert.deepEqual(await bounded(paths(600000), undefined, FAR), { no: "too large", pages: [] });
});

/** A page without text whose soft mask is drawn under a soft mask of its own, and so on `levels` deep. */
function softMasks(levels) {
  const gs = (n) => "/ExtGState << /G << /SMask << /S /Luminosity /G " + n + " 0 R >> >> >>";
  const paint = bytesOf("/G gs 0 0 595 842 re f");
  return onePage(gs(5), ["", paint], ...Array.from({ length: levels }, (_, i) =>
    ["/Type /XObject /Subtype /Form /BBox [0 0 595 842] /Group << /S /Transparency /CS /DeviceRGB >> /Resources << " + (i === levels - 1 ? "" : gs(6 + i)) + " >>",
      i === levels - 1 ? bytesOf("0 0 595 842 re f") : paint]));
}

test("soft masks nested 100 deep are not drawn", async () => {
  const [page] = (await bounded(softMasks(100), 0.6e9)).pages;
  assert.deepEqual([page.image, page.no], [null, "not a plain scan"]);
});

test("three colour scans at 300 dpi fit in what one reading may take", async () => {
  const side = "/Width 2480 /Height 3508 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode";
  const data = deflateSync(Buffer.alloc(2480 * 3508 * 3));
  const page = (n) => "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /P " + (7 + n) + " 0 R >> >> /Contents 6 0 R >>";
  const bytes = pdfOf(["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R 4 0 R 5 0 R] /Count 3 >>", page(0), page(1), page(2),
    ["", bytesOf("q 595 0 0 842 0 0 cm /P Do Q")], ...Array(3).fill(["/Type /XObject /Subtype /Image " + side, data])]);
  for (const p of await pagesOf(bytes, 3)) assert.ok(at(picture(p), 0.5, 0.5) < 30);
});

// ---------------------------------------------------------------- only a plain scan is drawn (lead's ruling, 28 December 10:55)

const REASON = "not a plain scan", SMALL = 600e6;
const pageOf = (n, resources, content) => "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << " + resources + " >> /Contents " + content + " 0 R >>";
const grey = (w, h) => ["/Type /XObject /Subtype /Image /ColorSpace /DeviceGray /BitsPerComponent 8 /Width " + w + " /Height " + h, Buffer.alloc(w * h)];
/** A page with the image /P, the font /F, a pattern, a shading, a graphics state and a form, and this content. */
const sample = (content, more = "") => pdfOf(["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /P 5 0 R /X 6 0 R >> /Font << /F 7 0 R >> /Pattern << /T 8 0 R >> /Shading << /S 9 0 R >> /ExtGState << /G << /ca 0.5 >> >> >> /Contents 4 0 R " + more + " >>",
  ["", bytesOf(content)], grey(8, 8), ["/Type /XObject /Subtype /Form /BBox [0 0 595 842]", bytesOf("")], "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ["/PatternType 1 /PaintType 1 /TilingType 1 /BBox [0 0 10 10] /XStep 10 /YStep 10 /Resources << >>", bytesOf("0 0 5 5 re f")],
  "<< /ShadingType 2 /ColorSpace /DeviceGray /Coords [0 0 595 0] /Function << /FunctionType 2 /Domain [0 1] /N 1 >> >>"]);
const IMAGE = "q 595 0 0 842 0 0 cm /P Do Q";

// BH-006
test("a page without text that paints more than a plain scan is not drawn and says why", async () => {
  const others = ["0 0 m 500 500 l S", "10 10 500 500 re f", "/Pattern cs /T scn 0 0 595 842 re f", "/S sh", "/G gs " + IMAGE, "/X Do " + IMAGE,
    "0.5 g " + IMAGE, "BT /F 11 Tf 60 700 Td (   ) Tj ET " + IMAGE,
    // a clip that is not one rectangle
    "0 0 m 500 0 l 250 500 l h W n " + IMAGE, "0 0 m 500 100 l 500 500 l 0 500 l h W n " + IMAGE, "0 0 9 9 re 20 20 9 9 re W n " + IMAGE, "0 0 500 500 re n " + IMAGE];
  for (const content of others) {
    const [page] = await pagesOf(sample(content), 1);
    assert.deepEqual([page.image, page.no], [null, REASON], content);
  }
  const annotated = sample(IMAGE, "/Annots [<< /Type /Annot /Subtype /Square /Rect [10 10 90 90] /F 4 /AP << /N 6 0 R >> >>]");
  assert.equal((await pagesOf(annotated, 1))[0].no, REASON);
});

// BH-006
test("images with saves, transforms and rectangle clips are a plain scan", async () => {
  for (const content of [IMAGE, "q 0 0 595 842 re W n " + IMAGE + " Q", "q 0 0 595 842 re W* n " + IMAGE + " Q",
    "q 595 0 0 842 0 0 cm BI /W 2 /H 2 /BPC 8 /CS /G ID \0\0\0\0 EI Q", Array(12).fill(IMAGE).join(" ")]) {
    const [page] = await pagesOf(sample(content), 1);
    assert.equal(page.no, null, content);
    assert.ok(at(picture(page), 0.5, 0.5) < 30, content);
  }
});

// BH-006
test("a stamp over a scan may set a colour; its picture is drawn, a stamp with a path is not", async () => {
  const stamp = "BT /F 11 Tf 1 0 0 rg 60 20 Td (Scan 1) Tj ET ";
  const [page] = await pagesOf(sample(IMAGE + " " + stamp), 1);
  assert.deepEqual([page.no, page.words.map((w) => w.text)], [null, ["Scan 1"]]);
  assert.ok(at(page.image, 0.5, 0.5) < 30);
  const [framed] = await pagesOf(sample(IMAGE + " " + stamp + "50 10 100 30 re S"), 1);
  assert.deepEqual([framed.image, framed.no, framed.words.length], [null, REASON, 1]);
});

/** Page 1 fills with a tiling pattern of a near singular matrix, whose canvas size is not a number; page 2 nests soft masks. */
function notANumber(levels, matrix = "0.1 1.1 0.10000001 1.10000011 0 0") {
  const gs = (n) => "/ExtGState << /G << /SMask << /S /Luminosity /G " + n + " 0 R >> >> >>";
  const paint = bytesOf("/G gs 0 0 595 842 re f");
  return pdfOf(["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>",
    pageOf(3, "/Pattern << /T 7 0 R >>", 5), pageOf(4, gs(8), 6), ["", bytesOf("/Pattern cs /T scn 0 0 595 842 re f")], ["", paint],
    ["/PatternType 1 /PaintType 1 /TilingType 1 /BBox [0 0 10 10] /XStep 10 /YStep 10 /Resources << >> /Matrix [" + matrix + "]", bytesOf("0 0 5 5 re f")],
    ...Array.from({ length: levels }, (_, i) => ["/Type /XObject /Subtype /Form /BBox [0 0 595 842] /Group << /S /Transparency /CS /DeviceRGB >> /Resources << " +
      (i === levels - 1 ? "" : gs(9 + i)) + " >>", i === levels - 1 ? bytesOf("0 0 595 842 re f") : paint])]);
}

// BH-006
test("a canvas size that is not a number cannot switch the budget off: neither page is drawn", async () => {
  for (const levels of [100, 200]) {
    const got = await bounded(notANumber(levels), SMALL);
    assert.equal(got.no, null);
    assert.deepEqual(got.pages.map((p) => [p.image, p.no]), [[null, REASON], [null, REASON]]);
  }
});

// BH-006
// In a process of its own, which reads nothing else: the load of the machine and the cases before it do not count (D-127).
test("the bombs of the earlier rounds are refused or not drawn, and stay small", async () => {
  if (!process.env.BOMBS_ALONE) {
    const { NODE_TEST_CONTEXT, ...env } = process.env;
    const alone = execFileSync(process.execPath, ["--test-name-pattern=^the bombs of the earlier rounds", "--test-reporter=tap", process.argv[1]], { env: { ...env, BOMBS_ALONE: "1" }, encoding: "utf8" });
    assert.match(alone, /^# pass 1$/m, alone);
    return;
  }
  for (const bytes of [softMasks(100), softMasks(200), nested(9, "0 0 m 9 9 l S ".repeat(20)), nested(9, ""), images(300, 3000), await deflatedTwice(1024)]) {
    const got = await bounded(bytes, SMALL);
    assert.ok(got.no || got.pages.every((p) => !p.image && p.no === REASON), JSON.stringify(got.no));
  }
});

// BH-006
test("a wild transform around an image stays small", async () => {
  const mask = ["/Type /XObject /Subtype /Image /ImageMask true /BitsPerComponent 1 /Width 64 /Height 64", Buffer.alloc(512)];
  for (const image of [grey(64, 64), mask]) for (const m of ["0.1 1.1 0.10000001 1.10000011 0 0", "1e30 0 0 1e30 0 0", "1e-30 0 0 1e-30 0 0", "0 0 0 0 0 0", "1e38 1e38 1e38 1e38 0 0"]) {
    await bounded(onePage("/XObject << /P 5 0 R >>", ["", bytesOf("q " + m + " cm /P Do Q ").subarray(0)], image), SMALL);
  }
});

/** The installed library, which first asks the reading's canvas factory or typed arrays for `ask`, and goes on whatever comes of it. */
const asking = (ask) => installed("pdf.mjs",
  'import * as real from "' + new URL("pdf.mjs", LEGACY).href + '";\n' +
  "export function getDocument(source) { try { " + ask + "; } catch {} return real.getDocument(source); }\n");

// BH-006
test("a size or byte count that is not a finite number of zero or more is refused at once", async () => {
  const asks = ["NaN, 1", "1, NaN", "Infinity, 0", "0, Infinity", "-1, 1", "1, -1", "-2, -2", "undefined, 1"].map((size) => "new source.CanvasFactory().create(" + size + ")");
  asks.push("new Uint8Array({ length: Infinity })", "new Float64Array({ length: NaN })", "new Uint8Array({ length: -1 })");
  const bytes = await makePdf(listing);
  for (const ask of asks) assert.deepEqual(await read(bytes, { lib: asking(ask) }), { no: "too large", pages: [] }, ask);
  await pagesOf(bytes, 1, { lib: asking("new source.CanvasFactory().create(10, 10)") });
});

// ---------------------------------------------------------------- the reason does not stop with the pictures

/** A file with one page for each content, every page with the image /P and the font /F. */
function sheets(...contents) {
  const first = 5;
  return pdfOf(["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [" + contents.map((_, i) => first + 2 * i + " 0 R").join(" ") + "] /Count " + contents.length + " >>",
    grey(8, 8), "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ...contents.flatMap((content, i) => [pageOf(i, "/XObject << /P 3 0 R >> /Font << /F 4 0 R >>", first + 2 * i + 1), ["", bytesOf(content)]])]);
}
const DRAWN = "0 0 m 500 500 l S", STAMPED = IMAGE + " BT /F 11 Tf 60 20 Td (Scan) Tj ET";
const answers = (pages) => pages.map((p) => [!!p.image, p.no]);
const PICTURE = [true, null], NOT_PLAIN = [false, REASON], LEFT = [false, null];

// BH-006
test("a page after three pictures that is not a plain scan still says why", async () => {
  const drawn = [PICTURE, PICTURE, PICTURE];
  const four = await pagesOf(sheets(IMAGE, IMAGE, IMAGE, DRAWN), 4);
  assert.deepEqual(answers(four), [...drawn, NOT_PLAIN]);
  // a plain scan over the number is left out without a reason, and what follows it is still checked
  const more = await pagesOf(sheets(STAMPED, IMAGE, IMAGE, IMAGE, "", STAMPED + " 9 9 90 90 re S", STAMPED, DRAWN), 8);
  assert.deepEqual(answers(more), [...drawn, LEFT, LEFT, NOT_PLAIN, LEFT, NOT_PLAIN]);
});

// BH-006
test("a page whose operators cannot be listed is not a plain scan", async () => {
  // page 2 and page 5: before and after the pictures are used up
  const lib = installed("pdf.mjs",
    'import * as real from "' + new URL("pdf.mjs", LEGACY).href + '";\n' +
    "export function getDocument(source) { const task = real.getDocument(source); return { promise: task.promise.then((doc) => ({ numPages: doc.numPages, canvasFactory: doc.canvasFactory,\n" +
    "  getPage: async (n) => { const page = await doc.getPage(n); if (n === 2 || n === 5) page.getOperatorList = () => Promise.reject(new Error('cannot list')); return page; } })) }; }\n");
  const pages = await pagesOf(sheets(IMAGE, IMAGE, IMAGE, IMAGE, STAMPED), 5, { lib });
  assert.deepEqual(answers(pages), [PICTURE, NOT_PLAIN, PICTURE, PICTURE, NOT_PLAIN]);
  assert.deepEqual(pages[4].words.map((w) => w.text), ["Scan"]);
});

// BH-006
test("listing the pages after the third picture never costs what was already read", async () => {
  const side = "/Width 2480 /Height 3508 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode", count = 12;
  const data = deflateSync(Buffer.alloc(2480 * 3508 * 3));
  const bytes = pdfOf(["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [" + Array.from({ length: count }, (_, i) => 3 + 3 * i + " 0 R").join(" ") + "] /Count " + count + " >>",
    ...Array.from({ length: count }, (_, i) => [pageOf(i, "/XObject << /P " + (5 + 3 * i) + " 0 R >>", 4 + 3 * i),
      ["", bytesOf(i === count - 1 ? DRAWN : IMAGE)], ["/Type /XObject /Subtype /Image " + side, data]]).flat()]);
  const pages = await pagesOf(bytes, count);
  assert.deepEqual(answers(pages.slice(0, 3)), [PICTURE, PICTURE, PICTURE]);
  // no picture after the third; the drawn page at the end says why, also when the listing ran into a limit before it
  assert.ok(pages.slice(3).every((p) => !p.image && (p.no === null || p.no === REASON)));
  assert.equal(pages.at(-1).no, REASON);
});

// BH-006
test("a page after three pictures that lists too many operators keeps the file and says why", async () => {
  const first = 5, contents = [IMAGE, IMAGE, IMAGE, "0 0 m 9 9 l S\n".repeat(600000), IMAGE];
  const bytes = pdfOf(["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [" + contents.map((_, i) => first + 2 * i + " 0 R").join(" ") + "] /Count 5 >>",
    grey(8, 8), "<< >>",
    ...contents.flatMap((content, i) => [pageOf(i, "/XObject << /P 3 0 R >>", first + 2 * i + 1), ["/Filter /FlateDecode", deflateSync(bytesOf(content))]])]);
  const got = await bounded(bytes, undefined, FAR);
  assert.equal(got.no, null, got.no);
  assert.deepEqual(answers(got.pages), [PICTURE, PICTURE, PICTURE, NOT_PLAIN, NOT_PLAIN]);
});

// BH-006
test("the module and the README say what drawing a plain scan takes beyond the budget", () => {
  for (const file of [MODULE, new URL("../README.md", import.meta.url)]) {
    assert.match(readFileSync(file, "utf8").replace(/\n\/\/ /g, " "), /drawing one image of up to 40 million pixels can take about 900 MB that is not counted/i);
  }
});

// ---------------------------------------------------------------- honest scans and photos, and what a limit keeps

/** A file of one page for each entry: { text } alone, or { image: [w, h, space, filter, data], text } over the whole page,
 *  or { content }, a content stream of its own. */
function file_(...entries) {
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", "", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  const add = (o) => objects.push(o), made = new Map();
  const kids = entries.map(({ image, text, content }) => {
    if (image && !made.has(image)) {
      const [w, h, space, filter, data] = image;
      made.set(image, add(["/Type /XObject /Subtype /Image /BitsPerComponent 8 /ColorSpace /" + space + " /Filter /" + filter + " /Width " + w + " /Height " + h, data]));
    }
    const stream = content ?? ["", bytesOf((image ? "q 595 0 0 842 0 0 cm /P Do Q " : "") + (text ? "BT /F 11 Tf 60 20 Td (" + text + ") Tj ET" : ""))];
    const c = add(stream);
    return add(pageOf(0, "/Font << /F 3 0 R >> " + (image ? "/XObject << /P " + made.get(image) + " 0 R >>" : ""), c));
  });
  objects[1] = "<< /Type /Pages /Kids [" + kids.map((n) => n + " 0 R").join(" ") + "] /Count " + kids.length + " >>";
  return pdfOf(objects);
}

const jpeg = async (w, h) => {
  const { default: codec } = await import("jpeg-js");
  const data = Buffer.alloc(w * h * 4, 230);
  for (let i = 0; i < data.length; i += 3988) data[i] = 30;
  return [w, h, "DeviceRGB", "DCTDecode", codec.encode({ data, width: w, height: h }, 80).data];
};

/** A baseline JPEG of one channel, all of it the middle grey: each 8 by 8 block is two bits, "no difference" and "end". */
function greyJpeg(w, h) {
  const marker = (code, body) => [0xff, code, (body.length + 2) >> 8, (body.length + 2) & 255, ...body];
  const table = (kind) => [kind, 1, ...Array(15).fill(0), 0];
  const bits = Math.ceil(w / 8) * Math.ceil(h / 8) * 2, scan_ = Buffer.alloc(Math.ceil(bits / 8));
  if (bits % 8) scan_[scan_.length - 1] = 0xff >> (bits % 8);
  const data = Buffer.concat([Buffer.from([0xff, 0xd8, ...marker(0xdb, [0, ...Array(64).fill(1)]), ...marker(0xc0, [8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0]),
    ...marker(0xc4, [...table(0), ...table(0x10)]), ...marker(0xda, [1, 1, 0, 0, 63, 0])]), scan_, Buffer.from([0xff, 0xd9])]);
  return [w, h, "DeviceGray", "DCTDecode", data];
}

const drawnAll = (pages) => pages.filter((p) => p.image).length;

// BH-006
test("a text page and three captioned 12 megapixel photo pages are read and the photos drawn", async () => {
  const photo = await jpeg(4032, 3024);
  const pages = await pagesOf(file_({ text: "Kaltmiete: 890" }, ...[1, 2, 3].map((n) => ({ image: photo, text: "Bild " + n }))), 4);
  assert.deepEqual(pages.map((p) => p.words[0].text), ["Kaltmiete: 890", "Bild 1", "Bild 2", "Bild 3"]);
  assert.deepEqual(answers(pages.slice(1)), [PICTURE, PICTURE, PICTURE]);
});

// BH-006
test("JPEG scans are drawn: three in colour at 300 dpi, one in colour at 600 dpi", async () => {
  const at300 = await jpeg(2480, 3508);
  // one picture object for each page, as three scans are
  assert.equal(drawnAll(await pagesOf(file_({ image: at300 }, { image: [...at300] }, { image: [...at300] }), 3)), 3);
  assert.equal(drawnAll(await pagesOf(file_({ image: await jpeg(4960, 7016) }), 1)), 1);
});

// BH-006
test("grey scans at 300 dpi are drawn, as JPEG and as plain pixels, with a text page in front too", async () => {
  const flate = [2480, 3508, "DeviceGray", "FlateDecode", deflateSync(Buffer.alloc(2480 * 3508, 90))];
  for (const image of [greyJpeg(2480, 3508), flate]) {
    assert.equal(drawnAll(await pagesOf(file_(...Array(3).fill({ image })), 3)), 3);
    assert.equal(drawnAll(await pagesOf(file_({ text: "Zimmer: 2" }, ...Array(3).fill({ image })), 4)), 3);
  }
});

// BH-006
test("a page over the budget never loses the text of the other pages, before it or after it", async () => {
  // its text is nothing, its list of operators is over the cap
  const bomb = { content: ["/Filter /FlateDecode", deflateSync(bytesOf("0 0 m 9 9 l S\n".repeat(600000)))] };
  for (const order of [[{ text: "Zimmer: 2" }, bomb, { text: "Seite 3" }], [bomb, { text: "Zimmer: 2" }, { text: "Seite 3" }]]) {
    const pages = await pagesOf(file_(...order), 3, { deadline: FAR });
    assert.deepEqual(pages.flatMap((p) => p.words.map((w) => w.text)), ["Zimmer: 2", "Seite 3"]);
    assert.deepEqual(answers([pages[order.indexOf(bomb)]]), [[false, "too large"]]);
  }
});

/** The installed library, whose page `n` never finishes what `method` gives. */
const stalls = (n, method) => installed("pdf.mjs",
  'import * as real from "' + new URL("pdf.mjs", LEGACY).href + '";\n' +
  "export function getDocument(source) { const task = real.getDocument(source); return { promise: task.promise.then((doc) => ({ numPages: doc.numPages, canvasFactory: doc.canvasFactory,\n" +
  "  getPage: async (n) => { const page = await doc.getPage(n); if (n === " + n + ") page." + method + " = () => " +
  (method === "render" ? "({ promise: new Promise(() => setInterval(() => {}, 1000)) })" : "new Promise(() => setInterval(() => {}, 1000))") + "; return page; } })) }; }\n");

// BH-006
test("a deadline in the pages after the third picture keeps the text and the pictures", async () => {
  const bytes = sheets(IMAGE, IMAGE, IMAGE, DRAWN, STAMPED);
  const pages = await pagesOf(bytes, 5, { lib: stalls(4, "getOperatorList"), deadline: 4000 });
  assert.deepEqual(answers(pages), [PICTURE, PICTURE, PICTURE, NOT_PLAIN, NOT_PLAIN]);
  assert.deepEqual(pages[4].words.map((w) => w.text), ["Scan"]);
});

// BH-006
test("a deadline while a picture is made keeps the text and the pictures before it", async () => {
  for (const method of ["getOperatorList", "render"]) {
    const pages = await pagesOf(sheets(IMAGE, IMAGE, "BT /F 11 Tf 60 20 Td (Zimmer) Tj ET " + DRAWN), 3, { lib: stalls(2, method), deadline: 4000 });
    assert.deepEqual(answers(pages.slice(0, 2)), [PICTURE, [false, "took too long"]], method);
    assert.deepEqual(pages[2].words.map((w) => w.text), ["Zimmer"]);
  }
  // with nothing read and nothing drawn the file is refused as before
  await refused(sheets(IMAGE), "took too long", { lib: stalls(1, "getOperatorList"), deadline: 4000 });
});

// ---------------------------------------------------------------- the findings of review round 5 (lead's rulings, 28 December 12:40)

// BH-006
test("a one-image page as macOS writes it, with a rendering intent, is a plain scan", async () => {
  const [page] = await pagesOf(sample("q Q q /Perceptual ri q 595 0 0 842 0 0 cm /P Do Q Q"), 1);
  assert.equal(page.no, null);
  assert.ok(at(picture(page), 0.5, 0.5) < 30);
});

// BH-006
test("a clip that also fills or strokes is not a plain scan", async () => {
  for (const paint of ["0 0 9 9 re W f ", "0 0 9 9 re W S ", "0 0 9 9 re W* B "]) {
    const [page] = await pagesOf(sample(paint + IMAGE), 1);
    assert.deepEqual([!!page.image, page.no], [false, REASON], paint);
  }
});

// BH-006
test("the filter that draws leaves out a filled clip that the checked list did not hold", async () => {
  // the list that is checked has lost its colour, clip and fill; what is drawn from has them
  const lib = installed("pdf.mjs",
    'import * as real from "' + new URL("pdf.mjs", LEGACY).href + '";\n' +
    "export function getDocument(source) { const task = real.getDocument(source); return { promise: task.promise.then((doc) => ({ numPages: doc.numPages, canvasFactory: doc.canvasFactory,\n" +
    "  getPage: async (n) => { const page = await doc.getPage(n), list = page.getOperatorList.bind(page);\n" +
    "    page.getOperatorList = async (o) => { const { fnArray, argsArray } = await list(o); const kept = ['save', 'restore', 'transform', 'dependency', 'paintImageXObject'].map((n) => real.OPS[n]), keep = (_, i) => kept.includes(fnArray[i]);\n" +
    "      return { fnArray: fnArray.filter(keep), argsArray: argsArray.filter(keep) }; }; return page; } })) }; }\n");
  // a white scan: a fill that got through would be black, as no colour operator is drawn
  const bytes = onePage("/XObject << /P 5 0 R >>", ["", bytesOf(IMAGE + " 0 0 595 842 re W f")],
    ["/Type /XObject /Subtype /Image /ColorSpace /DeviceGray /BitsPerComponent 8 /Width 8 /Height 8", Buffer.alloc(64, 255)]);
  const [page] = await pagesOf(bytes, 1, { lib });
  assert.ok(at(picture(page), 0.5, 0.5) > 225, "the fill is in the picture");
});

const junk = Buffer.from(Array.from({ length: 300 }, (_, i) => (i * 37 + 11) & 255));
/** An image that pdf.js cannot decode, by what is wrong with it. */
const broken = (entries, data = junk) => ["/Type /XObject /Subtype /Image /ColorSpace /DeviceGray /BitsPerComponent 8 /Width 64 /Height 64 " + entries, data];
const BROKEN = {
  jpeg: broken("/Filter /DCTDecode"), jpx: broken("/Filter /JPXDecode"), jbig2: broken("/Filter /JBIG2Decode /BitsPerComponent 1"),
  flate: broken("/Filter /FlateDecode"), filter: broken("/Filter /FooDecode"), space: broken("/ColorSpace /Nope"),
  size: broken("/Width 0"), "not a stream": "<< /Subtype /Image >>",
};
/** Pages that each paint the same image, object 3. */
const same = (image, count) => pdfOf(["<< /Type /Catalog /Pages 2 0 R >>",
  "<< /Type /Pages /Kids [" + Array.from({ length: count }, (_, i) => 4 + i + " 0 R").join(" ") + "] /Count " + count + " >>", image,
  ...Array(count).fill(pageOf(0, "/XObject << /P 3 0 R >>", 4 + count)), ["", bytesOf(IMAGE)]]);

// BH-006
test("a scan whose image cannot be decoded has no picture and says why, never blank paper", async () => {
  for (const [what, image] of Object.entries(BROKEN)) {
    const [page] = await pagesOf(same(image, 1), 1);
    assert.deepEqual([!!page.image, page.no], [false, REASON], what);
  }
});

// BH-006
test("pages that share an image which cannot be decoded each say why; a good page after them is drawn", async () => {
  for (const what of ["jpeg", "flate", "space"]) {
    const pages = await pagesOf(same(BROKEN[what], 3), 3);
    assert.deepEqual(answers(pages), Array(3).fill(NOT_PLAIN), what);
  }
  const mixed = pdfOf(["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [5 0 R 6 0 R] /Count 2 >>", BROKEN.jpeg, grey(8, 8),
    pageOf(0, "/XObject << /P 3 0 R >>", 7), pageOf(1, "/XObject << /P 4 0 R >>", 7), ["", bytesOf(IMAGE)]]);
  assert.deepEqual(answers(await pagesOf(mixed, 2)), [NOT_PLAIN, PICTURE]);
});

// BH-006
test("an image over the size limit says too large on its page", async () => {
  const pages = await pagesOf(file_({ text: "Zimmer: 2" }, { image: [7000, 7000, "DeviceGray", "FlateDecode", deflateSync(Buffer.alloc(7000 * 7000))] }), 2);
  assert.deepEqual(answers([pages[1]]), [[false, "too large"]]);
});

/** Every pixel of the picture is as dark as the scan under it. */
const black = ({ data }) => data.every((v, i) => i % 4 === 3 || v < 30);

// BH-006
test("a stamp over a black scan stays out of the picture", async () => {
  const [page] = await pagesOf(sample(IMAGE + " BT /F 300 Tf 1 g 20 300 Td (MMM) Tj ET"), 1);
  assert.deepEqual([page.no, page.words.map((w) => w.text)], [null, ["MMM"]]);
  assert.ok(black(page.image), "the stamp is in the picture");
});

// BH-006
test("a Type3 glyph, which may hold any drawing, stays out of the picture of a black scan", async () => {
  const bytes = onePage("/XObject << /P 5 0 R >> /Font << /T 6 0 R >>", ["", bytesOf(IMAGE + " BT /T 300 Tf 20 300 Td (AA) Tj ET")], grey(8, 8),
    "<< /Type /Font /Subtype /Type3 /FontBBox [0 0 1000 1000] /FontMatrix [0.001 0 0 0.001 0 0] /CharProcs << /A 7 0 R >> /Encoding << /Differences [65 /A] >> /FirstChar 65 /LastChar 65 /Widths [1000] /Resources << >> >>",
    ["", bytesOf("1000 0 d0 1 g 0 0 1000 1000 re f")]);
  const [page] = await pagesOf(bytes, 1);
  assert.deepEqual([page.no, page.words.map((w) => w.text)], [null, ["AA"]]);
  assert.ok(black(page.image), "the glyph is in the picture");
});

/** The installed library, whose every page first takes `bytes` of a typed array. */
const taking = (bytes) => installed("pdf.mjs",
  'import * as real from "' + new URL("pdf.mjs", LEGACY).href + '";\n' +
  "export function getDocument(source) { const task = real.getDocument(source); return { promise: task.promise.then((doc) => ({ numPages: doc.numPages, canvasFactory: doc.canvasFactory,\n" +
  "  getPage: (n) => { try { new Uint8Array(" + bytes + "); } catch {} return doc.getPage(n); } })) }; }\n");

// BH-006
test("one page may take just under 900 MB, not more; the file just under 2.5 GB, not more", async () => {
  const pages = (n) => rawPdf(Array.from({ length: n }, () => ({ text: [[60, 700, "Seite"]] })));
  await pagesOf(pages(1), 1, { lib: taking(890e6) });
  await refused(pages(1), "too large", { lib: taking(901e6) });
  // three pages that are each under the page's limit
  await pagesOf(pages(3), 3, { lib: taking(820e6) });
  await refused(pages(3), "too large", { lib: taking(840e6) });
});

// BH-006
test("a canvas may hold 160 MB and not more; canvases that are destroyed do not add up", async () => {
  const bytes = await makePdf(listing), make = (w, h) => "new source.CanvasFactory().create(" + w + ", " + h + ")";
  await pagesOf(bytes, 1, { lib: asking(make(6324, 6324)) });
  await refused(bytes, "too large", { lib: asking(make(6325, 6325)) });
  await pagesOf(bytes, 1, { lib: asking("const f = new source.CanvasFactory(); for (let i = 0; i < 10; i++) f.destroy(f.create(6000, 6000))") });
  await refused(bytes, "too large", { lib: asking("const f = new source.CanvasFactory(); for (let i = 0; i < 7; i++) f.create(6000, 6000)") });
});

// BH-006
test("under a stamp the picture is drawn from an image over half the sheet, not from a smaller one", async () => {
  const stamp = " BT /F 11 Tf 60 20 Td (Scan) Tj ET", over = (h) => "q 595 0 0 " + h + " 0 0 cm /P Do Q";
  assert.ok((await pagesOf(sample(over(421) + stamp), 1))[0].image, "half the sheet");
  // 40 %, just under half, and a small image after a large transform that was restored
  for (const content of [over(337), over(420), "q 2000 0 0 2000 0 0 cm Q q 50 0 0 50 0 0 cm /P Do Q"]) {
    const [page] = await pagesOf(sample(content + stamp), 1);
    assert.deepEqual([!!page.image, page.no], [false, null], content);
  }
});

// BH-006
test("the module and the README say what is counted and what a small hostile file can take", () => {
  for (const file of [MODULE, new URL("../README.md", import.meta.url)]) {
    const said = readFileSync(file, "utf8").replace(/\n\/\/ /g, " ");
    assert.match(said, /while it opens, reads and lists the file/i);
    assert.match(said, /a file of under 1 KB can make the reading use about 3\.7 GB for up to 8 s \(measured in Node\)/i);
    assert.match(said, /typed arrays made with .?new/i);
  }
});

// last, so that the memory it takes is not in another test's measure. No memory bound: the lead accepts it (stated risk)
test("one string of 100 MB in a file under 1 KB ends within the deadline as too large or too slow; its memory has no bound", async () => {
  const parts = [bytesOf("BT /F 11 Tf 60 700 Td ("), ...Array(100).fill(Buffer.alloc(1e6, "a")), bytesOf(") Tj ET")], out = [];
  for await (const part of Readable.from(parts).pipe(createDeflate({ level: 9 })).pipe(createDeflate({ level: 9 }))) out.push(part);
  const bytes = onePage("/Font << /F 5 0 R >>", ["/Filter [/FlateDecode /FlateDecode]", Buffer.concat(out)], "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  assert.ok(bytes.length < 1024, bytes.length + " bytes");
  const began = Date.now(), got = await read(bytes);
  assert.ok(Date.now() - began < DEADLINE + 5000, "took " + (Date.now() - began) + " ms");
  assert.ok(got.no === "took too long" || got.no === "too large", got.no);
});
