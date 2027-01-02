// Waiting tests of item 3, the readers on the page (BH-250 to BH-257). API: _preview-keep/phase/api-t4.md.
// The readers are stand-ins with invented answers: no pdf.js, no OCR, no Chrome, no network.
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { test } from "../../../scripts/waiting.mjs";
import { createState } from "../js/ui/store.js";

const SITE = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, SITE), "utf8");
// sites/flatwing/licences is where the plan-host branch keeps the texts.
const LICENCE = existsSync(new URL("licences/readers/libtiff.txt", SITE));
const readers = () => import("../js/ui/read_file.js");
const rowsModule = () => import("../js/ui/rows.js");
const rowHtml = async () => (await import("../js/ui/views/rows.js")).rowView;
const words = (html) => String(html).replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const buttons = (html) => [...String(html).matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map(([, attrs, inside]) => ({ attrs, text: words(inside) }));

const picture = (width) => ({ width, height: 1, data: new Uint8ClampedArray(width * 4).fill(255) });
const file = (name, type) => new File([`invented bytes of ${name}`], name, { type });
const textPage = (image = null) => ({ width: 595, height: 842, text: true, words: [{ text: "Invented listing", box: [0, 0, 9, 9], confidence: 100 }], image, no: null });
const scanPage = (image) => ({ width: 595, height: 842, text: false, words: [], image, no: null });
const listing = ({ flat = {}, both = {}, streets = [] } = {}) => ({ place: {}, flat, from: {}, both, suggestedAddresses: streets.map((text) => ({ text })) });
const fact = (value, sure) => ({ value, reading: sure ? "sure" : "read", join: "label", sure, box: [0, 0, 9, 9] });
const sheet = (facts = {}, no = null) => ({ no, flat: null, frames: {}, rooms: [], roomsComplete: false, facts, map: null, north: null });

/** Stand-ins for the readers, and the names of those that were called. */
function standIns({ pdf = { no: null, pages: [textPage()] }, listed = listing(), read: onSheet = sheet(), pictures = true, walls = () => true } = {}) {
  const calls = [], got = {};
  const note = (name, value, given) => async (first) => {
    calls.push(name);
    got[name] = first;
    return given ?? value;
  };
  return {
    calls, got, pictures,
    findWalls: async (image) => walls(image),
    // As BH-300: each picture is handed on before the next one is made, and `true` stops the search.
    readPdf: async (bytes, options = {}) => {
      calls.push("readPdf");
      got.readPdf = bytes;
      got.pdfOptions = options;
      for (const page of pdf.pages) if (page.image && (await options.onPicture?.(page.image)) === true) break;
      return pdf;
    },
    readListing: (pages) => (calls.push("readListing"), listed),
    readSheet: note("readSheet", onSheet),
    decode: note("decode", picture(7)),
  };
}
const readWith = async (input, given) => (await readers()).readFlatFile(input, given);

test("BH-250 a word of the description or the size of a terrace is no fact of the flat", async () => {
  const read = (...lines) => readWith(file("print.pdf", "application/pdf"), standIns({ pdf: { no: null, pages: [{ ...textPage(), words: lines.map((text, i) => ({ text, box: [0, i * 20, 100, i * 20 + 10], confidence: 100 })) }] } }));
  for (const lines of [["Im EG ist eine Bäckerei.", "Terrasse 15 m²"], ["Balkon ca. 6 m²", "Im Erdgeschoss ist ein Café."], ["Schlafzimmer mit 14 m²", "15 m² Terrasse"], ["Keller: 5 m²"]]) {
    const { facts } = await read(...lines);
    assert.deepEqual([facts.floor, facts.size], [undefined, undefined], lines.join(" / "));
  }
  for (const [lines, floor, size] of [[["Etage: EG", "Wohnfläche: 64 m²"], 0, 64], [["Erdgeschosswohnung im EG mit Terrasse 15 m²", "2 Zimmer, 56 m²"], 0, 56], [["56 m² Wohnung mit Balkon"], undefined, 56], [["Balkon Wohnfläche: 71 m²"], undefined, 71], [["Etage", "Erdgeschoss"], 0, undefined]]) {
    const { facts } = await read(...lines);
    assert.deepEqual([facts.floor, facts.size], [floor, size], lines.join(" / "));
  }
});

test("BH-250 one function takes a file and gives the facts, the streets, the floor plan picture and the reason", async () => {
  const text = standIns({ listed: listing({ flat: { rent: 700, size: 60 }, streets: ["Karl-Marx-Allee 90, 10243 Berlin"] }) });
  const first = await readWith(file("listing.pdf", "application/pdf"), text);
  assert.deepEqual(text.calls, ["readPdf", "readListing"]);
  assert.ok(text.got.readPdf instanceof Uint8Array);
  assert.equal(new TextDecoder().decode(text.got.readPdf), "invented bytes of listing.pdf");
  assert.deepEqual([first.facts, first.streets, first.plan, first.why], [{ rent: 700, size: 60, address: "Karl-Marx-Allee 90, 10243 Berlin" }, [], null, null]);
  assert.equal(first.text, "Invented listing");

  const drawn = picture(3), two = ["Karl-Marx-Allee 90", "Karl-Marx-Allee 92"];
  const mixed = standIns({ pdf: { no: null, pages: [textPage(), textPage(drawn)] }, listed: listing({ streets: two }) });
  const second = await readWith(file("with-plan.pdf", "application/pdf"), mixed);
  assert.deepEqual(mixed.calls, ["readPdf", "readListing"], "a plan on a page with text needs no OCR");
  assert.deepEqual([second.plan, second.streets, second.facts.address], [drawn, two, undefined]);
  assert.equal(second.text, "Invented listing\n\nInvented listing", "the pages' words, joined by an empty line");

  const scanned = picture(5);
  const scan = standIns({ pdf: { no: null, pages: [scanPage(scanned)] }, read: sheet({ size: fact(64.5, true), address: fact("Papierweg 8, 10999 Berlin", false) }) });
  const third = await readWith(file("scan.pdf", "application/pdf"), scan);
  assert.ok(scan.calls.includes("readSheet"));
  assert.deepEqual(scan.got.readSheet, scanned);
  assert.deepEqual([third.plan, third.facts, third.streets], [scanned, { size: 64.5 }, ["Papierweg 8, 10999 Berlin"]]);

  for (const input of [file("sheet.png", "image/png"), file("photo.jpg", "image/jpeg")]) {
    const image = standIns({ read: sheet({ rooms: fact(2, true) }) });
    const got = await readWith(input, image);
    assert.deepEqual(image.calls, ["decode", "readSheet"], input.name);
    assert.equal(image.got.decode, input);
    assert.deepEqual(got.facts, { rooms: 2 });
  }

  const locked = await readWith(file("locked.pdf", "application/pdf"), standIns({ pdf: { no: "password", pages: [] } }));
  assert.match(locked.why, /password/i);
  const broken = await readWith(file("broken.pdf", "application/pdf"), { ...standIns(), readPdf: async () => { throw new Error("broken"); } });
  assert.ok(broken.why, "it never throws: it gives the reason");
  assert.deepEqual([broken.facts, broken.plan], [{}, null]);

  const { PICTURE_MS, FILE_MS, readFlatFile } = await readers();
  assert.deepEqual([PICTURE_MS, FILE_MS], [5000, 60000]);
  const pdfOf = (pictures, findWalls) => {
    const seen = { walls: [], answers: [], options: null, busy: 0, most: 0 };
    return {
      seen,
      readers: {
        ...standIns(),
        findWalls: async (image) => {
          seen.walls.push(image.width);
          seen.most = Math.max(seen.most, ++seen.busy);
          try { return await findWalls(image); } finally { seen.busy--; }
        },
        readPdf: async (bytes, options) => {
          seen.options = options;
          const pages = [];
          for (const image of pictures) {
            pages.push(textPage(image));
            const stop = await options.onPicture(image);
            seen.answers.push(stop);
            if (stop === true) break;
          }
          return { no: null, pages };
        },
      },
    };
  };
  const [photo1, photo2, drawing, more] = [picture(11), picture(12), picture(13), picture(14)];
  const planned = pdfOf([photo1, photo2, drawing, more], async (image) => image.width >= 13);
  const withPlan = await readFlatFile(file("photos-then-plan.pdf", "application/pdf"), planned.readers);
  assert.deepEqual(withPlan.plan, drawing);
  assert.equal(withPlan.pictures, undefined);
  assert.deepEqual(planned.seen.walls, [11, 12, 13], "each once, never the fourth");
  assert.equal(planned.seen.most, 1, "never two at a time");
  assert.equal(planned.seen.answers.at(-1), true);
  assert.equal(planned.seen.answers.length, 3);
  assert.equal(planned.seen.options.deadline, FILE_MS);

  const none = pdfOf([photo1, photo2, more], async () => false);
  const without = await readFlatFile(file("photos.pdf", "application/pdf"), none.readers);
  assert.equal(without.plan, null);
  assert.equal(without.pictures?.length, 3);

  const stuck = pdfOf([photo1, drawing], async (image) => (image.width === 11 ? new Promise(() => {}) : true));
  const late = await readFlatFile(file("stuck.pdf", "application/pdf"), stuck.readers, { pictureMs: 20, fileMs: 1234 });
  assert.deepEqual(late.plan, drawing);
  assert.equal(stuck.seen.options.deadline, 1234);
});

/** What the module at a site path loads at once: its static imports, and theirs. */
function loadedAtStart(entry) {
  const seen = new Set();
  const walk = (url) => {
    if (seen.has(url.href) || !existsSync(url)) return;
    seen.add(url.href);
    for (const [, from] of readFileSync(url, "utf8").matchAll(/^\s*(?:import|export)\b(?:[^"';]*?\bfrom)?\s*["'](\.[^"']+)["']/gm)) walk(new URL(from, url));
  };
  walk(new URL(entry, SITE));
  return [...seen];
}
const READER_FILE = /read_pdf|read_sheet|sheet\/ocr|pdf(\.worker)?(\.min)?\.mjs|tesseract|traineddata/;

test("BH-251 no reader file is named at the start, and every address of one is on our own host", async () => {
  const { READER_PATHS } = await readers();
  assert.deepEqual(Object.keys(READER_PATHS.pdf).sort(), ["lib", "wasm", "worker"]);
  assert.deepEqual(Object.keys(READER_PATHS.ocr).sort(), ["core", "lang", "lib", "worker"]);
  for (const path of [...Object.values(READER_PATHS.pdf), ...Object.values(READER_PATHS.ocr)]) assert.match(path, /^(\.\/|\/(?!\/))/, path);
  const page = read("index.html");
  assert.doesNotMatch(page, READER_FILE);
  const scripts = [...page.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map(([, src]) => src);
  const loaded = scripts.flatMap(loadedAtStart);
  assert.ok(loaded.length > 1, "the walk found the page's modules");
  assert.deepEqual(loaded.filter((url) => READER_FILE.test(url)), []);
  for (const name of readdirSync(new URL("js", SITE), { recursive: true })) {
    if (name.endsWith(".js") && !name.startsWith("vendor")) assert.doesNotMatch(read(`js/${name}`), /jsdelivr|unpkg\.com|cdnjs|projectnaptha/, name);
  }
});

test("BH-252 while a file is read the row says the step and offers Stop, and after Stop no fact is shown", async () => {
  const { readingRow, stopRow } = await rowsModule();
  const rowView = await rowHtml();
  const stop = new AbortController(), steps = [];
  let told;
  const given = standIns({ pdf: { no: null, pages: [scanPage(picture(5))] } });
  given.readSheet = (image, { signal } = {}) => {
    told = signal;
    stop.abort();
    return new Promise(() => {});
  };
  const got = await readWith(file("scan.pdf", "application/pdf"), { ...given, signal: stop.signal, onStep: (step) => steps.push(step) });
  assert.equal(told?.aborted, true, "the reader was told to stop");
  assert.deepEqual([got.facts, got.streets, got.plan], [{}, [], null]);
  assert.ok(steps.length >= 1 && steps.every((step) => typeof step === "string" && step.trim()));

  const state = readingRow(createState(), "scan.pdf", steps.at(-1));
  const [row] = state.rows;
  const during = rowView(row);
  assert.ok(words(during).includes(steps.at(-1)));
  assert.deepEqual(buttons(during).filter((b) => b.attrs.includes('data-action="stop"')).map((b) => b.text), ["Stop"]);
  const [stopped] = stopRow(state, row.id).rows;
  const after = rowView(stopped);
  assert.ok(!after.includes('data-action="stop"'));
  assert.ok(!words(after).includes(steps.at(-1)));
  assert.doesNotMatch(words(after), /address and floor plan|m²|€/i);
});

/** The directives of each block of _headers that sends a Content-Security-Policy, by path. */
const policies = () => Object.fromEntries(read("_headers").split(/^(?=\/)/m).flatMap((block) => {
  const line = /Content-Security-Policy: (.+)/.exec(block)?.[1];
  return line ? [[block.split("\n")[0].trim(), Object.fromEntries(line.split(";").map((part) => part.trim().split(/\s+/)).map(([name, ...values]) => [name, values]))]] : [];
}));
const OCR_WORKER = "/js/vendor/ocr/worker.min.js";

test("BH-253 'wasm-unsafe-eval' stands only in the policy of the OCR worker's own response", () => {
  const all = policies();
  assert.deepEqual(all[OCR_WORKER], { "default-src": ["'none'"], "script-src": ["'self'", "'wasm-unsafe-eval'"], "connect-src": ["'self'"], "worker-src": ["'self'"] }, `the whole policy of ${OCR_WORKER}`);
  const block = read("_headers").split(/^(?=\/)/m).filter((b) => b.split("\n")[0].trim() === OCR_WORKER);
  assert.equal(block.join("").match(/^\s+Content-Security-Policy:/gm)?.length, 1, "one policy line");
  for (const path of ["/", "/index.html"]) {
    assert.equal(all[path]["script-src"].length, 2);
    assert.equal(all[path]["script-src"][0], "'self'");
    assert.match(all[path]["script-src"][1], /^'sha256-[^']+'$/);
  }
  for (const [path, policy] of Object.entries(all)) {
    const values = Object.values(policy).flat();
    if (path !== OCR_WORKER) assert.ok(!values.includes("'wasm-unsafe-eval'"), path);
    assert.ok(!values.includes("'unsafe-eval'"), path);
  }
});

test("BH-254 what is not sure is shown as not sure, and an unsharp picture asks for the address", async () => {
  const { fileRow } = await rowsModule();
  const rowView = await rowHtml();
  const shown = (result) => rowView(fileRow(createState(), "file.pdf", { facts: {}, unsure: {}, streets: [], plan: null, why: null, ...result }).rows[0]);

  const listed = standIns({ listed: listing({ both: { size: [64.5, 81.5] } }) });
  const two = await readWith(file("two.pdf", "application/pdf"), listed);
  assert.deepEqual([two.facts.size, two.unsure.size], [undefined, [64.5, 81.5]]);
  assert.match(words(shown(two)), /(size|living area|m²)[^.]*not sure|not sure[^.]*(size|living area|m²)/i);

  const street = shown({ streets: ["Karl-Marx-Allee 90"] });
  assert.match(words(street), /which (address|street)|not sure/i);
  assert.doesNotMatch(words(street), /address (and floor plan )?found/i);
  assert.ok(buttons(street).some((b) => b.text === "Karl-Marx-Allee 90"), "the guess is a button to press, not a fact");

  const blurred = await readWith(file("blurred.jpg", "image/jpeg"), standIns({ read: sheet() }));
  assert.deepEqual([blurred.facts, blurred.streets], [{}, []]);
  const unsharp = words(shown(blurred));
  assert.match(unsharp, /address/i);
  assert.match(unsharp, /floor plan needs a look/i);
  assert.doesNotMatch(unsharp, /address (and floor plan )?found/i);
});

test("BH-255 the file and its whole text are kept nowhere and sent nowhere", async (t) => {
  const sent = t.mock.method(globalThis, "fetch", async () => { throw new Error("nothing is sent"); });
  const { fileRow } = await rowsModule();
  const { write } = await import("../js/keep.js");
  const MARK = "invented sentence that only this file holds";
  const page = textPage();
  page.words = [{ text: MARK, box: [0, 0, 9, 9], confidence: 100 }];
  const given = standIns({ pdf: { no: null, pages: [page] }, listed: listing({ flat: { rent: 700 } }) });
  const result = await readWith(new File([MARK], "listing.pdf", { type: "application/pdf" }), given);
  const kept = write(fileRow(createState(), "listing.pdf", result), { today: "2026-12-31" });
  assert.ok(!kept.includes(MARK));
  assert.ok(!kept.includes(btoa(MARK)));
  assert.equal(sent.mock.callCount(), 0);
});

test("BH-256 the Rooms step of a flat already holds the floor plan picture of its PDF", async () => {
  const drawn = picture(3);
  const { plan } = await readWith(file("with-plan.pdf", "application/pdf"), standIns({ pdf: { no: null, pages: [textPage(drawn)] }, pictures: false }));
  assert.deepEqual(plan, drawn);
  const { createStep } = await import("../js/ui/plan.js");
  const loaded = [];
  const step = createStep({
    load: async () => ({ mountPlanStep: () => ({ setSize() {}, load: async (blob, how) => loaded.push([blob, how]) }) }),
    box: () => ({}),
    onFlat: () => {},
    pictureOf: (id) => (id === "added-1" ? plan : null),
    toBlob: async (image) => ({ blobOf: image }),
  });
  const host = { replaceChildren() {} };
  await step.show(host, { id: "added-1", size: 60 });
  assert.deepEqual(loaded, [[{ blobOf: plan }, { kind: "scan" }]]);
  await step.show(host, { id: "added-1", size: 60 });
  await step.show(host, { id: "added-2", size: 60 });
  assert.equal(loaded.length, 1, "once, and only for the flat of that file");
});

test("BH-257 without libtiff's licence file pictures are not offered, and a PDF is read all the same", async () => {
  const { PICTURES } = await readers();
  assert.equal(PICTURES, LICENCE);
  const { startView } = await import("../js/ui/views/start.js");
  const start = startView(createState(), { modelReads: false });
  const fields = start.match(/<input\b[^>]*type="file"[^>]*>/g) ?? [];
  assert.ok(fields.length, "a file field");
  for (const field of fields) {
    assert.match(field, /accept="[^"]*pdf/i);
    assert.equal(/accept="[^"]*(image|png|jpe?g)/i.test(field), LICENCE, field);
  }
  const { READERS } = await import("../copy-readers.mjs");
  assert.ok(READERS.some((path) => path.includes("pdf")));
  assert.equal(READERS.some((path) => /ocr|tesseract|traineddata/.test(path)), LICENCE);
  if (LICENCE) return assert.match(words(start), /PDF or photo/);
  assert.doesNotMatch(words(start), /photo|picture/i);
  assert.match(start, /class="[^"]*\bnarrow\b[^"]*"[^>]*>\s*PDF\s*</, "the phone button reads PDF");

  const { fileRow } = await rowsModule();
  const rowView = await rowHtml();
  const dropped = standIns({ pictures: false });
  const result = await readWith(file("sheet.png", "image/png"), dropped);
  assert.deepEqual(dropped.calls, []);
  assert.match(result.why, /pictures cannot be read yet/i);
  assert.match(words(rowView(fileRow(createState(), "sheet.png", result).rows[0])), /pictures cannot be read yet/i);

  const text = standIns({ listed: listing({ flat: { rent: 700 } }), pictures: false });
  assert.deepEqual((await readWith(file("listing.pdf", "application/pdf"), text)).facts, { rent: 700 });
  const drawn = picture(5);
  const scan = standIns({ pdf: { no: null, pages: [scanPage(drawn)] }, pictures: false });
  const scanned = await readWith(file("scan.pdf", "application/pdf"), scan);
  assert.ok(!scan.calls.includes("readSheet"), "no printed words are read from a picture");
  assert.deepEqual(scanned.plan, drawn);
});

// No BH id in this name: BH-252 is still on the waiting list, for the row.
test("after Stop during the search for the plan no words reading starts and no step follows", async () => {
  for (const input of [file("photo.jpg", "image/jpeg"), file("scan.pdf", "application/pdf")]) {
    const stop = new AbortController(), after = [];
    const given = standIns({ pdf: { no: null, pages: [scanPage(picture(5))] }, walls: () => (stop.abort(), new Promise(() => {})) });
    await readWith(input, { ...given, signal: stop.signal, onStep: (step) => stop.signal.aborted && after.push(step) });
    await new Promise((done) => setTimeout(done, 20)); // the stopped reading runs on after the answer
    assert.ok(!given.calls.includes("readSheet"), input.name);
    assert.deepEqual(after, [], input.name);
  }
});

test("BH-250 a PDF with no text and no usable picture says the page's reason", async () => {
  for (const no of ["not a plain scan", "too large"]) {
    const given = standIns({ pdf: { no: null, pages: [{ ...scanPage(null), no }] } });
    assert.equal((await readWith(file("scan.pdf", "application/pdf"), given)).why, no);
  }
});

test("BH-250 a picture's row hears only sentences as steps, also when the words reader tells how far it is", async () => {
  for (const input of [file("photo.jpg", "image/jpeg"), file("scan.pdf", "application/pdf")]) {
    const steps = [];
    const given = standIns({ pdf: { no: null, pages: [scanPage(picture(5))] } });
    given.readSheet = async (image, { onStep } = {}) => {
      onStep?.(sheet({ size: fact(64.5, true) })); // as read_sheet.js: a reading so far
      return sheet();
    };
    await readWith(input, { ...given, onStep: (step) => steps.push(step) });
    assert.ok(steps.includes("Reading the printed words."), input.name);
    assert.deepEqual(steps.filter((step) => typeof step !== "string" || !step.trim()), [], input.name);
  }
});
