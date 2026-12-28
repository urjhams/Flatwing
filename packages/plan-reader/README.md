# Plan reader

Turns a picture of a floor plan into walls, doors, windows and rooms in metres. Plain JavaScript, no AI model, no network. Reading walls needs no package. It runs on the visitor's device. Reading the words on a sheet and the text of a PDF is not built yet; for it tesseract.js and pdfjs-dist are pinned here.

```js
import { toFlat } from "./to_flat.js";
import { flatten } from "./flatten.js";
import { clearEdge, squareCorners } from "./square.js";

const flat = toFlat(imageData, 78);                       // a scan or a screenshot, listed size in m²
// a photo, four corners (top left, top right, bottom right, bottom left); the walls of the plan put careless corners right
const flat2 = toFlat(clearEdge(flatten(photo, squareCorners(photo, corners).corners)), size);
```

`flat.rooms` has the area of each room, `flat.walls` and `flat.open` are boxes in metres, `flat.scale` is `"bar"` when a scale bar under the plan gave the size and `"size"` when the listed size did. The answer is `null` when no flat or no room is found.

On a full sheet the flat is found first (`sheet/find_flat.js`): the group of thick connected walls with gaps for doors and windows. A logo, a table, a small map, a compass and a balcony are not read. On a coloured plan the walls are told from the floor by their own colour, and loose thin strokes are furniture. A grainy picture is smoothed first. A scan or a screenshot is read at two or three sizes; where no two readings agree there is no flat, not a guess. A flat of one room is read once more, larger, and is no flat where that finds more rooms. A second group of walls with openings is a second level, answered with "levels".

A scale bar counts only with stretches of equal length, and one stretch is taken as one metre. If the rooms then come out far from the listed size, the listed size is used.

**Limits.** Walls drawn as thin lines and slanted walls can run two rooms together. A stairwell in the drawing counts as a room. Flats on two levels are refused. Photos need the four corners.

**What works best.** A scan or a screenshot of the plan. A photo of a flat sheet with four corners works in our tests. A curled sheet does not. When walls that should be parallel still lean towards each other by more than 1 degree after the correction, the plan step shows no areas and asks to move the corners (`isSlanted()` in `ui/plan_math.js`). That check does not judge curled paper, where each wall bends its own way. A window is a gap in an outer wall with thin lines across it, a gap without them is a door. The plan step also moves each corner to the edge of the paper where one is near, before and after the walls put them right.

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
