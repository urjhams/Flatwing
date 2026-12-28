// The builder's words of 27 December, 23:17: "remove this sample button. show the tooltip
// when hover on an sample building button", "or when hover on that button sample label". Measured in headless Chrome on
// the real page (the harness of scripts/check_view.mjs); without Chrome the tests of the running page are skipped.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromePath, openPage, startChrome } from "../scripts/check_view.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const LIMIT = { timeout: 90_000 };
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const INDEX = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const WORDS = "The sample listings, their rents, their sizes and their rooms are invented, and so is the side each room faces: all of it is sample data. The city figures shown for them are real, from open data about real houses.";

let chrome, cannot = "Chrome is not on this machine";
before(async () => {
  if (!chromePath()) return;
  chrome = await startChrome().catch((error) => { cannot = "Chrome cannot start here: " + error.message; });
}, LIMIT);
after(async () => { await chrome?.stop(); });

async function visit(t, { width = 390, height = 844, touch = false, less = false } = {}) {
  if (!chrome) return void t.skip(cannot);
  const page = await openPage(chrome, ROOT, { size: width < 860 ? "390" : "1280", less });
  t.after(() => page.close());
  await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 860 });
  if (touch) await page.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await page.load();
  await sleep(600);
  return page;
}
const show = async (page, at, wait = 900) => {
  await page.run((at) => import("/agents/page_link.js").then(({ page }) => page.update({ ...page.get(), at, panel: null })), at);
  await sleep(wait);
};

/* ---- the pill is gone, its words are a tooltip at the sample label ---- */

test("the pill Samples is gone from the start page, a flat and All flats", LIMIT, async (t) => {
  assert.doesNotMatch(INDEX, /id="about"|>Samples</);
  const page = await visit(t);
  if (!page) return;
  for (const at of [null, "kreuzberg", "list"]) {
    await show(page, at);
    assert.equal(await page.run(() => document.querySelectorAll("#about").length), 0, String(at));
  }
});

const TIP = () => {
  const tip = document.getElementById("samples-tip"), style = getComputedStyle(tip), r = tip.getBoundingClientRect();
  const box = (e) => { const b = e.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom }; };
  return { seen: style.visibility === "visible" && style.display !== "none", words: tip.textContent.trim(), role: tip.getAttribute("role"),
    size: parseFloat(style.fontSize), ...box(tip), wide: innerWidth, high: innerHeight, scrolls: document.documentElement.scrollWidth - innerWidth,
    buttons: [...document.querySelectorAll("#tries button")].map((b) => ({ ...box(b), label: box(b.querySelector("em")), describedby: b.getAttribute("aria-describedby"), name: b.textContent })),
    inside: Boolean(tip.closest("button")), whole: tip.scrollHeight <= tip.clientHeight + 1,
    onTop: [[r.left + 20, r.top + 8], [r.right - 20, r.bottom - 8]].every(([x, y]) => tip.contains(document.elementFromPoint(x, y))) };
};
const mouse = async (page, x, y) => { await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y }); await sleep(450); };
const onto = (page, box) => mouse(page, (box.left + box.right) / 2, (box.top + box.bottom) / 2);
const key = async (page, name, code) => {
  for (const type of ["rawKeyDown", "keyUp"]) await page.send("Input.dispatchKeyEvent", { type, key: name, code: name, windowsVirtualKeyCode: code });
  await sleep(450);
};
const covers = (tip, b) => tip.left < b.right && tip.right > b.left && tip.top < b.bottom && tip.bottom > b.top;

for (const [width, height] of [[320, 568], [390, 844], [640, 400], [844, 390], [1280, 800]]) {
  test(width + " px: hover on a sample label shows what the pill said, over no sample button and inside the screen", LIMIT, async (t) => {
    const page = await visit(t, { width, height });
    if (!page) return;
    await page.run(() => document.querySelector("#tries").scrollIntoView({ block: "end" }));
    const rest = await page.run(TIP);
    assert.equal(rest.seen, false, "not there before it is asked for");
    assert.deepEqual([rest.words, rest.role, rest.inside, rest.buttons.length], [WORDS, "tooltip", false, 3]);
    assert.ok(rest.buttons.every((b) => b.describedby === "samples-tip"), "tied to each sample button for a screen reader");
    for (const [i, button] of rest.buttons.entries()) {
      await onto(page, button.label);
      const tip = await page.run(TIP);
      assert.ok(tip.seen, "label " + i);
      assert.ok(tip.size >= 14 && tip.whole, "whole, at 14 px or more");
      assert.ok(tip.left >= 0 && tip.right <= tip.wide && tip.top >= 0 && tip.bottom <= tip.high && tip.scrolls <= 0, JSON.stringify([tip.left, tip.right, tip.top, tip.bottom]));
      assert.ok(tip.onTop, "nothing lies over it");
      assert.ok(tip.buttons.every((b) => !covers(tip, b)), "it covers no sample button");
      // The pointer can go from the label onto it, and it stays.
      await mouse(page, (button.label.left + button.label.right) / 2, tip.bottom - 6);
      assert.ok((await page.run(TIP)).seen, "it stays under the pointer");
      await mouse(page, 2, 2);
      assert.equal((await page.run(TIP)).seen, false, "and goes with the pointer");
    }
  });
}

