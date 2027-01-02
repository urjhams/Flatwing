// Quân's order of 31 December 2026 on the flight between two buildings (D-078, D-120), on the real page in headless Chrome: a
// picture every 0.1 s of the whole movement, at most four in a row with no house (the house changes inside the haze), and no still picture. The same promises on the fake stage:
// ../js/world/tests/flight.test.mjs. No port is opened and nothing leaves the machine: the city's data of the added
// address is the recorded one of the tour (flows/fixtures/recorded_address.json). Run it outside a sandbox: without Chrome every test
// is skipped and says why. SHOTS=<folder> keeps the pictures.
import { after, before } from "node:test";
import test from "./browser_part_test.mjs";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromePath, openPage, startChrome } from "../scripts/check_view.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url)), SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const LIMIT = { timeout: 300_000 };
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const SIZES = { 390: [390, 844, 2, true], 1280: [1280, 800, 1, false] };
let chrome = null, why = chromePath() ? "" : "Chrome is not on this machine";
before(async () => { if (!why) chrome = await startChrome().catch((error) => { why = "Chrome cannot start here: " + error.message; return null; }); });
after(() => chrome?.stop());
const run = (t, work) => (why ? t.skip(why) : work());

// Before the page's code: frames can be held and given one at a time.
const CLOCK = String.raw`(() => {
  const real = requestAnimationFrame.bind(globalThis);
  let held = [], now = 0;
  globalThis.__hold = false;
  globalThis.requestAnimationFrame = (f) => real((time) => { if (globalThis.__hold) { held.push(f); return; } f(time); });
  globalThis.cancelAnimationFrame = () => {};
  globalThis.__stop = () => new Promise((done) => real((time) => { now = time; globalThis.__hold = true; real(() => real(done)); }));
  globalThis.__step = (ms) => { now += ms; for (const f of held.splice(0)) f(now); return new Promise((done) => real(() => real(done))); };
})()`;

/** The tour's recorded address as a flat of the visitor's own. go: it is opened in the same moment, before it can be built. */
const ADD = async (go) => {
  const [{ page }, store, record] = await Promise.all([import("/agents/page_link.js"), import("/js/ui/store.js"), fetch("/recorded_address.json").then((r) => r.json())]);
  const was = page.get();
  let state = store.addText(was, record.address.label.split(",")[0]);
  const id = state.waiting;
  state = store.learned(store.found(state, id, [record.address]), id, record.facts, false, new Date().toISOString().slice(0, 10));
  page.update({ ...state, keep: { ...state.keep, later: true }, at: go ? id : was.at, panel: was.panel, card: null, notice: null });
  return id;
};
const OPEN = (id) => Promise.all([import("/agents/page_link.js"), import("/js/ui/store.js")]).then(([{ page }, store]) => { page.update(store.open(page.get(), id)); });

/** What a picture shows in the middle of the free part of the screen, and what the page holds at that moment. */
const LOOK = async (png) => {
  const image = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))], { type: "image/png" }));
  const board = new OffscreenCanvas(image.width, image.height), pen = board.getContext("2d", { willReadFrequently: true });
  pen.drawImage(image, 0, 0);
  const scale = image.width / innerWidth, sheet = document.querySelector("#pages .page")?.getBoundingClientRect(), wide = innerWidth > innerHeight;
  const left = sheet && wide ? sheet.right : 0, bottom = sheet && !wide ? sheet.top : innerHeight;
  const [x, y, w, h] = [left + (innerWidth - left) * 0.15, bottom * 0.15, (innerWidth - left) * 0.7, bottom * 0.7].map((n) => Math.round(n * scale));
  const data = pen.getImageData(x, y, w, h).data, light = (i) => data[i] * 0.3 + data[i + 1] * 0.6 + data[i + 2] * 0.1;
  let edges = 0, sum = 0;
  for (let row = 0; row < h - 1; row++) for (let col = 0; col < w - 1; col++) {
    const i = (row * w + col) * 4, own = light(i);
    sum += own;
    // sky and ground are plain or change softly: a building, its windows and its shadow have edges
    if (Math.abs(own - light(i + 4)) > 6 || Math.abs(own - light(i + w * 4)) > 6) edges++;
  }
  return { detail: edges / ((w - 1) * (h - 1)), light: sum / ((w - 1) * (h - 1)) };
};
/** Only the picture: the canvas, its old pictures and the flat map. The sheet keeps its place. */
const BARE = (on) => {
  document.querySelector("#bare")?.remove();
  if (!on) return;
  const style = document.createElement("style");
  style.id = "bare";
  style.textContent = "* { visibility: hidden !important } #c:not([hidden]), .still, #sky, #sky * { visibility: visible !important }";
  document.head.append(style);
};
const STATE = () => ({
  stills: [...document.querySelectorAll(".still")].map((s) => Number(s.style.opacity || 1)),
  hidden: document.querySelector("#c").hidden, sky: document.querySelector("#c").style.background,
});

