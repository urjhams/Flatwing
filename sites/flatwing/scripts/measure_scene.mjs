// node scripts/measure_scene.mjs [<site folder>] [--rate 4]
// What a switch of the 3D scene costs (order of 28 December 2026, part B): headless Chrome with software rendering, the
// processor slowed. For each move and screen: draw calls a frame at the graphics card (shadow pass included), in how many
// frames the shadow map was drawn, the longest frame and the frames over 50 ms. No port is opened, nothing leaves the
// machine: <site folder> (this site after copy-*.mjs) is served as check_view.mjs serves it, and the added address is the
// recorded one of the tour. Run it outside a sandbox.
import { mkdtempSync, writeFileSync, chmodSync } from "node:fs";
import { loadavg, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromePath, openPage, startChrome } from "./check_view.mjs";

const args = process.argv.slice(2), flag = args.indexOf("--rate"), rate = flag < 0 ? 4 : Number(args[flag + 1]);
const root = resolve(args.find((a, i) => !a.startsWith("--") && !(flag >= 0 && i === flag + 1)) ?? fileURLToPath(new URL("..", import.meta.url)));
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
if (!chromePath()) { console.log("Chrome is not on this machine, so nothing was measured."); process.exit(2); }

// Chrome as check_view.mjs starts it, but with the graphics card done in software.
const wrapper = join(mkdtempSync(join(tmpdir(), "measure-")), "chrome");
writeFileSync(wrapper, `#!/bin/sh\nexec "${chromePath()}" "$@" --use-angle=swiftshader --enable-unsafe-swiftshader\n`);
chmodSync(wrapper, 0o755);
process.env.CHROME = wrapper;

const COUNT = String.raw`(() => {
  globalThis.__calls = 0;
  for (const gl of [globalThis.WebGLRenderingContext, globalThis.WebGL2RenderingContext]) for (const name of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced", "drawRangeElements"]) {
    const draw = gl && Object.getOwnPropertyDescriptor(gl.prototype, name)?.value;
    if (draw) gl.prototype[name] = function (...args) { globalThis.__calls++; return draw.apply(this, args); };
  }
})()`;
const EYE = async () => {
  const T = await import("/js/vendor/three.module.js");
  const eye = window.eye = { shadows: 0, renderer: "" };
  T.Scene.prototype.onBeforeRender = (renderer, scene) => {
    if (!eye.renderer) { const gl = renderer.getContext(); eye.renderer = gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info")?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER); }
    if (!renderer.getScissorTest() && renderer.shadowMap.needsUpdate) eye.shadows++;
  };
};
/** Records every frame from now on. */
const START = () => {
  const got = window.got = { frames: [], calls: [], on: true };
  let last = null;
  window.eye.shadows = 0;
  const tick = (time) => {
    if (last !== null) { got.frames.push(time - last); if (window.__calls) got.calls.push(window.__calls); }
    window.__calls = 0; last = time;
    if (got.on) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};
const STOP = () => { window.got.on = false; return { ...window.got, shadows: window.eye.shadows, renderer: window.eye.renderer }; };
const ADD = async () => {
  const [{ page }, store, record, { MARZAHN_FLAT }] = await Promise.all([import("/agents/page_link.js"), import("/js/ui/store.js"), fetch("/recorded_address.json").then((r) => r.json()), import("/js/marzahn_flat.js")]);
  let state = store.addText(page.get(), record.address.label.split(",")[0]);
  const id = state.waiting;
  state = store.learned(store.found(state, id, [record.address]), id, record.facts, false, new Date().toISOString().slice(0, 10));
  page.update({ ...state, keep: { ...state.keep, later: true }, plans: { ...state.plans, [id]: MARZAHN_FLAT }, at: id, panel: null, card: null, notice: null });
};

const rows = [];
let renderer = "";
// On a loaded machine this run can take longer than the ten minutes of a test part, so Chrome gets 45 minutes.
const chrome = await startChrome(45 * 60_000);
try {
  for (const [size, width, height, mobile] of [["390", 390, 844, true], ["1280", 1280, 800, false]]) for (const flat of ["Marzahn", "added address"]) {
    const page = await openPage(chrome, root, { size });
    await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: COUNT });
    await page.load();
    await page.run(EYE);
    await page.send("Emulation.setCPUThrottlingRate", { rate });
    const move = async (name, start, ms) => {
      await page.run(START);
      await start();
      await sleep(ms);
      // A busy machine takes longer: wait until no picture was drawn for 3 s, at most a minute more.
      for (let last = -1, still = 0, end = Date.now() + 60_000; still < 6 && Date.now() < end; await sleep(500)) {
        const now = await page.run(() => window.got.calls.length);
        still = now === last ? still + 1 : 0;
        last = now;
      }
      const got = await page.run(STOP), calls = [...got.calls].sort((a, b) => a - b);
      renderer = got.renderer || renderer;
      rows.push({ size, flat, move: name, "pictures": calls.length, "calls (median)": calls[calls.length >> 1] ?? 0, "calls (most)": calls.at(-1) ?? 0,
        "shadow map drawn": got.shadows, "longest frame ms": Math.round(Math.max(...got.frames)), "frames over 50 ms": got.frames.filter((f) => f > 50).length, frames: got.frames.length });
      console.error(JSON.stringify(rows.at(-1)));
    };
    const click = (selector) => () => page.run((s) => document.querySelector(s).click(), selector);
    if (flat === "Marzahn") await move("first flight", click('#land [data-action="open"][data-id="marzahn"]'), 9000);
    else await move("adding it", () => page.run(ADD), 9000);
    await sleep(3000);
    for (const [name, panel] of [["flat", "rooms"], ["wider view", "safety"]]) {
      await move("building to " + name, click('#pages [data-action="panel"][data-id="' + panel + '"]'), 4000);
      await sleep(1500);
      await move(name + " to building", click('#pages .pan [data-action="open"]'), 4000);
      await sleep(1500);
    }
    // D-058: the flight to another building; on a commit before it, the cross-fade. One switch away first: slow frames on
    // the way here choose the cross-fade for that switch (the slow-device rule), and the next flat starts afresh.
    const open = (flatId) => page.run(async (id) => {
      const [{ page }, store] = await Promise.all([import("/agents/page_link.js"), import("/js/ui/store.js")]);
      const was = page.get().at;
      page.update(store.open(page.get(), id));
      return was;
    }, flatId);
    const here = await open("kreuzberg");
    await sleep(4000);
    await move("to another building", () => open(here), 4000);
    if (page.errors.length) console.error(page.errors);
    await page.close();
  }
} finally {
  await chrome.stop();
}
const keys = Object.keys(rows[0]);
console.log(`Processor slowed ${rate} times, ${renderer}, load average ${loadavg().map((n) => n.toFixed(1)).join(" ")}.\n`);
console.log(["| " + keys.join(" | ") + " |", "|" + keys.map(() => "---|").join(""), ...rows.map((r) => "| " + keys.map((k) => r[k]).join(" | ") + " |")].join("\n"));
