// The neighbourhoods: ground, houses, windows, and the flat's own house in amber and glass. Shapes come from fronts.js.
// Numbers and shaders are carried over from prototype/world.js (home, patch, draw).
import * as T from "three";
import { UNLIT, costOf, isOver, savings } from "./budget.js";
import { facing, neighbours } from "./houses.js";
import { PANE, PANES, frameOf, roofsOf, shadeOf, stand, windowsOf, yardsOf } from "./fronts.js";
import { emptyMesh, fillMesh, roofsOver, sizeOf } from "./shapes.js";
import { glowAt, glowPixels, linear, nightShare } from "./sky.js";

const mix = (a, b, k) => a + (b - a) * k;

// Every house grows out of the ground in a ring that runs outward from the flat, and sinks when you go inside.
// aD distance from the flat, aB 1 for a house in front of the camera, aH height, aY height of a window
const GROW = "float gk = clamp((uWave - aD) / 70., 0., 1.); gk = 1. - pow(1. - gk, 3.); gk *= 1. - aB * uClear * .97; gk *= 1. - uFlat;";
const NAMES = ["aD", "aB", "aH", "aY"];
// Streets and trees, as a share of the ground's own colour: so they are dark by night without a word.
const STREET = [0.7, 0.71, 0.74], CROWN = [0.5, 0.72, 0.42], TRUNK = [0.45, 0.36, 0.3], UP = [0, 1, 0];
const STREET_UP = 0.15, LOW = 0.2; // metres above the ground; what stays of the height inside the flat: with less the streets flicker
const TRUE = ["aD", "aB"]; // a true shape has its height in its corners already

/** The outline of a roof with its courtyards. */
export function shapeOfRoof(roof, yards) {
  const flat = (ring) => ring.map((p) => new T.Vector2(p[0], p[1])), shape = new T.Shape(flat(roof));
  shape.holes = yards.map((yard) => new T.Path(flat(yard)));
  return shape;
}

