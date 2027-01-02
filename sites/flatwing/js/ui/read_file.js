import { OTHER_FLATS, readInput, thisFlat } from "../read_input.js";

// One file of the visitor's, a PDF or a picture, to the facts of one flat (BH-250). Read on the device: nothing of it
// is stored or sent. Every reader is loaded only when a file asks for it (BH-251), and each can be handed in instead.
export const PICTURE_MS = 5000; // the walls check of one picture
export const FILE_MS = 60000; // the whole file
// Printed words are read from a picture only with licences/readers/libtiff.txt, as copy-readers.mjs publishes (BH-257).
export const PICTURES = true;
export const READER_PATHS = {
  pdf: { lib: "./js/vendor/pdf/pdf.min.mjs", worker: "./js/vendor/pdf/pdf.worker.min.mjs", wasm: "./js/vendor/pdf/wasm/" },
  ocr: { lib: "./js/vendor/ocr/tesseract.esm.min.js", worker: "./js/vendor/ocr/worker.min.js", core: "./js/vendor/ocr", lang: "./js/vendor/ocr" },
};

const NO_PICTURES = "pictures cannot be read yet";
const LONG_SIDE = 2200; // px, as readPdf makes its pictures
const MOST_ASKED = 3; // pictures a row asks about
const CHECK_SIDE = 1100; // px, the walls check (measure-4.md)
const MOST_BYTES = 20e6; // as readPdf

/** run(signal), ended after `ms` or when `stop` aborts: the signal is aborted and this throws. */
async function within(ms, stop, run) {
  const late = new AbortController();
  const timer = setTimeout(() => late.abort(), ms);
  const signal = stop ? AbortSignal.any([stop, late.signal]) : late.signal;
  try {
    signal.throwIfAborted(); // stopped before this step: it does not start
    const result = run(signal);
    return await Promise.race([result, new Promise((_, no) => (signal.aborted ? no(signal.reason) : signal.addEventListener("abort", () => no(signal.reason))))]);
  } finally {
    clearTimeout(timer);
  }
}

/** One job in a worker of its own (read_worker.js), which is ended with the answer or the signal. */
function inWorker(job, { signal, onStep } = {}) {
  const worker = new Worker(new URL("./read_worker.js", import.meta.url), { type: "module" });
  return new Promise((done, fail) => {
    signal?.addEventListener("abort", () => fail(signal.reason));
    worker.onerror = fail;
    worker.onmessage = ({ data }) => ("step" in data ? onStep?.(data.step) : "done" in data ? done(data.done) : fail(new Error("not read")));
    worker.postMessage(job);
  }).finally(() => worker.terminate());
}

const onOurHost = (paths) => Object.fromEntries(Object.entries(paths).map(([name, path]) => [name, new URL(path, document.baseURI).href]));

const READERS = {
  readPdf: async (bytes, options) => (await import("../../plan-reader/pdf/read_pdf.js")).readPdf(bytes, { ...READER_PATHS.pdf, ...options }),
  readListing: async (pages) => (await import("../listing_pdf.js")).readListing(pages),
  findWalls: (image, how) => inWorker({ image }, how),
  looksLikePlan: async (image) => (await import("../../plan-reader/ui/plan_math.js")).looksLikePlan(image),
  readSheet: (image, how) => inWorker({ image, ocr: onOurHost(READER_PATHS.ocr), size: how?.size }, how),
  async decode(file) {
    const bitmap = await createImageBitmap(file);
    const f = Math.min(1, LONG_SIDE / Math.max(bitmap.width, bitmap.height));
    const context = new OffscreenCanvas(Math.round(bitmap.width * f), Math.round(bitmap.height * f)).getContext("2d");
    context.drawImage(bitmap, 0, 0, context.canvas.width, context.canvas.height);
    return context.getImageData(0, 0, context.canvas.width, context.canvas.height);
  },
};

/** The plan step's own reading of a picture as a sales sheet (BH-394). `size`: the flat's listed size, if any. */
export const readPlanSheet = (image, { size } = {}) => within(FILE_MS, undefined, (signal) => READERS.readSheet(image, { signal, size }));

async function shrunk(image) {
  const f = CHECK_SIDE / Math.max(image.width, image.height);
  return f < 1 ? (await import("../../plan-reader/sheet/find_flat.js")).resized(image, f) : image;
}

