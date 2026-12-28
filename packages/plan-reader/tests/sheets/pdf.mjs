// A small PDF writer: A4 pages with Helvetica text at given positions, or one page that is only a picture.
import { deflateSync } from "node:zlib";
import { SHEETS } from "./list.mjs";
import { draw } from "./draw.mjs";

// WinAnsi is Latin-1 but for a few signs; the euro is the only one of those used here.
const winAnsi = (text) => text.replace(/€/g, "\x80").replace(/[\\()]/g, "\\$&");

function file(objects) {
  const parts = [Buffer.from("%PDF-1.4\n", "latin1")], at = [];
  let length = parts[0].length;
  objects.forEach((body, i) => {
    const whole = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), Buffer.from(body, "latin1"), Buffer.from("\nendobj\n")]);
    at.push(length); parts.push(whole); length += whole.length;
  });
  const table = at.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("");
  parts.push(Buffer.from(`xref\n0 ${at.length + 1}\n0000000000 65535 f \n${table}trailer\n<< /Size ${at.length + 1} /Root 1 0 R >>\nstartxref\n${length}\n%%EOF\n`));
  return new Uint8Array(Buffer.concat(parts));
}

const stream = (bytes, more = "") => `<< /Length ${bytes.length}${more} >>\nstream\n${bytes.toString("latin1")}\nendstream`;

/** pages: { size: [w, h], content, resources }; object 3 is the font, further objects follow the pages. */
function document(pages, extra = []) {
  const kids = pages.map((_, i) => `${4 + i * 2} 0 R`).join(" ");
  return file([
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    ...pages.flatMap(({ size, content, resources }, i) => [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${size.join(" ")}] /Resources << ${resources} >> /Contents ${5 + i * 2} 0 R >>`,
      stream(Buffer.from(content, "latin1")),
    ]),
    ...extra,
  ]);
}

/** order "columns" writes all labels first and then all values, at the same positions. */
export async function makePdf(pdf, { order } = {}) {
  if (pdf.kind === "scan") {
    const { image } = await draw(SHEETS.find((s) => s.id === pdf.sheet)), { data, width, height } = image;
    const rgb = Buffer.alloc(width * height * 3);
    for (let i = 0; i < width * height; i++) rgb.set(data.subarray(i * 4, i * 4 + 3), i * 3);
    const size = [width / 2, height / 2];
    // the picture is object 6: after catalog, pages, font, the page and its content
    return document(
      [{ size, content: `q ${size[0]} 0 0 ${size[1]} 0 0 cm /Sheet Do Q`, resources: "/XObject << /Sheet 6 0 R >>" }],
      [stream(deflateSync(rgb), ` /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode`)],
    );
  }
  const items = order === "columns" ? [...pdf.items.filter((i) => !i.label), ...pdf.items.filter((i) => i.label)] : pdf.items;
  const pages = Math.max(...items.map((i) => i.page ?? 1));
  return document(Array.from({ length: pages }, (_, n) => ({
    size: [595, 842],
    content: items.filter((i) => (i.page ?? 1) === n + 1).map((i) => `BT /F1 11 Tf 1 0 0 1 ${i.x} ${i.y} Tm (${winAnsi(i.text)}) Tj ET`).join("\n"),
    resources: "/Font << /F1 3 0 R >>",
  })));
}
