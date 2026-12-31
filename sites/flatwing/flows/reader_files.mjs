// The files a deploy must hold so that the page can read a sheet and a PDF from its own site
// (readers_host.test.mjs, and every test that builds a folder for scripts/check_deploy.mjs).
// from: the file in packages/plan-reader/node_modules it is a copy of. to: its place in the site.
import { existsSync } from "node:fs";

const ocr = (from, name = from.split("/").at(-1)) => ({ from, to: "js/vendor/ocr/" + name });
const pdf = (from, name) => ({ from: "pdfjs-dist/" + from, to: "js/vendor/pdf/" + name });

/** Every file of the two readers. */
export const ALL_READERS = [
  ocr("tesseract.js/dist/tesseract.esm.min.js"),
  ocr("tesseract.js/dist/worker.min.js"),
  // the engine is LSTM only, and the worker picks one of these three by what the device's processor can do
  ocr("tesseract.js-core/tesseract-core-lstm.wasm.js"),
  ocr("tesseract.js-core/tesseract-core-simd-lstm.wasm.js"),
  ocr("tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js"),
  ocr("@tesseract.js-data/deu/4.0.0_best_int/deu.traineddata.gz"),
  pdf("legacy/build/pdf.min.mjs", "pdf.min.mjs"),
  pdf("legacy/build/pdf.worker.min.mjs", "pdf.worker.min.mjs"),
  pdf("wasm/jbig2.wasm", "wasm/jbig2.wasm"),
  pdf("wasm/openjpeg.wasm", "wasm/openjpeg.wasm"),
  pdf("wasm/qcms_bg.wasm", "wasm/qcms_bg.wasm"),
  pdf("wasm/jbig2_nowasm_fallback.js", "wasm/jbig2_nowasm_fallback.js"),
  pdf("wasm/openjpeg_nowasm_fallback.js", "wasm/openjpeg_nowasm_fallback.js"),
];

/** What a deploy of this repository holds: the OCR engine only with its last licence text (BH-257). */
export const READERS = existsSync(new URL("../licences/readers/libtiff.txt", import.meta.url)) ? ALL_READERS : ALL_READERS.filter((r) => !r.to.startsWith("js/vendor/ocr/"));