// Where the second pair of two columns begins in one printed line.
const NEXT_PAIR = / (?=(?:Kaltmiete|Nebenkosten|Heizkosten|Gesamtmiete|Kaution(?: o\. Genossenschaftsanteile)?|Etage|Wohnfläche(?: ca\.)?|Nutzfläche(?: ca\.)?|Zimmer|Baujahr|Bezugsfrei ab|Objektzustand|Haustiere):)/g;
const high = (w) => w.box[3] - w.box[1];

/** The words of a page as the page shows them, whatever their order in the file: top to bottom, each printed line from
 *  the left. A gap wider than 8 letter heights ends a line unless a label stands left of it, a unit cut from its figure is joined to it, and two pairs of
 *  one printed line are two lines (BH-386). Icons of a private font are left out. */
function textOf({ words = [] }) {
  const lines = [];
  for (const w of words.filter((x) => /[^\s\u{E000}-\u{F8FF}]/u.test(x.text)).sort((a, b) => a.box[3] - b.box[3])) {
    const line = lines.at(-1);
    if (line && w.box[3] - line[0].box[3] < high(w) / 2) line.push(w); else lines.push([w]);
  }
  return lines.map((line) => line.sort((a, b) => a.box[0] - b.box[0]).map((w, i) => (!i ? "" : w.box[0] - line[i - 1].box[2] > 8 * high(w) && !/:\s*$/.test(line[i - 1].text) ? "\n" : " ") + w.text.trim()).join(""))
    .join("\n").replace(NEXT_PAIR, "\n").replace(/ ²/g, "²"); // "72 m ²", as a print cuts it
}

// A floor field, or the flat's own word for the ground floor.
const GROUND = /^(?:Etage|Geschoss|Stockwerk|floor)\s*:?\s*(?:EG|Erdgeschoss|ground|0)(?![\p{L}\d])|Erdgeschoss-?wohnung/imu;
// The area of a balcony, a terrace, a cellar or a room, never the flat's size: the word and its figure, on one line.
const PART = "(?:(?<!\\p{L})(?:\\p{L}*(?:balkon|terrasse|loggia|keller|garten|küche|\\p{L}zimmer)|abstell\\p{L}*|nutzfläche|bad|flur|diele|balcony|terrace|cellar|bedroom|kitchen)(?!\\p{L}))";
const AREA = "\\d+(?:[.,]\\d+)?\\s*(?:m²|m2|qm)";
const PART_AREA = new RegExp(`${PART}(?:ca\\.|(?!wohnfl)[^\\d\\n.,;]){0,20}${AREA}|${AREA}[^\\S\\n]*(?:große[rsn]?[^\\S\\n]+)?${PART}`, "giu");

// What the text of a file may add to the strict reader's facts.
const FROM_TEXT = ["rent", "service", "heat", "warm", "size", "rooms", "floor", "floors", "ready", "readyWord", "building"];

const empty = () => ({ facts: {}, unsure: {}, streets: [], plan: null, pictures: [], why: null, text: "" });

/** { facts, unsure, streets, plan, pictures, noPlan, sheet, why, text }. `sheet`: the picture of a sales sheet whose table was not read. `pictures` are at most three that look like a plan when
 *  none is the plan, for the row to ask. noPlan: the PDF has pictures and none looks like one ("drawn": it holds a drawing made of lines). It never throws.
 *  `readers.signal` stops the reading, `readers.onStep` hears what is being done. */
