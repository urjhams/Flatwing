// Streets and trees around the samples (D-056, D-102): the real data, what it costs, and that it never comes before the first picture.
import test from "node:test";
import assert from "node:assert/strict";
import { T, houseIn, openWorld } from "./stage.mjs";
import { GROUND } from "../ground_data.js";
import { HOMES, sampleBoxes } from "../houses.js";
import { streetsOf, treesOf } from "../bake_ground.mjs";
import { MOST_TRIANGLES } from "../budget.js";

const plainIn = (scene) => scene.children.find((o) => o.isMesh);
const grounds = (scene) => houseIn(scene).g.children.filter((o) => o.material === plainIn(scene).material);
async function standing(id) {
  const all = await openWorld([{ id, name: id }]), { page, world } = all;
  assert.deepEqual([grounds(page.scene).length, plainIn(page.scene).visible], [0, true], "the first picture waits for none of it");
  for (let i = 0; i < 200 && !grounds(page.scene).length; i++) { await new Promise((done) => setImmediate(done)); await page.frame(20); }
  await page.until(() => grounds(page.scene)[0]?.scale.y > 0.99);
  return { ...all, mesh: grounds(page.scene)[0] };
}
const trianglesIn = (scene) => {
  let all = 0;
  scene.traverseVisible((o) => { if (o.isMesh) all += ((o.geometry.index ?? o.geometry.attributes.position).count / 3) * (o.isInstancedMesh ? o.count : 1); });
  return all;
};

for (const id of Object.keys(HOMES)) test(id + ": streets and trees take the place of the plain ground, so no draw call and no shadow is added, and the budget holds", async () => {
  const { page, world, mesh } = await standing(id), plain = plainIn(page.scene), { streets, trees } = GROUND[id];
  assert.deepEqual([plain.visible, mesh.visible, mesh.castShadow, mesh.receiveShadow], [false, true, false, true]);
  assert.equal(mesh.geometry.index.count / 3, 64 + streets.faces.length / 3 + (trees.length / 4) * 26);
  assert.ok(Math.max(...mesh.geometry.index.array) < mesh.geometry.attributes.position.count, "every face has its corners");
  assert.ok(trianglesIn(page.scene) <= MOST_TRIANGLES, String(trianglesIn(page.scene)));
  const box = new T.Box3().setFromBufferAttribute(mesh.geometry.attributes.position), high = Math.max(...trees.filter((_, i) => i % 4 === 2)) / 10;
  assert.ok(Math.abs(box.max.y - high) < 0.01 && box.min.y === 0, "as high as the highest tree of the register");
  world.dispose();
});

test("no tree stands in a house or between the camera and the flat's house", () => {
  for (const house of Object.values(HOMES)) for (let t = 0, { trees } = GROUND[house.id]; t < trees.length; t += 4) {
    const [x, y] = [trees[t] / 10, trees[t + 1] / 10], e = x - house.at[0], n = y - house.at[1], to = [Math.sin(house.yaw), -Math.cos(house.yaw)];
    const ahead = e * to[0] + n * to[1], aside = Math.abs(e * to[1] - n * to[0]);
    assert.ok(!(ahead > 0.1 && ahead < 94.9 && aside < 29.9), house.id + " in front " + [x, y]);
    for (const b of sampleBoxes(house.hm)) { const u = (x - b.x) * Math.cos(b.a) + (y - b.y) * Math.sin(b.a), v = (y - b.y) * Math.cos(b.a) - (x - b.x) * Math.sin(b.a); assert.ok(Math.abs(u) >= b.w / 2 - 0.1 || Math.abs(v) >= b.d / 2 - 0.1, house.id + " in a house " + [x, y]); }
  }
});

test("the bake: a street keeps its area and its hole, a tree without a height is left out", () => {
  const ring = (a, b) => [[a, a], [b, a], [b, b], [a, b], [a, a]];
  const { points, faces } = streetsOf([{ geometry: { coordinates: [[ring(0, 40), ring(10, 20)]] } }], [0, 0]);
  let area = 0;
  for (let i = 0; i < faces.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => [points[faces[i + k] * 2] / 10, points[faces[i + k] * 2 + 1] / 10]); area += ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2; }
  assert.equal(area, 1500, "seen from above every triangle has its front up");
  const [x, y] = GROUND.marzahn.trees, tree = (baumhoehe) => ({ geometry: { coordinates: [x / 10, y / 10] }, properties: { baumhoehe, kronedurch: 6 } });
  assert.deepEqual(treesOf([tree(null), tree(12)], HOMES.marzahn, [0, 0]), [x, y, 120, 60]);
});