async function picture(page, name) {
  const state = await page.run(STATE);
  await page.run(BARE, true);
  const png = (await page.send("Page.captureScreenshot", { format: "png" })).data;
  const seen = await page.run(LOOK, png);
  await page.run(BARE, false);
  if (SHOTS && name) await page.shot(join(SHOTS, name + ".png"));
  return { ...state, ...seen, png };
}
/** The share of the pixels that differ between two pictures. */
const CHANGED = async (one, two) => {
  const [a, b] = await Promise.all([one, two].map(async (png) => {
    const image = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))], { type: "image/png" }));
    const pen = new OffscreenCanvas(image.width, image.height).getContext("2d", { willReadFrequently: true });
    pen.drawImage(image, 0, 0);
    return pen.getImageData(0, 0, image.width, image.height).data;
  }));
  let changed = 0;
  for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 70) changed++; // a shadow's edge, not the softening of a moving one
  return changed / (a.length / 4);
};
/** Keeps the camera of the 3D, from the next picture on. */
const EYE = async () => {
  const T = await import("/js/vendor/three.module.js");
  T.Scene.prototype.onBeforeRender = (renderer, scene, camera) => { window.__eye = camera; };
};
/** Where the roof corners of a sample's house are on the screen, in CSS pixels. */
const CORNERS = async (id) => {
  const [T, { HOMES }, { roofsOf }] = await Promise.all([import("/js/vendor/three.module.js"), import("/js/world/houses.js"), import("/js/world/fronts.js")]);
  const house = HOMES[id];
  return roofsOf(house).flat().map(([east, north]) => {
    const v = new T.Vector3(east, house.z + house.top, -north).project(window.__eye);
    return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight];
  });
};

/** Where the marked place of a sample's house (the flat) is, in CSS pixels from the top, and where the sheet begins. */
const MARKED = async (id) => {
  const [T, { HOMES }] = await Promise.all([import("/js/vendor/three.module.js"), import("/js/world/houses.js")]);
  const house = HOMES[id], v = new T.Vector3(house.at[0], house.z, -house.at[1]).project(window.__eye);
  return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight, sheet: document.querySelector("#pages .page").getBoundingClientRect().top };
};

/** Pictures every 0.1 s of virtual time, the first one before the tap. */
async function movie(page, name, tap, tenths = 26, steps = [50, 50]) {
  await page.run(() => window.__stop());
  const pictures = [await picture(page, name && name + "-00")];
  await tap();
  for (let i = 1; i <= tenths; i++) {
    for (const ms of steps) await page.run((by) => window.__step(by), ms);
    pictures.push(await picture(page, name && name + "-" + String(i).padStart(2, "0")));
  }
  return pictures;
}

async function visit(size, { search = "", less = false } = {}) {
  const page = await openPage(chrome, ROOT, { size: String(size), less });
  const [width, height, deviceScaleFactor, mobile] = SIZES[size];
  await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor, mobile });
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: CLOCK });
  await page.send("Page.navigate", { url: "https://flatwing.test/" + search });
  await page.until(() => Boolean(document.querySelector("#q") && window.view && !document.querySelector("#c").hidden));
  await page.sample("kreuzberg", 500);
  await sleep(9000); // the first flight, and the houses of the other flats
  return page;
}

