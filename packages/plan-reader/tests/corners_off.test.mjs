import test from "node:test";
import assert from "node:assert/strict";
import { readPicture } from "../ui/plan_math.js";
import { off, picture, plans, readPhotos, share, sheets } from "./corners_shared.mjs";

const photos = readPhotos();

test("the rooms are right with every corner 6 pixels off on a phone", () => {
  for (const name of ["2-studio-screen", "4-stairwell-curl", "5-no-bar-fold"]) {
    const image = picture(name), { rooms, size } = plans[sheets[name].plan];
    for (const corners of off(sheets[name].corners, 6)) {
      const { no, flat } = readPicture(image, { kind: "photo", corners, size });
      assert.equal(no, undefined, name);
      assert.equal(flat.rooms.length, photos.find((p) => p.name === name).most, name);
      assert.ok(share(rooms, flat) >= 0.75, name + " " + flat.rooms.map((r) => r.m2).join());
      assert.equal(flat.scale, name.startsWith("5") ? "size" : "bar", name);
    }
  }
});
