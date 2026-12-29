// What the scene holds: ground, houses, windows, the flat's own house, the glow, the lights and the haze, by night and by day.
import test from "node:test";
import { TIMES } from "../camera.js";
import assert from "node:assert/strict";
import { T, createCity, createLight, edges, hex, houseIn, openPage, openWorld } from "./stage.mjs";
import { HOMES } from "../houses.js";
import { fogAt, glowAt, skyAt } from "../sky.js";
import { solar } from "../shows.js";
import { APPROVED, CITY, near, sameNumbers } from "./helpers.mjs";
import { mark } from "./mark.mjs";

const FULL = 2 * Math.PI, { page, world, heard } = await openWorld(Object.keys(HOMES).map((id) => ({ id, name: id })));
const first = { eye: page.lens.position.clone(), far: page.scene.fog.far, near: page.scene.fog.near, view: page.lens.view, sky: page.canvas.style.background };
await page.play(3000);
const night = APPROVED.sky[0], day = APPROVED.sky[1];

/** One row for each thing of an instanced mesh: place, turn, size, then the numbers the shader needs. */
function rowsOf(mesh) {
  const m = mesh.instanceMatrix.array, { aD, aB, aH, aY } = mesh.geometry.attributes, length = (i) => Math.hypot(m[i], m[i + 1], m[i + 2]);
  return Array.from({ length: mesh.count }, (_, i) => {
    const o = i * 16, c = mesh.instanceColor.array.slice(i * 3, i * 3 + 3);
    return { at: [m[o + 12], m[o + 13], m[o + 14]], turn: (Math.atan2(-m[o + 2], m[o]) + FULL) % FULL, size: [length(o), length(o + 4), length(o + 8)], dist: aD.array[i], sinks: aB.array[i], high: aH.array[i], up: aY.array[i], colour: [...c] };
  });
}
const close = (rows, want, what, gap) => { const got = mark(rows); assert.equal(got.count, want.count, what); near(got.sum / want.sum, 1, what, gap); };

// BH-001
test("the first picture: Kreuzberg from the start page, deep in the haze, behind it the night sky", () => {
  const want = APPROVED.eyes.find((e) => e.house === "kreuzberg" && e.view === "land");
  sameNumbers(first.eye.toArray(), want.position, "camera", 1e-4);
  const haze = APPROVED.shots.phone.kreuzberg.land.dist;
  near(first.near, haze * 0.05, "haze begins"); near(first.far, haze * 0.42, "haze is complete");
  assert.equal(first.sky, `linear-gradient(${night.top}, ${night.low} 46%, ${night.fog} 62%)`);
  assert.equal(heard.ready.length, 1);
});

test("the haze lifts after the first picture", () => {
  const { near: from, far } = page.scene.fog, want = fogAt(0, APPROVED.shots.phone.kreuzberg.land.dist, 0);
  sameNumbers({ from, far }, { from: want.near, far: want.far }, "haze");
});

test("the houses around the flat are the prototype's: place, turn, size, distance, which ones sink, and their shade", () => {
  const { around } = houseIn(page.scene), rows = rowsOf(around);
  close(rows.map((r) => [...r.at, r.turn, ...r.size, r.dist, r.sinks, r.high, ...r.colour]), CITY.houses.kreuzberg.boxes, "houses", 1e-6);
  assert.deepEqual([around.castShadow, around.receiveShadow, around.customDepthMaterial.isMeshDepthMaterial], [true, true, true], "their shadow grows with them");
  assert.equal(rows.filter((r) => r.sinks).length, APPROVED.around.kreuzberg.sinking);
});

test("every window is there, and the lit ones are lit in the prototype's five warm colours", () => {
  const { windows } = houseIn(page.scene), want = CITY.houses.kreuzberg, rows = rowsOf(windows), by = {};
  assert.equal(windows.count, want.windows.count);
  rows.forEach((r, i) => { const c = hex(new T.Color(...r.colour)); (by[c] ??= []).push([i + 1]); });
  assert.deepEqual(Object.keys(by).sort(), Object.keys(want.lit).sort());
  for (const [colour, rows] of Object.entries(by)) assert.deepEqual(mark(rows), want.lit[colour], colour);
  assert.ok(rows.every((r) => r.up > 1.899 && r.at[1] === 0 && r.high === 0), "the height of a window is in the shader's number, so it rises with its house");
  const size = windows.geometry.parameters; assert.deepEqual([size.width, size.height], [1.15, 1.5]);
});

