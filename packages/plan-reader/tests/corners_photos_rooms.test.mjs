import test from "node:test";
import assert from "node:assert/strict";
import { readPicture } from "../ui/plan_math.js";
import { picture, readPhotos } from "./corners_shared.mjs";

const photos = readPhotos(({ name, p, size }) => ({ rooms: readPicture(picture(name), { kind: "photo", corners: p.corners, size }).flat?.rooms.length }));
const say = JSON.stringify(photos, null, 1);

test("no photo has a room cut in two or run together with the next", () => {
  for (const p of photos) assert.equal(p.rooms, p.most, say);
});
