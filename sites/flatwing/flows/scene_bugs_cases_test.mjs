// Quân's order of 28 December 2026, part A, on the real page in headless Chrome: pictures in the MIDDLE of the flight
// between a flat and its building. The same promises on the stand-ins: ../js/world/tests/scene_bugs.test.mjs.
// No port is opened and nothing leaves the machine; the added address comes from data/baked/tour.json. The page's own
// frames are held and given by hand, so "the middle" is the same picture on a slow machine. Run it outside a sandbox:
// without Chrome every test is skipped and says why. SHOTS=<folder> saves the pictures, SHOT_AS names them (after).
import { after, before } from "node:test";
import test, { together } from "./browser_part_test.mjs";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromePath, openPage, startChrome } from "../scripts/check_view.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const LIMIT = { timeout: 180_000 };
const SHOTS = process.env.SHOTS, AS = process.env.SHOT_AS ?? "after";
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
let chrome = null, why = chromePath() ? "" : "Chrome is not on this machine";
before(async () => {
  if (!why) chrome = await startChrome().catch((error) => { why = "Chrome cannot start here: " + error.message; return null; });
  if (SHOTS) mkdirSync(SHOTS, { recursive: true });
});
after(() => chrome?.stop());

/* The page's side. */

// Before the page's code: frames can be held, and are then given one at a time with a clock of the test's own.
const CLOCK = String.raw`(() => {
  const real = requestAnimationFrame.bind(globalThis);
  let held = [], now = 0;
  globalThis.__hold = false;
  globalThis.requestAnimationFrame = (f) => real((time) => { if (globalThis.__hold) { held.push(f); return; } f(time); });
  globalThis.cancelAnimationFrame = () => {};
  globalThis.__stop = () => new Promise((done) => real((time) => { now = time; globalThis.__hold = true; real(() => real(done)); }));
  globalThis.__step = (ms) => { now += ms; for (const f of held.splice(0)) f(now); return new Promise((done) => real(() => real(done))); };
  globalThis.__go = () => { globalThis.__hold = false; for (const f of held.splice(0)) globalThis.requestAnimationFrame(f); };
})()`;

/** Keeps hold of what the 3D draws, and gives the ways to look at it. */
const EYE = async () => {
  const T = await import("/js/vendor/three.module.js");
  let drawn = null;
  T.Scene.prototype.onBeforeRender = (renderer, scene, lens) => { if (!renderer.getScissorTest()) drawn = { renderer, scene, lens }; };
  const house = () => drawn.scene.children.find((o) => o.isGroup && o.visible);
  const flat = () => house().children.flatMap((o) => o.children).find((o) => o.isGroup && o.parent.children.some((c) => c.isPointLight));
  const solid = () => { const [walls, furniture] = flat().children.filter((o) => o.isGroup); return [...walls.children, ...furniture.children].filter((o) => !o.material.transparent); };
  const copy = document.createElement("canvas");
  const pixels = (shadows) => {
    const { renderer, scene, lens } = drawn, c = renderer.domElement;
    if (shadows) renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, lens);
    copy.width = c.width; copy.height = c.height;
    const g = copy.getContext("2d", { willReadFrequently: true });
    g.drawImage(c, 0, 0);
    return g.getImageData(0, 0, copy.width, copy.height);
  };
  const differs = (a, b, i, by = 6) => Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]), Math.abs(a[i + 3] - b[i + 3])) > by;
  window.eye = {
    ready: () => !!drawn,
    /** How far the picture is on its way into the flat, 0 to 1: the calm floor under the flat says it. */
    into() { const pad = drawn.scene.children.find((o) => o.isMesh && o.geometry.parameters?.radius === 900); return pad.visible ? Math.sqrt(pad.material.opacity) : 0; },
    casting: () => { const all = solid(); return { on: all.filter((o) => o.castShadow).length, of: all.length }; },
    /** Pixels that would change if walls and furniture threw no shadow at all. */
    shadowOfTheRooms() {
      const all = solid(), was = all.map((o) => o.castShadow), a = pixels(true).data;
      for (const o of all) o.castShadow = false;
      const b = pixels(true).data;
      all.forEach((o, i) => { o.castShadow = was[i]; });
      pixels(true);
      let n = 0;
      for (let i = 0; i < a.length; i += 4) if (differs(a, b, i)) n++;
      return n;
    },
    /** Points on the building's walls under the flat's floor: at how many the building can be seen, and at how many it could if the calm floor were not there. */
    below() {
      const [, , body, glass, lines] = house().children, at = glass.geometry.attributes.position, floor = flat().parent.position.y, points = [];
      const p = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
      for (let i = 0; i < at.count; i += 3) {
        p.forEach((v, k) => v.fromBufferAttribute(at, i + k).applyMatrix4(glass.matrixWorld));
        for (let u = 0.05; u < 1; u += 0.1) for (let v = 0.05; u + v < 1; v += 0.1) {
          const q = p[0].clone().addScaledVector(p[1].clone().sub(p[0]), u).addScaledVector(p[2].clone().sub(p[0]), v);
          if (q.y > 0.3 && q.y < floor - 0.8) points.push(q);
        }
      }
      const parts = [body, glass, lines], was = parts.map((o) => o.visible);
      const pad = drawn.scene.children.find((o) => o.isMesh && o.geometry.parameters?.radius === 900);
      const both = () => { const a = pixels(false); for (const o of parts) o.visible = false; const b = pixels(false); parts.forEach((o, i) => { o.visible = was[i]; }); return [a, b]; };
      const [a, b] = both(), shown = pad.visible;
      pad.visible = false;
      const [c, d] = both();
      pad.visible = shown;
      pixels(false);
      let on = 0, seen = 0, could = 0;
      for (const q of points) {
        q.project(drawn.lens);
        const x = Math.round((q.x + 1) / 2 * a.width), y = Math.round((1 - q.y) / 2 * a.height);
        if (q.z >= 1 || x < 1 || y < 1 || x >= a.width - 1 || y >= a.height - 1) continue;
        on++;
        // Clear without the floor, and still there with it: a floor that lets the building through may still pale it a little.
        if (differs(c.data, d.data, (y * a.width + x) * 4, 16)) { could++; if (differs(a.data, b.data, (y * a.width + x) * 4, 3)) seen++; }
      }
      return { on, seen, could, floor };
    },
  };
};

