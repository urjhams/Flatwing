# Plan reader

Turns a picture of a floor plan into walls, doors, windows and rooms in metres. Plain JavaScript, no AI model, no network. Reading walls needs no package. It runs on the visitor's device. The words on a sheet are read by tesseract.js, on the device too (below). Reading the text of a PDF is not built yet; for it pdfjs-dist is pinned here.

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

**Limits.** Walls drawn as thin lines and slanted walls can run two rooms together. A stairwell in the drawing counts as a room. Flats on two levels are refused. Photos need the four corners.

## What the finder was measured on

The ten own sheets of `tests/sheets/list.mjs`, each sharp and on the 18 soft copies of `tests/sheets/soft.mjs`, on 28 December 2026. "Right" is every drawn room, in its place and about its size. "Refused" is no flat or "levels". "Wrong" is anything else. The time is the median of one soft copy in Node on the build machine. s8 is a photo: flattened with the drawn corners, read once, and only the room sizes compared. The other sheets are read with `toFlatTwice`.

| Sheet | Sharp | Right | Refused | Wrong | Median ms |
| --- | --- | --- | --- | --- | --- |
| s1-everything | right | 18 | 0 | 0 | 1157 |
| s2-two-languages | right | 18 | 0 | 0 | 969 |
| s3-no-floor | right | 18 | 0 | 0 | 583 |
| s4-turned-north | right | 18 | 0 | 0 | 850 |
| s5-thin-walls | right | 10 | 8 | 0 | 3723 |
| s6-big-table | right | 17 | 1 | 0 | 966 |
| s7-balcony-counted | right | 18 | 0 | 0 | 915 |
| s8-photo | right | 14 | 4 | 0 | 1306 |
| s9-coloured | right | 13 | 5 | 0 | 1939 |
| s10-coloured-bare | right | 17 | 1 | 0 | 1369 |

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
| Some soft copies of a photo of a full sheet (s8), where the info table looks like a second outline | refused |
| The same plan at another pixel size | can give another answer: no single working size is used |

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
