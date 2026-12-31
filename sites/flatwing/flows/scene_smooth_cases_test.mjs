// Quân's order of 28 December 2026, part B, on the real page in headless Chrome: opening and closing the Rooms question
// flies into the flat and back. Counted in every picture of the flight: the draw calls at the graphics card (the shadow
// pass included), and whether the shadow map was drawn. The same promises on the stand-ins:
// ../js/world/tests/scene_smooth.test.mjs. No port is opened and nothing leaves the machine. Run it outside a sandbox:
// without Chrome every test is skipped and says why.
import { after, before } from "node:test";
import test, { atSize, together } from "./browser_part_test.mjs";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { chromePath, openPage, startChrome } from "../scripts/check_view.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const MOST_A_FRAME = 40; // draw calls, the shadow pass included (the order's goal)
const LIMIT = { timeout: 180_000 };
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
let chrome = null, why = chromePath() ? "" : "Chrome is not on this machine";
before(async () => { if (!why) chrome = await startChrome().catch((error) => { why = "Chrome cannot start here: " + error.message; return null; }); });
after(() => chrome?.stop());

// Before the page's code: every draw call is counted at the graphics card, and frames can be held and given one at a time.
const CLOCK = String.raw`(() => {
  globalThis.__calls = 0;
  for (const gl of [globalThis.WebGLRenderingContext, globalThis.WebGL2RenderingContext]) for (const name of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced", "drawRangeElements"]) {
    const draw = gl && Object.getOwnPropertyDescriptor(gl.prototype, name)?.value;
    if (draw) gl.prototype[name] = function (...args) { globalThis.__calls++; return draw.apply(this, args); };
  }
  const real = requestAnimationFrame.bind(globalThis);
  let held = [], now = 0;
  globalThis.__hold = false;
  globalThis.requestAnimationFrame = (f) => real((time) => { if (globalThis.__hold) { held.push(f); return; } f(time); });
  globalThis.cancelAnimationFrame = () => {};
  globalThis.__stop = () => new Promise((done) => real((time) => { now = time; globalThis.__hold = true; real(() => real(done)); }));
  globalThis.__step = (ms) => { now += ms; for (const f of held.splice(0)) f(now); return new Promise((done) => real(() => real(done))); };
  globalThis.__go = () => { globalThis.__hold = false; for (const f of held.splice(0)) globalThis.requestAnimationFrame(f); };
})()`;

/** Keeps hold of what the 3D draws: of every picture on the whole canvas, how far into the flat and what throws a shadow. */
const EYE = async () => {
  const T = await import("/js/vendor/three.module.js");
  const eye = window.eye = { pictures: 0, last: null };
  T.Scene.prototype.onBeforeRender = (renderer, scene) => {
    if (renderer.getScissorTest()) return;
    const pad = scene.children.find((o) => o.isMesh && o.geometry.parameters?.radius === 900);
    const flat = scene.children.find((o) => o.isGroup && o.visible)?.children.flatMap((o) => o.children).find((o) => o.isGroup && o.parent.children.some((c) => c.isPointLight));
    let casting = 0;
    flat?.traverse((o) => { if (o.isMesh && o.castShadow) casting += o.isInstancedMesh ? o.count : 1; });
    eye.pictures++;
    eye.last = { into: pad?.visible ? Math.sqrt(pad.material.opacity) : 0, casting, reach: scene.children.find((o) => o.isDirectionalLight).shadow.camera.right, drawn: renderer.shadowMap.needsUpdate };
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

const FLATS = { marzahn: "Marzahn", kreuzberg: "Kreuzberg", added: "an added address" };
const visits = new Map();
const visit = (...of) => { if (!visits.has(of.join())) visits.set(of.join(), look(...of)); return visits.get(of.join()); };

/** Opens the flat, waits, then Rooms and its close button, each flight frame by frame. */
async function look(key, size, night, only = false) { // only: by night nothing but Rooms is pressed, so the day comes
  const page = await openPage(chrome, ROOT, { size });
  try {
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: CLOCK });
    await page.load();
    await page.run(EYE);
    if (key === "added") await page.run(ADD);
    else await page.press('#land [data-action="open"][data-id="' + key + '"]', { wait: 500 });
    await sleep(9000); // the first flight
    if (await page.run(() => document.body.classList.contains("night")) !== night) await page.press('[data-action="sky"]', { scroll: null, wait: 2500 });
    await page.until(() => window.eye.last && window.eye.last.into === 0 && !document.querySelector("#c").hidden);
    const got = {};
    for (const [control, way, end] of [['#pages [data-action="panel"][data-id="rooms"]', "in", 1], ['#pages .pan button.x[data-action="open"]', "out", 0]]) {
      await page.run(() => window.__stop());
      // what stands on the screen: the last picture's casters are those of the shadow map in use
      const before = await page.run(() => window.eye.last);
      // Another question brings the day, so by night the light button is pressed in the same moment, before any frame.
      await page.run((to, dark) => { document.querySelector(to).click(); if (dark) document.querySelector('[data-action="sky"]').click(); }, control, night && !only);
      const pictures = [];
      for (let i = 0; i < 60; i++) {
        const now = await page.run(async () => {
          const seen = window.eye.pictures;
          window.__calls = 0;
          await window.__step(50);
          return window.eye.pictures > seen ? { ...window.eye.last, calls: window.__calls } : null;
        });
        if (now) pictures.push(now);
        if (now && Math.abs(now.into - end) < 0.005 && i > 3) break;
      }
      await page.run(() => window.__go());
      await sleep(1500);
      got[way] = { before, pictures, end };
    }
    assert.deepEqual(page.errors, []);
    return got;
  } finally {
    await page.close();
  }
}

