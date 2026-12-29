// What each button puts into the city, against the prototype's own data for the three samples.
import test from "node:test";
import assert from "node:assert/strict";
import { T, createLayers, edges, hex, middleOf, sizeOf } from "./stage.mjs";
import { HOMES, sampleNoise } from "../houses.js";
import { sideAt } from "../sides.js";
import { CITY, near, sameNumbers } from "./helpers.mjs";

const put = (id, what, layers = createLayers()) => { const h = { house: HOMES[id], g: new T.Group(), layer: null }; layers.put(h, what); return { layers, h, layer: h.layer, parts: [...h.layer.g.children] }; };
const place = (mesh, i) => new T.Vector3().fromArray(mesh.instanceMatrix.array, i * 16 + 12).toArray();
const size = (mesh, i) => [0, 5, 10].map((k) => mesh.instanceMatrix.array[i * 16 + k]);
const flatColour = (o, colour, opacity) => { const m = o.material; assert.deepEqual([hex(m.color), m.opacity, m.transparent, m.depthTest, m.fog], [colour, opacity, true, false, false], "seen through every house and the haze"); };

/** The police area's outline is one InstancedMesh (ruling of 29 December 2026): one plain mesh for each of its instances, to be checked. */
function oneByOne(shared) {
  assert.ok(shared.isInstancedMesh, "the outline is one mesh");
  return Array.from({ length: shared.count }, (_, i) => {
    const m = new T.Mesh(shared.geometry, shared.material), at = new T.Matrix4();
    shared.getMatrixAt(i, at); at.decompose(m.position, m.quaternion, m.scale); m.renderOrder = shared.renderOrder;
    return m;
  });
}

/** Each kind of thing takes its meshes from the list, in the order they were put in. */
const CHECK = {
  pins(list, next) {
    for (const [x, y, colour, large, tall] of list) {
      const ball = next(), pole = next();
      sameNumbers(middleOf(ball), [x, tall, -y], "ball", 1e-3); sameNumbers(sizeOf(ball), Array(3).fill(9.2 * large), "ball", 1e-3);
      sameNumbers(edges(pole).y, [0, tall], "pole", 1e-3); near(sizeOf(pole)[0], 1.1, "pole", 1e-3); sameNumbers(middleOf(pole), [x, tall / 2, -y], "pole", 1e-3);
      assert.deepEqual([hex(ball.material.color), hex(ball.material.emissive), hex(pole.material.color), ball.castShadow], [colour, colour, colour, true]);
    }
  },
  paths(list, next) {
    for (const [x, y, colour] of list) {
      const steps = next(), count = Math.floor(Math.hypot(x, y) / 9);
      assert.equal(steps.count, count, "a step every 9 metres");
      for (const i of [0, count - 1]) { const k = (i + 1) / (count + 0.4); sameNumbers(place(steps, i), [x * k, 2, -y * k], "step", 1e-3); }
      near(steps.geometry.parameters.radius, 1.9, "step"); assert.equal(steps.renderOrder, 7); flatColour(steps, colour, 0.95);
    }
  },
  lines(list, next) {
    for (const [points, colour, wide] of list) for (let i = 1; i < points.length; i++) {
      const part = next(), [a, b] = [points[i - 1], points[i]], long = Math.hypot(b[0] - a[0], b[1] - a[1]), [ex, ey] = long ? [(b[0] - a[0]) / long, (b[1] - a[1]) / long] : [1, 0];
      part.updateWorldMatrix(true, true); part.geometry.computeBoundingBox();
      const { max } = part.geometry.boundingBox, end = part.localToWorld(new T.Vector3(max.x, 0, 0)), side = part.localToWorld(new T.Vector3(0, 0, max.z)).sub(part.position);
      sameNumbers(end.toArray(), [b[0] + ex * wide / 2, 2, -b[1] - ey * wide / 2], "a line ends half its width behind the point", 1e-3);
      near(side.length() * 2, wide, "width", 1e-3); assert.equal(part.renderOrder, 6); flatColour(part, colour, 0.95);
    }
  },
  dots(list, next) {
    for (const [x, y, colour, r] of list) {
      const rim = next(), dot = next();
      sameNumbers(middleOf(rim), [x, 3, -y], "rim", 1e-3); sameNumbers(middleOf(dot), [x, 4, -y], "dot", 1e-3);
      near(sizeOf(rim)[0], 2 * r, "rim", 1e-3); near(sizeOf(dot)[0], 1.2 * r, "dot", 1e-3);
      assert.ok(rim.renderOrder < dot.renderOrder && rim.renderOrder > 7); flatColour(rim, "#ffffff", 1); flatColour(dot, colour, 1);
    }
  },
  area(points, next) {
    const field = next(), e = edges(field), x = points.map((p) => p[0]), y = points.map((p) => p[1]);
    sameNumbers([...e.x, ...e.z, ...e.y], [Math.min(...x), Math.max(...x), -Math.max(...y), -Math.min(...y), 0.6, 0.6], "area", 1e-2);
    assert.deepEqual([hex(field.material.color), field.material.opacity, field.material.depthWrite, field.material.fog], ["#ffd257", 0.5, false, false]);
  },
  sun(path, next, { house, layer }) {
    const hours = next(), ball = next(), R = house.top > 40 ? 105 : 62, at = ([around, up]) => [house.at[0] + Math.sin(around) * Math.cos(up) * R, Math.sin(up) * R, -house.at[1] - Math.cos(around) * Math.cos(up) * R];
    assert.equal(hours.count, path.length); path.forEach((p, i) => sameNumbers(place(hours, i), at(p), "hour", 1e-3));
    assert.deepEqual(layer.sunAt, path[0]);
    layer.sunAt = path[12]; layer.tick(0, null); sameNumbers(middleOf(ball), at(path[12]), "the sun stands at its hour", 1e-3); near(sizeOf(ball)[0], R * 0.17, "sun", 1e-3);
    assert.deepEqual([hex(hours.material.color), hex(ball.material.color), ball.material.fog], ["#ffb52e", "#ffc64d", false]);
  },
  stack(shares, next, { house, layer }, id) {
    assert.equal(layer.stack, true, "the house makes room");
    let below = 0;
    for (const [share, colour] of shares) {
      const high = (house.top - 3) * share;
      for (const roof of CITY.houses[id].roofs) {
        const e = edges(next()), x = roof.map((p) => p[0]), y = roof.map((p) => p[1]);
        sameNumbers([...e.y, ...e.x, ...e.z], [below, below + Math.max(0.2, high - 0.35), Math.min(...x), Math.max(...x), -Math.max(...y), -Math.min(...y)], colour, 1e-3);
      }
      below += high;
    }
  },
};