/** The tenths at which the picture is empty: neither a building nor the flat's place shows. */
function empties(pictures, what) {
  const least = Math.max(0.002, Math.min(pictures[0].detail, pictures.at(-1).detail) * 0.25);
  assert.ok(pictures[0].detail > 0.002, "premise: a building is seen where the picture stands");
  const empty = pictures.map((p) => p.detail < least || p.hidden);
  assert.ok(!empty.some((e, i) => i >= 4 && [0, 1, 2, 3, 4].every((k) => empty[i - k])), what + ": more than four pictures in a row are empty, at " + empty.map((e, i) => (e ? i / 10 : "")).join(" ").trim() + " s");
  return empty;
}

/** No still picture over the canvas at any time (D-120: never two houses), and by night no picture brighter than the standing night. */
function throughHaze(pictures, what, night) {
  assert.deepEqual(pictures.flatMap((p, i) => (p.stills.length ? [i / 10] : [])), [], what + ": a still picture over the canvas, at these seconds");
  if (!night) return;
  const most = Math.max(pictures[0].light, pictures.at(-1).light) + 15;
  for (const [i, p] of pictures.entries()) assert.ok(p.light <= most, `${what}: a flash of light at ${i / 10} s, ${Math.round(p.light)}, the standing night is ${Math.round(most - 15)}`);
}

/** At most four empty pictures in a row, and the movement: what every case has to show. until: the tenth at which it has landed. */
function moves(t, pictures, what, night, until = 22) {
  t.diagnostic(what + ", detail: " + pictures.map((p) => p.detail.toFixed(3)).join(" "));
  const empty = empties(pictures, what);
  for (let i = 1; i <= until - 2; i++) assert.ok((empty[i] && empty[i - 1]) || pictures[i].png !== pictures[i - 1].png, `${what}: nothing moved from ${(i - 1) / 10} to ${i / 10} s`);
  throughHaze(pictures, what, night);
}

for (const size of [390, 1280]) for (const night of [false, true]) {
  const when = size + " by " + (night ? "night" : "day"), shot = (what) => `${what}-${size}-${night ? "night" : "day"}`;
  /** At Kreuzberg, by night with "Night noise" open. */
  const start = async () => {
    const page = await visit(size);
    if (night) {
      await page.press('#pages [data-action="panel"][data-id="night"]', { wait: 2500 });
      const { light } = await picture(page);
      assert.ok(light < 100, "premise: night, the picture's mean light is " + Math.round(light));
    }
    return page;
  };
  const skyStays = (pictures) => { for (const [i, p] of pictures.entries()) assert.equal(p.sky, pictures[0].sky, `the sky changes at ${i / 10} s`); };

  // BH-094
  test(when + ": sample to sample, through the haze with no still, at most four pictures in a row are empty", LIMIT, (t) => run(t, async () => {
    const page = await start();
    try {
      // By day with Cost open, as this case was measured while a flat opened on Cost (D-122): an empty picture is told by a
      // share of the standing one's edges, and the plain house has three times as many, so the same haze would count as empty.
      if (!night) await page.press('#pages [data-action="panel"][data-id="money"]', { wait: 2500 });
      const pictures = await movie(page, shot("sample-sample"), () => page.run(OPEN, "marzahn"));
      moves(t, pictures, "Kreuzberg to Marzahn", night);
      assert.ok(await page.run(CHANGED, pictures[0].png, pictures.at(-1).png) > 0.05, "the old house is gone");
      skyStays(pictures);
      assert.deepEqual(page.errors, []);
    } finally { await page.close(); }
  }));

  // BH-094
  test(when + ": sample to an added address, through the haze with no still, at most four pictures in a row are empty", LIMIT, (t) => run(t, async () => {
    const page = await start();
    try {
      const id = await page.run(ADD, false);
      await sleep(8000); // built while the camera stands
      const pictures = await movie(page, shot("sample-added"), () => page.run(OPEN, id));
      moves(t, pictures, "Kreuzberg to the added address", night);
      assert.ok(await page.run(CHANGED, pictures[0].png, pictures.at(-1).png) > 0.05, "the old house is gone");
      skyStays(pictures);
      assert.deepEqual(page.errors, []);
    } finally { await page.close(); }
  }));

  // BH-097
  test(when + ": a building that is still being built: the old house moves on, then the haze and the flight, with no still", LIMIT, (t) => run(t, async () => {
    const page = await start();
    try {
      // A house is built in a set number of frames (about 14), whatever its neighbours. With one frame for each picture
      // the answer is held back for more than a second, well past step 1.
      const pictures = await movie(page, shot("not-built"), () => page.run(ADD, true), 40, [99]);
      const empty = empties(pictures, "not built");
      const swap = empty.indexOf(true); // the first picture inside the haze
      t.diagnostic("the haze hides the old house at " + swap / 10 + " s");
      assert.ok(swap > 8, "premise and step 1: the old house stays until the new building stands, it went at " + swap / 10 + " s");
      throughHaze(pictures, "not built", night);
      for (let i = 1; i <= swap + 6; i++) assert.ok((empty[i] && empty[i - 1]) || pictures[i].png !== pictures[i - 1].png, `a frozen picture from ${(i - 1) / 10} to ${i / 10} s`);
      assert.ok(!empty.at(-1), "and it arrived");
      skyStays(pictures);
      // by day, no step of the wait snaps something in: a shadow that is drawn late stands out from the steady drift
      if (!night) {
        const changed = [];
        for (let i = 1; i < swap - 3; i++) changed[i] = await page.run(CHANGED, pictures[i - 1].png, pictures[i].png);
        t.diagnostic("changed pixels, %: " + changed.slice(1).map((n) => (n * 100).toFixed(1)).join(" "));
        for (let i = 5; i < swap - 5; i++) { // the haze closes in the last of them
          const most = 2 * Math.max(changed[i - 1], changed[i + 1], 0.002);
          assert.ok(changed[i] <= most, `something snaps in from ${(i - 1) / 10} to ${i / 10} s: ${(changed[i] * 100).toFixed(1)} % of the pixels, its neighbours ${(changed[i - 1] * 100).toFixed(1)} and ${(changed[i + 1] * 100).toFixed(1)}`);
        }
      }
      assert.deepEqual(page.errors, []);
    } finally { await page.close(); }
  }));
}

