// The files that read a sheet and a PDF come from our own site, not from a CDN. They are not tracked: they are copied
// from packages/plan-reader/node_modules, with their licences. Copy them in before serving or deploying:
//   npm ci --prefix packages/plan-reader --no-audit --no-fund && node sites/flatwing/copy-readers.mjs
// The page loads none of them until a file is chosen. Sizes: packages/plan-reader/README.md.
// The OCR engine (ocr/) is published only with licences/readers/libtiff.txt: libtiff is compiled into it (BH-257).
import { cpSync, existsSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// [the file in node_modules, its place under js/vendor/]
const FILES = [
  ["tesseract.js/dist/tesseract.esm.min.js", "ocr/tesseract.esm.min.js"],
  ["tesseract.js/dist/worker.min.js", "ocr/worker.min.js"],
  // the LSTM engine only, in the three builds the worker picks from by what the processor can do
  ...["", "-simd", "-relaxedsimd"].map((cpu) => [`tesseract.js-core/tesseract-core${cpu}-lstm.wasm.js`, `ocr/tesseract-core${cpu}-lstm.wasm.js`]),
  ["@tesseract.js-data/deu/4.0.0_best_int/deu.traineddata.gz", "ocr/deu.traineddata.gz"],
  ["pdfjs-dist/legacy/build/pdf.min.mjs", "pdf/pdf.min.mjs"],
  ["pdfjs-dist/legacy/build/pdf.worker.min.mjs", "pdf/pdf.worker.min.mjs"],
  // the image decoders of scanned pages
  ...["jbig2", "openjpeg", "qcms_bg"].map((name) => [`pdfjs-dist/wasm/${name}.wasm`, `pdf/wasm/${name}.wasm`]),
  // and the same decoders as plain scripts: _headers lets no WebAssembly into the worker that opens a PDF
  ...["jbig2", "openjpeg"].map((name) => [`pdfjs-dist/wasm/${name}_nowasm_fallback.js`, `pdf/wasm/${name}_nowasm_fallback.js`]),
];
const LICENCES = [
  ["tesseract.js/LICENSE.md", "ocr/LICENSE.tesseract.js.md"],
  ["tesseract.js/dist/worker.min.js.LICENSE.txt", "ocr/worker.min.js.LICENSE.txt"],
  ["tesseract.js-core/LICENSE", "ocr/LICENSE.tesseract.js-core.txt"],
  ["pdfjs-dist/LICENSE", "pdf/LICENSE.pdfjs-dist.txt"],
  ...["JBIG2", "OPENJPEG", "PDFJS_JBIG2", "PDFJS_OPENJPEG", "QCMS", "PDFJS_QCMS"].map((name) => [`pdfjs-dist/wasm/LICENSE_${name}`, `pdf/wasm/LICENSE_${name}`]),
];
/** May the OCR engine be published? */
export const OCR = existsSync(new URL("licences/readers/libtiff.txt", import.meta.url));
const published = ([, to]) => OCR || !to.startsWith("ocr/");
const HEAD = "Files of other projects that this site serves. Their licence texts lie beside them.\n\n";
const PDF_NOTICE = "pdfjs-dist 6.5.438, Apache-2.0 (pdf/)\n";
const OCR_NOTICE = `tesseract.js 7.0.0, Apache-2.0 (ocr/)
tesseract.js-core 7.0.0, Apache-2.0 (ocr/tesseract-core-*)
@tesseract.js-data/deu 1.0.0, MIT for the package (ocr/deu.traineddata.gz). The trained data comes from tessdata, Apache-2.0.

Compiled into the OCR engine (ocr/tesseract-core-*). Their licence texts, as their repositories give them, lie in
ocr/licences/; SOURCES.md there names the versions.

Tesseract (Balearica fork), Apache-2.0: ocr/licences/tesseract.txt
Leptonica, BSD-2-Clause: ocr/licences/leptonica.txt
libjpeg, IJG License: ocr/licences/libjpeg.txt
This software is based in part on the work of the Independent JPEG Group.
giflib, MIT: ocr/licences/giflib.txt
libpng, PNG Reference Library License 2: ocr/licences/libpng.txt
libwebp, BSD-3-Clause: ocr/licences/libwebp.txt
zlib, Zlib: ocr/licences/zlib.txt
openlibm, MIT, ISC, BSD and public domain: ocr/licences/openlibm.txt
Emscripten, MIT or NCSA: ocr/licences/emscripten.txt
musl, MIT: ocr/licences/musl.txt
libc++, Apache-2.0 with LLVM exceptions: ocr/licences/libcxx.txt
libc++abi, Apache-2.0 with LLVM exceptions: ocr/licences/libcxxabi.txt
compiler-rt, Apache-2.0 with LLVM exceptions: ocr/licences/compiler-rt.txt
libtiff, libtiff License: ocr/licences/libtiff.txt
`;

/** What a deploy must hold, as paths in the site folder. */
export const READERS = FILES.filter(published).map(([, to]) => "js/vendor/" + to);

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const from = (file) => fileURLToPath(new URL("../../packages/plan-reader/node_modules/" + file, import.meta.url));
  const to = (file) => fileURLToPath(new URL("js/vendor/" + file, import.meta.url));
  for (const folder of ["ocr", "pdf"]) rmSync(to(folder), { recursive: true, force: true });
  for (const [source, place] of [...FILES, ...LICENCES].filter(published)) cpSync(from(source), to(place));
  // the licence texts of what is compiled into the engine, which its package does not ship. Kept as .md, published
  // as .txt; SOURCES.md keeps its name.
  const licences = new URL("licences/readers/", import.meta.url);
  for (const file of OCR ? readdirSync(licences) : []) {
    cpSync(fileURLToPath(new URL(file, licences)), to("ocr/licences/" + (file === "SOURCES.md" ? file : file.replace(/\.md$/, ".txt"))));
  }
  writeFileSync(to("NOTICE-readers.txt"), HEAD + PDF_NOTICE + (OCR ? OCR_NOTICE : ""));
}
