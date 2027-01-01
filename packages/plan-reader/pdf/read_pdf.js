// The text layer of a listing PDF, read on the device with pdf.js. Nothing is stored or sent.
//
// readPdf(bytes, { lib, worker, wasm, deadline, onPicture, ends }) resolves to { no, pages } and does not throw.
//   lib, worker, wasm: URLs on our own host of the pdf.js library, its worker and the folder of its image decoders
//     (scanned pages need them). A browser passes them; Node leaves them out and takes the installed package.
//   deadline: milliseconds for the whole file, the time onPicture takes included. Left out: 60000 with onPicture,
//     8000 without.
//   onPicture(image, page): when given, each picture is handed to it as it is made, in the order of the pages (those
//     of one page from its top), and the next one is made only after its answer; true ends the search. At most MOST_HANDED pictures, and none is kept:
//     the pages have image null. page is the page's entry in pages. If it throws, the reading ends there.
//     With it a page with more text also gives its embedded pictures that are large by their own pixels (isLarge), each
//     whole and by itself, also where the page shows only a part of it.
//     Such a page that paints more than DRAWN paths gets drawn: true, as a plan can be among them.
//   ends: RegExp for the line that ends this flat's part, such as "Weitere Einheiten". No picture that starts below
//     it, or on a later page, is handed on by onPicture. Left out: ENDS.
//   no: null, or "not a PDF", "password", "pages", "library", "too large", "too much text" or "took too long";
//     then pages is []. The text of all pages is read first. A limit, the deadline or a failure after that keeps what
//     was read, if any page has text or a picture: no is then null, and each page that was to be a picture and was not
//     reached has no picture and says "too large", "took too long" or "library" (past MOST_PICTURES pictures
//     "not a plain scan").
//   pages: { width, height, text, words: [{ text, box, confidence }], image, no } in PDF points from the top left, as
//     the page is shown. image is { data, width, height } (RGBA) or null. It is made for a page without text, and for
//     one with little text over a large image (a stamped scan), only if the page is a plain scan: it paints
//     nothing but images (PAINT), with saves, restores, transforms and clips to one rectangle around them; under a
//     stamp also text (STAMP), which is not drawn into the picture. It is also made for a page with more text that
//     holds an image over a quarter of the page: only its images are drawn, whatever else the page paints. no is "not a plain scan" for such a page that
//     paints anything else or cannot be listed, else null. Every page is checked; only the first MOST_PICTURES pictures
//     are drawn (the later ones have no picture and no reason), and not a page that cannot be drawn. A scan whose
//     image cannot be decoded has no picture and says "not a plain scan" too, one over MOST_IMAGE says "too large".
//
// The file is untrusted: an arbitrary page is never drawn, and it is read in a worker of this module's own, which is
// ended at the deadline. Typed arrays made with new and canvases (those not yet destroyed) may take MOST_TAKEN
// bytes together for one page, or for one of its pictures with onPicture, and MOST_ALL for the file (not counted: the copies that slice, map and the other methods
// of an array make, arrays made from something without a length, and plain ArrayBuffers), and a page may list MOST_OPERATORS operators; past one of
// these, or for a canvas over MOST_ONE_CANVAS, the reading ends as "too large" (see above for what is kept).
// Accepted risk: before it is known what a page paints, pdf.js has to open the file, read its text and list the page,
// which decodes its images and fonts. For up to 8 s (60 s with onPicture, which hands on up to 16 pictures) a hostile PDF
// that the visitor chose can use memory that is not counted while it opens, reads and lists the file (strings and operator lists inside pdf.js, what a canvas holds besides
// its pixels, and in a browser the decoded image bitmaps and canvases that pdf.js makes without the factory), which can
// end the visitor's own tab. With one very long piece of text a file of under 1 KB can make the reading use about 3.7 GB
// for up to 8 s (measured in Node) and so end the visitor's own tab; with onPicture, for up to 60 s. Drawing a plain scan takes uncounted memory
// too: drawing one image of up to 40 million pixels can take about 900 MB that is not counted (an A4 page at 600 dpi
// about 570 MB, about 1.1 GB from a cold start at the worst; measured in Node only). Nothing leaks and nothing is
// stored. The page that calls this has to offer "Stop" and show the reason of a refusal.

