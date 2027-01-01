// readPdf with onPicture: the end of the search, and a drawing inside a form. Every drawing here is invented.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readPdf } from "../pdf/read_pdf.js";
import { drawingPdf } from "./bh_300_pdf.mjs";

const two = () => drawingPdf([{ drawing: true }, { drawing: true }]);

// The test moves the clock, so a slow start of the worker is not part of the deadline. The caller is still in onPicture
// when the deadline passes: a clock that stops during onPicture would never end this.
for (const [name, late] of [["true", (yes) => yes(true)], ["a throw", (yes, no) => no(new Error("late"))]]) {
  test("the deadline counts the time in onPicture, and " + name + " after it changes nothing", { timeout: 30000 }, async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    let answer, asked;
    const inPicture = new Promise((done) => { asked = done; });
    const reading = readPdf(two(), { deadline: 3000, onPicture: () => new Promise((yes, no) => { answer = () => late(yes, no); asked(); }) });
    await Promise.race([inPicture, reading]);
    assert.ok(answer, "no picture before the deadline");
    t.mock.timers.tick(3000);
    const got = await reading;
    assert.equal(got.no, null);
    assert.deepEqual(got.pages.map((p) => p.no), [null, "took too long"]);
    const before = structuredClone(got);
    answer();
    await new Promise((done) => setImmediate(done));
    assert.deepEqual(got, before);
  });
}

test("an onPicture that throws ends the reading, with its reason on the pages not reached", async () => {
  let calls = 0;
  const { no, pages } = await readPdf(two(), { onPicture: () => { calls++; throw new Error("mine"); } });
  assert.equal(calls, 1);
  assert.equal(no, null);
  assert.deepEqual(pages.map((p) => p.no), [null, "library"]);
});

/** One A4 page with text: a drawing inside a form with its own matrix (high up), then one placed by the page (low). */
function formPdf() {
  const stream = (body, more = "") => `<< /Length ${body.length}${more} >>\nstream\n${body}\nendstream`;
  const lines = Array.from({ length: 8 }, (_, i) => `BT /F 11 Tf 60 ${460 - i * 20} Td (Invented listing line ${i}: a bright flat.) Tj ET`);
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F 4 0 R >> /XObject << /Form 6 0 R /Dark 7 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    stream([...lines, "/Form Do", "400 0 0 200 100 50 cm /Dark Do"].join("\n")),
    stream("/Dark Do", " /Type /XObject /Subtype /Form /BBox [0 0 1 1] /Matrix [500 0 0 300 40 500] /Resources << /XObject << /Dark 7 0 R >> >>"),
    stream("\0", " /Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceGray /BitsPerComponent 8"),
  ];
  let out = "%PDF-1.4\n";
  const at = objects.map((body, i) => {
    const start = out.length;
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return start;
  });
  const table = at.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("");
  out += `xref\n0 ${at.length + 1}\n0000000000 65535 f \n${table}trailer\n<< /Size ${at.length + 1} /Root 1 0 R >>\nstartxref\n${out.length}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(out, "latin1"));
}

test("a drawing inside a form is drawn where the form's matrix puts it, and the matrix ends with the form", async () => {
  const { pages: [page] } = await readPdf(formPdf());
  assert.ok(page.image, `no picture (${page.no})`);
  const { data, width, height } = page.image;
  // x and y in PDF points from the bottom left
  const dark = (x, y) => data[(Math.floor((1 - y / 842) * height) * width + Math.floor((x / 595) * width)) * 4] < 100;
  assert.ok(dark(300, 650), "the drawing inside the form is missing");
  assert.ok(dark(300, 150), "the drawing after the form is missing");
  assert.ok(!dark(300, 480), "the text or a misplaced drawing is in the picture");
  // along the middle of the first text line, which starts at x 60 on the baseline 460
  assert.ok(!Array.from({ length: 300 }, (_, i) => 60 + i / 2).some((x) => dark(x, 463)), "the text is in the picture");
});