test("the flat's own house: the prototype's walls and lines, and a roof on it", () => {
  const { solid, glass, lines } = houseIn(page.scene), want = CITY.houses.kreuzberg, points = (o) => Array.from({ length: o.geometry.attributes.position.count }, (_, i) => [...o.geometry.attributes.position.array.slice(i * 3, i * 3 + 3)]);
  close(points(solid).slice(0, want.walls.count), want.walls, "walls", 1e-7);
  close(points(lines), want.lines, "lines", 1e-7);
  const roof = points(solid).slice(want.walls.count), corners = want.roofs.flat().map(([x, y, z]) => [x, z, -y].join());
  assert.equal(roof.length, want.roofs.reduce((n, r) => n + (r.length - 2) * 3, 0), "each roof is cut into triangles");
  assert.ok(roof.every((p) => corners.includes(p.join())), "every corner of the roof is a corner of the city's roof");
  assert.equal(glass.geometry, solid.geometry);
  assert.ok(solid.geometry.attributes.normal, "it has a side the light falls on");
  assert.deepEqual([solid.castShadow, glass.renderOrder, lines.renderOrder, glass.material.depthWrite], [true, 3, 4, false]);
});

test("by night the house is glass with an amber storey where the flat is", () => {
  const { solid, glass, lines, band } = houseIn(page.scene), home = HOMES.kreuzberg;
  assert.equal(solid.visible, false);
  assert.deepEqual([hex(glass.material.color), hex(lines.material.color)], ["#ffd9a0", "#ffdca8"]);
  near(glass.material.opacity, 0.2, "glass"); near(lines.material.opacity, 0.75, "lines");
  assert.equal(band.children.length, CITY.houses.kreuzberg.roofs.length);
  for (const storey of band.children) { const { y } = edges(storey); near(y[0], home.z, "floor of the flat", 1e-5); near(y[1], home.z + 2.7, "its ceiling", 1e-5); assert.deepEqual([hex(storey.material.color), storey.material.opacity], ["#ffb52e", 0.9]); }
});

// the teal specks on Quân's iPhone came from an alpha that ends at 0
test("the glow around the house: solid pixels that end in black, light that is only added, and no depth", () => {
  const { glow, lamp, spot } = houseIn(page.scene), { material } = glow, { data, width } = material.map.image;
  assert.ok(material.map.isDataTexture);
  for (let i = 3; i < data.length; i += 4) assert.equal(data[i], 255, "a pixel with alpha");
  assert.deepEqual([...data.slice(0, 4)], [0, 0, 0, 255], "the corner adds nothing");
  const centre = (width / 2) * width * 4 + (width / 2) * 4; assert.ok(data[centre] > 190 && data[centre] > data[centre + 2], "warm in the middle");
  assert.deepEqual([material.blending, material.blendSrc, material.blendDst, material.blendSrcAlpha, material.blendDstAlpha], [T.CustomBlending, T.SrcAlphaFactor, T.OneFactor, T.ZeroFactor, T.OneFactor]);
  assert.deepEqual([material.depthWrite, material.depthTest, material.fog, material.map.colorSpace], [false, false, false, T.SRGBColorSpace]);
  const [, , , opacity, scale, power] = APPROVED.glow.find(([k, dist, haze]) => k === 0 && dist === 430 && haze === 0); // 330 m and further look the same
  near(glow.material.opacity, opacity, "strength"); near(glow.scale.x, scale, "size"); near(lamp.intensity, power, "lamp");
  assert.deepEqual([hex(lamp.color), lamp.distance, lamp.decay, lamp.position.y], ["#ffb45e", 90, 1.5, 6]);
  assert.deepEqual(spot.position.toArray(), [HOMES.kreuzberg.at[0], HOMES.kreuzberg.z, -HOMES.kreuzberg.at[1]]);
});