export async function readFlatFile(file, readers = {}, { pictureMs = PICTURE_MS, fileMs = FILE_MS } = {}) {
  const use = { ...READERS, pictures: PICTURES, ...readers };
  const { signal: stop, onStep = () => {} } = use;
  const end = Date.now() + fileMs;
  const out = empty();
  const asked = []; // { small, like }: the pictures to ask about

  /** Whether this picture is the plan: the first one with walls. */
  const look = async (image, page) => {
    if (out.plan || stop?.aborted) return true;
    onStep("Looking for the floor plan.");
    const small = await shrunk(image);
    const walls = await within(pictureMs, stop, (signal) => use.findWalls(small, { signal })).catch(() => false);
    if (walls) out.plan = image;
    else {
      // No advert, map or photo of a room is asked about. A file that is one picture, or a scanned page, always is.
      const like = page?.text ? await use.looksLikePlan(small) : Infinity;
      if (like) asked.push({ small, like });
      else out.noPlan = true;
    }
    return walls;
  };
  const readWords = async (image) => {
    if (stop?.aborted) return;
    onStep("Reading the printed words.");
    const sheet = await within(end - Date.now(), stop, (signal) => use.readSheet(image, { signal }));
    out.why = sheet.no;
    // A sheet with printed facts whose table of rooms gave no printed area: the row may ask the AI model for it, on a tap.
    if (Object.keys(sheet.facts).length && !sheet.rooms?.some((room) => room.printed !== undefined)) out.sheet = image;
    for (const [name, { value, sure }] of Object.entries(sheet.facts)) {
      if (sure) out.facts[name] = value;
      else if (name === "address") out.streets = [value];
      else out.unsure[name] = [value];
    }
  };

  const read = async () => {
    if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) {
      if (!/^image\//.test(file.type) && !/\.(png|jpe?g|webp)$/i.test(file.name)) return void (out.why = "not a PDF");
      if (!use.pictures) return void (out.why = NO_PICTURES);
      if (file.size > MOST_BYTES) return void (out.why = "too large");
      const image = await use.decode(file);
      await look(image);
      return readWords(image);
    }
    onStep("Reading the PDF.");
    let scan; // the first page without text: readPdf keeps no picture that it handed on
    const pdf = await use.readPdf(new Uint8Array(await file.arrayBuffer()), {
      deadline: fileMs,
      ends: OTHER_FLATS, // no picture of another flat (BH-381)
      onPicture: (image, page) => {
        if (page && !page.text) scan ??= image;
        return look(image, page);
      },
    });
    if (pdf.no) return void (out.why = pdf.no);
    if (out.noPlan && pdf.pages.some((page) => page.drawn)) out.noPlan = "drawn";
    out.text = pdf.pages.map(textOf).filter(Boolean).join("\n\n");
    if (pdf.pages.some((page) => page.text)) {
      const listing = await use.readListing(pdf.pages);
      out.facts = { ...listing.flat };
      out.unsure = listing.both;
      // What the strict reader did not find is read from the text, as a pasted listing is. Two values: not sure.
      const own = thisFlat(out.text), said = readInput(own.replace(PART_AREA, "")).flat;
      // A "EG" somewhere in the description is the bakery's as often as the flat's.
      if (said.floor === 0 && !GROUND.test(own)) delete said.floor;
      const second = { ...Object.fromEntries(FROM_TEXT.map((name) => [name, said[name]])), year: (await import("../rent_agent.js")).listedYear(own) };
      for (const [name, value] of Object.entries(second)) {
        if (value === undefined || name in out.unsure) continue;
        if (out.facts[name] === undefined) out.facts[name] = value;
        else if (out.facts[name] !== value) { out.unsure[name] = [out.facts[name], value]; delete out.facts[name]; }
      }
      // The whole value of the line, as the strict reader takes it: the heating has no figure of its own.
      if (out.facts.heat === undefined && !out.facts.heatingIn && /^Heizkosten: in (?:den )?(?:Neben|Betriebs)kosten enthalten$/im.test(own)) out.facts.heatingIn = "inside";
      if (listing.elsewhere) out.elsewhere = listing.elsewhere; // another town (BH-383)
      const streets = listing.suggestedAddresses.map((a) => a.text);
      if (streets.length === 1) out.facts.address = streets[0];
      else out.streets = streets;
      return;
    }
    scan ??= pdf.pages.find((page) => page.image)?.image;
    if (!use.pictures) out.why = NO_PICTURES;
    else if (scan) await readWords(scan);
    else out.why = pdf.pages.find((page) => page.no)?.no ?? null;
  };

  try {
    // fileMs is kept by readPdf and readWords, which keep what was read; only Stop ends the whole reading
    await within(2 * fileMs, stop, read);
  } catch {
    out.why = Date.now() >= end ? "took too long" : "could not be read";
  }
  if (stop?.aborted) return { ...empty(), pictures: undefined };
  out.pictures = asked.sort((a, b) => b.like - a.like).slice(0, MOST_ASKED).map(({ small }) => small);
  if (out.plan || out.pictures.length) delete out.noPlan;
  if (out.plan) out.pictures = undefined;
  return out;
}