test("keyboard focus on a sample button shows it, Escape closes it, and the next label or focus shows it again", LIMIT, async (t) => {
  const page = await visit(t, { width: 1280, height: 800 });
  if (!page) return;
  await page.run(() => document.querySelector("#key-line summary").focus());
  await key(page, "Tab", 9);
  assert.match(await page.run(() => document.activeElement.textContent), /Sample/, "premise: the keyboard is on a sample button");
  assert.ok((await page.run(TIP)).seen, "shown on focus");
  await key(page, "Escape", 27);
  assert.equal((await page.run(TIP)).seen, false, "Escape closes it");
  await key(page, "Tab", 9);
  assert.ok((await page.run(TIP)).seen, "the next button shows it again");
  await key(page, "Escape", 27);
  const [first] = (await page.run(TIP)).buttons;
  await onto(page, first.label);
  assert.ok((await page.run(TIP)).seen, "so does the label");
  await key(page, "Escape", 27);
  assert.equal((await page.run(TIP)).seen, false, "Escape closes it under the pointer too");
});

for (const width of [320, 390]) {
  test(width + " px, touch: the same words stand as one quiet line under the sample buttons", LIMIT, async (t) => {
    const page = await visit(t, { width, touch: true });
    if (!page) return;
    assert.ok(await page.run(() => matchMedia("(hover: none)").matches), "premise: no hover here");
    const line = await page.run(TIP);
    assert.ok(line.seen, "there without a touch");
    assert.equal(line.words, WORDS);
    assert.ok(line.size >= 14 && line.whole && line.left >= 0 && line.right <= line.wide && line.scrolls <= 0);
    assert.ok(line.top >= Math.max(...line.buttons.map((b) => b.bottom)), "under the buttons, over none");
  });
}

/* ---- the row near the top of the screen: the tooltip goes under it, never past an edge ---- */

const own = (page) => page.run(() => import("/agents/page_link.js").then(({ page }) => page.update({ ...page.get(), flats: [...page.get().flats, { ...page.get().flats[0], id: "own", name: "My own flat", sample: false }] })));
// Scrolls the start screen until the sample row is this far under the top of the window, as far as the page goes.
const rowAt = async (page, y) => {
  const top = await page.run((y) => { const land = document.getElementById("land"), row = document.querySelector(".tryrow"); land.scrollTop += row.getBoundingClientRect().top - y; return row.getBoundingClientRect().top; }, y);
  await sleep(150);
  return top;
};
const inside = (tip, where) => {
  assert.ok(tip.seen, where + ": shown");
  assert.ok(tip.top >= 0 && tip.bottom <= tip.high && tip.left >= 0 && tip.right <= tip.wide, where + ": " + JSON.stringify([tip.top, tip.bottom, tip.high]));
  assert.ok(tip.onTop && tip.whole, where + ": nothing over it, nothing cut");
  assert.ok(tip.buttons.every((b) => !covers(tip, b)), where + ": it covers no sample button");
};
// The pointer travels in small steps, as a hand moves it.
const glideTo = async (page, from, to) => {
  for (let i = 1; i <= 12; i++) {
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: from[0] + ((to[0] - from[0]) * i) / 12, y: from[1] + ((to[1] - from[1]) * i) / 12 });
    await sleep(40);
  }
  await sleep(450);
};

for (const [width, height, mine] of [[320, 568, true], [320, 400, false], [390, 844, true], [1440, 500, true], [640, 400, false]]) {
  test(width + "x" + height + ": wherever the sample row is scrolled to, the tooltip is whole on the screen and can be reached", LIMIT, async (t) => {
    const page = await visit(t, { width, height });
    if (!page) return;
    if (mine) await own(page);
    await sleep(300);
    for (const y of [10, 60, 120, 180, height - 90]) {
      const top = await rowAt(page, y);
      const { buttons } = await page.run(TIP);
      const { label } = buttons.at(-1);
      if (label.top < 0 || label.bottom > height) continue;
      await onto(page, label);
      const tip = await page.run(TIP);
      inside(tip, "row at " + Math.round(top));
      const from = [(label.left + label.right) / 2, (label.top + label.bottom) / 2];
      await glideTo(page, from, [from[0], tip.top > label.top ? tip.top + 10 : tip.bottom - 6]);
      assert.ok((await page.run(TIP)).seen, "row at " + Math.round(top) + ": it stays under the pointer");
      await mouse(page, 2, height - 2);
    }
  });
}

test("a tooltip that is showing changes sides when the start screen is scrolled under it", LIMIT, async (t) => {
  const page = await visit(t, { width: 320, height: 568 });
  if (!page) return;
  await own(page);
  await sleep(300);
  await rowAt(page, 300);
  await page.run(() => document.querySelector("#tries button").focus({ preventScroll: true, focusVisible: true }));
  await sleep(300);
  inside(await page.run(TIP), "before");
  await rowAt(page, 12);
  await sleep(300);
  inside(await page.run(TIP), "scrolled up");
  await rowAt(page, 300);
  await sleep(300);
  inside(await page.run(TIP), "and down again");
});

test("320 px: Shift+Tab back to a sample button near the top shows the whole tooltip", LIMIT, async (t) => {
  const page = await visit(t, { width: 320, height: 568 });
  if (!page) return;
  await own(page);
  await sleep(300);
  await page.run(() => document.querySelector(".trial").focus());
  await page.run(() => { const land = document.getElementById("land"); land.scrollTop = land.scrollHeight; });
  await sleep(300);
  for (const type of ["rawKeyDown", "keyUp"]) await page.send("Input.dispatchKeyEvent", { type, key: "Tab", code: "Tab", windowsVirtualKeyCode: 9, modifiers: 8 });
  await sleep(600);
  assert.match(await page.run(() => document.activeElement.textContent), /Sample/, "premise: the keyboard is on a sample button");
  inside(await page.run(TIP), "on focus");
});