export function createCity(scene) {
  const U = { uDay: { value: 0 }, uWave: { value: 0 }, uClear: { value: 0 }, uFlat: { value: 0 } };
  const LATE = { ...U, uWave: { value: 0 } }; // the houses further out grow on their own, when they come
  const growing = (material, vertex, fragment = "", { names = NAMES, uniforms = U } = {}) => {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = `${names.map((n) => `attribute float ${n};`).join(" ")} uniform float uWave, uClear, uFlat; varying float vUp;\n`
        + shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n${GROW}\n${vertex}`);
      if (fragment) shader.fragmentShader = "uniform float uDay; varying float vUp;\n" + shader.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>\n${fragment}`);
    };
    material.customProgramCacheKey = () => vertex + fragment + names;
    return material;
  };
  const FOOT = "float low = exp(-vUp / 5.); diffuseColor.rgb *= mix(1., 1. - .16 * low, uDay); diffuseColor.rgb += vec3(.62, .34, .12) * .34 * low * (1. - smoothstep(0., .55, uDay));";
  const wall = growing(new T.MeshStandardMaterial({ roughness: 0.96 }), "vUp = transformed.y * aH; transformed.y *= gk;", FOOT);
  const wallShadow = growing(new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }), "vUp = 0.; transformed.y *= gk;");
  // A house that sinks keeps .03 of its height (GROW): its windows go before that, or their rows are squashed into a hatched edge.
  const paneOf = (more) => growing(new T.MeshBasicMaterial({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), "vUp = 0.; transformed.y = (transformed.y + aY) * gk; transformed.xy *= step(.05, gk);",
    "diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80, .815, .82), smoothstep(.35, .95, uDay));", more);
  const pane = paneOf();
  // The same for true shapes: those around the house, and those further out.
  const lookOf = (uniforms) => ({
    wall: growing(new T.MeshStandardMaterial({ roughness: 0.96, vertexColors: true }), "vUp = transformed.y; transformed.y *= gk;", FOOT, { names: TRUE, uniforms }),
    shadow: growing(new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }), "vUp = 0.; transformed.y *= gk;", "", { names: TRUE, uniforms }),
    pane: uniforms === U ? pane : paneOf({ uniforms }),
  });
  const HERE = lookOf(U), THERE = lookOf(LATE);

  const flatOnGround = (radius, parts, material) => { const m = new T.Mesh(new T.CircleGeometry(radius, parts), material); m.rotation.x = -Math.PI / 2; m.receiveShadow = true; scene.add(m); return m; };
  const ground = flatOnGround(14000, 64, new T.MeshStandardMaterial({ roughness: 1, vertexColors: true }));
  ground.geometry.setAttribute("color", new T.BufferAttribute(new Uint8Array(ground.geometry.attributes.position.count * 4).fill(255), 4, true));
  const pad = flatOnGround(900, 48, new T.MeshStandardMaterial({ roughness: 1, transparent: true, depthWrite: false })); // the calm floor around a flat: it hides nothing below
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

  /** The neighbours of a sample are boxes, as they were approved. */
  function* boxesOf(h) {
    const boxes = neighbours(h.house), panes = [];
    let count = 0;
    for (const box of boxes) yield () => { const list = windowsOf(box); panes.push(list); count += list.length; };
    yield () => {
      const mesh = h.around = many(new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), wall, boxes.length);
      boxes.forEach((b, i) => { stand(mesh.instanceMatrix.array, i, b.x, b.y, b.a, [b.w, b.h, b.d]); mesh.instanceColor.array.set(shadeOf(b.i), i * 3); set(mesh, i, b, b.h, 0); });
      mesh.castShadow = mesh.receiveShadow = true; mesh.customDepthMaterial = wallShadow; h.g.add(mesh);
    };
    yield () => { h.windows = many(new T.PlaneGeometry(...PANE), pane, count); h.g.add(h.windows); };
    yield* glaze(() => h.windows, boxes, panes);
  }
  /** Puts the windows of one house after the other into their mesh. */
  function* glaze(meshOf, houses, panes) {
    let done = 0;
    for (const [n, box] of houses.entries()) yield () => {
      const mesh = meshOf();
      for (const [x, y, a, up, colour] of panes[n]) { stand(mesh.instanceMatrix.array, done, x, y, a); mesh.instanceColor.array.set(PANE_RGB[colour], done * 3); set(mesh, done, box, 0, up); done++; }
      panes[n] = null;
    };
  }

  /**
   * The true shapes of the houses around an added address: one mesh of walls and flat roofs, one of windows. An address
   * over the budget gives things up until it is inside. before: the town that stands already, what it cost and gave up.
   * Gives { walls, windows, cost, unlit, reach }, or null when nothing is left.
   */
  function* townOf(h, shapes, look, { corners = 0, before = null } = {}) {
    const panes = [];
    let { unlit, reach } = before ?? { unlit: UNLIT, reach: Infinity }, count = 0, size = { vertices: 0, triangles: 0 };
    const measure = (shape) => { const { vertices, triangles } = sizeOf(shape); size.vertices += vertices; size.triangles += triangles; };
    const glass = (shape) => { const list = windowsOf(shape, unlit, h.over.over); panes.push(list); count += list.length; measure(shape); };
    const all = shapes;
    shapes = all.filter((shape) => shape.dist <= reach);
    yield () => { for (const shape of shapes) h.over.add(shape); };
    for (const shape of shapes) yield () => glass(shape);
    const parts = () => ({ ...size, windows: count, corners });
    for (const less of savings()) {
      if (!isOver(parts(), before?.cost)) break;
      if (less.reach > reach || (less.reach === reach && less.unlit === unlit)) continue; // the first town gave this up already
      ({ unlit, reach } = less);
      panes.length = count = 0; size = { vertices: 0, triangles: 0 };
      shapes = all.filter((shape) => shape.dist <= reach);
      for (const shape of shapes) yield () => glass(shape);
    }
    if (before && !shapes.length) return null;
    const town = { cost: costOf(parts(), before?.cost), unlit, reach };
    let lists;
    yield () => { lists = emptyMesh(size); };
    for (const shape of shapes) yield () => fillMesh(lists, shape, shadeOf(shape.i));
    yield () => {
      const body = new T.BufferGeometry(), put = (name, array, each, whole = false) => body.setAttribute(name, new T.BufferAttribute(array, each, whole));
      put("position", lists.position, 3); put("normal", lists.normal, 4, true); put("color", lists.color, 4, true); put("aD", lists.aD, 1); put("aB", lists.aB, 1);
      body.setIndex(new T.BufferAttribute(lists.index, 1)); body.boundingSphere = new T.Sphere(new T.Vector3(), 1000);
      const mesh = town.walls = new T.Mesh(body, look.wall);
      mesh.castShadow = mesh.receiveShadow = true; mesh.customDepthMaterial = look.shadow; mesh.frustumCulled = false; mesh.userData.houses = shapes.length;
    };
    yield () => { town.windows = many(new T.PlaneGeometry(...PANE), look.pane, count); };
    yield* glaze(() => town.windows, shapes, panes);
    return town;
  }

  /** The houses further out (house.far), in small steps. They stay out of the picture until spread() is told how far they are. */
  function* further(h) {
    const shapes = [];
    for (const make of h.house.far) yield () => { shapes.push(make()); };
    const town = yield* townOf(h, neighbours(h.house, shapes, h.house.around.length, h.eye), THERE, { before: h.town });
    if (!town) return;
    yield () => { h.far = { ...town, g: new T.Group(), wave: 0 }; h.far.g.visible = false; h.far.g.add(town.walls, town.windows); h.g.add(h.far.g); };
  }

  /**
   * The ground of a sample with its streets and trees (ground_data.js), in place of the plain one: one mesh with the
   * material of the plain ground, so it costs no draw call, no shader and no shadow of its own. Its height (scale.y) is what the trees grow by.
   */
  function* planted(h, { streets: { points, faces }, trees }) {
    const disc = ground.geometry, plain = disc.attributes.position, crown = new T.IcosahedronGeometry(1, 0), ball = [], sides = [0, 1, 2].map((i) => (i * 2 * Math.PI) / 3);
    for (let i = 0; i < 60; i++) { // the 12 corners of a crown, and which three are a face
      const p = new T.Vector3().fromBufferAttribute(crown.attributes.position, i), at = ball.findIndex((q) => q.distanceTo(p) < 0.01);
      ball.push(at < 0 ? p : ball[at]);
    }
    const corners = [...new Set(ball)], top = Math.max(...corners.map((p) => p.y)), round = ball.map((p) => corners.indexOf(p)), count = plain.count + points.length / 2 + (trees.length / 4) * (corners.length + 6);
    const position = new Float32Array(count * 3), normal = new Int8Array(count * 4), color = new Uint8Array(count * 4), index = [];
    let n = 0;
    const put = (x, y, z, [nx, ny, nz], rgb) => { position.set([x, y, z], n * 3); normal.set([nx * 127, ny * 127, nz * 127, 0], n * 4); color.set([...rgb.map((c) => c * 255), 255], n * 4); return n++; };
    yield () => {
      for (let i = 0; i < plain.count; i++) put(plain.getX(i), 0, -plain.getY(i), UP, [1, 1, 1]);
      for (const i of faces) index.push(n + i);
      for (let i = 0; i < points.length; i += 2) put(points[i] / 10, STREET_UP, -points[i + 1] / 10, UP, STREET);
    };
    for (let t = 0; t < trees.length; t += 4) yield () => {
      const [x, y, high, wide] = trees.slice(t, t + 4).map((v) => v / 10), r = wide / 2, tall = Math.min(high * 0.75, wide * 1.3) / 2, trunk = n;
      for (const up of [0, high - tall]) for (const a of sides) put(x + Math.cos(a) * 0.25, up, -y + Math.sin(a) * 0.25, [Math.cos(a), 0, Math.sin(a)], TRUNK);
      for (const i of [0, 1, 2]) { const j = (i + 1) % 3; index.push(trunk + i, trunk + 3 + i, trunk + j, trunk + j, trunk + 3 + i, trunk + 3 + j); }
      for (const i of round) index.push(n + i);
      for (const p of corners) put(x + p.x * r, high - tall + (p.y / top) * tall, -y + p.z * r, p.toArray(), CROWN);
    };
    yield () => {
      index.push(...disc.index.array); // the ground last: what it lies under is drawn already, and no pixel is worked out twice
      const body = new T.BufferGeometry();
      body.setAttribute("position", new T.BufferAttribute(position, 3)); body.setAttribute("normal", new T.BufferAttribute(normal, 4, true)); body.setAttribute("color", new T.BufferAttribute(color, 4, true));
      body.setIndex(index); body.boundingSphere = new T.Sphere(new T.Vector3(), 14000);
      h.ground = new T.Mesh(body, ground.material); h.ground.receiveShadow = true; h.ground.userData.grown = 0; h.g.add(h.ground); crown.dispose();
    };
  }

  /** Builds the neighbourhood in small steps for runSteps(): one house at a time. eye: where the camera rests before the house. */
  function* steps(h, eye = null) {
    h.eye = eye;
    const { house, g } = h, { rest = [] } = house;
    while (rest.length) yield () => { house.around.push(rest.shift()()); }; // an added address: its neighbours are only footprints so far
    if (house.hm) yield* boxesOf(h);
    else {
      h.over = roofsOver(); h.over.add({ outline: house.outline, holes: house.holes, h: house.top });
      const town = yield* townOf(h, neighbours(house, null, 0, eye), HERE, { corners: house.outline.length });
      h.around = town.walls; h.windows = town.windows; h.town = town;
      g.add(h.around, h.windows);
    }
    const roofs = roofsOf(house), yards = yardsOf(house), flatShape = (roof) => roof.map((p) => new T.Vector2(p[0], p[1]));
    yield () => {
      const { walls, lines } = frameOf([...roofs, ...yards], house.n), points = walls.map((p) => new T.Vector3(...p));
      for (const roof of roofs) {
        const corners = [...roof, ...yards.flat()];
        for (const three of T.ShapeUtils.triangulateShape(flatShape(roof), yards.map(flatShape))) points.push(...three.map((i) => new T.Vector3(corners[i][0], corners[i][2], -corners[i][1])));
      }
      const skin = new T.BufferGeometry().setFromPoints(points); skin.computeVertexNormals();
      h.solid = new T.Mesh(skin, new T.MeshStandardMaterial({ color: "#ffb52e", emissive: "#ff9d1e", roughness: 0.7, side: T.DoubleSide, transparent: true })); h.solid.castShadow = true;
      h.glass = new T.Mesh(skin, new T.MeshStandardMaterial({ roughness: 0.25, transparent: true, side: T.DoubleSide, depthWrite: false })); h.glass.renderOrder = 3;
      // The storey that glows lies in the same place as the glass before it: an added house has one of them in front, not specks of both.
      if (!house.hm) Object.assign(h.glass.material, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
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
      const m = new T.Mesh(new T.ExtrudeGeometry(shapeOfRoof(roof, yardsOf(house)), { depth: house.any ?? 2.7, bevelEnabled: false }), amber);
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
  function update(s, h, now, bare = false) { // bare: a slow machine gave the streets and trees up
    const { day, flat, clear, wave, glass, haze, dist } = s, night = nightShare(day), near = Math.max(glass, night), whole = !h.layer?.stack, open = near * (1 - flat);
    U.uDay.value = day; U.uWave.value = wave; U.uClear.value = clear; U.uFlat.value = flat;
    LATE.uWave.value = Math.min(wave, h.far?.wave ?? 0);
    for (const material of [wall, HERE.wall, THERE.wall]) material.color.setRGB(...now.base); ground.material.color.setRGB(...now.ground);
    ground.visible = !h.ground || bare;
    if (h.ground) { h.ground.visible = !bare; h.ground.scale.y = mix(LOW, 1, h.ground.userData.grown * (1 - flat)); }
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
    for (const o of [h.around, h.windows, h.far?.walls, h.far?.windows, h.ground, h.solid, h.lines, ...h.band.children]) o?.geometry.dispose();
    for (const m of [h.solid?.material, h.glass?.material, h.lines?.material, h.amber, h.glow?.material]) m?.dispose();
  }

  return {
    common: [ground, pad], begin, steps, further, planted, update, storey, free,
    dispose() {
      for (const h of [...houses]) free(h);
      for (const m of [ground, pad]) { m.geometry.dispose(); m.material.dispose(); scene.remove(m); }
      for (const m of [wall, wallShadow, ...Object.values(HERE), ...Object.values(THERE), glowMap]) m.dispose(); // HERE has the pane of the samples
    },
  };
}