const MOST_PAGES = 20; // a listing is a few pages
const LONG_SIDE = 2200; // px, fine enough to read a scan's print
const DEADLINE = 8000; // ms, far above what a listing takes, short enough to wait for
const SEARCH_DEADLINE = 60000; // ms, with onPicture: 16 pictures and their checks on a slow phone
const MOST_BYTES = 20e6; // a listing with its photos is a few MB
const MOST_WORDS = 20000; // pieces of text in one file, ten dense pages
const MOST_CHARS = 200000; // characters in one file, the same ten pages
const MOST_IMAGE = 40e6; // pixels of one image: an A4 scan at 600 dpi has 35 million
const MOST_CANVAS = LONG_SIDE * LONG_SIDE * 4; // bytes: no image needs to be finer than the picture
const MOST_ONE_CANVAS = MOST_IMAGE * 4; // bytes: pdf.js draws an image on a canvas of its full size before it scales it
const MOST_PICTURES = 3; // each is up to 19 MB, more can end a phone's tab
const MOST_HANDED = 16; // with onPicture: one at a time, none kept
const NOT_PLAIN = "not a plain scan";
const ENDS = /^(Weitere Einheiten|Weiteres vom Anbietenden)$/i; // under these a portal prints other flats
// By its own pixels: a floor plan or a photo. Icons and portraits are smaller or square and small, a logo is small or a strip.
const isLarge = (w, h) => Math.min(w, h) >= 240 && Math.max(w, h) <= 3 * Math.min(w, h) && !(Math.max(w, h) < 480 && Math.max(w, h) < 1.1 * Math.min(w, h));
// pdf.js only warns when it goes on without an image, and then draws blank or wrong paper
const UNDECODED = /Unable to decode|Dependent image isn't ready|dimensions are missing|ignoring XObject|ignoring errors during|Invalid stream|Filter "[^"]*" is not supported|Unrecognized ColorSpace/;
const FEW_CHARS = 200; // less text than this over a large image may be only a stamp or a scanner's header
// bytes of typed arrays and canvases for one page: pdf.js's own JPEG decoder takes 630 MB for a colour A4 at 600 dpi, and
// the canvas that image is drawn on another 140 MB
const MOST_TAKEN = 900e6;
const MOST_ALL = 2.5e9; // and for one whole file: three such pages and the listing of the others
const DRAWN = 5000; // paths: a page with more holds a drawing, a portal's page with its icons has under 1000
const MOST_OPERATORS = 500000; // in one page's list, far above a drawn floor plan

// The closed lists of operators, by their names in pdf.js. A page is drawn only when it lists no other.
// dependency only waits for an image or a font; the groups and repeats are pdf.js's own bundles of the single paints.
const PAINT = ["dependency", "save", "restore", "transform", "setRenderingIntent", "paintImageXObject", "paintImageXObjectRepeat", "paintInlineImageXObject",
  "paintInlineImageXObjectGroup", "paintImageMaskXObject", "paintImageMaskXObjectGroup", "paintImageMaskXObjectRepeat", "paintSolidColorImageMask"];
// a clip and its path, which has to be one rectangle
const CLIP = ["clip", "eoClip", "constructPath"];
// what a stamp or a scanner's text layer may list besides: checked, but never drawn
const STAMP = ["beginText", "endText", "setFont", "setTextMatrix", "moveText", "setLeading", "setLeadingMoveText", "nextLine", "showText",
  "showSpacedText", "nextLineShowText", "nextLineSetSpacingShowText", "setCharSpacing", "setWordSpacing", "setHScale", "setTextRise",
  "setTextRenderingMode", "setFillGray", "setFillRGBColor", "setFillCMYKColor", "setStrokeGray", "setStrokeRGBColor", "setStrokeCMYKColor"];

const node = globalThis.process?.getBuiltinModule?.("node:worker_threads");
// Only a worker of our own reads: a window can be given any name and takes messages from any page.
if (node) {
  if (!node.isMainThread && node.workerData?.readPdf) read(node.workerData.readPdf, (m) => node.parentPort.postMessage(m));
} else if (typeof WorkerGlobalScope !== "undefined" && globalThis instanceof WorkerGlobalScope && globalThis.name === "read-pdf") {
  // only its owner can write to a dedicated worker; it takes one job, so no later message can name a library
  globalThis.onmessage = async ({ data }) => {
    globalThis.onmessage = null;
    await read(data, (m) => globalThis.postMessage(m, m.image ? [m.image.data.buffer] : []));
  };
}

