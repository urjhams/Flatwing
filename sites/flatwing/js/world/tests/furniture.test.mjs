// Sample furniture (D-053, D-057): where the rules put it, the switch, and the name and size on a tap.
import test from "node:test";
import assert from "node:assert/strict";
import { T, houseIn, openWorld, partsIn } from "./stage.mjs";
import { furnitureOf } from "../bake_furniture.mjs";
import { KREUZBERG_FLAT } from "../sample_flat.js";
import { MARZAHN_FLAT } from "../../marzahn_flat.js";

const PLANS = [["Kreuzberg and Karlshorst", KREUZBERG_FLAT], ["Marzahn", MARZAHN_FLAT]];
const rect = ([, x, y, w, d]) => [x, y, x + w, y + d];
const meet = (a, b) => a[0] < b[2] - 0.002 && b[0] < a[2] - 0.002 && a[1] < b[3] - 0.002 && b[1] < a[3] - 0.002;
const has = (list, x, y) => list.some((r) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]);
const corners = ([x0, y0, x1, y1]) => [[x0, y0], [x1, y0], [x0, y1], [x1, y1], [(x0 + x1) / 2, (y0 + y1) / 2]];
const solid = (plan) => [...plan.walls.filter((r) => r[2] - r[0] > 0.03 && r[3] - r[1] > 0.03), ...plan.open.filter((o) => o.kind === "window").map((o) => o.r)];
const roomOf = (plan, thing) => plan.rooms.find((room) => corners(rect(thing)).every(([x, y]) => has(room.floor, x, y)));

for (const [name, plan] of PLANS) {
  test(name + ": the baked furniture is what the rules give for this plan", () => assert.deepEqual(plan.things, furnitureOf(plan)));

  test(name + ": every piece stands in one room, in no wall, no window and no other piece", () => {
    for (const thing of plan.things) {
      assert.ok(roomOf(plan, thing), thing[7] + " stands in one room");
      for (const r of solid(plan)) assert.ok(!meet(rect(thing), r), thing[7] + " stands in the wall " + r);
    }
    for (const [i, a] of plan.things.entries()) for (const b of plan.things.slice(i + 1)) {
      const above = a[6] >= b[6] + b[5] || b[6] >= a[6] + a[5];
      assert.ok(above || !meet(rect(a), rect(b)), a[7] + " stands in " + b[7]);
    }
  });

  test(name + ": nothing stands before a door, and somebody 50 cm wide walks from every door of a room to the others", () => {
    for (const { r, axis, kind } of plan.open) {
      if (kind === "window") { // nothing tall before it
        const near = [r[0] - 0.3, r[1] - 0.3, r[2] + 0.3, r[3] + 0.3];
        for (const thing of plan.things) assert.ok(thing[5] + thing[6] < 1 || !meet(rect(thing), near), thing[7] + " before a window");
      } else {
        const way = axis ? [r[0] - 0.9, r[1], r[2] + 0.9, r[3]] : [r[0], r[1] - 0.9, r[2], r[3] + 0.9];
        for (const thing of plan.things) assert.ok(!meet(rect(thing), way), thing[7] + " before a door");
      }
    }
    const wide = 0.25, full = [...solid(plan), ...plan.things.map(rect)].map((r) => [r[0] - wide, r[1] - wide, r[2] + wide, r[3] + wide]);
    for (const room of plan.rooms.filter((one) => plan.things.some((t) => roomOf(plan, t) === one))) {
      const doors = plan.open.filter((o) => o.kind !== "window" && o.rooms.includes(room.id)).map(({ r, axis }) => {
        const x = (r[0] + r[2]) / 2, y = (r[1] + r[3]) / 2;
        return [[0.5, 0], [-0.5, 0]].map(([away, along]) => (axis ? [x + away, y + along] : [x + along, y + away])).find((p) => has(room.floor, ...p));
      }).filter(Boolean);
      assert.ok(doors.length, room.name + " has a door");
      const key = (x, y) => Math.round(x * 10) + "," + Math.round(y * 10), seen = new Set(), next = [doors[0].map((v) => Math.round(v * 10) / 10)];
      while (next.length) {
        const [x, y] = next.pop();
        if (seen.has(key(x, y)) || !has(room.floor, x, y) || has(full, x, y)) continue;
        seen.add(key(x, y)); next.push([x + 0.1, y], [x - 0.1, y], [x, y + 0.1], [x, y - 0.1]);
      }
      for (const door of doors) assert.ok(seen.has(key(...door)), room.name + ": the way to the door at " + door);
      assert.ok(seen.size > 50, room.name + ": free floor");
    }
  });
}

