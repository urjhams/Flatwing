// The world on a stage: the real three.js in node, with a stand-in for WebGL and for the browser around the canvas.
// Time moves only when a test calls frame() or play(), so nothing here depends on how fast the machine is.

globalThis.self = globalThis; // three.js asks this for its animation frames
export const T = await import("three").catch((error) => {
  if (error.code !== "ERR_MODULE_NOT_FOUND") throw error;
  console.error("three.js is missing: run npm ci --prefix sites/flatwing --no-audit --no-fund, then run the tests again.");
  process.exit(1);
});
// The modules that import "three" come from here: a plain import at the top of a test would fail before the sentence above.
export const { mountWorld } = await import("../index.js");
export const { createCity } = await import("../city.js");
export const { createLight } = await import("../light.js");
export const { createLayers } = await import("../layers.js");
export const { createRooms } = await import("../flat.js");

/** Answers what three.js asks a graphics card. asked: every call with its arguments that is worth a look. */
function fakeWebGL(card) {
  const NUMBERS = { VERSION: 0x1f02, SCISSOR_BOX: 0x0c10, VIEWPORT: 0x0ba2, COMPLETION_STATUS_KHR: 0x91b1, ACTIVE_UNIFORMS: 0x8b86, ACTIVE_ATTRIBUTES: 0x8b89, FRAMEBUFFER_COMPLETE: 0x8cd5 };
  const answers = {
    getContextAttributes: () => ({ alpha: true, antialias: true }),
    getExtension: (name) => (name === "KHR_parallel_shader_compile" ? NUMBERS : {}),
    getParameter: (what) => (what === NUMBERS.VERSION ? "WebGL 2.0" : what === NUMBERS.SCISSOR_BOX || what === NUMBERS.VIEWPORT ? [0, 0, 1, 1] : 4096),
    getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
    getProgramParameter: (_, what) => (what === NUMBERS.COMPLETION_STATUS_KHR ? card.compiled : what === NUMBERS.ACTIVE_UNIFORMS || what === NUMBERS.ACTIVE_ATTRIBUTES ? 0 : true),
    getShaderParameter: () => true, getShaderInfoLog: () => "", getProgramInfoLog: () => "", checkFramebufferStatus: () => NUMBERS.FRAMEBUFFER_COMPLETE,
    shaderSource: (_, text) => { card.shaders.push(text); card.tick(card.slow); },
    scissor: (...box) => { card.scissor = box; },
  };
  for (const name of ["Buffer", "Texture", "Program", "Shader", "Framebuffer", "Renderbuffer", "VertexArray", "Query", "Sampler"]) {
    const alive = card.alive[name] = new Set();
    answers["create" + name] = () => { const made = { name }; alive.add(made); return made; };
    answers["delete" + name] = (made) => { alive.delete(made); };
  }
  return new Proxy({}, { get: (_, name) => answers[name] ?? NUMBERS[name] ?? (/^[A-Z0-9_]+$/.test(name) ? hash(name) : () => null) });
}
const hash = (text) => 0x10000 + [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 999983, 7);

/**
 * A new page with one canvas. cost: ms that pass whenever somebody looks at the clock, to make work look slow.
 * pictures: every picture that was drawn on the whole canvas, glimpses: those that went into one pixel.
 */