// BH-097: "never a frozen picture": the drift is seen on a phone, and the leave step runs into it without a near stop
test("390: while a building is waited for, the old building moves on the screen all the time", LIMIT, (t) => run(t, async () => {
  const page = await visit(390);
  try {
    await page.run(EYE);
    await page.run(() => window.__stop());
    await page.run(ADD, true);
    const corners = [];
    let least = null; // a picture with less detail than this is inside the haze: the house changes there
    for (let i = 0; i < 40; i++) {
      await page.run(() => window.__step(99));
      const { detail, stills } = await picture(page);
      assert.deepEqual(stills, [], "a still picture over the canvas");
      least ??= detail * 0.25;
      if (detail < least) break;
      corners.push(await page.run(CORNERS, "kreuzberg"));
      // BH-097 "stays visible": the old building's flat is in the free part, above the sheet
      const { x, y, sheet } = await page.run(MARKED, "kreuzberg");
      assert.ok(x > 0 && x < 390 && y > 0 && y < sheet, `at ${i / 10} s the old building is at ${x.toFixed(0)}, ${y.toFixed(0)}, the sheet begins at ${sheet.toFixed(0)}`);
    }
    assert.ok(corners.length > 10, "premise: the building is waited for, " + corners.length / 10 + " s");
    // three steps are 0.3 s: the slowest of them for the corner that does best, in CSS pixels a second
    const slowest = corners[0].map((_, c) => Math.min(...corners.slice(3).map((now, i) => Math.hypot(now[c][0] - corners[i][c][0], now[c][1] - corners[i][c][1]) / 0.297)));
    t.diagnostic("waited " + corners.length / 10 + " s, the slowest 0.3 s of the best corner: " + Math.max(...slowest).toFixed(1) + " px a second");
    assert.ok(Math.max(...slowest) >= 4, "it reads as frozen: " + Math.max(...slowest).toFixed(1) + " px a second");
  } finally { await page.close(); }
}));