test("no house has more boxes than the prototype's furniture had: the picture costs no more", () => {
  assert.deepEqual([KREUZBERG_FLAT.things.length <= 16, MARZAHN_FLAT.things.length <= 21], [true, true]);
});

test("only a room whose name says its type is furnished", () => {
  const furnished = (plan) => [...new Set(plan.things.map((t) => roomOf(plan, t).name))].sort();
  assert.deepEqual(furnished(KREUZBERG_FLAT), ["Bath", "Bedroom", "Kitchen", "Living room", "Study"]);
  assert.deepEqual(furnished(MARZAHN_FLAT), ["Bath", "Bedroom", "Living room"], "Room 2 and Room 3 stay empty");
  for (const [, plan] of PLANS) assert.deepEqual(furnitureOf({ ...plan, rooms: plan.rooms.map((r) => ({ ...r, name: "" })) }), []);
  const small = { walls: [[-0.1, -0.1, 1.1, 0], [-0.1, 1, 1.1, 1.1], [-0.1, 0, 0, 1], [1, 0, 1.1, 1]], rooms: [{ name: "Bedroom", floor: [[0, 0, 1, 1]] }] };
  assert.deepEqual(furnitureOf(small), [], "what does not fit is left out");
});

async function inFlat(id = "kreuzberg", plan = KREUZBERG_FLAT) {
  const { page, world, heard } = await openWorld([{ id, name: "K" }, { id: "karlshorst", name: "B" }]);
  world.setFlat(id, plan); world.flyTo(id); await page.play(9000); world.look("flat"); await page.play(2000);
  return { page, world, heard, titles: () => heard.labels.map((l) => l.title), sizes: () => heard.labels.filter((l) => l.id === "piece").map((l) => `${l.title}, ${l.small}`) };
}

test("while it is seen the picture says Sample furniture, and the switch takes both away and brings them back", async () => {
  for (const [id, plan] of [["kreuzberg", KREUZBERG_FLAT], ["marzahn", MARZAHN_FLAT]]) {
    const { page, world, titles } = await inFlat(id, plan), group = () => houseIn(page.scene).flat.children.at(-1);
    assert.ok(titles().includes("Sample furniture")); assert.equal(group().visible, true); assert.equal(world.hasFurniture(id), true);
    world.setFurniture(false); await page.frame();
    assert.ok(!titles().includes("Sample furniture")); assert.equal(group().visible, false); assert.equal(page.last.shadows, true, "its shadows go too");
    assert.ok(titles().includes("Living room"), "the rooms keep their names");
    world.setFurniture(true); await page.frame();
    assert.ok(titles().includes("Sample furniture")); assert.equal(group().visible, true);
    world.look("house"); await page.play(1500); assert.ok(!titles().includes("Sample furniture"));
    world.dispose();
  }
});

test("a flat without furniture says nothing of it", async () => {
  const { things, ...bare } = KREUZBERG_FLAT, { world, titles } = await inFlat("kreuzberg", bare);
  assert.equal(world.hasFurniture("kreuzberg"), false); assert.equal(world.hasFurniture("karlshorst"), false);
  assert.ok(titles().includes("Bedroom")); assert.ok(!titles().includes("Sample furniture"));
});

test("a tap on a piece shows its name and real size, a tap beside it or a drag does not", async () => {
  const { page, world, sizes } = await inFlat();
  const group = houseIn(page.scene).flat.children.at(-1);
  const tap = async (v, slide = 0) => {
    const p = v.clone().project(page.lens), at = { pointerId: 1, clientX: ((p.x + 1) / 2) * 390, clientY: ((1 - p.y) / 2) * 844 };
    page.fire("pointerdown", at);
    if (slide) page.fire("pointermove", { ...at, clientX: at.clientX + slide });
    page.fire("pointerup", at); await page.frame();
  };
  const [bed] = partsIn(group).filter((p) => p.mesh.userData.boxes[p.i][3].startsWith("Bed,")), top = new T.Vector3((bed.x[0] + bed.x[1]) / 2, bed.y[1], (bed.z[0] + bed.z[1]) / 2);
  assert.deepEqual(sizes(), []);
  await tap(top); assert.deepEqual(sizes(), ["Bed, 1.80 x 2.00 m"]);
  await tap(new T.Vector3(top.x, top.y, top.z + 400)); assert.deepEqual(sizes(), [], "beside it");
  await tap(top, 40); assert.deepEqual(sizes(), [], "a drag turns the flat");
  await tap(top); world.setFurniture(false); await page.frame(); assert.deepEqual(sizes(), []);
  await tap(top); world.setFurniture(true); await page.frame(); assert.deepEqual(sizes(), [], "a hidden piece has no name");
});
