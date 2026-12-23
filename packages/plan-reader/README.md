# Plan reader

Turns a picture of a floor plan into walls, doors, windows and rooms in metres. Plain JavaScript, no AI, no network, no packages. It runs on the visitor's device in under a second.

```js
import { toFlat } from "./to_flat.js";
import { flatten } from "./flatten.js";

const flat = toFlat(imageData, 78);                       // a scan or a screenshot, listed size in m²
const flat2 = toFlat(flatten(photoData, corners), 78);    // a phone photo, four corners: top left, top right, bottom right, bottom left
```

`flat.rooms` has the area of each room, `flat.walls` and `flat.open` are boxes in metres, `flat.scale` is `"bar"` when a scale bar under the plan gave the size and `"size"` when the listed size did. The answer is `null` when no rooms are found.

A scale bar counts only with stretches of equal length, and one stretch is taken as one metre. If the rooms then come out far from the listed size, the listed size is used.

**Limits.** Walls drawn as thin lines and slanted walls can run two rooms together. A stairwell in the drawing counts as a room. Flats on two levels are refused. Photos need the four corners.

Tests: `node --test tests/*.test.mjs`