// BH-005
for (const id in HOMES) for (const [name, { what }] of Object.entries(CITY.layers[id])) {
  test(`"${name}" stands in the city as in the prototype: ${id}`, () => {
    const { h, layer, parts } = put(id, what), next = () => parts.shift();
    if (what.area) parts.splice(1, 1, ...oneByOne(parts[1]));
    for (const [kind, data] of Object.entries(what)) CHECK[kind](data, next, { house: HOMES[id], layer }, id);
    assert.equal(parts.length, 0, "and nothing else");
    assert.equal(h.g.children.length, 1);
  });
}

test("the stack has the colours of the cost, and casts a shadow", () => {
  const { stack } = CITY.layers.kreuzberg.money.what, { parts } = put("kreuzberg", { stack }), roofs = CITY.houses.kreuzberg.roofs.length;
  assert.deepEqual(parts.map((o) => hex(o.material.color)), stack.flatMap(([, colour]) => Array(roofs).fill(colour)));
  assert.ok(parts.every((o) => o.castShadow && o.receiveShadow));
});

// changed by the plan of 2026-12-25, parts N and S (D-019): the colour is the side of the wall, not the loudness
test("the noise bars: one for each figure of the city, as high as it is loud, in the colour of their side", () => {
  const noise = sampleNoise("kreuz"), { layer, parts: [bars] } = put("kreuzberg", { noise }), c = new T.Color();
  assert.equal(bars.count, CITY.houses.kreuzberg.noise.length);
  noise.forEach(([x, y], i) => { bars.getColorAt(i, c); assert.equal(hex(c), { street: "#ee5a2a", yard: "#3d7bff", end: "#ffb52e" }[sideAt(HOMES.kreuzberg, [x, y])]); });
  assert.equal(bars.castShadow, true);
  layer.tick(10, null); near(size(bars, 0)[1], 0.01, "they start on the ground", 1e-6);
  layer.tick(10.4, null); near(size(bars, 0)[1], (noise[0][2] - 26) * 0.5 * (1 - 0.5 ** 3), "half the time", 1e-5);
  layer.tick(11, null);
  noise.forEach(([x, y, db], i) => { sameNumbers(place(bars, i), [x, 0, -y], "place", 1e-4); sameNumbers(size(bars, i), [1, (db - 26) * 0.5, 1], "size", 1e-4); });
  sameNumbers(sizeOf(new T.Mesh(bars.geometry)), [1.24, 1, 1.24], "one bar", 1e-3);
});

