// BH-300: a PDF gives its floor plan picture, with text on the page or without. Every word and drawing here is invented.
import assert from "node:assert/strict";
import { test } from "../../../scripts/waiting.mjs";
import { readPdf } from "../pdf/read_pdf.js";
import { drawingPdf } from "./bh_300_pdf.mjs";

const LINES = Array.from({ length: 8 }, (_, i) => `Invented listing line ${i + 1}: a bright flat with a yard side.`);

test("BH-300 a page with a drawing gives its picture, with text on the page or without, and a text page gives none", async () => {
  const bytes = drawingPdf([{ drawing: true, lines: LINES }, { drawing: true }, { lines: LINES }]);
  const { no, pages } = await readPdf(bytes);
  assert.equal(no, null);
  assert.equal(pages.length, 3);
  const words = (page) => page.words.map((w) => w.text).join(" ");
  for (const [i, page] of pages.slice(0, 2).entries()) {
    assert.ok(page.image, `page ${i + 1} holds a drawing and gives no picture (${page.no})`);
    const { data, width, height } = page.image;
    assert.equal(data.length, width * height * 4);
    assert.ok(data.some((v, k) => k % 4 === 0 && v < 100), "the drawing's dark walls are in the picture");
  }
  assert.equal(words(pages[0]), LINES.join(" "), "the words of the page with the drawing are read as before");
  assert.equal(pages[1].text, false);
  assert.equal(words(pages[2]), LINES.join(" "));
  assert.equal(pages[2].image, null, "a page with text only gives no picture");
});

/** The first column of the picture with a dark pixel: here it grows with the page number. */
function leftEdge({ data, width, height }) {
  for (let x = 0; x < width; x++) for (let y = 0; y < height; y++) if (data[(y * width + x) * 4] < 100) return x;
  return width;
}

test("BH-300 a PDF with twenty pictures hands on sixteen, one at a time, and stops when the plan is found", async (t) => {
  const bytes = drawingPdf(Array.from({ length: 20 }, (_, i) => ({ drawing: true, x: 10 + i * 5 })));
  const timers = t.mock.method(globalThis, "setTimeout");
  const edges = [];
  let open = 0, overlapped = false;
  const { no, pages } = await readPdf(bytes, { onPicture: async (image) => {
    overlapped ||= open++ > 0;
    await new Promise((done) => setImmediate(done));
    edges.push(leftEdge(image));
    open--;
    return false;
  } });
  assert.equal(no, null);
  assert.equal(edges.length, 16);
  assert.equal(overlapped, false, "a picture came before the answer to the one before");
  assert.ok(edges.every((x, i) => i === 0 || x > edges[i - 1]), `not in the order of the pages: ${edges}`);
  assert.equal(pages.length, 20);
  assert.ok(pages.every((page) => !page.image), "a picture that was handed on is kept");
  assert.ok(timers.mock.calls.some((call) => call.arguments[1] === 60000), "the default deadline is not 60000");
  let calls = 0;
  await readPdf(bytes, { onPicture: async () => ++calls === 3 });
  assert.equal(calls, 3);
});

test("BH-300 the time limit is 60 seconds with onPicture and 8 seconds without it", async (t) => {
  const bytes = drawingPdf([{ drawing: true }]);
  const timers = t.mock.method(globalThis, "setTimeout");
  const waits = async (options) => {
    timers.mock.resetCalls();
    await readPdf(bytes, options);
    return timers.mock.calls.map((call) => call.arguments[1]);
  };
  const plain = await waits();
  assert.ok(plain.includes(8000) && !plain.includes(60000), `without onPicture: ${plain}`);
  const searched = await waits({ onPicture: async () => false });
  assert.ok(searched.includes(60000) && !searched.includes(8000), `with onPicture: ${searched}`);
});

test("BH-300 one picture of a quarter of the page is large, a smaller one is not", async () => {
  // of 595 by 842 points: 26, 24 and twice 15 percent
  const boxes = [[[60, 150, 400, 326]], [[60, 150, 400, 300]], [[60, 80, 300, 250], [60, 370, 300, 250]]];
  const { no, pages } = await readPdf(drawingPdf(boxes.map((one) => ({ boxes: one, lines: LINES }))));
  assert.equal(no, null);
  assert.ok(LINES.join("").length >= 200);
  assert.ok(pages[0].image, `26 percent gives no picture (${pages[0].no})`);
  assert.equal(pages[1].image, null, "24 percent");
  assert.equal(pages[2].image, null, "two of 15 percent");
});
