// The staged site in headless Chrome, served with its own _headers on a port of this machine: the start page, the OCR
// worker and pdf.js. Run it through readers_host.1of1.spec.mjs. Fails without FLATWING_KIT (D-127); skips without Chrome or a local port.
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import test from "./browser_part_test.mjs";
import { chromePath, startChrome } from "../scripts/check_view.mjs";
import { LIMIT, applying, sleep, staged } from "./readers_stage.mjs";

const HEAVY = /(^|\/)js\/vendor\/(ocr|pdf)\/|(^|\/)plan-reader\/(sheet|pdf)\//;

// ---------------------------------------------------------------- in Chrome, with the real headers

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".wasm": "application/wasm" };

/** The staged folder in headless Chrome on a port of this machine, with the headers its _headers file gives each path. */
async function browser(t) {
  assert.ok(process.env.FLATWING_KIT && existsSync(process.env.FLATWING_KIT), "FLATWING_KIT is not set to the challenge kit: these cases fail without it and do not skip");
  if (!chromePath()) return t.skip("Chrome is not on this machine");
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

// An invented listing at a public Berlin street, as a one page PDF (WinAnsi, so that "ä" is one byte).
const LISTING_LINES = ["2-Zimmer-Wohnung", "Karl-Marx-Allee 90", "10243 Berlin", "Kaltmiete: 900 \\200", "Warmmiete: 1100 \\200", "Wohnfl\\344che: 61 m2"];
function pdfListing() {
  const stream = `BT /F1 14 Tf 60 760 Td ${LISTING_LINES.map((line) => `(${line}) Tj 0 -24 Td`).join(" ")} ET`;
  const objects = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", "<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>", `<</Length ${stream.length}>>stream\n${stream}\nendstream`, "<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>"];
  let text = "%PDF-1.4\n";
  const at = objects.map((object, i) => { const here = text.length; text += `${i + 1} 0 obj\n${object}\nendobj\n`; return here; });
  return text + `xref\n0 6\n0000000000 65535 f \n${at.map((n) => String(n).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${text.length}\n%%EOF\n`;
}

// BH-258: "the facts show" means the flat page, not the row.
test("BH-258 a read PDF's rent, size and rooms stand on the flat page after Search and See this flat", LIMIT, async (t) => {
  const page = await browser(t);
  if (!page) return;
  const shown = await page.call(`async () => {
    // Nothing leaves the machine: the register and every other site get a stand-in answer.
    const real = window.fetch, house = { geometry: { type: "Point", coordinates: [392000, 5819000] }, properties: { adressid: "a1", str_name: "Karl-Marx-Allee", hnr: 90, plz: "10243", ort_name: "Friedrichshain", plr_nr: "02100101" } };
    window.fetch = (url, options) => (new URL(url, location.href).origin === location.origin ? real(url, options) : Promise.resolve(Response.json(String(url).includes("gdi.berlin.de") ? { features: [house] } : {})));
    const wait = async (what) => { for (let i = 0; i < 600; i++) { const found = what(); if (found) return found; await new Promise((done) => setTimeout(done, 100)); } throw new Error("not there: " + what + " in " + document.body.innerText.slice(0, 400)); };
    const files = new DataTransfer();
    files.items.add(new File([new TextEncoder().encode(${JSON.stringify(pdfListing())})], "listing.pdf", { type: "application/pdf" }));
    const box = document.querySelector("#files");
    box.files = files.files;
    box.dispatchEvent(new Event("change", { bubbles: true }));
    await wait(() => /Address found/.test(document.querySelector("#land .row")?.innerText ?? ""));
    document.querySelector("#q").closest("form").requestSubmit();
    (await wait(() => document.querySelector('[data-action="see-flat"]'))).click();
    await wait(() => document.querySelector("#pages .nine"));
    await new Promise((done) => setTimeout(done, 1000));
    return document.querySelector("#pages .page").innerText;
  }`);
  for (const fact of [/1,100 €/, /61 m²/, /2 rooms/]) assert.match(shown, fact);
});
