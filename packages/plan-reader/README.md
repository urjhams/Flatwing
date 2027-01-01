# Plan reader

Turns a picture of a floor plan into walls, doors, windows and rooms in metres. Plain JavaScript, no AI model, no network. Reading walls needs no package. It runs on the visitor's device. The words on a sheet are read by tesseract.js, on the device too (below). `pdf/read_pdf.js` reads the text layer of a PDF with its positions, using pdfjs-dist, and draws a page without text as a picture when that page is a plain scan.

A PDF is untrusted. An arbitrary page is never drawn: only one that paints nothing but images, with saves, restores, transforms and clips to one rectangle (and under a stamp text, which is left out of the picture); any other comes back without a picture, as "not a plain scan". So does a scan whose image cannot be decoded; one whose image is over 40 million pixels says "too large". A page with more text that holds an image over a quarter of the page gives a picture of its images only (no text, no drawn lines). Only the first three pictures are made; later pages are still checked. With `onPicture(image, page)` each picture is handed on as it is made, at most 16, the next one only after the answer; `true` ends the search, and no picture is kept. The text of all pages is read first: a limit or the deadline after that keeps what was read, and each page not reached says why it has no picture. The file is read in a worker that is ended after 8 seconds (60 seconds with `onPicture`), and its reading ends as "too large" when one page takes more than 900 MB of typed arrays made with `new` and canvases together, or the file more than 2.5 GB (or one canvas more than 160 MB; not counted are the copies that slice, map and the other methods of an array make, arrays made from something without a length, and plain ArrayBuffers) or a page lists more than 500000 drawing operators. Accepted risk: before it is known what a page paints, pdf.js has to open the file, read its text and list the page, which decodes its images and fonts; for up to 8 s (60 s with `onPicture`, which hands on up to 16 pictures) a hostile PDF that the visitor chose can use memory that is not counted while it opens, reads and lists the file (strings and operator lists inside pdf.js, what a canvas holds besides its pixels, and in a browser the decoded image bitmaps and canvases that pdf.js makes without the factory), which can end the visitor's own tab. With one very long piece of text a file of under 1 KB can make the reading use about 3.7 GB for up to 8 s (measured in Node) and so end the visitor's own tab; with `onPicture`, for up to 60 s. Drawing a plain scan takes uncounted memory too: drawing one image of up to 40 million pixels can take about 900 MB that is not counted (an A4 page at 600 dpi about 570 MB, about 1.1 GB from a cold start at the worst; measured in Node only). Nothing leaks and nothing is stored. The page that uses this has to offer "Stop", show the reason of a refusal, and ask for a page that is "not a plain scan" as a picture.

```js
import { toFlat } from "./to_flat.js";
import { flatten } from "./flatten.js";
import { clearEdge, squareCorners } from "./square.js";

const flat = toFlat(imageData, 78);                       // a scan or a screenshot, listed size in m²
// a photo, four corners (top left, top right, bottom right, bottom left); the walls of the plan put careless corners right
const flat2 = toFlat(clearEdge(flatten(photo, squareCorners(photo, corners).corners)), size);
```

`flat.rooms` has the area of each room, `flat.walls` and `flat.open` are boxes in metres, `flat.scale` is `"bar"` when a scale bar under the plan gave the size and `"size"` when the listed size did. The answer is `null` when no flat or no room is found.

On a full sheet the flat is found first (`sheet/find_flat.js`): the group of thick connected walls with gaps for doors and windows. A logo, a table and a balcony are not read. The small map and the compass are no rooms; `sheet/marks.js` reads them on their own (below). On a coloured plan the walls are told from the floor by their own colour, and loose thin strokes are furniture. A grainy picture is smoothed first. A scan or a screenshot is read at two or three sizes; where no two readings agree there is no flat, not a guess. A flat of one room is read once more, larger, and is no flat where that finds more rooms. A second group of walls with a gap, apart from the flat, is a second level, answered with "levels". Its line weight and what is in it do not matter: a logo, a small map or a table drawn like that is refused too; the page is then to ask the visitor to draw a frame around the flat.

Rooms and the frame come back as read, never as sure: each room has `sure: false`, and `flat.found` is "walls": they are found from the drawn walls, not from any printed word. The second reading of `toFlatTwice` is a filter, not a witness. What can confirm them is printed on the sheet (count of rooms, size) and is checked outside the reader. Without it, show the frames over the picture for the visitor to check.

A scale bar counts only with stretches of equal length, and one stretch is taken as one metre. If the rooms then come out far from the listed size, the listed size is used.

**Limits.** Walls drawn as thin lines and slanted walls can run two rooms together. Where two room names stand in one found room, `sheet/thin_walls.js` looks for the thin wall between them and otherwise says "two rooms, wall not read"; the plan step does not call it yet. A stairwell in the drawing counts as a room. Flats on two levels are refused. Photos need the four corners.

## The whole sheet in one call

```js
import { readSheet } from "./sheet/read_sheet.js";
const reading = await readSheet(imageData, { ocr: reader.ocr, listedSize, signal, onStep }); // the shape in sheet/shapes.js
```