function lights(sky, what) {
  const { scene } = page, above = scene.children.find((o) => o.isHemisphereLight), sun = scene.children.find((o) => o.isDirectionalLight), { wall, ground } = { wall: houseIn(scene).around.material, ground: scene.children.find((o) => o.isMesh) };
  assert.deepEqual({ fog: hex(scene.fog.color), hemi: hex(above.color), below: hex(above.groundColor), sun: hex(sun.color), base: hex(wall.color), ground: hex(ground.material.color) },
    { fog: sky.fog, hemi: sky.hemi, below: sky.ground, sun: sky.sun, base: sky.base, ground: sky.ground }, what);
  near(above.intensity, sky.hemiI, what); near(sun.intensity, sky.sunI, what);
  const from = sun.position.clone().sub(sun.target.position); near(from.length(), 420, what, 1e-3); near(Math.asin(from.y / 420), sky.el, `${what}: height`, 1e-6);
  assert.deepEqual(sun.target.position.toArray(), houseIn(scene).spot.position.toArray(), "it points at the flat");
  assert.equal(sun.castShadow, true);
  return { sun, ground, from };
}
test("the moon and the light of the night are the prototype's, on a floor without an end", () => {
  const { sun, ground, from } = lights(night, "night"), shadow = sun.shadow;
  near(Math.atan2(from.x, from.z), -2.2, "it stands behind the city");
  assert.deepEqual([shadow.mapSize.x, shadow.bias, shadow.camera.right, shadow.camera.far], [2048, -0.0006, 260, 1100]);
  assert.deepEqual([ground.geometry.parameters.radius, ground.receiveShadow], [14000, true]);
  near(edges(ground).y[1], 0, "it lies flat", 1e-9);
});

test("the houses grow, sink and change to day in the shaders, all from the same four numbers", async () => {
  const { around, windows } = houseIn(page.scene), shader = { uniforms: {}, vertexShader: "#include <begin_vertex>", fragmentShader: "#include <color_fragment>" };
  around.material.onBeforeCompile(shader);
  const { uDay, uWave, uClear, uFlat } = shader.uniforms;
  assert.deepEqual([uDay.value, uWave.value, uClear.value, uFlat.value], [0, 900, 0, 0], "night, grown to the end");
  for (const text of ["attribute float aD", "uWave - aD", "aB * uClear", "transformed.y *= gk"]) assert.ok(shader.vertexShader.includes(text), text);
  assert.ok(shader.fragmentShader.includes("uDay"));
  assert.ok(page.card.shaders.some((s) => s.includes("uWave - aD")), "and the graphics card got them");
  assert.notEqual(around.material.customProgramCacheKey(), windows.material.customProgramCacheKey(), "walls and windows are not the same shader");
  assert.notEqual(around.material.customProgramCacheKey(), around.customDepthMaterial.customProgramCacheKey());
});

// BH-002, the fault "dark bars by day"
test("the first flight ends the night: light, colours, and the theme colour of the page are the prototype's day", async () => {
  let landed = null;
  world.setSheet(APPROVED.screens.phone.sheet);
  world.flyTo({ id: "kreuzberg" }).then((yes) => { landed = yes; });
  // changed by the order of 27 December 2026, D-040: the first flight takes at most 0.8 s
  await page.play(TIMES.arriveHere - 100); assert.equal(landed, null);
  await page.play(300); assert.equal(landed, true);
  const { from } = lights(day, "day"), { solid, glass, lines, glow, lamp } = houseIn(page.scene);
  near(Math.atan2(from.x, from.z), -0.95, "the sun stands in front on the left");
  assert.deepEqual(heard.sky[0], { night: true, themeColor: night.top });
  assert.deepEqual(heard.sky.at(-1), { night: false, themeColor: day.top });
  assert.equal(page.canvas.style.background, `linear-gradient(${day.top}, ${day.low} 46%, ${day.fog} 62%)`);
  assert.deepEqual([glow.visible, lamp.intensity, solid.visible, hex(glass.material.color), hex(lines.material.color)], [false, 0, false, "#d5e3f0", "#6f7f92"]);
  near(glass.material.opacity, 0.4, "glass by day");
});

test("away from its flat the house is solid amber by day", async () => {
  world.look("city"); await page.play(1400);
  const { solid, glass, band } = houseIn(page.scene);
  assert.deepEqual([solid.visible, glass.visible, band.visible, solid.material.opacity, hex(solid.material.color), solid.material.emissiveIntensity], [true, false, false, 1, "#ffb52e", 0]);
});

