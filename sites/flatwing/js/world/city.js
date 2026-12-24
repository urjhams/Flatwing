// The neighbourhoods: ground, houses, windows, and the flat's own house in amber and glass. Shapes come from fronts.js.
// Numbers and shaders are carried over from prototype/world.js (home, patch, draw).
import * as T from "three";
import { isOver, savings } from "./budget.js";
import { facing, neighbours } from "./houses.js";
import { PANE, PANES, frameOf, roofsOf, shadeOf, stand, windowsOf } from "./fronts.js";
import { glowAt, glowPixels, linear, nightShare } from "./sky.js";

const mix = (a, b, k) => a + (b - a) * k;

// Every house grows out of the ground in a ring that runs outward from the flat, and sinks when you go inside.
// aD distance from the flat, aB 1 for a house in front of the camera, aH height, aY height of a window
const GROW = "float gk = clamp((uWave - aD) / 70., 0., 1.); gk = 1. - pow(1. - gk, 3.); gk *= 1. - aB * uClear * .97; gk *= 1. - uFlat;";
const NAMES = ["aD", "aB", "aH", "aY"];

export function createCity(scene) {
  const U = { uDay: { value: 0 }, uWave: { value: 0 }, uClear: { value: 0 }, uFlat: { value: 0 } };
  const growing = (material, vertex, fragment = "") => {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, U);
      shader.vertexShader = `${NAMES.map((n) => `attribute float ${n};`).join(" ")} uniform float uWave, uClear, uFlat; varying float vUp;\n`
        + shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n${GROW}\n${vertex}`);
      if (fragment) shader.fragmentShader = "uniform float uDay; varying float vUp;\n" + shader.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>\n${fragment}`);
    };
    material.customProgramCacheKey = () => vertex + fragment;
    return material;
  };
  const wall = growing(new T.MeshStandardMaterial({ roughness: 0.96 }), "vUp = transformed.y * aH; transformed.y *= gk;",
    "float low = exp(-vUp / 5.); diffuseColor.rgb *= mix(1., 1. - .16 * low, uDay); diffuseColor.rgb += vec3(.62, .34, .12) * .34 * low * (1. - smoothstep(0., .55, uDay));");
  const wallShadow = growing(new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }), "vUp = 0.; transformed.y *= gk;");
  const pane = growing(new T.MeshBasicMaterial({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), "vUp = 0.; transformed.y = (transformed.y + aY) * gk; transformed.xy *= step(.02, gk);",
    "diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80, .815, .82), smoothstep(.35, .95, uDay));");

  const flatOnGround = (radius, parts, material) => { const m = new T.Mesh(new T.CircleGeometry(radius, parts), material); m.rotation.x = -Math.PI / 2; m.receiveShadow = true; scene.add(m); return m; };
  const ground = flatOnGround(14000, 64, new T.MeshStandardMaterial({ roughness: 1 }));
  const pad = flatOnGround(900, 48, new T.MeshStandardMaterial({ roughness: 1, transparent: true })); // the calm floor around a flat
  pad.visible = false;

  // Solid pixels and light that is only added: see glowPixels. This is AdditiveBlending for the colour. The alpha of the
  // picture stays as it is, because the sky behind the canvas shines through it.
  const glowMap = new T.DataTexture(glowPixels(128), 128, 128);
  glowMap.colorSpace = T.SRGBColorSpace; glowMap.magFilter = glowMap.minFilter = T.LinearFilter; glowMap.needsUpdate = true;
  const LIGHT = { blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor };

  const C = Object.fromEntries(Object.entries({ white: "#f3f6f9", glassDay: "#d5e3f0", glassNight: "#ffd9a0", lineDay: "#6f7f92", lineNight: "#ffdca8" }).map(([k, v]) => [k, new T.Color(v)]));
  const PANE_RGB = PANES.map(linear), houses = new Set();

  function many(geometry, material, count) {
    const mesh = new T.InstancedMesh(geometry, material, count);
    mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    for (const name of NAMES) geometry.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(count), 1));
    mesh.frustumCulled = false;
    mesh.boundingSphere = new T.Sphere(new T.Vector3(), 1000); // or three.js measures every window in the first frame
    return mesh;
  }
  function set(mesh, i, box, high, up) {
    const at = mesh.geometry.attributes;
    at.aD.array[i] = box.dist; at.aB.array[i] = box.clear ? 1 : 0; at.aH.array[i] = high; at.aY.array[i] = up;
  }

  /** An empty house in the scene, not visible. steps() fills it. */
  function begin(house) {
    const h = { house, g: new T.Group(), spot: new T.Group(), band: new T.Group(), flat: null, layer: null, sign: null };
    h.spot.position.set(house.at[0], house.z, -house.at[1]); h.spot.rotation.y = facing(house.street);
    h.g.visible = false; scene.add(h.g); houses.add(h);
    return h;
  }

  /** Builds the neighbourhood in small steps for runSteps(): one house at a time. */
  function* steps(h) {
    const { house, g } = h, { rest = [] } = house;
    while (rest.length) yield () => { house.around.push(rest.shift()()); }; // an added address: its neighbours are only footprints so far
    let boxes = neighbours(house), panes = [], count = 0, done = 0;
    for (const box of boxes) yield () => { const list = windowsOf(box); panes.push(list); count += list.length; };
    // The samples are inside the budget and stay as they were approved. An added address gives things up until it is inside.
    if (!house.hm) for (const { unlit, reach } of savings()) {
      if (!isOver({ boxes: boxes.length, windows: count, corners: house.outline.length })) break;
      const left = [], all = boxes;
      boxes = all.filter((box) => box.dist <= reach); count = 0;
      for (const [n, box] of all.entries()) if (box.dist <= reach) yield () => { const list = box.dist < unlit ? panes[n] : windowsOf(box, unlit); left.push(list); count += list.length; };
      panes = left;
    }
    yield () => {
      const mesh = h.around = many(new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), wall, boxes.length);
      boxes.forEach((b, i) => { stand(mesh.instanceMatrix.array, i, b.x, b.y, b.a, [b.w, b.h, b.d]); mesh.instanceColor.array.set(shadeOf(b.i), i * 3); set(mesh, i, b, b.h, 0); });
      mesh.castShadow = mesh.receiveShadow = true; mesh.customDepthMaterial = wallShadow; g.add(mesh);
    };
    yield () => { h.windows = many(new T.PlaneGeometry(...PANE), pane, count); g.add(h.windows); };
    for (const [n, box] of boxes.entries()) yield () => {
      const mesh = h.windows;
      for (const [x, y, a, up, colour] of panes[n]) { stand(mesh.instanceMatrix.array, done, x, y, a); mesh.instanceColor.array.set(PANE_RGB[colour], done * 3); set(mesh, done, box, 0, up); done++; }
      panes[n] = null;
    };
    const roofs = roofsOf(house), flatShape = (roof) => roof.map((p) => new T.Vector2(p[0], p[1]));
    yield () => {
      const { walls, lines } = frameOf(roofs, house.n), points = walls.map((p) => new T.Vector3(...p));
      for (const roof of roofs) for (const three of T.ShapeUtils.triangulateShape(flatShape(roof), [])) points.push(...three.map((i) => new T.Vector3(roof[i][0], roof[i][2], -roof[i][1])));
      const skin = new T.BufferGeometry().setFromPoints(points); skin.computeVertexNormals();
      h.solid = new T.Mesh(skin, new T.MeshStandardMaterial({ color: "#ffb52e", emissive: "#ff9d1e", roughness: 0.7, side: T.DoubleSide, transparent: true })); h.solid.castShadow = true;
      h.glass = new T.Mesh(skin, new T.MeshStandardMaterial({ roughness: 0.25, transparent: true, side: T.DoubleSide, depthWrite: false })); h.glass.renderOrder = 3;
      h.lines = new T.LineSegments(new T.BufferGeometry().setFromPoints(lines.map((p) => new T.Vector3(...p))), new T.LineBasicMaterial({ transparent: true })); h.lines.renderOrder = 4;
      g.add(h.solid, h.glass, h.lines);
    };
    yield () => { // the whole storey glows as long as nobody knows where in it the flat is
      h.amber = new T.MeshBasicMaterial({ color: "#ffb52e", transparent: true, depthWrite: !house.any });
      glowing(h);
      h.glow = new T.Sprite(new T.SpriteMaterial({ map: glowMap, transparent: true, depthTest: false, depthWrite: false, fog: false, ...LIGHT })); h.glow.renderOrder = 6;
      h.lamp = new T.PointLight("#ffb45e", 0, 90, 1.5); h.lamp.position.y = 6;
      h.spot.add(h.glow, h.lamp); g.add(h.band, h.spot);
    };
  }

  /** The part of the house that glows: one storey, or all of it. */
  function glowing({ house, band, amber }) {
    for (const roof of roofsOf(house)) {
      const m = new T.Mesh(new T.ExtrudeGeometry(new T.Shape(roof.map((p) => new T.Vector2(p[0], p[1]))), { depth: house.any ?? 2.7, bevelEnabled: false }), amber);
      m.rotation.x = -Math.PI / 2; m.position.y = house.any ? 0.1 : house.z; band.add(m);
    }
  }
  /** The same house with the flat on another floor (onFloor in houses.js): the visitor corrected the listing. */
  function storey(h, house) {
    h.house = house; h.spot.position.y = house.z; h.amber.depthWrite = !house.any;
    for (const m of h.band.children) m.geometry.dispose();
    h.band.clear(); glowing(h);
  }

  /** Puts the state of the camera and the light of this moment on everything. */
  function update(s, h, now) {
    const { day, flat, clear, wave, glass, haze, dist } = s, night = nightShare(day), near = Math.max(glass, night), whole = !h.layer?.stack, open = near * (1 - flat);
    U.uDay.value = day; U.uWave.value = wave; U.uClear.value = clear; U.uFlat.value = flat;
    wall.color.setRGB(...now.base); ground.material.color.setRGB(...now.ground);
    pad.visible = flat > 0.02; pad.position.set(h.spot.position.x, h.spot.position.y - 0.17, h.spot.position.z);
    pad.material.opacity = flat * flat; pad.material.color.copy(ground.material.color).lerp(C.white, 0.75 * day);
    const { solid, glass: skin, lines, glow, lamp } = h;
    solid.material.opacity = (1 - near) * (1 - flat); solid.material.emissiveIntensity = 0.75 * night; solid.visible = whole && solid.material.opacity > 0.02;
    skin.visible = lines.visible = whole && near > 0.02 && flat < 0.98;
    skin.material.color.copy(day > 0.6 ? C.glassDay : C.glassNight); skin.material.opacity = mix(0.4, 0.2, night) * open;
    lines.material.color.copy(day > 0.6 ? C.lineDay : C.lineNight); lines.material.opacity = 0.75 * open;
    h.band.visible = whole && !h.flat && near > 0.02; h.amber.opacity = (h.house.any ? 0.5 : 0.9) * near;
    const light = glowAt(day, { dist, flat, haze });
    glow.material.opacity = light.opacity; glow.scale.setScalar(light.scale); glow.visible = light.opacity > 0; lamp.intensity = light.lamp;
  }

  function free(h) {
    houses.delete(h); scene.remove(h.g);
    h.g.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
    for (const o of [h.around, h.windows, h.solid, h.lines, ...h.band.children]) o?.geometry.dispose();
    for (const m of [h.solid?.material, h.glass?.material, h.lines?.material, h.amber, h.glow?.material]) m?.dispose();
  }

  return {
    common: [ground, pad], begin, steps, update, storey, free,
    dispose() {
      for (const h of [...houses]) free(h);
      for (const m of [ground, pad]) { m.geometry.dispose(); m.material.dispose(); scene.remove(m); }
      for (const m of [wall, wallShadow, pane, glowMap]) m.dispose();
    },
  };
}