No AI model: OCR, the finder, the thin walls, the facts and the marks. `no` says why there is no flat. It runs in one go and takes seconds, so a page calls it in a worker; `onStep` gives the facts first, then the flat.

**What is sure, and why.** A value is sure only where two independent witnesses agree. All else is read and not checked: show it as a row to confirm, never with a tick.

| Value | Sure when |
| --- | --- |
| Size | the printed size agrees with the rooms measured by the scale bar or by printed room sides, and reads the same when its box is read again |
| Count of rooms | the printed count is the number of rooms found with a living room or bedroom name |
| A single room | size and count are sure, every room has one name, every room measures at most 1.5 % more and at most 5 % less than its own printed area, and no word printed inside the flat lies outside every found room. All rooms are sure or none, and a sheet without an area per room gets none |
| The list of rooms | never complete (`roomsComplete: false`): a small room without a printed area can be missing, or merged into its neighbour (a merged room is larger than its print, but by under 1.5 % or behind a room measured small it goes unseen). Show the frames over the picture for the visitor to check, never a tick for "all rooms" |
| Floor, address | never here: the house's floors and the city's address lookup are the page's witnesses |
| North, small map | never here: the city outline is the second witness. So level c is never claimed from the sheet alone |

The walls are found without the printed size; it gives the scale only where neither a bar nor printed room sides do, and is then read, never sure. A printed size that is far from the measured rooms is left out, and where a bar or printed room sides measure the rooms, one above 1.5 times or under half of their total always is. Without a listed or printed size, a bar or printed room sides there is no flat ("size"). Not read: the heating, and the frame of the table (`frames.table` is null). A balcony outside the walls is not measured.

**Run time.** Node 25 on an Apple M1 Pro, 29 December 2026: 1 to 7 s for a sharp drawn sheet, up to 14 s for a soft copy of a coloured one. `node --test "tests/sure*.test.mjs" tests/full/sure_hard.test.mjs` takes about 4 minutes (30 December 2026), about 45 s of them in the OCR words handed in by hand (`hard words`).

**How to plant a wrong value.** Before the last `return out` in `sheet/read_sheet.js`, put `out.facts.floor = { value: 9, reading: "sure", sure: true };`. `tests/sure.test.mjs` must then fail. (`npm test` runs the quick set; the grids, hard finds and todos are in `tests/full/`.) It matches sure rooms by name and area, not by place, so two rooms of the same area with swapped names pass it.

## What the finder was measured on

The ten own sheets of `tests/sheets/list.mjs`, each sharp and on the 18 soft copies of `tests/sheets/soft.mjs`, on 28 December 2026. "Right" is every drawn room, in its place and about its size. "Refused" is no flat or "levels". "Wrong" is anything else. The time is the median of one soft copy in Node 25 on an Apple M1 Pro (8 cores), one process, on 29 December with a load average of 6 to 9 from other work; a phone is slower. s8 is a photo: flattened with the drawn corners, read once, and only the room sizes compared. The other sheets are read with `toFlatTwice`.

| Sheet | Sharp | Right | Refused | Wrong | Median ms |
| --- | --- | --- | --- | --- | --- |
| s1-everything | right | 18 | 0 | 0 | 1116 |
| s2-two-languages | right | 18 | 0 | 0 | 1073 |
| s3-no-floor | right | 18 | 0 | 0 | 540 |
| s4-turned-north | right | 18 | 0 | 0 | 1113 |
| s5-thin-walls | right | 10 | 8 | 0 | 4045 |
| s6-big-table | right | 17 | 1 | 0 | 1103 |
| s7-balcony-counted | right | 18 | 0 | 0 | 1115 |
| s8-photo | right | 14 | 4 | 0 | 1426 |
| s9-coloured | right | 13 | 5 | 0 | 1478 |
| s10-coloured-bare | right | 17 | 1 | 0 | 1615 |

The table is not the whole picture: other colours, glass doors and sizes of these sheets do read wrong, see below.

## Known limits of the finder

| What | Answer |
| --- | --- |
| Soft copies of coloured plans with other wall colours or a glass door of 3.8 m and more, of a page with a black band, and of s5: a room cut in two, two rooms run together, a room or wall outside the flat | wrong rooms, `sure: false`; the cases are in `tests/sheets/hard_find.mjs` |
| Coloured plans with mustard or green walls and grain, at 1100 px | wrong rooms (six for five) |
| Thin inner walls on a clean sheet of 500 to 700 px | wrong: one room for four |
| A second outline with walls under 5 px, or whose only gap is bare and longer than 15 times its wall (20 in the thinnest walls) | not seen, left out without a word: the listed size is spread over the first level |
| A grainy coloured plan at 1000 px (s10, grain 12 to 26) | refused ("plan"), was read before |
| A one-door plan with walls of 5 px on a page of 2000 px and more, the door 200 px wide | refused ("plan") |
| A soft single flat (s3 at 1.25 times its size, blur 1.5) | refused ("levels") |
| A logo, small map or framed table with one gap, apart from the flat | refused ("levels") |
| The full sheet s1, sharp, at the 1100 px of the plan step (all five rooms read from 1200 px up) | refused ("levels") |
| Some soft copies of a photo of a full sheet (s8), where the info table looks like a second outline | refused |
| A picture with more than 5000 wall rectangles (a crafted or heavily textured one; the own sheets and their soft copies have 1035 at most) | refused ("plan"), not searched |
| A second level with a solid thick thing inside it (a chimney, a column, a thick wall stub), its walls slimmer than the flat's | not seen, left out without a word: the listed size is spread over the first level |
| The same plan at another pixel size | can give another answer: no single working size is used |

