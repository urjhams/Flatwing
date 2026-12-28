# Plan reader

Turns a picture of a floor plan into walls, doors, windows and rooms in metres. Plain JavaScript, no AI model, no network. Reading walls needs no package. It runs on the visitor's device. The words on a sheet are read by tesseract.js, on the device too (below). `pdf/read_pdf.js` reads the text layer of a PDF with its positions, using pdfjs-dist, and draws a page without text as a picture when that page is a plain scan.

A PDF is untrusted. An arbitrary page is never drawn: only one that paints nothing but images, with saves, restores, transforms and clips to one rectangle (and under a stamp text, which is left out of the picture); any other comes back without a picture, as "not a plain scan". So does a scan whose image cannot be decoded; one whose image is over 40 million pixels says "too large". Only the first three plain scans are drawn; later pages are still checked. The text of all pages is read first: a limit or the deadline after that keeps what was read, and each page not reached says why it has no picture. The file is read in a worker that is ended after 8 seconds, and its reading ends as "too large" when one page takes more than 900 MB of typed arrays made with `new` and canvases together, or the file more than 2.5 GB (or one canvas more than 160 MB; not counted are the copies that slice, map and the other methods of an array make, arrays made from something without a length, and plain ArrayBuffers) or a page lists more than 500000 drawing operators. Accepted risk: before it is known what a page paints, pdf.js has to open the file, read its text and list the page, which decodes its images and fonts; for up to 8 s a hostile PDF that the visitor chose can use memory that is not counted while it opens, reads and lists the file (strings and operator lists inside pdf.js, what a canvas holds besides its pixels, and in a browser the decoded image bitmaps and canvases that pdf.js makes without the factory), which can end the visitor's own tab. With one very long piece of text a file of under 1 KB can make the reading use about 3.7 GB for up to 8 s (measured in Node) and so end the visitor's own tab. Drawing a plain scan takes uncounted memory too: drawing one image of up to 40 million pixels can take about 900 MB that is not counted (an A4 page at 600 dpi about 570 MB, about 1.1 GB from a cold start at the worst; measured in Node only). Nothing leaks and nothing is stored. The page that uses this has to offer "Stop", show the reason of a refusal, and ask for a page that is "not a plain scan" as a picture.

```js
import { toFlat } from "./to_flat.js";
import { flatten } from "./flatten.js";
import { clearEdge, squareCorners } from "./square.js";

const flat = toFlat(imageData, 78);                       // a scan or a screenshot, listed size in m²
// a photo, four corners (top left, top right, bottom right, bottom left); the walls of the plan put careless corners right
const flat2 = toFlat(clearEdge(flatten(photo, squareCorners(photo, corners).corners)), size);
```

`flat.rooms` has the area of each room, `flat.walls` and `flat.open` are boxes in metres, `flat.scale` is `"bar"` when a scale bar under the plan gave the size and `"size"` when the listed size did. The answer is `null` when no rooms are found.

A scale bar counts only with stretches of equal length, and one stretch is taken as one metre. If the rooms then come out far from the listed size, the listed size is used.

**Limits.** Walls drawn as thin lines and slanted walls can run two rooms together. A stairwell in the drawing counts as a room. Flats on two levels are refused. Photos need the four corners.

**What works best.** A scan or a screenshot of the plan. A photo of a flat sheet with four corners works in our tests. A curled sheet does not. When walls that should be parallel still lean towards each other by more than 1 degree after the correction, the plan step shows no areas and asks to move the corners (`isSlanted()` in `ui/plan_math.js`). That check does not judge curled paper, where each wall bends its own way. A window is a gap in an outer wall with thin lines across it, a gap without them is a door. The plan step also moves each corner to the edge of the paper where one is near, before and after the walls put them right.

## The words on a sheet

`sheet/ocr.js` reads the printed words with tesseract.js and the German data. It is loaded only when `loadOcr()` is called. A page passes the addresses of its own copies, and none of them is a CDN; without them it gets no OCR. In Node the files come from `node_modules`.

```js
import { loadOcr } from "./sheet/ocr.js";

const reader = await loadOcr({ paths: { lib, worker, core, lang } }); // tesseract.esm.min.js, worker.min.js, core and data folders
const words = await reader.ocr(imageData); // [{ text, box, confidence }], or [] when reader.ok is false
await reader.close();
```

A weak word is cut out, enlarged and read again. A coloured plan is read from its near-black ink, and once more turned for upright numbers. Not every word is read, and "m²" often comes back as "m?" with a high confidence.

## The plan step for a page

`ui/plan_step.js` is the whole step as one component: choose a picture, set four corners on a photo with a magnifier above the finger, read, tap a stairwell away. `ui/plan_step.css` belongs to it. `demo/index.html` shows it, also at https://flatwing-spike.pages.dev/plan-reader/demo/ while the spike sites are up.

```js
import { mountPlanStep } from "./ui/plan_step.js";
mountPlanStep(container, { size: 78, onFlat: (flat) => {} });
```

Tests: `npm ci && npm test`. The packages are pinned and installed only here: tesseract.js 7.0.0 with its core and the German data, and pdfjs-dist 6.5.438. jpeg-js and @napi-rs/canvas are needed only by the tests.

## Licences

| Package | Licence |
| --- | --- |
| tesseract.js 7.0.0 | Apache-2.0 |
| tesseract.js-core 7.0.0 | Apache-2.0 |
| @tesseract.js-data/deu 1.0.0 | MIT (the package); the trained data comes from tessdata, Apache-2.0 |
| pdfjs-dist 6.5.438 | Apache-2.0 |
| jpeg-js 0.4.4 (tests only) | BSD-3-Clause |
| @napi-rs/canvas 1.2.1 (tests only) | MIT |

Whoever hosts the German data ships both of these notices.
