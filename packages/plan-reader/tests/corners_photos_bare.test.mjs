import test from "node:test";
import assert from "node:assert/strict";
import { toFlat } from "../to_flat.js";
import { flatten } from "../flatten.js";
import { readPicture } from "../ui/plan_math.js";
import { picture, readPhotos, share } from "./corners_shared.mjs";

// This one test takes longer than 8 s on its own, so it has a file to itself.
const photos = readPhotos(({ name, p, rooms, size }) => {
  const image = picture(name);
  const bare = toFlat(flatten(image, p.corners), size), got = readPicture(image, { kind: "photo", corners: p.corners, size });
  return { no: got.no, rooms: got.flat?.rooms.length, bare: share(rooms, bare), step: share(rooms, got.flat) };
});
const say = JSON.stringify(photos, null, 1);

test("the plan step reads no photo worse than the bare reader, and all 15 reach 75 percent", () => {
  assert.equal(photos.length, 15);
  for (const p of photos) assert.ok(!p.no && p.step >= p.bare - 1e-9 && p.step >= 0.75, say);
});