test("while one side is heard its bars beat and the others are thin and lower", () => {
  // changed by the plan of 2026-12-25, parts N and S (D-019): a bar belongs to its side, not to its loudness
  const noise = [[0, -9, 59.5, "street"], [0, 9, 38.4, "yard"], [5, 0, 50, "end"]], { layer, parts: [bars] } = put("kreuzberg", { noise });
  assert.equal(!!layer.live(0, null), true, "they are about to grow");
  layer.tick(0, null); assert.equal(!!layer.live(1, null), true); assert.equal(!!layer.live(1.2, null), false, "and then the picture stands still");
  assert.equal(!!layer.live(1.2, "street"), true);
  const heard = (side, t) => { layer.tick(t, side); return noise.map(([, , db], i) => [size(bars, i)[0], size(bars, i)[1] / ((db - 26) * 0.5)]); };
  for (const [side, loud] of [["street", 0], ["yard", 1]]) {
    const times = Array.from({ length: 60 }, (_, i) => heard(side, 2 + i / 15)), beat = times.map((t) => t[loud][1]);
    near(Math.max(...beat), 1.09, "beat", 0.01); near(Math.min(...beat), 0.91, "beat", 0.01);
    for (const t of times) for (const i of [0, 1, 2]) if (i !== loud) sameNumbers(t[i], [0.55, 0.75], `${side}: a bar that is not heard`, 1e-5); else near(t[i][0], 1, "width", 1e-6);
  }
});

test("one layer takes the place of the one before, and gives its memory back", () => {
  const { layers, h, layer } = put("kreuzberg", { stack: [[1, "#34405c"]], pins: [[10, 10, "#ff8a3d"]] }), shape = layer.g.children[0].geometry, pin = layer.g.children.at(-2);
  let freed = 0; shape.addEventListener("dispose", () => freed++);
  sameNumbers(middleOf(pin), [10, 34, -10], "a pin without a size", 1e-3); near(sizeOf(pin)[0], 9.2, "a pin without a size", 1e-3);
  layers.put(h, { pins: [[20, 0, "#ff8a3d", 1, 30]] });
  assert.deepEqual([h.g.children.length, h.layer.stack, freed], [1, false, 1]);
  assert.equal(h.layer.g.children[0].material, pin.material, "the same look is not made again");
  layers.put(h, null); assert.deepEqual([h.g.children.length, h.layer], [0, null]);
  layers.clear(h); layers.clear(undefined); assert.equal(h.layer, null);
});

test("a sample of every look is ready before a button is pressed, with the looks the buttons use", () => {
  const layers = createLayers(), ready = layers.samples().children, looks = (o) => [o.geometry, o.material, !!o.isInstancedMesh].map((v) => v.uuid ?? v).join();
  const known = new Set(ready.map((o) => o.material.type + (o.isInstancedMesh ? " many" : "") + (o.instanceColor ? " coloured" : ""))), kind = (o) => o.material.type + (o.isInstancedMesh ? " many" : "") + (o.instanceColor ? " coloured" : "");
  for (const { what } of Object.values(CITY.layers.kreuzberg)) for (const o of put("kreuzberg", what, layers).parts) assert.ok(known.has(kind(o)), kind(o));
  const bars = put("kreuzberg", { noise: sampleNoise("kreuz") }, layers).parts[0];
  assert.ok(ready.some((o) => looks(o) === looks(bars)), "the bars are the very same thing");
  assert.ok(ready.every((o) => !o.frustumCulled), "none is left out because it is outside the picture");
  assert.equal(ready.filter((o) => o.castShadow).length, 2);
  let freed = 0; for (const o of ready) { o.geometry.addEventListener("dispose", () => freed++); o.material.addEventListener("dispose", () => freed++); }
  layers.dispose(); assert.equal(freed, ready.length * 2);
});

// BH-005
test("a numbered pin has its number on its head, of one size on the screen and seen through every house", () => {
  const written = [], before = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => new Proxy({ fillText: (text) => written.push(text) }, { get: (c, name) => c[name] ?? (() => {}), set: () => true }) }) };
  try {
    const { layers, h, parts } = put("kreuzberg", { pins: [[10, 20, "#ff8a3d", 1, 30, 1], [50, 60, "#ff8a3d", 1, 40, 2], [70, 80, "#ff8a3d", 1, 40]] });
    const heads = parts.filter((o) => o.isSprite);
    assert.deepEqual(written, ["1", "2"], "a pin without a number has none");
    assert.deepEqual(heads.map((o) => o.position.toArray()), [[10, 35, -20], [50, 45, -60]]);
    assert.ok(heads.every((o) => o.center.y === 1), "it hangs below the point where the name's arrow ends");
    for (const { material: m, scale } of heads) assert.deepEqual([m.sizeAttenuation, m.depthTest, m.fog, scale.x === scale.y], [false, false, false, true]);
    assert.ok(heads[0].renderOrder > heads[1].renderOrder && heads[1].renderOrder > 9, "the nearer place on top, and both above the lines");
    let freed = 0; for (const o of heads) o.material.map.addEventListener("dispose", () => freed++);
    layers.put(h, { pins: [[10, 20, "#ff8a3d", 1, 30, 1]] });
    assert.equal(written.length, 2, "the same head is not drawn again");
    layers.dispose(); assert.equal(freed, 2);
  } finally {
    globalThis.document = before;
  }
});