/** Both flights were seen: a test that looked at nothing proves nothing. */
const flights = (got) => ["in", "out"].map((way) => {
  const { pictures, end } = got[way];
  assert.ok(pictures.filter((p) => p.into > 0.05 && p.into < 0.95).length >= 2, way + ": no picture in the middle of the flight");
  assert.ok(Math.abs(pictures.at(-1).into - end) < 0.005, way + ": the flight arrived");
  return { way, ...got[way] };
});
const run = (t, work) => (why ? t.skip(why) : work());

for (const [key, name] of Object.entries(FLATS)) for (const size of ["390", "1280"]) for (const night of [false, true]) {
  const when = name + " at " + size + " by " + (night ? "night" : "day");
  together(() => { // the three cases look at one visit (visit() above), so they stay in one part

  // BH-091
  test(when + ": no picture of the flight into the flat or back takes more than " + MOST_A_FRAME + " draw calls, shadows included", LIMIT, (t) => run(t, async () => {
    for (const { way, pictures } of flights(await visit(key, size, night))) {
      const calls = pictures.map((p) => p.calls), most = Math.max(...calls);
      t.diagnostic(way + ": " + calls.join(" "));
      assert.ok(Math.min(...calls) > 3, way + ": the calls are counted");
      assert.ok(most <= MOST_A_FRAME, way + ": " + most + " calls in one picture");
    }
  }));

  // BH-092
  test(when + ": the shadow map is not drawn inside the flight into the flat or back", LIMIT, (t) => run(t, async () => {
    for (const { way, before, pictures, end } of flights(await visit(key, size, night))) {
      const drawn = pictures.filter((p) => p.drawn).length;
      t.diagnostic(way + ": drawn in " + drawn + " of " + pictures.length);
      assert.ok(drawn <= 3, way + ": drawn in " + drawn + " of " + pictures.length + " pictures");
      let last = before;
      for (const [i, p] of pictures.entries()) {
        if (p.drawn) assert.ok(i < 2 || Math.abs(p.into - end) < 0.005 || p.casting !== last.casting || p.reach !== last.reach, way + ": drawn inside the flight, at " + p.into.toFixed(2));
        last = p;
      }
    }
  }));

  test(when + ": as today, no old shadow of the rooms stays on the screen", LIMIT, (t) => run(t, async () => {
    for (const { way, before, pictures } of flights(await visit(key, size, night))) {
      let map = before;
      for (const p of pictures) {
        if (p.drawn) map = p;
        assert.deepEqual([map.casting, map.reach], [p.casting, p.reach], way + " at " + p.into.toFixed(2));
      }
    }
  }));
  });
}

// BH-092
for (const size of ["390", "1280"]) test("by night at " + size + ", Rooms alone brings the day, and the shadow map is still drawn at most 3 times on the way", LIMIT, (t) => run(t, async () => {
  const [{ pictures }] = flights(await visit("marzahn", size, true, true));
  const drawn = pictures.filter((p) => p.drawn).length;
  t.diagnostic("drawn in " + drawn + " of " + pictures.length);
  assert.ok(drawn >= 1 && drawn <= 3, "drawn in " + drawn + " of " + pictures.length + " pictures");
}));

