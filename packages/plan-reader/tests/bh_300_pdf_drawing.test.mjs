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
