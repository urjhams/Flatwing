// The files that read a sheet and a PDF come from our own site, not from a CDN. They are not tracked: they are copied
// from packages/plan-reader/node_modules, with their licences. Copy them in before serving or deploying:
//   npm ci --prefix packages/plan-reader --no-audit --no-fund && node sites/flatwing/copy-readers.mjs
// The page loads none of them until a file is chosen. Sizes: packages/plan-reader/README.md.
import { cpSync, realpathSync, rmSync, writeFileSync } from "node:fs";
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
const NOTICE = `Files of other projects that this site serves. Their licence texts lie beside them.

tesseract.js 7.0.0, Apache-2.0 (ocr/)
tesseract.js-core 7.0.0, Apache-2.0 (ocr/tesseract-core-*)
@tesseract.js-data/deu 1.0.0, MIT for the package (ocr/deu.traineddata.gz). The trained data comes from tessdata, Apache-2.0.
pdfjs-dist 6.5.438, Apache-2.0 (pdf/)

Compiled into the OCR engine (ocr/tesseract-core-*), beside Tesseract itself (Apache-2.0):

This software is based in part on the work of the Independent JPEG Group. (libjpeg, Copyright (C) 2014, Thomas G. Lane, Guido Vollbeding)
libpng, PNG Reference Library License. zlib, zlib License, Copyright (C) Jean-loup Gailly and Mark Adler.
Emscripten runtime, MIT. LLVM libc++, Apache-2.0 with LLVM exceptions.

Leptonica, BSD 2-Clause
Copyright (C) 2001-2020 Leptonica. All rights reserved.

libwebp, BSD 3-Clause
Copyright (c) 2010, Google Inc. All rights reserved.

For Leptonica and libwebp:
Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:
1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.
For libwebp also:
3. Neither the name of Google nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.
THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

libtiff
Copyright (c) 1988-1997 Sam Leffler
Copyright (c) 1991-1997 Silicon Graphics, Inc.
Permission to use, copy, modify, distribute, and sell this software and its documentation for any purpose is hereby granted without fee, provided that (i) the above copyright notices and this permission notice appear in all copies of the software and related documentation, and (ii) the names of Sam Leffler and Silicon Graphics may not be used in any advertising or publicity relating to the software without the specific, prior written permission of Sam Leffler and Silicon Graphics.
THE SOFTWARE IS PROVIDED "AS-IS" AND WITHOUT WARRANTY OF ANY KIND, EXPRESS, IMPLIED OR OTHERWISE, INCLUDING WITHOUT LIMITATION, ANY WARRANTY OF MERCHANTABILITY OR FITNESS FOR A PARTICULAR PURPOSE. IN NO EVENT SHALL SAM LEFFLER OR SILICON GRAPHICS BE LIABLE FOR ANY SPECIAL, INCIDENTAL, INDIRECT OR CONSEQUENTIAL DAMAGES OF ANY KIND, OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER OR NOT ADVISED OF THE POSSIBILITY OF DAMAGE, AND ON ANY THEORY OF LIABILITY, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

giflib, MIT, Copyright (c) 1997 Eric S. Raymond
musl (C library of Emscripten), MIT, Copyright (c) 2005-2020 Rich Felker, et al.
For giflib and musl:
Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
`;

/** What a deploy must hold, as paths in the site folder. */
export const READERS = FILES.map(([, to]) => "js/vendor/" + to);

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const from = (file) => fileURLToPath(new URL("../../packages/plan-reader/node_modules/" + file, import.meta.url));
  const to = (file) => fileURLToPath(new URL("js/vendor/" + file, import.meta.url));
  for (const folder of ["ocr", "pdf"]) rmSync(to(folder), { recursive: true, force: true });
  for (const [source, place] of [...FILES, ...LICENCES]) cpSync(from(source), to(place));
  writeFileSync(to("NOTICE-readers.txt"), NOTICE);
}
