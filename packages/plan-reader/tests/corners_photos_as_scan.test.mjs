import test from "node:test";
import assert from "node:assert/strict";
import { readPicture } from "../ui/plan_math.js";
import { picture, readPhotos } from "./corners_shared.mjs";

// This one test takes longer than 8 s on its own, so it has a file to itself.
const photos = readPhotos(({ name, size }) => ({ asScan: readPicture(picture(name), { kind: "scan", size }).no }));
const say = JSON.stringify(photos, null, 1);

test("a photo is not read as if it were a scan", () => {
  for (const p of photos) assert.ok(p.asScan === "photo" || p.asScan === "plan", say);
});
