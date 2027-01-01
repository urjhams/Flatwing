// The words of a sheet picture, read on the device by tesseract.js with the German data. ocr() is the function
// shapes.js describes. tesseract.js is loaded by loadOcr() only: a page passes paths { lib, worker, core, lang },
// all on its own host; Node, for the tests, reads from node_modules.

const WEAK = 70; // under this a word is read a second time
const SURE_AGAIN = 60; // the least a second reading needs to replace the first
const AGAINS = 150; // second readings per sheet: a sheet of noise has hundreds of weak words
const NOISE = 10; // under this it is a speck or the end of a line, not a word
const MISREAD_FLOOR = /^\d\.0[6G]$/; // "4. OG" comes back as "4.06", and surely so
const NUMBER = /\d[.,]?\d/; // the only thing the turned reading is for
const LOAD_MS = 60000; // a worker script that does not arrive never answers

export async function loadOcr({ paths, engine } = {}) {
  const reader = await (engine ? engine() : tesseract(paths)).catch(() => null);
  // a terminated worker never answers, and asking it anything is an unhandled rejection in tesseract.js
  let closed = false, give;
  const noWords = new Promise((resolve) => (give = resolve));
  const open = reader && { read: async (image) => (closed ? Promise.reject(new Error("closed")) : reader.read(image)) };
  return {
    ok: !!reader,
    // k: how many times as large a small picture is read, its boxes stay in pixels of the image
    ocr: async (image, rect, k = 1) => (reader && !closed ? Promise.race([largeWords(open, image, rect, k).catch(() => []), noWords]) : []),
    close: async () => {
      closed = true;
      give([]);
      await reader?.close();
    },
  };
}

async function tesseract(paths) {
  let lib, options;
  if (paths?.lib) {
    // without one of these tesseract.js would ask a CDN
    const { worker: workerPath, core: corePath, lang: langPath } = paths;
    if (!workerPath || !corePath || !langPath) throw new Error("a path is missing");
    lib = (await import(paths.lib)).default;
    options = { workerPath, corePath, langPath, workerBlobURL: false };
  } else {
    const node = "node:"; // a page has no such module, and ends here
    const { createRequire } = await import(node + "module");
    const { existsSync } = await import(node + "fs");
    const require = createRequire(import.meta.url);
    lib = require("tesseract.js");
    const langPath = paths?.lang ?? require.resolve("@tesseract.js-data/deu/package.json").replace("package.json", "4.0.0_best_int");
    // tesseract.js leaves a thread behind when the file is not there
    if (!existsSync(langPath + "/deu.traineddata.gz")) throw new Error("no language data");
    options = { langPath };
  }
  let timer;
  const worker = await new Promise((resolve, reject) => {
    timer = setTimeout(reject, LOAD_MS, new Error("OCR did not load"));
    // a load that fails is told to errorHandler only: the promise of createWorker never settles
    lib.createWorker("deu", 1, { ...options, cacheMethod: "none", errorHandler: reject }).then(resolve, reject);
  }).finally(() => clearTimeout(timer));
  return {
    // a turn later: a reading asked for just now has not reached the worker yet
    close: () => new Promise((resolve) => setTimeout(resolve)).then(() => worker.terminate()),
    read: async (image) => {
      const { data } = await worker.recognize(pgm(image), {}, { blocks: true });
      return (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)))
        .map(({ text, confidence, bbox: b }) => ({ text, confidence, box: [b.x0, b.y0, b.x1, b.y1] }));
    },
  };
}

/** An 8 bit grey PGM. tesseract.js fails on a large 24 bit picture. */
function pgm({ data, width, height }) {
  const head = `P5\n${width} ${height}\n255\n`;
  const out = new Uint8Array(head.length + width * height);
  for (let i = 0; i < head.length; i++) out[i] = head.charCodeAt(i);
  for (let i = 0; i < width * height; i++) out[head.length + i] = 0.3 * data[i * 4] + 0.59 * data[i * 4 + 1] + 0.11 * data[i * 4 + 2];
  return typeof Buffer === "undefined" ? out : Buffer.from(out.buffer);
}

async function largeWords(reader, image, rect, k) {
  if (k === 1) return sheetWords(reader, image, rect);
  const [x0, y0, x1, y1] = rect ?? [0, 0, image.width, image.height], x = Math.max(0, Math.floor(x0)), y = Math.max(0, Math.floor(y0));
  const part = crop(image, [x, y, Math.min(image.width, Math.ceil(x1)), Math.min(image.height, Math.ceil(y1))]);
  const words = await sheetWords(reader, enlarge(part, k));
  return words.map((w) => ({ ...w, box: w.box.map((v, i) => Math.round(v / k) + (i % 2 ? y : x)) }));
}