/** The address of the tour with its recorded house, as a flat of the visitor's own with the plan of the Marzahn sample. */
const ADD = async () => {
  const [{ page }, store, record, { MARZAHN_FLAT }] = await Promise.all([import("/agents/page_link.js"), import("/js/ui/store.js"), fetch("/data/baked/tour.json").then((r) => r.json()), import("/js/marzahn_flat.js")]);
  let state = store.addText(page.get(), record.address.label.split(",")[0]);
  const id = state.waiting;
  state = store.learned(store.found(state, id, [record.address]), id, record.facts, false, new Date().toISOString().slice(0, 10));
  page.update({ ...state, keep: { ...state.keep, later: true }, plans: { ...state.plans, [id]: MARZAHN_FLAT }, at: id, panel: null, card: null, notice: null });
};

/* The visit: open the flat, go into it and out again, and look on the way. Once for each flat, size and light. */
const FLATS = { marzahn: "Marzahn", kreuzberg: "Kreuzberg", added: "an added address" };
const visits = new Map();
const visit = (key, size, night, less = false) => {
  const name = [key, size, night ? "night" : "day", less].join(" ");
  if (!visits.has(name)) visits.set(name, look(key, size, night, less));
  return visits.get(name);
};

async function look(key, size, night, less) {
  const page = await openPage(chrome, ROOT, { size, less });
  try {
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: CLOCK });
    await page.load();
    await page.run(EYE);
    if (key === "added") await page.run(ADD);
    else await page.press('#land [data-action="open"][data-id="' + key + '"]', { wait: 500 });
    await sleep(9000); // the first flight
    if (await page.run(() => document.body.classList.contains("night")) !== night) {
      await page.press('[data-action="sky"]', { scroll: null, wait: 2500 });
    }
    await page.until(() => window.eye.ready() && window.eye.into() === 0 && !document.querySelector("#c").hidden);
    const shot = async (what) => { if (SHOTS && !less) await page.shot(join(SHOTS, [AS, key, size, night ? "night" : "day", what].join("-") + ".png")); };
    const got = {};
    // The question decides the picture (D-040): Rooms goes into the flat, closing it goes back to the building.
    const sky = () => page.run(() => document.querySelector("#c").style.background);
    for (const [control, way, end] of [['#pages [data-action="panel"][data-id="rooms"]', "in", 1], ['#pages .pan button.x[data-action="open"]', "out", 0]]) {
      await page.run(() => window.__stop());
      const light = await sky();
      // Another question brings the day, so by night the light button is pressed in the same moment, before any frame.
      await page.run((to, dark) => { document.querySelector(to).click(); if (dark) document.querySelector('[data-action="sky"]').click(); }, control, night);
      const steps = [], middle = [];
      for (let i = 0; i < 60; i++) {
        await page.run(() => window.__step(50));
        const now = await page.run(() => ({ into: window.eye.into(), ...window.eye.casting() }));
        steps.push(now);
        // the first picture past a third and, on the way, past a sixth of the flight
        for (const [mark, passed] of [["a", end ? now.into >= 0.25 : now.into <= 0.55], ["b", end ? now.into >= 0.45 : now.into <= 0.35]]) {
          if (less || !passed || middle.some((m) => m.mark === mark) || now.into < 0.1 || now.into > 0.6) continue;
          await shot(way + "-" + mark);
          assert.equal(await sky(), light, way + ": the flight keeps its " + (night ? "night" : "day"));
          middle.push({ mark, into: now.into, below: await page.run(() => window.eye.below()), rooms: await page.run(() => window.eye.shadowOfTheRooms()) });
        }
        if (Math.abs(now.into - end) < 0.005 && i > 3) break;
      }
      await page.run(() => window.__go());
      await sleep(1500);
      got[way] = { steps, middle, end: await page.run(() => ({ into: window.eye.into(), ...window.eye.casting(), rooms: window.eye.shadowOfTheRooms() })) };
      if (end) await shot("inside");
    }
    assert.deepEqual(page.errors, []);
    return got;
  } finally {
    await page.close();
  }
}

