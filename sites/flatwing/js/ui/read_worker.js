// The slow readers of a picture, off the page's thread (read_file.js starts one worker for each job and ends it):
// { image } asks whether the picture shows walls, { image, ocr: paths } reads a sheet's printed words.
const PLAN_READER = "../../plan-reader/";

async function walls(image) {
  const [{ toFlat }, { isPlan }] = await Promise.all([import(PLAN_READER + "to_flat.js"), import(PLAN_READER + "ui/plan_math.js")]);
  const flat = toFlat(image, 60); // any size: it only sets a scale
  return !!flat && isPlan(flat);
}

async function sheet(image, paths, listedSize) {
  const [{ readSheet }, { loadOcr }] = await Promise.all([import(PLAN_READER + "sheet/read_sheet.js"), import(PLAN_READER + "sheet/ocr.js")]);
  const engine = await loadOcr({ paths });
  if (!engine.ok) throw new Error("no OCR");
  return readSheet(image, { ocr: engine.ocr, listedSize, onStep: (step) => self.postMessage({ step }) });
}

self.onmessage = async ({ data: { image, ocr, size } }) => {
  try {
    self.postMessage({ done: await (ocr ? sheet(image, ocr, size) : walls(image)) });
  } catch {
    self.postMessage({ failed: true });
  }
};