The veto of a second outline is by size and openings only; inputs where a second level is still read past are listed in `tests/sheets/hard_find.mjs`.

**What works best.** A scan or a screenshot of the plan. A photo of a flat sheet with four corners works in our tests. A curled sheet does not. When walls that should be parallel still lean towards each other by more than 1 degree after the correction, the plan step shows no areas and asks to move the corners (`isSlanted()` in `ui/plan_math.js`). That check does not judge curled paper, where each wall bends its own way. A window is a gap in an outer wall with thin lines across it, a gap without them is a door. The plan step also moves each corner to the edge of the paper where one is near, before and after the walls put them right.

## The small map and the compass

`readMarks(image, { flat, words })` in `sheet/marks.js` reads them outside the flat's frame. A small map is one closed outline, far smaller than the flat, with one filled part and nothing else inside; it gives the place along the house and the side. A compass is a ring with a needle and an N beyond its tip, read by OCR or by its strokes (upright, turned by quarters or turned with the needle; a thin or ornate letter may match neither). Anything less clear is not read, also a map whose outline has an entrance, a second filled patch in any colour or a filled ground, or a very long house drawn at a slant. A flat highlighted in a light colour is not read.

North is as read, never sure. A compass read off by half a turn is not caught here: the house outline gives only its axis, so only the assembly or the visitor's side of the street can confirm it.

## The words on a sheet

`sheet/ocr.js` reads the printed words with tesseract.js and the German data. It is loaded only when `loadOcr()` is called. A page passes the addresses of its own copies, and none of them is a CDN; without them it gets no OCR. In Node the files come from `node_modules`.

```js
import { loadOcr } from "./sheet/ocr.js";

const reader = await loadOcr({ paths: { lib, worker, core, lang } }); // tesseract.esm.min.js, worker.min.js, core and data folders
const words = await reader.ocr(imageData); // [{ text, box, confidence }], or [] when reader.ok is false
await reader.close();
```

A weak word is cut out, enlarged and read again. A coloured plan is read from its near-black ink, and once more turned for upright numbers. Not every word is read, and "m²" often comes back as "m?" with a high confidence.

### What the site serves

`sites/flatwing/copy-readers.mjs` copies these from the installed packages into the site, with their licences and a NOTICE. The page asks for none of them before a file is chosen. The OCR engine (`ocr/`) is copied and published only once `sites/flatwing/licences/readers/libtiff.txt` is there (`licences/readers/SOURCES.md`). Bytes in the staged site, raw and after `gzip -9`, measured on 28 December 2026. What the host's own compression sends can differ.

| File under `js/vendor/` | Raw bytes | gzip bytes |
| --- | --- | --- |
| ocr/tesseract.esm.min.js | 63,220 | 10,615 |
| ocr/worker.min.js | 111,307 | 33,625 |
| ocr/tesseract-core-lstm.wasm.js | 3,896,484 | 1,460,889 |
| ocr/tesseract-core-simd-lstm.wasm.js | 3,899,472 | 1,461,552 |
| ocr/tesseract-core-relaxedsimd-lstm.wasm.js | 3,905,767 | 1,462,763 |
| ocr/deu.traineddata.gz | 1,333,102 | 1,331,781 |
| pdf/pdf.min.mjs | 537,769 | 155,595 |
| pdf/pdf.worker.min.mjs | 1,327,591 | 394,374 |
| pdf/wasm/jbig2.wasm | 103,671 | 41,079 |
| pdf/wasm/openjpeg.wasm | 220,817 | 70,569 |
| pdf/wasm/qcms_bg.wasm | 96,589 | 35,473 |
| pdf/wasm/jbig2_nowasm_fallback.js | 132,439 | 41,703 |
| pdf/wasm/openjpeg_nowasm_fallback.js | 338,458 | 89,540 |

A browser takes one of the three engine builds, by what its processor can do. All three are LSTM only, as the engine is run that way; the builds with the old engine are left out, and so are the `.wasm` files beside them, because each `.wasm.js` holds its own. Reading a sheet so takes about 2.84 MB with gzip. A PDF takes about 0.55 MB, and a scanned one up to 0.28 MB more for its image decoders. The worker that opens a PDF has no WebAssembly (`_headers`): pdf.js asks for a `.wasm` decoder, is refused and takes the `_nowasm_fallback.js` script. Colour profiles (`qcms_bg.wasm`) have no such script, so pdf.js goes on without them.

The whole staged site is 223 files and 21,694,903 bytes. No file is over the 25 MiB that Cloudflare Pages takes: the largest has 3,905,767 bytes.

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