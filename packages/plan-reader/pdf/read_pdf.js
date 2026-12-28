// The text layer of a listing PDF, read on the device with pdf.js. Nothing is stored or sent.
//
// readPdf(bytes, { lib, worker, wasm }) resolves to { no, pages } and does not throw.
//   lib, worker, wasm: URLs on our own host of the pdf.js library, its worker and the folder of its image decoders
//     (scanned pages need them). A browser passes them; Node leaves them out and takes the installed package.
//   no: null, or "not a PDF", "password", "pages" or "library"; then pages is [].
//   pages: { width, height, text, words: [{ text, box, confidence }], image } in PDF points from the top left, as
//     the page is shown. A page without text has its picture as image { data, width, height } (RGBA), else null.

const MOST_PAGES = 20, LONG_SIDE = 2200;

export async function readPdf(bytes, { lib, worker, wasm } = {}) {
  const refused = (no) => ({ no, pages: [] });
  let pdfjs;
  try {
    pdfjs = await import(lib ?? "../node_modules/pdfjs-dist/legacy/build/pdf.mjs");
    if (worker) pdfjs.GlobalWorkerOptions.workerSrc = worker;
  } catch {
    return refused("library");
  }
  let task;
  try {
    // a copy: pdf.js takes the buffer it is given away
    task = pdfjs.getDocument({
      data: new Uint8Array(bytes),
      wasmUrl: wasm ?? (lib ? undefined : decodeURIComponent(new URL("../node_modules/pdfjs-dist/wasm/", import.meta.url).pathname)),
      verbosity: 0, // its warnings can quote the file
    });
    const doc = await task.promise;
    if (doc.numPages > MOST_PAGES) return refused("pages");
    const pages = [];
    for (let n = 1; n <= doc.numPages; n++) pages.push(await readPage(doc, await doc.getPage(n)));
    return { no: null, pages };
  } catch (e) {
    if (e?.name === "PasswordException") return refused("password");
    return refused(/worker/i.test(e?.message) ? "library" : "not a PDF");
  } finally {
    await task?.destroy();
  }
}

async function readPage(doc, page) {
  const view = page.getViewport({ scale: 1 });
  const { width, height } = view;
  const words = (await page.getTextContent()).items.flatMap((item) => {
    const text = item.str?.trim();
    if (!text) return [];
    // from the start of the baseline: along it by the item's width, across it from 0.2 below to 0.8 above
    const [a, b, c, d, x, y] = item.transform;
    const along = item.width / Math.hypot(a, b);
    const corners = [[0, -0.2], [0, 0.8], [along, -0.2], [along, 0.8]].map(([s, t]) =>
      view.convertToViewportPoint(x + s * a + t * c, y + s * b + t * d));
    const xs = corners.map((p) => p[0]), ys = corners.map((p) => p[1]);
    const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    // text placed beside the page is not on the printed sheet
    const seen = box[0] + box[2] > 0 && box[0] + box[2] < 2 * width && box[1] + box[3] > 0 && box[1] + box[3] < 2 * height;
    return seen ? [{ text, box, confidence: 100 }] : [];
  });
  const text = words.length > 0;
  return { width, height, text, words, image: text ? null : await draw(doc, page, LONG_SIDE / Math.max(width, height)) };
}

async function draw(doc, page, scale) {
  const viewport = page.getViewport({ scale });
  const sheet = doc.canvasFactory.create(Math.round(viewport.width), Math.round(viewport.height));
  const { width, height } = sheet.canvas;
  // "print" draws without waiting for animation frames, which a hidden tab does not give
  await page.render({ canvas: sheet.canvas, viewport, intent: "print" }).promise;
  const { data } = sheet.context.getImageData(0, 0, width, height);
  doc.canvasFactory.destroy(sheet);
  return { data, width, height };
}