const refused = (no) => ({ no, pages: [] });

export async function readPdf(bytes, { lib, worker, wasm, onPicture, ends = ENDS, deadline = onPicture ? SEARCH_DEADLINE : DEADLINE } = {}) {
  if (bytes.byteLength > MOST_BYTES) return refused("too large");
  // a copy: the worker takes the buffer it is given away
  const job = { data: new Uint8Array(bytes).slice(), lib, worker, wasm, ask: !!onPicture, ends };
  // a worker has no page address to take a relative URL from
  if (!node) for (const k of ["lib", "worker", "wasm"]) if (job[k]) job[k] = new URL(job[k], globalThis.location.href).href;
  let thread, timer;
  // what the worker has read so far: a limit reached later keeps it
  let pages, pending = [], made = 0;
  try {
    return await new Promise((done) => {
      // why: null when all is done, else what ended the reading. Once only: an onPicture that answers after the
      // deadline ends it again, and the result is returned by then.
      let over = false;
      const end = (why) => {
        if (over) return;
        over = true;
        if (why && !made && !pages?.some((p) => p.text)) return done(refused(why));
        // the pages that were to be a picture and were not reached: past the number that is drawn, none would have been
        for (const i of pending) pages[i].no = why && (made >= (onPicture ? MOST_HANDED : MOST_PICTURES) ? NOT_PLAIN : why);
        done({ no: null, pages });
      };
      // pdf.js's worker file greets whoever started the thread it is loaded in; its message has none of these keys
      const heard = async (m) => {
        if (m?.read) ({ read: pages, pending } = m);
        else if (m && "drawn" in m) pages[m.drawn].drawn = true;
        else if (m && "at" in m) {
          const page = pages[m.at];
          pending = pending.filter((i) => i !== m.at);
          page.no = m.reason;
          if (m.image) made++;
          if (!onPicture || !m.image) return void (page.image = m.image);
          // the worker waits: one picture at a time
          try {
            if (await onPicture(m.image, page) === true) end(null);
            else thread.postMessage("next");
          } catch {
            end("library");
          }
        } else if (m?.done) end(m.no);
      };
      timer = setTimeout(() => end("took too long"), deadline);
      const failed = (e) => end(e?.code === "ERR_WORKER_OUT_OF_MEMORY" ? "too large" : "library");
      if (node) {
        thread = new node.Worker(new URL(import.meta.url), { workerData: { readPdf: job }, execArgv: [] });
        thread.on("message", heard).on("error", failed).on("exit", () => failed());
      } else {
        thread = new Worker(import.meta.url, { type: "module", name: "read-pdf" });
        thread.onmessage = (e) => heard(e.data);
        thread.onerror = failed;
        thread.postMessage(job, [job.data.buffer]);
      }
    });
  } catch {
    return refused("library");
  } finally {
    clearTimeout(timer);
    thread?.terminate();
  }
}

// From here on everything runs in the worker.

async function read(job, post) {
  const noted = guard();
  // the answer does not wait for pdf.js once a limit is passed: it may catch the refusal and go on
  post({ done: true, no: await Promise.race([noted.ended, readFile(job, noted, post)]) });
}