async function sheetWords(reader, image, [left, top, right, bottom] = [0, 0, image.width, image.height]) {
  const x = Math.max(0, Math.floor(left)), y = Math.max(0, Math.floor(top));
  const part = crop(image, [x, y, Math.min(image.width, Math.ceil(right)), Math.min(image.height, Math.ceil(bottom))]);
  const coloured = isColoured(part);

  // the plain picture always: a coloured logo does not make navy or grey print disappear
  // on a coloured sheet only neutral lines go: wiping a coloured band would wipe the white print on it
  const plain = withoutLines(part, coloured ? 40 : 256);
  let words = (await read(reader, plain, (box) => box, part)).map((w) => ({ ...w, from: plain }));
  if (coloured) {
    const mask = withoutLines(inkMask(part)), big = enlarge(mask, 2);
    const flat = await read(reader, big, ([x0, y0, x1, y1]) => [x0 / 2, y0 / 2, x1 / 2, y1 / 2], part);
    words = merge(words, flat.map((w) => ({ ...w, from: mask })));
    // turned clockwise, a number written from the bottom to the top lies flat
    const turned = await read(reader, turn(big), ([x0, y0, x1, y1]) => [y0 / 2, (big.height - x1) / 2, y1 / 2, (big.height - x0) / 2], part);
    // what the straight readings made of a number that stands upright is junk, however sure: it does not block
    // no `from`: cut out of the unturned mask it would be read sideways again
    words = merge(words, turned.filter((w) => w.confidence >= WEAK && NUMBER.test(w.text)), (o, w) => upright(w.box) && !NUMBER.test(o.text) && centredIn(o.box, w.box));
  }

  const out = [];
  let agains = AGAINS;
  for (const { from, ...w } of words) out.push(...(from && (w.confidence < WEAK || MISREAD_FLOOR.test(w.text)) && agains-- > 0 ? await again(reader, from, w) : [w]));
  return out.map((w) => ({ ...w, box: [w.box[0] + x, w.box[1] + y, w.box[2] + x, w.box[3] + y] }));
}

/** A word of a later pass comes in where it is surer than all that was read at its place, or may go over it. */
function merge(words, more, over = () => false) {
  const gone = new Set(), added = [];
  for (const w of more) {
    const there = words.filter((o) => overlap(o.box, w.box));
    if (!there.every((o) => o.confidence < w.confidence || over(o, w))) continue;
    for (const o of there) gone.add(o);
    added.push(w);
  }
  return [...words.filter((o) => !gone.has(o)), ...added];
}

/** Reads a picture and puts the boxes back into the pixels of `frame`, whole and inside it. */
async function read(reader, image, back, frame) {
  return (await reader.read(image)).map((w) => {
    const [x0, y0, x1, y1] = back(w.box);
    const box = [Math.max(0, Math.round(x0)), Math.max(0, Math.round(y0)), Math.min(frame.width, Math.round(x1)), Math.min(frame.height, Math.round(y1))];
    return { text: w.text.trim(), confidence: w.confidence, box };
  }).filter((w) => w.text && w.confidence >= NOISE && w.box[2] > w.box[0] && w.box[3] > w.box[1]);
}

/** A weak word once more, cut out and enlarged. The first reading stays unless the second is clearly usable. */
async function again(reader, image, word) {
  const [x0, y0, x1, y1] = word.box, pad = Math.ceil((y1 - y0) / 2), k = 4, white = 20;
  const cut = [Math.max(0, x0 - pad), Math.max(0, y0 - pad), Math.min(image.width, x1 + pad), Math.min(image.height, y1 + pad)];
  const back = (box) => box.map((v, i) => (v - white) / k + cut[i % 2]);
  const second = await read(reader, enlarge(crop(image, cut), k, white), back, image).catch(() => []);
  // the margin around the cut can show a neighbour: only what lies on the weak word counts
  const found = second.filter((w) => centredIn(w.box, word.box));
  // a reading of a part of the word would lose the rest of it
  const [a, , c] = word.box, spanned = Math.min(c, Math.max(...found.map((w) => w.box[2]))) - Math.max(a, Math.min(...found.map((w) => w.box[0])));
  // a floor read as "4.06" comes back with letters, "4. OG": another number is only another guess
  if (spanned < 0.7 * (c - a) || (word.confidence >= WEAK && NUMBER.test(found.map((w) => w.text).join(" ")))) return [word];
  // a misread floor came with a high confidence, so it does not set the bar
  const least = MISREAD_FLOOR.test(word.text) ? SURE_AGAIN : Math.max(SURE_AGAIN, word.confidence);
  return found.length && found.every((w) => w.confidence >= least) ? found : [word];
}

