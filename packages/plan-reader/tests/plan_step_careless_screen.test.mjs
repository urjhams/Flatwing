import test from "node:test";
import assert from "node:assert/strict";
import { readPng } from "./png.mjs";
import { toFlat } from "../to_flat.js";
import { joined, readPicture } from "../ui/plan_math.js";
import { at, carelessSheets, plans } from "./careless_shared.mjs";

carelessSheets("screen");

// BH-006
test("a scan is read as it is: no corner correction, also when corners are left over", () => {
  for (const [name, { size }] of Object.entries(plans)) {
    const image = readPng(at(`plans/${name}.png`)), before = image.data.slice(), plain = joined(toFlat(image, size), image);
    const leftOver = [[40, 40], [image.width - 40, 60], [image.width - 60, image.height - 40], [60, image.height - 60]];
    for (const corners of [undefined, leftOver]) {
      const got = readPicture(image, { kind: "scan", corners, size });
      assert.deepEqual({ ...got, flat: { ...got.flat, ms: 0 } }, { flat: { ...plain, ms: 0 } }, name); // ms is the time it took
    }
    assert.ok(Buffer.from(image.data.buffer).equals(Buffer.from(before.buffer)), `${name}: the picture was painted on`);
  }
});