// posts what it reads as it goes, and gives back why it ended: null when it read all
async function readFile({ data, lib, worker, wasm, ask, ends }, noted, post) {
  let pdfjs;
  try {
    pdfjs = await import(lib ?? "../node_modules/pdfjs-dist/legacy/build/pdf.mjs");
    // pdf.js then does its work on this thread, so that ending this thread ends all of it
    if (worker) globalThis.pdfjsWorker = await import(worker);
  } catch {
    return "library";
  }
  const open = () => pdfjs.getDocument({
    data: data.slice(), // pdf.js takes the buffer it is given away
    wasmUrl: wasm ?? (lib ? undefined : decodeURIComponent(new URL("../node_modules/pdfjs-dist/wasm/", import.meta.url).pathname)),
    verbosity: 1, // warnings only, and guard() keeps them from the console: they can quote the file
    maxImageSize: MOST_IMAGE,
    canvasMaxAreaInBytes: MOST_CANVAS,
    CanvasFactory: counting(noted),
    // a browser's worker has no document to make the other canvases or load fonts with
    ...(node ? {} : { disableFontFace: true, ownerDocument: { createElement: () => new OffscreenCanvas(1, 1) } }),
  }).promise;
  try {
    const doc = await open();
    if (doc.numPages > MOST_PAGES) return "pages";
    // the text of all pages first, so that no picture and no listing can lose it
    const sheets = [], count = { words: 0, chars: 0 };
    for (let n = 1; n <= doc.numPages; n++) {
      noted.page();
      const page = await doc.getPage(n);
      capOperators(page, noted);
      const { width, height, words, chars } = await readWords(page, count);
      if (count.words > MOST_WORDS || count.chars > MOST_CHARS) return "too much text";
      sheets.push({ page, chars, read: { width, height, text: words.length > 0, words, image: null, no: null } });
    }
    const little = ({ read, chars }) => !read.text || chars < FEW_CHARS;
    // the pages that are a picture as a whole; a page with more text is one only if it holds a large image
    const candidates = sheets.flatMap((sheet, i) => little(sheet) ? [i] : []);
    post({ read: sheets.map((s) => s.read), pending: candidates });
    let pictures = 0, tooLarge = false;
    const end = ask ? endOf(sheets, ends) : null;
    // read before anything is drawn: the same intent as the drawing, so annotations are listed too.
    // Gives [whether the page is to be a picture, why it is not]; what cannot be listed is not known to be a plain scan.
    const check = async (page, whole, stamped) => {
      const list = await page.getOperatorList({ intent: "print" }).catch(() => null);
      if (!list) return [false, whole ? NOT_PLAIN : null];
      // a drawing is large on the page, a logo is not; only its images are drawn
      if (!whole) return [mostlyImage(pdfjs, page, list, 1 / 4), null];
      if (stamped && !mostlyImage(pdfjs, page, list, 1 / 2)) return [false, null];
      return plain(pdfjs, list, stamped) ? [true, null] : [false, NOT_PLAIN];
    };
    for (const [i, sheet] of sheets.entries()) {
      const { page, read } = sheet;
      noted.page();
      noted.leftOut = null;
      if (ask && !little(sheet)) {
        if (end && i > end.page) continue;
        const list = await page.getOperatorList({ intent: "print" }).catch(() => null);
        if (list?.fnArray.filter((fn) => fn === pdfjs.OPS.constructPath).length > DRAWN) post({ drawn: i });
        const all = list ? embedded(pdfjs, page, list) : [], own = all.filter((p) => isLarge(p.w, p.h))
          .sort((a, b) => a.box[1] - b.box[1] || a.box[0] - b.box[0]); // as the page shows them: a print's own gallery can come last in the file
        for (const { nth, box, w, h } of own) {
          if (pictures >= MOST_HANDED) break;
          if (end?.page === i && box[1] >= end.y) continue;
          pictures++;
          noted.page(); // each drawing lists the page anew: the limit of one page counts for each, MOST_ALL for all of them
          noted.leftOut = null;
          const image = await drawOne(pdfjs, doc, page, nth, box, Math.min(1, LONG_SIDE / Math.max(w, h)) * Math.max(w / (box[2] - box[0]), h / (box[3] - box[1]))).catch(() => null);
          if (noted.tooLarge) return "too large";
          if (!image || noted.leftOut) continue;
          read.image = true;
          post({ at: i, image, reason: null });
          await answer();
        }
        // a drawing cut into strips has no large picture of its own: the page is then looked at as a whole
        if (own.length || end?.page === i) {
          page.cleanup?.();
          continue;
        }
      }
      let [toDraw, no] = await check(page, little(sheet), read.text);
      let image = null;
      if (toDraw && pictures < (ask ? MOST_HANDED : MOST_PICTURES)) {
        pictures++;
        image = await draw(pdfjs, doc, page, LONG_SIDE / Math.max(read.width, read.height)).catch(() => null);
      }
      // the refusal has ended the reading already
      if (noted.tooLarge) return "too large";
      // what was drawn without its image is not this page's picture
      if (toDraw && noted.leftOut) [image, no] = [null, noted.leftOut];
      tooLarge ||= noted.leftOut === "too large";
      read.image = !!image; // only to know below whether anything was read
      post({ at: i, image, reason: no });
      if (ask && image) await answer();
      // gives the page's images back to the memory
      page.cleanup?.();
      // and forgets a broken image, so that the next page with it is warned of again
      if (noted.leftOut) await doc.cleanup?.();
    }
    return tooLarge && !sheets.some(({ read }) => read.text || read.image) ? "too large" : null;
  } catch (e) {
    if (noted.tooLarge) return "too large";
    return e?.name === "PasswordException" ? "password" : /worker/i.test(e?.message) ? "library" : "not a PDF";
  }
}