test("the sun of a chosen hour: its direction, orange and weak when it is low, and no light below the ground", () => {
  const scene = new T.Scene(), light = createLight(scene), sun = scene.children.find((o) => o.isDirectionalLight), spot = new T.Vector3(3, 8, -2), s = { day: 1, dist: 100, haze: 0, flat: 0 };
  const at = (up, around = Math.PI / 2) => { light.update(s, spot, skyAt(1), [around, up]); return { from: sun.position.clone().sub(spot).divideScalar(420), power: sun.intensity / day.sunI, colour: hex(sun.color) }; };
  const high = at(0.6); sameNumbers(high.from.toArray(), [Math.cos(0.6), Math.sin(0.6), 0], "in the east", 1e-6);
  near(high.power, 1.15, "high"); assert.equal(high.colour, day.sun);
  near(at(0.6, 0).from.z, -Math.cos(0.6), "in the north", 1e-6);
  const low = at(0.1); near(low.power, 1.15 + (0.7 - 1.15) * 0.8, "low"); assert.notEqual(low.colour, day.sun);
  assert.equal(at(0).power, 0); assert.equal(at(-0.2).power, 0);
  assert.deepEqual([solar(12)[1] > 0.6, solar(6)[1] < 0.02], [true, true]);
});

test("the shadows reach as far as the picture: the flat, the house, the city", () => {
  const scene = new T.Scene(), light = createLight(scene), { shadow } = scene.children.find((o) => o.isDirectionalLight), spot = new T.Vector3();
  const span = (flat, dist, sunAt = null) => { const got = light.update({ day: 1, dist, haze: 0, flat }, spot, skyAt(1), sunAt); assert.deepEqual([shadow.camera.right, shadow.camera.left], [got, -got]); return [got, shadow.normalBias]; };
  assert.deepEqual([span(1, 80), span(0, 160), span(0, 180), span(0, 160, [1, 1])], [[12, 0.03], [95, 0.25], [260, 0.25], [260, 0.25]]);
  light.dispose(); assert.equal(scene.children.length, 0);
});

test("on the way into the flat the house fades, and a calm floor comes under it", () => {
  const scene = new T.Scene(), city = createCity(scene), h = city.begin(HOMES.karlshorst);
  assert.equal(h.g.visible, false, "a house that is not built yet is not in the picture");
  for (const step of city.steps(h)) step();
  const [ground, pad] = city.common, s = { day: 1, flat: 0, clear: 0, wave: 900, glass: 0, haze: 0, dist: 100 }, set = (more) => city.update({ ...s, ...more }, h, skyAt(more.day ?? 1));
  set({ glass: 0.5, flat: 0.5 }); near(h.solid.material.opacity, 0.25, "walls"); near(h.glass.material.opacity, 0.4 * 0.5 * 0.5, "glass"); near(h.lines.material.opacity, 0.75 * 0.25, "lines");
  assert.equal(pad.visible, true); near(pad.material.opacity, 0.25, "floor"); assert.deepEqual(pad.position.toArray(), [h.spot.position.x, h.spot.position.y - 0.17, h.spot.position.z]);
  near(pad.material.color.r, ground.material.color.r + (new T.Color("#f3f6f9").r - ground.material.color.r) * 0.75, "its colour is close to white by day");
  set({ glass: 1, flat: 1 }); assert.deepEqual([h.solid.visible, h.glass.visible, h.lines.visible], [false, false, false]);
  set({ flat: 0 }); assert.equal(pad.visible, false);
  set({ day: 0, dist: 236, haze: 0.5 }); const want = glowAt(0, { dist: 236, haze: 0.5 }); near(h.glow.material.opacity, want.opacity, "glow in the haze"); near(h.lamp.intensity, want.lamp, "lamp");
  // nobody knows the storey of the Karlshorst flat: all of the house glows, weaker
  const { any } = HOMES.karlshorst, y = edges(h.band).y; near(y[0], 0.1, "from the ground"); near(y[1], 0.1 + any, "to the eaves", 1e-5); near(h.amber.opacity, 0.5, "weaker");
  assert.equal(h.amber.depthWrite, false);
  let freed = 0; for (const o of [h.around.geometry, h.windows.geometry, h.solid.geometry, h.lines.geometry, h.glow.material, h.solid.material, h.glow.material.map, ground.geometry]) o.addEventListener("dispose", () => freed++);
  city.dispose(); assert.deepEqual([scene.children.length, freed], [0, 8], "everything is given back");
});