const CASES = Object.keys(FLATS).flatMap((key) => ["390", "1280"].flatMap((size) => [false, true].map((night) => [key, size, night, FLATS[key] + " at " + size + " by " + (night ? "night" : "day")])));
const seenMiddle = (got) => {
  for (const way of ["in", "out"]) assert.ok(got[way].middle.length, "no picture in the middle of the flight " + way);
  return ["in", "out"].flatMap((way) => got[way].middle.map((m) => ({ way, ...m })));
};
const run = (t, work) => (why ? t.skip(why) : work());

for (const [key, size, night, name] of CASES) together(() => { // one visit is looked at by three cases
  // BH-085
  test(name + ": in the middle of the flight, into the flat and back, the storeys below the flat are drawn", LIMIT, (t) => run(t, async () => {
    for (const { way, into, below } of seenMiddle(await visit(key, size, night))) {
      t.diagnostic(way + " at " + into.toFixed(2) + ": " + below.seen + " of " + below.could + " (" + below.on + " on the screen), flat floor at " + below.floor.toFixed(1) + " m");
      assert.ok(below.could > 30, "the building under the floor is on the screen: " + JSON.stringify(below));
      assert.ok(below.seen > 0.95 * below.could, way + " at " + into.toFixed(2) + ": the floor around the flat hides the building under it at " + (below.could - below.seen) + " of " + below.could + " points");
    }
  }));

  // BH-085
  test(name + ": in the middle of the flight no room and no furniture throws a shadow", LIMIT, (t) => run(t, async () => {
    const got = await visit(key, size, night);
    for (const { way, into, rooms } of seenMiddle(got)) assert.equal(rooms, 0, way + " at " + into.toFixed(2) + ": " + rooms + " pixels are shadow of the rooms");
    for (const way of ["in", "out"]) for (const { into, on, of } of got[way].steps) assert.equal(on, into > 0.6 ? of : 0, way + " at " + into.toFixed(2));
    assert.deepEqual([got.out.end.into, got.out.end.on], [0, 0], "back at the building");
  }));

  test(name + ": as today, inside the flat the shadows stay", LIMIT, (t) => run(t, async () => {
    const { end } = (await visit(key, size, night)).in;
    assert.ok(end.into > 0.99, "arrived: " + end.into);
    assert.equal(end.on, end.of);
    assert.ok(end.rooms > 50, "the rooms throw their shadow inside: " + end.rooms + " pixels");
  }));
});

for (const size of ["390", "1280"]) test("as today, with less motion at " + size + " there is no flight: the flat and the building are there at once", LIMIT, (t) => run(t, async () => {
  const got = await visit("marzahn", size, false, true);
  for (const [way, end] of [["in", 1], ["out", 0]]) assert.ok(Math.abs(got[way].steps[0].into - end) < 0.005, way + ": " + got[way].steps[0].into);
  assert.equal(got.in.end.on, got.in.end.of);
}));