// BH-094: the name appears at the end, whatever question is open
for (const size of [390, 1280]) test(size + ": with Cost open the flight ends with the building's name in the picture, over no other name", LIMIT, (t) => run(t, async () => {
  const page = await visit(size);
  try {
    await page.press('#pages [data-action="panel"][data-id="money"]', { wait: 2500 });
    await page.run(() => window.__stop());
    await page.run(OPEN, "marzahn");
    for (let i = 0; i < 40; i++) await page.run(() => window.__step(99));
    await sleep(1000); // the names fade in
    const names = await page.run(() => [...document.querySelectorAll(".tag")].filter((tag) => tag.style.opacity === "1").map((tag) => {
      const { left, top, right, bottom } = tag.getBoundingClientRect();
      return { name: tag.id === "name", text: tag.textContent, box: [left, top, right, bottom] };
    }));
    if (SHOTS) await page.shot(join(SHOTS, "cost-landing-" + size + ".png"));
    t.diagnostic(names.map((n) => n.text + " " + n.box.map(Math.round)).join("; "));
    const own = names.find((n) => n.name), others = names.filter((n) => !n.name);
    assert.equal(own?.text, "Marzahn", "the building's name is in the picture");
    for (const word of ["Rent", "Heating", "Service charges"]) assert.ok(others.some((n) => n.text.startsWith(word)), "and " + word + " still");
    const [l, t0, r, b] = own.box;
    for (const { text, box } of others) assert.ok(box[0] >= r || box[2] <= l || box[1] >= b || box[3] <= t0, "it covers " + text);
  } finally { await page.close(); }
}));

test("after the patience time the flat map takes over, as today", LIMIT, (t) => run(t, async () => {
  const page = await visit(390);
  try {
    await page.run(() => window.__stop()); // no frame: the building is never built
    await page.run(ADD, true);
    await sleep(7500);
    for (let i = 0; i < 6; i++) await page.run(() => window.__step(99)); // what fades gets its frames, too few to build
    assert.deepEqual((await page.run(STATE)).stills, [], "no old picture stays over the map");
    const seen = await picture(page, "patience-390");
    assert.equal(seen.hidden, true, "the 3D has given way to the flat map");
    assert.ok(seen.detail > 0.002, "and the flat's place is in the picture");
  } finally { await page.close(); }
}));

// BH-099
for (const size of [390, 1280]) test(size + ": the sheet shows the new flat in the frame after the tap, it does not wait for the flight", LIMIT, (t) => run(t, async () => {
  const page = await visit(size);
  try {
    const words = () => page.run(() => document.querySelector("#pages .page").textContent.replace(/\s+/g, " "));
    await page.run(() => window.__stop());
    const old = await words();
    await page.run(OPEN, "marzahn");
    await page.run(() => window.__step(16));
    const first = await words();
    for (let i = 0; i < 40; i++) await page.run(() => window.__step(100));
    assert.notEqual(first, old, "the new flat");
    assert.equal(first, await words(), "whole at once");
  } finally { await page.close(); }
}));

// BH-095
for (const [search, tenths] of [["?flight=1.8", 18], ["", 22], ["?flight=2.6", 26]]) test("the preview address \"" + search + "\" moves for " + tenths / 10 + " s", LIMIT, (t) => run(t, async () => {
  const page = await visit(390, { search });
  try {
    const pictures = await movie(page, null, () => page.run(OPEN, "marzahn"), 32);
    const last = pictures.findLastIndex((p, i) => i && p.png !== pictures[i - 1].png);
    t.diagnostic("moved until " + last / 10 + " s");
    assert.ok(last >= tenths - 2 && last <= tenths + 2, "moved until " + last / 10 + " s");
  } finally { await page.close(); }
}));

test("as today, with less motion the new flat is there at once, with no old picture over it", LIMIT, (t) => run(t, async () => {
  const page = await visit(390, { less: true });
  try {
    const pictures = await movie(page, null, () => page.run(OPEN, "marzahn"), 8);
    for (const p of pictures) assert.deepEqual([p.stills, p.hidden], [[], false]);
    assert.equal(new Set(pictures.slice(2).map((p) => p.png)).size, 1, "nothing moves afterwards");
  } finally { await page.close(); }
}));
