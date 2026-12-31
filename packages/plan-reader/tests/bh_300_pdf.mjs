// Fixture of BH-300: A4 pages that hold printed lines, an embedded drawing of a flat, or both.
// tests/sheets/pdf.mjs writes only text pages or one whole-page scan, so the mixed file is written here.
const W = 400, H = 300;

/** A grey drawing: outer walls and one inner wall on white. */
function walls() {
  const px = Buffer.alloc(W * H, 255);
  const fill = (x0, y0, x1, y1) => { for (let y = y0; y < y1; y++) px.fill(0, y * W + x0, y * W + x1); };
  fill(20, 20, 380, 30); fill(20, 270, 380, 280); fill(20, 20, 30, 280); fill(370, 20, 380, 280); fill(195, 20, 203, 200);
  return px;
}

/** pages: { drawing?: true, x?: number, boxes?: number[][], lines?: string[] } (plain ASCII lines, no brackets; x: where
 * the drawing starts; boxes: the drawing once per [x, y, width, height] in points, on a page of 595 by 842). */
export function drawingPdf(pages) {
  const stream = (body, more = "") => `<< /Length ${body.length}${more} >>\nstream\n${body}\nendstream`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pages.map((_, i) => `${5 + i * 2} 0 R`).join(" ")}] /Count ${pages.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    stream(walls().toString("latin1"), ` /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceGray /BitsPerComponent 8`),
    ...pages.flatMap(({ drawing, x = 60, boxes = drawing ? [[x, 150, 475, 356]] : [], lines = [] }, i) => [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> ${boxes.length ? "/XObject << /Plan 4 0 R >>" : ""} >> /Contents ${6 + i * 2} 0 R >>`,
      stream([
        ...lines.map((text, k) => `BT /F1 11 Tf 1 0 0 1 60 ${780 - k * 20} Tm (${text}) Tj ET`),
        ...boxes.map(([left, bottom, w, h]) => `q ${w} 0 0 ${h} ${left} ${bottom} cm /Plan Do Q`),
      ].join("\n")),
    ]),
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