// The police area's outline is one InstancedMesh (layers.js, ruling of 29 December 2026). The limit is what is reached.
const MOST_WIDE = 17;
for (const size of ["390", "1280"]) test("from the building to Safety and back at " + size + " no picture takes more than " + MOST_WIDE + " draw calls", LIMIT, (t) => run(t, async () => {
  const page = await openPage(chrome, ROOT, { size });
  try {
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: CLOCK });
    await page.load();
    await page.press('#land [data-action="open"][data-id="marzahn"]', { wait: 500 });
    await sleep(9000);
    for (const control of ['#pages [data-action="panel"][data-id="safety"]', '#pages .pan button.x[data-action="open"]']) {
      await page.run(() => window.__stop());
      await page.run((to) => document.querySelector(to).click(), control);
      const calls = [];
      for (let i = 0; i < 24; i++) calls.push(await page.run(async () => { window.__calls = 0; await window.__step(50); return window.__calls; }));
      await page.run(() => window.__go());
      await sleep(1500);
      t.diagnostic(calls.filter(Boolean).join(" "));
      assert.ok(Math.max(...calls) > 3, "the calls are counted");
      assert.ok(Math.max(...calls) <= MOST_WIDE, Math.max(...calls) + " calls in one picture");
    }
    assert.deepEqual(page.errors, []);
  } finally {
    await page.close();
  }
}));

// Every question of the building view, there and back, by night (never fewer calls than by day) with the button pressed
// again before each, so the day comes in the flight. The limits are what is reached (29 December 2026), the most of the
// three widths. Over the order's 40: the way (Commute) of the three samples and the Kitas of Kreuzberg. The lead's ruling of
// 29 December 2026, 06:36, accepts Commute by night up to 43 and Kitas on Kreuzberg 68 as regression limits. Their pins,
// dots and lines are not merged yet: the panel lanes do that. The added address is at 40. A flat opens on Cost by
// itself (BH-089), so Cost is closed first and each question starts at the building. The rent check is a row under the cost
// donut: it is pressed from the open Cost panel.
const REACHED = {
  marzahn: { night: 17, sun: 20, rooms: 19, work: 41, food: 26, kids: 22, safety: 20, green: 21, money: 29, rent: 15 },
  kreuzberg: { night: 17, sun: 20, rooms: 19, work: 42, food: 32, kids: 68, safety: 20, green: 32, money: 23, rent: 15 },
  karlshorst: { night: 17, sun: 20, rooms: 19, work: 43, food: 30, kids: 32, safety: 20, green: 21, money: 17, rent: 15 },
  added: { night: 21, sun: 23, rooms: 22, work: 40, food: 30, kids: 40, safety: 18, green: 31, money: 18 }, // an address alone has no rent: no row, no rent limit
};
const NAMES = { ...FLATS, karlshorst: "Karlshorst" };
// a review round walks two sizes; 1440 runs with the whole set
for (const size of ["390", "1280", "1440"]) atSize(size === "1440", () => { for (const [flat, most] of Object.entries(REACHED)) test("by night from the building of " + NAMES[flat] + " at " + size + " to each question and back, no picture takes more draw calls than reached", { timeout: 400_000 }, (t) => run(t, async () => {
  const page = await openPage(chrome, ROOT, { size: size === "390" ? size : "1280" });
  try {
    if (size === "1440") await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: CLOCK });
    await page.load();
    if (flat === "added") await page.run(ADD);
    else await page.press('#land [data-action="open"][data-id="' + flat + '"]', { wait: 500 });
    await sleep(9000);
    const row = (id) => '#pages [data-action="panel"][data-id="' + id + '"]', shut = '#pages .pan button.x[data-action="open"]';
    if (await page.run((x) => Boolean(document.querySelector(x)), shut)) await page.press(shut, { wait: 1500 });
    const offered = await page.run(() => [...new Set([...document.querySelectorAll('#pages [data-action="panel"]')].map((b) => b.dataset.id))]);
    const asked = "rent" in most ? [...offered, "rent"] : offered;
    assert.deepEqual([...asked].sort(), Object.keys(most).sort(), "every question has a limit");
    const over = [];
    for (const id of asked) {
      if (id === "rent") await page.press(row("money"), { wait: 1500 });
      if (!(await page.run(() => document.body.classList.contains("night")))) await page.press('[data-action="sky"]', { scroll: null, wait: 1500 });
      for (const [way, control] of [["there", row(id)], ["back", shut]]) {
        await page.run(() => window.__stop());
        await page.run((to) => document.querySelector(to).click(), control);
        let high = 0;
        for (let i = 0; i < 24; i++) high = Math.max(high, await page.run(async () => { window.__calls = 0; await window.__step(50); return window.__calls; }));
        await page.run(() => window.__go());
        await sleep(700);
        t.diagnostic(id + " " + way + ": " + high);
        assert.ok(high > 3, id + " " + way + ": the calls are counted");
        if (high > most[id]) over.push(id + " " + way + ": " + high + " calls, " + most[id] + " reached before");
      }
    }
    assert.deepEqual(over, []);
    assert.deepEqual(page.errors, []);
  } finally {
    await page.close();
  }
})); });