// the owner's word to go on after a picture; when the search is over it ends this thread instead
const answer = () => new Promise((go) => {
  if (node) node.parentPort.once("message", go);
  else globalThis.onmessage = () => { globalThis.onmessage = null; go(); };
});

// Only in our own worker, which ends with the reading: what pdf.js's thread may take, and what it says.
function guard() {
  let end, taken = 0, before = 0; // before: what was taken until the page at hand
  const noted = {
    tooLarge: false, leftOut: null, ended: new Promise((done) => { end = done; }),
    refuse() { noted.tooLarge = true; end("too large"); },
    page() { before = taken; },
    // bytes of a new array or canvas; a canvas that is destroyed gives its bytes back as a negative number
    take(bytes, back = 0) {
      taken += bytes - back;
      // a sum that is not a number would pass every comparison from then on, so it refuses too
      if (!(finite(bytes) && Number.isFinite(taken) && taken - before <= MOST_TAKEN && taken <= MOST_ALL)) {
        noted.refuse();
        throw new RangeError("too large");
      }
    },
  };
  console.log = console.warn = (line) => {
    if (/exceeded maximum allowed size/.test(line)) noted.leftOut = "too large";
    else if (UNDECODED.test(line)) noted.leftOut ??= NOT_PLAIN;
  };
  // without it pdf.js unpacks into its own arrays, which are counted below, and not into the browser's chunks
  globalThis.DecompressionStream = undefined;
  for (const name of ["Int8", "Uint8", "Uint8Clamped", "Int16", "Uint16", "Int32", "Uint32", "Float32", "Float64", "BigInt64", "BigUint64"].map((t) => t + "Array")) {
    globalThis[name] = new Proxy(globalThis[name], {
      construct(Array_, args, target) {
        const [from] = args;
        // a length, or an array to copy; a view on a buffer that is already there takes nothing
        const length = typeof from === "number" ? from : from instanceof ArrayBuffer ? 0 : from?.length;
        if (length !== undefined) noted.take(length * Array_.BYTES_PER_ELEMENT);
        return Reflect.construct(Array_, args, target);
      },
    });
  }
  return noted;
}

const finite = (n) => Number.isFinite(n) && n >= 0;

// pdf.js makes every canvas it draws on through this: the page, soft masks, patterns, groups and images
function counting(noted) {
  const resize = (canvas, width, height) => {
    const bytes = width * height * 4;
    if (!(finite(width) && finite(height) && bytes <= MOST_ONE_CANVAS)) {
      noted.refuse();
      throw new RangeError("too large");
    }
    noted.take(bytes, canvas.counted ?? 0);
    canvas.counted = bytes;
    canvas.width = width;
    canvas.height = height;
  };
  const napi = node && globalThis.process.getBuiltinModule("node:module").createRequire(import.meta.url);
  return class {
    create(width, height) {
      const canvas = napi ? napi("@napi-rs/canvas").createCanvas(1, 1) : new OffscreenCanvas(1, 1);
      resize(canvas, width, height);
      return { canvas, context: canvas.getContext("2d", { willReadFrequently: true }) };
    }
    reset({ canvas }, width, height) {
      resize(canvas, width, height);
    }
    getNoAlphaContext(canvas) {
      return canvas.getContext("2d", { alpha: false, willReadFrequently: true });
    }
    destroy(entry) {
      resize(entry.canvas, 0, 0);
      entry.canvas = entry.context = null;
    }
  };
}