const centredIn = ([x0, y0, x1, y1], [a, b, c, d]) => x0 + x1 >= 2 * a && x0 + x1 <= 2 * c && y0 + y1 >= 2 * b && y0 + y1 <= 2 * d;
const upright = ([x0, y0, x1, y1]) => y1 - y0 > x1 - x0;
const overlap = (a, b) => Math.min(a[2], b[2]) > Math.max(a[0], b[0]) && Math.min(a[3], b[3]) > Math.max(a[1], b[1]);

function blank(width, height) {
  return { data: new Uint8ClampedArray(width * height * 4).fill(255), width, height };
}

function crop({ data, width }, [x0, y0, x1, y1]) {
  const out = blank(Math.max(0, x1 - x0), Math.max(0, y1 - y0));
  for (let y = 0; y < out.height; y++) out.data.set(data.subarray(((y0 + y) * width + x0) * 4, ((y0 + y) * width + x1) * 4), y * out.width * 4);
  return out;
}

/** A plan with walls or floors in colour, not black on white. */
function isColoured({ data }) {
  let n = 0;
  for (let i = 0; i < data.length; i += 4) if (Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]) > 60) n++;
  return n > data.length / 4 / 50;
}

/** The near-black ink alone, black on white. */
function inkMask({ data, width, height }) {
  const out = blank(width, height);
  for (let i = 0; i < data.length; i += 4) {
    const high = Math.max(data[i], data[i + 1], data[i + 2]);
    if (high < 110 && high - Math.min(data[i], data[i + 1], data[i + 2]) < 40) out.data.fill(0, i, i + 3);
  }
  return out;
}

/** A copy without long dark runs: with the lines of a table around them its words are hardly read at all. */
function withoutLines({ data, width, height }, chroma = 256) {
  const out = { data: new Uint8ClampedArray(data), width, height };
  const longest = Math.max(60, Math.round(width / 25)); // longer than any stroke of a letter
  const dark = (i) => {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    return r + g + b < 300 && Math.max(r, g, b) - Math.min(r, g, b) < chroma;
  };
  const sweep = (lines, length, at) => {
    for (let line = 0; line < lines; line++) {
      for (let p = 0, from = 0; p <= length; p++) {
        if (p < length && dark(at(line, p))) continue;
        if (p - from >= longest) for (let q = from; q < p; q++) out.data.fill(255, at(line, q) * 4, at(line, q) * 4 + 3);
        from = p + 1;
      }
    }
  };
  sweep(height, width, (y, x) => y * width + x);
  sweep(width, height, (x, y) => y * width + x);
  return out;
}

/** k times as large, smoothly, with a white margin around it. */
function enlarge({ data, width, height }, k, margin = 0) {
  const out = blank(width * k + 2 * margin, height * k + 2 * margin);
  for (let y = 0; y < height * k; y++) {
    const v = Math.max(0, Math.min(height - 1, (y + 0.5) / k - 0.5)), b = Math.floor(v), f = Math.min(height - 1, b + 1), q = v - b;
    for (let x = 0; x < width * k; x++) {
      const u = Math.max(0, Math.min(width - 1, (x + 0.5) / k - 0.5)), a = Math.floor(u), c = Math.min(width - 1, a + 1), p = u - a;
      for (let n = 0; n < 3; n++) {
        const at = (X, Y) => data[(Y * width + X) * 4 + n];
        out.data[((y + margin) * out.width + x + margin) * 4 + n] = (at(a, b) * (1 - p) + at(c, b) * p) * (1 - q) + (at(a, f) * (1 - p) + at(c, f) * p) * q;
      }
    }
  }
  return out;
}

/** Turned by 90 degrees clockwise. */
function turn({ data, width, height }) {
  const out = blank(height, width);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const from = (y * width + x) * 4;
    out.data.set(data.subarray(from, from + 4), (x * height + height - 1 - y) * 4);
  }
  return out;
}
