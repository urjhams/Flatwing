// Prints the text items of the three own PDFs of the plan reader, for tests/listing_pdf.test.mjs, where they are held
// as plain data: the site's tests must not import the packages of packages/plan-reader. Run it by hand after
// "npm ci" in packages/plan-reader:  node tests/fixtures/make_listing_pdf_items.mjs
import { PDFS } from "../../../../packages/plan-reader/tests/sheets/list.mjs";
import { makePdf } from "../../../../packages/plan-reader/tests/sheets/pdf.mjs";
import { readPdf } from "../../../../packages/plan-reader/pdf/read_pdf.js";

const round = (n) => Math.round(n * 10) / 10;
for (const pdf of PDFS) {
  const { no, pages } = await readPdf(await makePdf(pdf));
  if (no) throw new Error(`${pdf.id}: ${no}`);
  console.log(pdf.id, JSON.stringify(pages.map((p) => ({ width: p.width, height: p.height, text: p.text, words: p.words.map((w) => [w.text, ...w.box.map(round)]) }))));
}
