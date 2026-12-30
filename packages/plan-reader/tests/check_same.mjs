// Same results, proven: node tests/check_same.mjs (not named *.test.mjs, so npm test leaves it alone).
// Reads every drawn sheet, sharp and as two soft copies, with toFlatTwice, readPicture and findFlat, and hashes all but `ms`.
// On dev (328899f) it gave: cceec1ba275aa75e6fc4dbea7b55cea49b14b7ef6f3cd8a79f1d44f55e090db4
import { createHash } from "node:crypto";
import { SHEETS } from "./sheets/list.mjs";
import { draw } from "./sheets/draw.mjs";
import { softCopy } from "./sheets/soft.mjs";
import { toFlatTwice } from "../to_flat.js";
import { findFlat } from "../sheet/find_flat.js";
import { readPicture } from "../ui/plan_math.js";

const all = createHash("sha256");
for (const s of SHEETS) {
  const { image, truth } = await draw(s), size = s.expected.facts.size ?? 60;
  for (const [name, picture] of [["sharp", image], ...["blur 1.0", "JPEG 60"].map((n) => [n, softCopy(image, n).image])]) {
    const got = [toFlatTwice(picture, size), readPicture(picture, { kind: "scan", size }), findFlat(picture)];
    if (truth.corners && name === "sharp") got.push(readPicture(picture, { kind: "photo", corners: truth.corners, size }));
    const text = JSON.stringify(got, (key, v) => (key === "ms" ? undefined : v));
    all.update(text);
    console.log(s.id, name, createHash("sha256").update(text).digest("hex").slice(0, 12));
  }
}
console.log("all", all.digest("hex"));