// pdf.js hands a page's operators over in parts, to this function of the page
function capOperators(page, noted) {
  const add = page._renderPageChunk.bind(page);
  page._renderPageChunk = (chunk, state) => {
    if (state.operatorList.fnArray.length + chunk.length > MOST_OPERATORS) noted.refuse();
    else add(chunk, state);
  };
}

// read as a stream, so that a page of endless text stops at the cap and is never held whole
async function readWords(page, count) {
  const view = page.getViewport({ scale: 1 });
  const { width, height } = view;
  const words = [];
  let chars = 0;
  const reader = page.streamTextContent().getReader();
  for (let part; !(part = await reader.read()).done;) {
    for (const item of part.value.items) {
      const text = item.str?.trim();
      // blanks count as characters: pdf.js gives them between the words
      count.chars += item.str?.length ?? 0;
      if (text) count.words++;
      if (count.words > MOST_WORDS || count.chars > MOST_CHARS) return { width, height, words, chars };
      if (!text) continue;
      // from the start of the baseline: along it by the item's width, across it from 0.2 below to 0.8 above
      const [a, b, c, d, x, y] = item.transform;
      const along = item.width / Math.hypot(a, b);
      const corners = [[0, -0.2], [0, 0.8], [along, -0.2], [along, 0.8]].map(([s, t]) =>
        view.convertToViewportPoint(x + s * a + t * c, y + s * b + t * d));
      const xs = corners.map((p) => p[0]), ys = corners.map((p) => p[1]);
      const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      // text placed beside the page is not on the printed sheet
      const seen = box[0] + box[2] > 0 && box[0] + box[2] < 2 * width && box[1] + box[3] > 0 && box[1] + box[3] < 2 * height;
      if (!seen) continue;
      chars += text.length;
      words.push({ text, box, confidence: 100 });
    }
  }
  return { width, height, words, chars };
}

/** { page, y } of the first printed line that ends this flat's part, or null. */
function endOf(sheets, ends) {
  for (const [page, { read: { words } }] of sheets.entries()) {
    for (let i = 0; i < words.length;) {
      const first = words[i], line = [];
      while (i < words.length && Math.abs(words[i].box[3] - first.box[3]) < (first.box[3] - first.box[1]) / 2) line.push(words[i++].text);
      if (ends.test(line.join(" "))) return { page, y: first.box[1] };
      if (!line.length) i++;
    }
  }
  return null;
}

/** The images of a page: { nth, w, h, box }, the nth it paints (a second listing gives other names), its own pixels and the box as the page would show the whole image. */
function embedded({ OPS, Util }, page, { fnArray, argsArray }) {
  const stack = [], seen = new Set(), out = [];
  let m = page.getViewport({ scale: 1 }).transform, nth = -1;
  fnArray.forEach((fn, i) => {
    if (fn === OPS.save) stack.push(m);
    else if (fn === OPS.restore || fn === OPS.paintFormXObjectEnd) m = stack.pop() ?? m;
    else if (fn === OPS.transform) m = Util.transform(m, argsArray[i]);
    else if (fn === OPS.paintFormXObjectBegin) {
      stack.push(m);
      if (argsArray[i][0]) m = Util.transform(m, argsArray[i][0]);
    } else if (fn === OPS.paintImageXObject) {
      nth++;
      const [id, w, h] = argsArray[i], xs = [0, m[0], m[2], m[0] + m[2]], ys = [0, m[1], m[3], m[1] + m[3]];
      const box = [m[4] + Math.min(...xs), m[5] + Math.min(...ys), m[4] + Math.max(...xs), m[5] + Math.max(...ys)];
      if (seen.has(id) || !box.every(Number.isFinite) || box[2] - box[0] <= 1 || box[3] - box[1] <= 1) return;
      seen.add(id);
      out.push({ nth, w, h, box });
    }
  });
  return out;
}