export function openPage({ width = 390, height = 844, webgl = true, reduced = false, cost = 0 } = {}) {
  const card = { compiled: true, shaders: [], scissor: null, alive: {}, slow: 0, tick: (ms) => { now += ms; } }, gl = webgl ? fakeWebGL(card) : null;
  let now = 1000, ids = 0;
  const frames = new Map(), timers = new Map(), listeners = { canvas: [], window: [] };
  const hears = (where) => ({ addEventListener: (name, f) => { listeners[where].push({ name, f }); }, removeEventListener: (name, f) => { listeners[where] = listeners[where].filter((l) => l.name !== name || l.f !== f); } });
  const page = {
    get now() { return now; },
    card, cost, listeners, pictures: [], glimpses: [], frames,
    canvas: { style: {}, width: 0, height: 0, captured: [], getContext: () => gl, setPointerCapture(id) { this.captured.push(id); }, ...hears("canvas") },
    get last() { return page.pictures.at(-1); },
    get scene() { return page.last.scene; },
    get lens() { return page.last.lens; },
    /** One frame of the browser: timers that are due, then the animation frame, then everything that waited for a promise. */
    async frame(ms = 1000 / 60) {
      now += ms;
      for (const [id, t] of [...timers]) if (t.at <= now) { timers.delete(id); t.f(); }
      const due = [...frames.values()]; frames.clear();
      for (const f of due) f(now);
      await new Promise(setImmediate);
    },
    async play(ms, step = 50) { for (let t = 0; t < ms - 1e-6; t += step) await page.frame(step); },
    /** Frames until this is true. */
    async until(what, most = 4000, step = 50) { for (let i = 0; !what(); i++) { if (i > most) throw new Error(`never happened: ${what}`); await page.frame(step); } },
    fire(name, event = {}, where = "canvas") { for (const l of listeners[where].filter((one) => one.name === name)) l.f({ preventDefault() { event.prevented = true; }, ...event }); return event; },
    resize(w, h) { Object.assign(globalThis, { innerWidth: w, innerHeight: h }); page.fire("resize", {}, "window"); },
  };
  Object.assign(globalThis, {
    innerWidth: width, innerHeight: height, devicePixelRatio: 3, ...hears("window"),
    matchMedia: (query) => ({ matches: reduced && query === "(prefers-reduced-motion: reduce)" }),
    requestAnimationFrame: (f) => { frames.set(++ids, f); return ids; }, cancelAnimationFrame: (id) => { frames.delete(id); },
    setTimeout: (f, ms = 0) => { timers.set(++ids, { f, at: now + ms }); return ids; }, clearTimeout: (id) => { timers.delete(id); },
  });
  Object.defineProperty(globalThis, "performance", { configurable: true, writable: true, value: { now: () => (now += page.cost) } });
  T.Scene.prototype.onBeforeRender = (renderer, scene, lens) => {
    const drawn = { scene, lens, renderer, shadows: renderer.shadowMap.needsUpdate, visible: [] };
    scene.traverseVisible((o) => { if (o.isMesh || o.isLine || o.isSprite) drawn.visible.push(o); });
    page[renderer.getScissorTest() ? "glimpses" : "pictures"].push(drawn);
  };
  return page;
}

/** The parts of the house in the picture. */
export function houseIn(scene) {
  const g = scene.children.find((o) => o.isGroup && o.visible), [around, windows, solid, glass, lines, band, spot, ...more] = g.children;
  return { g, around, windows, solid, glass, lines, band, spot, more, glow: spot.children.find((o) => o.isSprite), lamp: spot.children.find((o) => o.isPointLight), flat: spot.children.find((o) => o.isGroup) ?? null };
}
/**
 * Every box a group draws, however many share one mesh (an InstancedMesh: one box for each instance). Each tells its
 * edges, its colour and the flags of the mesh that draws it.
 */
export function partsIn(o) {
  o.updateWorldMatrix(true, true);
  const all = [];
  o.traverse((mesh) => {
    if (!mesh.isMesh) return;
    mesh.geometry.computeBoundingBox();
    for (let i = 0; i < (mesh.isInstancedMesh ? mesh.count : 1); i++) {
      const at = mesh.matrixWorld.clone(), color = mesh.material.color.clone();
      if (mesh.isInstancedMesh) { const own = new T.Matrix4(); mesh.getMatrixAt(i, own); at.multiply(own); }
      if (mesh.instanceColor) { const own = new T.Color(); mesh.getColorAt(i, own); color.multiply(own); }
      const { min, max } = mesh.geometry.boundingBox.clone().applyMatrix4(at);
      all.push({ x: [min.x, max.x], y: [min.y, max.y], z: [min.z, max.z], color: `#${color.getHexString()}`, opacity: mesh.material.opacity, castShadow: mesh.castShadow, receiveShadow: mesh.receiveShadow, mesh, i });
    }
  });
  return all;
}
/** The colour as it is written in the prototype. */
export const hex = (color) => `#${color.getHexString()}`;
/** Where a thing begins and ends in the city: x east, y up, z south. */
export function edges(o) { o.updateWorldMatrix(true, true); const { min, max } = new T.Box3().setFromObject(o, true); return { x: [min.x, max.x], y: [min.y, max.y], z: [min.z, max.z] }; }
export const middleOf = (o) => { const e = edges(o); return ["x", "y", "z"].map((k) => (e[k][0] + e[k][1]) / 2); };
export const sizeOf = (o) => { const e = edges(o); return ["x", "y", "z"].map((k) => e[k][1] - e[k][0]); };

/** Mounts the world and waits for the first picture. heard: everything the page was told. */
export async function openWorld(flats, { page = openPage(), ...more } = {}) {
  const heard = { sky: [], ready: [], labels: [], hours: [] };
  const world = mountWorld(page.canvas, {
    flats, onReady: (total) => heard.ready.push({ ...total }), onSky: (sky) => heard.sky.push(sky), onLabels: (list) => { heard.labels = list; }, onHour: (hour) => heard.hours.push(hour), ...more,
  });
  await page.until(() => heard.ready.length);
  return { page, world, heard };
}