// whether one image covers this share of the page: the unit square it fills, under the transforms in force
function mostlyImage({ OPS, Util }, page, { fnArray, argsArray }, share) {
  const [x0, y0, x1, y1] = page.view, stack = [];
  let m = [1, 0, 0, 1, 0, 0];
  return fnArray.some((fn, i) => {
    if (fn === OPS.save) stack.push(m);
    else if (fn === OPS.restore || fn === OPS.paintFormXObjectEnd) m = stack.pop() ?? m;
    else if (fn === OPS.transform) m = Util.transform(m, argsArray[i]);
    else if (fn === OPS.paintFormXObjectBegin) {
      stack.push(m);
      if (argsArray[i][0]) m = Util.transform(m, argsArray[i][0]);
    } else if (fn === OPS.paintImageXObject || fn === OPS.paintImageMaskXObject) {
      return Math.abs(m[0] * m[3] - m[1] * m[2]) >= (x1 - x0) * (y1 - y0) * share;
    }
    return false;
  });
}

// whether a page's operators are those of a plain scan
function plain({ OPS }, { fnArray, argsArray }, stamped) {
  const allowed = new Set([...PAINT, ...CLIP, ...(stamped ? STAMP : [])].map((name) => OPS[name]));
  const clip = (fn) => fn === OPS.clip || fn === OPS.eoClip;
  return fnArray.every((fn, i) => allowed.has(fn)
    // a clip is followed by its path, and a path is nothing but that: it paints nothing and it is one rectangle
    && (!clip(fn) || fnArray[i + 1] === OPS.constructPath)
    && (fn !== OPS.constructPath || (clip(fnArray[i - 1]) && argsArray[i][0] === OPS.endPath && rectangle(argsArray[i][1][0]))));
}

// pdf.js's path data: 0 move to, 1 line to (each with x and y), 4 close
function rectangle(path) {
  if (path?.length !== 13 || String([0, 3, 6, 9, 12].map((i) => path[i])) !== "0,1,1,1,4" || !path.every(Number.isFinite)) return false;
  const [x, y] = [0, 1].map((k) => [1, 4, 7, 10].map((i) => path[i + k]));
  const sides = (a, b) => a[0] === a[1] && b[1] === b[2] && a[2] === a[3] && b[3] === b[0];
  return sides(x, y) || sides(y, x);
}

/** One image of a page, whole: at this scale, on a canvas of its own box, without the clips that cut it on the page. */
async function drawOne({ OPS }, doc, page, nth, [x0, y0, x1, y1], scale) {
  const drawn = new Set(["dependency", "save", "restore", "transform", "paintFormXObjectBegin", "paintFormXObjectEnd"].map((name) => OPS[name]));
  const sheet = doc.canvasFactory.create(Math.max(1, Math.round((x1 - x0) * scale)), Math.max(1, Math.round((y1 - y0) * scale)));
  const { width, height } = sheet.canvas;
  const viewport = page.getViewport({ scale, offsetX: -x0 * scale, offsetY: -y0 * scale });
  let at = -1;
  await page.render({ canvas: sheet.canvas, viewport, intent: "print", operationsFilter: (i, { fnArray, argsArray }) => {
    if (fnArray[i] === OPS.paintFormXObjectBegin) argsArray[i][1] = null; // a form's frame cuts like a clip
    if (fnArray[i] !== OPS.paintImageXObject) return drawn.has(fnArray[i]);
    return ++at === nth;
  } }).promise;
  const { data } = sheet.context.getImageData(0, 0, width, height);
  doc.canvasFactory.destroy(sheet);
  return { data, width, height };
}

async function draw({ OPS }, doc, page, scale) {
  // a form's begin and end paint nothing themselves, and they place the images inside it
  const drawn = new Set([...PAINT, ...CLIP, "paintFormXObjectBegin", "paintFormXObjectEnd"].map((name) => OPS[name]));
  const viewport = page.getViewport({ scale });
  const sheet = doc.canvasFactory.create(Math.max(1, Math.round(viewport.width)), Math.max(1, Math.round(viewport.height)));
  const { width, height } = sheet.canvas;
  // "print" draws without waiting for animation frames, which a hidden tab does not give
  // the filter leaves a stamp's text undrawn: a font can hold drawings of its own
  await page.render({ canvas: sheet.canvas, viewport, intent: "print", operationsFilter: (i, list) =>
    drawn.has(list.fnArray[i]) && (list.fnArray[i] !== OPS.constructPath || list.argsArray[i][0] === OPS.endPath) }).promise;
  const { data } = sheet.context.getImageData(0, 0, width, height);
  doc.canvasFactory.destroy(sheet);
  return { data, width, height };
}
