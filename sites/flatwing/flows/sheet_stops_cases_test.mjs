// Part 1 (the sheet) and part 7 (screen sizes) of the builder's order of 27 December 2026 (D-040, D-046), lane "L-sheet".
//   "Phone, portrait: the sheet behaves like an iOS sheet with three stops." "Middle: the default. It must work
//   completely on its own." "Full: for reading." "A visible handle works by drag, tap and keyboard. It is never closed
//   completely." "Under about 600 px high: the question box becomes a round button, and the row of questions scrolls with
//   the content but stays reachable. At least 290 px of reading space at 844 x 390 and 640 x 400." "Wider than high:
//   sheet left, picture right. Higher than wide: picture on top, sheet below." "Check 1280x800, 390x844, 320x568,
//   844x390, 640x400, iPad 1180x820 and 820x1180. No sideways scrolling."
// The low stop (the capsule) stands under the middle; what it shows is capsule_cases_test.mjs.
// Tests named "as today" hold before and after. Measured in headless Chrome on the real page (the harness of
// scripts/check_view.mjs; no port, nothing leaves the machine). Chrome must be able to start, so run this file outside a
// sandbox: without it every test is skipped and says why.
import { after, before } from "node:test";
import test from "./browser_part_test.mjs";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { LOOK } from "../scripts/check_scene.mjs";
import { chromePath, openPage, startChrome } from "../scripts/check_view.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const LIMIT = { timeout: 180_000 };
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const PORTRAIT = [[390, 844], [320, 568], [820, 1180]];
const TALL = [...PORTRAIT, [1024, 1366]];
const WIDE = [[844, 390], [640, 400], [1180, 820], [1280, 800]];
const SEVEN = [[1280, 800], [390, 844], [320, 568], [844, 390], [640, 400], [1180, 820], [820, 1180]];
const size = ([w, h]) => w + " x " + h;

/* ---- what is measured in the page ---- */

const SHOW = (at, panel) => import("/agents/page_link.js").then(({ page }) => {
  const state = page.get();
  page.update({ ...state, at, panel, card: null, notice: null, all: null, after: undefined, desk: null, keep: { ...state.keep, later: true } });
});

const TOOLS = () => {
  const $ = (selector) => document.querySelector(selector);
  const box = (e) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; };
  const shown = (e) => {
    if (!e) return false;
    for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); if (s.display === "none" || s.visibility === "hidden" || +s.opacity === 0) return false; }
    const r = e.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight;
  };
  const page = () => window.view.find("#pages .page");
  const hit = (e) => { const r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); };
  /** What of the sheet is on the screen: a sheet that is only moved down is not taller for it. */
  const sheet = () => {
    const r = box($("#sheet")), bottom = Math.min(r.bottom, innerHeight);
    return { ...r, bottom, height: bottom - Math.max(r.top, 0), W: innerWidth, H: innerHeight, sideways: document.documentElement.scrollWidth - innerWidth, inside: page() ? page().scrollWidth - page().clientWidth : 0 };
  };
  /** The handle: #grab, or the button in it. */
  const grab = () => { const g = $("#grab"); return !g || g.matches("button, [role=button], [role=slider]") ? g : g.querySelector("button, [role=button], [role=slider]") ?? g; };
  const handle = () => {
    const h = grab();
    if (!shown(h)) return { seen: false };
    const r = h.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const at = (py) => h.contains(document.elementFromPoint(x, py));
    let up = y, down = y;
    while (up > 0 && at(up - 1)) up--;
    while (down < innerHeight && at(down + 1)) down++;
    return {
      seen: at(y), x, y, press: Math.round(down - up) + 1,
      button: h.matches("button, [role=button], [role=slider]"), tab: h.tabIndex >= 0,
      hidden: Boolean(h.closest("[aria-hidden=true]")),
      name: (h.getAttribute("aria-label") ?? h.getAttribute("title") ?? h.textContent ?? "").trim(),
      bar: [...h.querySelectorAll("*"), h].some((e) => { const s = getComputedStyle(e), b = e.getBoundingClientRect(); return b.width >= 24 && b.height >= 3 && b.height <= 8 && s.backgroundColor !== "rgba(0, 0, 0, 0)" && +s.opacity > 0.2; }),
    };
  };
  /** How many rows of pixels down the middle of the sheet's page show that page, with nothing over it. */
  const reading = () => {
    const p = page(), r = p.getBoundingClientRect(), x = r.left + r.width / 2;
    let rows = 0;
    for (let y = 0.5; y < innerHeight; y++) if (p.contains(document.elementFromPoint(x, y))) rows++;
    return rows;
  };
  /** The round button that asks: seen, as wide as it is high, and named for asking. */
  const askButtons = () => [...document.querySelectorAll("button, [role=button]")].filter((b) => shown(b) && !b.closest("#pages, #strip, #land, #q"))
    .filter((b) => /\bask\b|question/i.test(b.getAttribute("aria-label") ?? b.getAttribute("title") ?? b.textContent))
    .map((b) => ({ ...box(b), radius: parseFloat(getComputedStyle(b).borderTopLeftRadius), pressable: hit(b) }))
    .filter((b) => Math.abs(b.width - b.height) <= 1);
  window.s = { $, box, shown, page, hit, sheet, grab, handle, reading, askButtons };
};

let chrome, cannot = "Chrome is not on this machine";
before(async () => {
  if (!chromePath()) return;
  chrome = await startChrome().catch((error) => { cannot = "Chrome cannot start here: " + error.message; });
}, { timeout: 60_000 });
after(async () => { await chrome?.stop(); });

/** A fresh page at this size on a flat or on All flats ("list"), or null and the test is skipped. flat2d: without WebGL, so the flat map is drawn. */
async function visit(t, { width = 390, height = 844, at = "kreuzberg", less = true, flat2d = false } = {}) {
  if (!chrome) return void t.skip(cannot);
  const page = await openPage(chrome, ROOT, { size: "390", less });
  t.after(() => page.close());
  const touches = width < 1100;
  page.resize = async (width, height) => {
    await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: touches });
    await sleep(700);
  };
  await page.send("Emulation.setTouchEmulationEnabled", { enabled: touches });
  if (flat2d) await page.send("Page.addScriptToEvaluateOnNewDocument", { source: "const real = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /webgl/.test(kind) ? null : real.call(this, kind, ...rest); };" });
  await page.resize(width, height);
  await page.load();
  await page.run(TOOLS);
  page.open = async (at, panel = null) => { await page.run(SHOW, at, panel); await sleep(800); };
  page.sheet = () => page.run(() => window.s.sheet());
  page.handle = () => page.run(() => window.s.handle());
  if (at) await page.open(at);
  return page;
}

/* ---- the gestures ---- */

const settle = () => sleep(800);
async function touch(page, type, x, y, timestamp) {
  await page.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }], ...(timestamp && { timestamp }) });
}
/** A flick by dy from the handle (or from start), in two moves "gap" ms apart, let go "rest" ms later. The events carry these times, whatever the machine does. */
async function flick(page, dy, { gap = 24, rest = 10, start } = {}) {
  const h = start ?? await page.handle();
  assert.ok(h.seen, "there is a handle to take hold of");
  let at = Date.now() / 1000;
  await touch(page, "touchStart", h.x, h.y, at);
  for (const part of [0.5, 1]) await touch(page, "touchMove", h.x, h.y + dy * part, (at += gap / 1000));
  await touch(page, "touchEnd", h.x, h.y + dy, at + rest / 1000);
  await settle();
}
async function mouse(page, type, x, y, buttons = 1) {
  await page.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons, clickCount: 1 });
}
/** A drag by dy pixels from the handle. Slow: it comes to rest before it is let go. Fast: let go while moving. */
async function drag(page, dy, { fast = false, by = "touch", during, from } = {}) {
  const h = from ?? await page.handle();
  assert.ok(h.seen, "there is a handle to take hold of");
  const send = by === "touch" ? (type, y) => touch(page, { down: "touchStart", move: "touchMove", up: "touchEnd" }[type], h.x, y)
    : (type, y) => mouse(page, { down: "mousePressed", move: "mouseMoved", up: "mouseReleased" }[type], h.x, y, type === "up" ? 0 : 1);
  const { H } = await page.sheet(), to = (y) => Math.max(1, Math.min(H - 2, y)), steps = fast ? 4 : 16;
  await send("down", h.y);
  for (let i = 1; i <= steps; i++) {
    await send("move", to(h.y + (dy * i) / steps));
    await sleep(fast ? 12 : 30);
  }
  if (!fast) {
    await sleep(250);
    await send("move", to(h.y + dy));
    await sleep(100);
  }
  await during?.();
  await send("up", to(h.y + dy));
  await settle();
}
async function tap(page, by = "touch") {
  const h = await page.handle();
  assert.ok(h.seen, "there is a handle to tap");
  if (by === "touch") {
    await touch(page, "touchStart", h.x, h.y);
    await sleep(40);
    await touch(page, "touchEnd", h.x, h.y);
  } else {
    await mouse(page, "mousePressed", h.x, h.y);
    await mouse(page, "mouseReleased", h.x, h.y, 0);
  }
  await settle();
}
const KEYS = { Enter: [13, "\r"], " ": [32, " "], ArrowUp: [38], ArrowDown: [40], Escape: [27], Tab: [9] };
async function key(page, name, wait = 800) {
  const [code, text] = KEYS[name];
  const more = { key: name, code: name === " " ? "Space" : name, windowsVirtualKeyCode: code };
  await page.send("Input.dispatchKeyEvent", { type: text ? "keyDown" : "rawKeyDown", ...more, ...(text && { text }) });
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", ...more });
  await sleep(wait);
}

const isFull = (s, said) => assert.ok(s.height >= s.H * 0.85 && s.top >= 0 && s.bottom >= s.H - 2, said + ": the full stop, the sheet starts at " + Math.round(s.top) + " of " + s.H);
const isAt = (s, middle, said) => assert.ok(Math.abs(s.top - middle.top) <= 3, said + ": the middle stop (" + Math.round(middle.top) + "), the sheet starts at " + Math.round(s.top));
const isMiddle = (s, said) => assert.ok(s.top >= s.H * 0.25 && s.top <= s.H * 0.65, said + ": the middle leaves the picture above and the sheet below, it starts at " + Math.round(s.top) + " of " + s.H);

/* ---- phone, portrait: the stops ---- */

test("as today: a flat and All flats open with the picture on top and the sheet below, not full", LIMIT, async (t) => {
  for (const [width, height] of PORTRAIT) {
    const page = await visit(t, { width, height });
    if (!page) return;
    isMiddle(await page.sheet(), size([width, height]) + ", a flat");
    await page.open("list");
    const list = await page.sheet();
    assert.ok(list.top >= list.H * 0.2, size([width, height]) + ", All flats: the picture shows above, the sheet starts at " + list.top);
  }
});

test("the middle stop is one height: a flat, another flat, an open question and All flats stand at it", LIMIT, async (t) => {
  for (const [width, height] of PORTRAIT) {
    const page = await visit(t, { width, height });
    if (!page) return;
    const middle = await page.sheet();
    for (const [at, panel] of [["marzahn", null], ["kreuzberg", "night"], ["list", null]]) {
      await page.open(at, panel);
      isAt(await page.sheet(), middle, size([width, height]) + ", " + at + " " + (panel ?? ""));
    }
  }
});

// BH-022
test("the handle is a visible button with a name, reached with Tab, and at least 44 px high to press", LIMIT, async (t) => {
  for (const [width, height] of PORTRAIT) {
    const page = await visit(t, { width, height });
    if (!page) return;
    const h = await page.handle(), said = size([width, height]) + ": ";
    assert.ok(h.seen && h.bar, said + "a handle with its little bar is seen at the top of the sheet");
    assert.ok(h.button && h.tab && !h.hidden, said + "it is a button the keyboard and a screen reader reach, " + JSON.stringify(h));
    assert.ok(h.name && !h.name.includes(String.fromCharCode(8212)), said + "it has a name: " + h.name);
    assert.ok(h.press >= 44, said + "44 px to press, it has " + h.press);
    let reached = false;
    for (let i = 0; i < 40 && !reached; i++) {
      await key(page, "Tab", 20);
      reached = await page.run(() => document.activeElement === window.s.grab());
    }
    assert.ok(reached, said + "Tab comes to it");
  }
});

test("a tap on the handle goes to full for reading, and a second tap back to the middle; a mouse click does the same", LIMIT, async (t) => {
  for (const [width, height] of PORTRAIT) {
    const page = await visit(t, { width, height });
    if (!page) return;
    const middle = await page.sheet();
    for (const by of ["touch", "mouse", "touch"]) {
      await tap(page, by);
      isFull(await page.sheet(), size([width, height]) + ", " + by);
      await tap(page, by);
      isAt(await page.sheet(), middle, size([width, height]) + ", " + by + " again");
    }
  }
});

// BH-022
test("with the keyboard: Enter and Space go between middle and full, the arrows up and down too", LIMIT, async (t) => {
  for (const [width, height] of [[390, 844], [820, 1180]]) {
    const page = await visit(t, { width, height });
    if (!page) return;
    const middle = await page.sheet(), said = size([width, height]) + ": ";
    await page.run(() => window.s.grab()?.focus());
    for (const name of ["Enter", " "]) {
      await key(page, name);
      isFull(await page.sheet(), said + JSON.stringify(name));
      await key(page, name);
      isAt(await page.sheet(), middle, said + JSON.stringify(name) + " again");
    }
    await key(page, "ArrowUp");
    isFull(await page.sheet(), said + "up");
    await key(page, "ArrowUp");
    isFull(await page.sheet(), said + "up at the top stays");
    await key(page, "ArrowDown");
    isAt(await page.sheet(), middle, said + "down");
    assert.ok(await page.run(() => document.activeElement === window.s.grab()), said + "the focus stays on the handle");
  }
});

test("a drag on the handle: the sheet follows the finger, goes to the nearer stop, and a flick goes the way it was flicked", LIMIT, async (t) => {
  for (const [width, height] of PORTRAIT) {
    const page = await visit(t, { width, height });
    if (!page) return;
    const middle = await page.sheet(), said = size([width, height]) + ": ", way = middle.top - 66;
    await drag(page, -way * 0.8, {
      during: async () => {
        const now = await page.sheet();
        assert.ok(Math.abs(now.top - (middle.top - way * 0.8)) <= 30, said + "while dragged it is under the finger, at " + Math.round(now.top));
      },
    });
    const full = await page.sheet();
    isFull(full, said + "dragged most of the way up");
    await drag(page, 24);
    isAt(await page.sheet(), full, said + "a short slow pull stays full");
    await drag(page, way * 0.8);
    isAt(await page.sheet(), middle, said + "dragged most of the way down");
    await drag(page, -24);
    isAt(await page.sheet(), middle, said + "a short slow push stays in the middle");
    await flick(page, -90);
    isFull(await page.sheet(), said + "a quick flick up");
    await flick(page, 90);
    isAt(await page.sheet(), middle, said + "a quick flick down");
  }
});

test("the handle is dragged with a mouse too", LIMIT, async (t) => {
  const page = await visit(t, { width: 820, height: 1180 });
  if (!page) return;
  const middle = await page.sheet();
  await drag(page, -middle.top, { by: "mouse" });
  isFull(await page.sheet(), "mouse up");
  await drag(page, middle.top, { by: "mouse" });
  isAt(await page.sheet(), middle, "mouse down");
});

// BH-086
// changed by the order of 27 December 2026, D-040: the low stop, the capsule, is under the middle.
test("the sheet is never closed: pulled or flicked to the bottom of the screen, or with the arrow and Escape keys, it rests at the low stop", LIMIT, async (t) => {
  for (const [width, height] of PORTRAIT) {
    const page = await visit(t, { width, height });
    if (!page) return;
    const middle = await page.sheet(), mid = (await page.handle()).y, said = size([width, height]) + ": ";
    const capsule = () => page.run(() => { const c = window.s.$("#capsule"), r = c.getBoundingClientRect(); return { seen: window.s.shown(c) && window.s.hit(c), x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    const focused = () => page.run(() => document.activeElement?.id);
    const low = async (where) => {
      const h = await capsule();
      assert.ok(!(await page.handle()).seen && h.seen && h.y > mid + 100 && h.y < height, said + where + ": the low stop, the capsule without the handle, at " + Math.round(h.y) + " of " + height);
      return h.y;
    };
    await tap(page);
    isFull(await page.sheet(), said + "premise");
    await drag(page, height);
    const at = await low("pulled from full to the bottom");
    for (const fast of [false, true]) {
      await drag(page, height, { fast, from: await capsule() });
      assert.ok(Math.abs((await low(fast ? "flicked down again" : "pulled down again")) - at) <= 3, said + "no lower than the low stop");
    }
    assert.equal(await focused(), "capsule", said + "the focus is on the capsule");
    for (const name of ["ArrowDown", "ArrowDown", "Escape"]) await key(page, name);
    assert.ok((await page.handle()).seen || (await capsule()).seen, said + "the sheet is still there after the keys");
    await page.run(() => window.s.$(window.s.$("#sheet").classList.contains("low") ? "#capsule" : "#grab").focus());
    await key(page, "ArrowDown");
    await key(page, "ArrowUp");
    isAt(await page.sheet(), middle, said + "one arrow up from the low stop");
    assert.ok((await page.handle()).seen, said + "the handle is back");
  }
});

/** The last control of the sheet's page, scrolled to: [] when it can be pressed. */
const LAST = async () => {
  const last = [...window.s.page().querySelectorAll("button, a[href], summary")].filter((e) => e.getClientRects().length).at(-1);
  last.scrollIntoView({ block: "end", behavior: "instant" });
  await new Promise((done) => setTimeout(done, 200));
  return window.s.hit(last) ? [] : ["the last control cannot be pressed: " + last.textContent.trim()];
};

test("at full the whole flat page is read to its end, and a redraw of the page leaves the sheet at full", LIMIT, async (t) => {
  for (const [width, height] of PORTRAIT) {
    const page = await visit(t, { width, height });
    if (!page) return;
    await tap(page);
    isFull(await page.sheet(), size([width, height]));
    await page.run(() => import("/agents/page_link.js").then(({ page: p }) => p.update({ ...p.get() })));
    await sleep(600);
    isFull(await page.sheet(), size([width, height]) + ", after a redraw");
    assert.deepEqual(await page.run(LAST), [], size([width, height]));
  }
});

test("as today: the middle works on its own, a swipe on the content scrolls it to the last control and leaves the sheet where it is", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  const middle = await page.sheet();
  for (let i = 0; i < 14; i++) {
    const box = await page.run(() => window.s.box(window.s.page()));
    const x = box.left + 8, from = Math.min(box.bottom, 844) - 30;
    await touch(page, "touchStart", x, from);
    for (let y = from - 30; y >= from - 240; y -= 30) { await touch(page, "touchMove", x, y); await sleep(16); }
    await touch(page, "touchEnd", x, from - 240);
    await sleep(350);
  }
  await settle();
  const end = await page.run(() => { const p = window.s.page(); return { top: p.scrollTop, left: p.scrollHeight - p.clientHeight - p.scrollTop }; });
  assert.ok(end.top > 100 && end.left <= 2, "the content is scrolled to its end, " + JSON.stringify(end));
  isAt(await page.sheet(), middle, "after the swipes");
});

test("as today: a consent card for all flats and a field that is typed in have the whole height", LIMIT, async (t) => {
  const page = await visit(t, { at: "list" });
  if (!page) return;
  await page.press('#pages [data-action="all"][data-id]', { wait: 1000 });
  isFull(await page.sheet(), "the question for all flats");
  assert.ok(await page.run(() => { const send = window.view.find('#pages [data-action="all-send"]'); return Boolean(send) && window.s.hit(send); }), "its button is on the first screen");
  await page.open("list");
  await page.press('[data-action="add-flat"]', { wait: 900 });
  await page.run(() => window.view.find("#add-text").focus());
  await settle();
  isFull(await page.sheet(), "the field of a new flat");
});

// BH-023
test("with reduced motion the sheet is at its stop at once; with motion it has arrived in under a second", LIMIT, async (t) => {
  for (const less of [true, false]) {
    const page = await visit(t, { less });
    if (!page) return;
    const h = await page.handle();
    assert.ok(h.seen && h.button, "there is a handle button");
    await touch(page, "touchStart", h.x, h.y);
    await touch(page, "touchEnd", h.x, h.y);
    await sleep(less ? 80 : 900);
    isFull(await page.sheet(), less ? "at once" : "after 0.9 s");
  }
});

/* ---- under about 600 px of height ---- */

const SHORT = [[844, 390], [640, 400], [568, 320], [320, 568]];

test("on a low screen the question box is a round button, on a flat and on All flats", LIMIT, async (t) => {
  for (const [width, height] of SHORT) {
    const page = await visit(t, { width, height });
    if (!page) return;
    for (const at of ["kreuzberg", "list"]) {
      await page.open(at);
      const said = size([width, height]) + ", " + at + ": ";
      assert.equal(await page.run(() => window.s.shown(document.querySelector("#q"))), false, said + "the box itself is put away");
      const round = await page.run(() => window.s.askButtons());
      assert.equal(round.length, 1, said + "one round button to ask with");
      assert.ok(round[0].width >= 44 && round[0].radius >= round[0].width / 2 - 1 && round[0].pressable, said + "round, 44 px or more, not covered: " + JSON.stringify(round[0]));
      assert.ok(round[0].left >= 0 && round[0].right <= width && round[0].bottom <= height, said + "on the screen");
    }
  }
});

// BH-022
test("the round button opens the question box, ready to type, by a press and by the keyboard", LIMIT, async (t) => {
  for (const [width, height] of [[844, 390], [320, 568]]) {
    for (const by of ["press", "Enter"]) {
      const page = await visit(t, { width, height });
      if (!page) return;
      const [round] = await page.run(() => window.s.askButtons());
      assert.ok(round, size([width, height]) + ": a round button to ask with");
      const x = round.left + round.width / 2, y = round.top + round.height / 2;
      if (by === "press") {
        await mouse(page, "mousePressed", x, y);
        await mouse(page, "mouseReleased", x, y, 0);
        await settle();
      } else {
        await page.run((x, y) => document.elementFromPoint(x, y).closest("button, [role=button]").focus(), x, y);
        await key(page, "Enter");
      }
      assert.deepEqual(await page.run(() => { const q = document.querySelector("#q"); return { seen: window.s.shown(q) && window.s.hit(q), focus: document.activeElement === q }; }), { seen: true, focus: true }, size([width, height]) + ", " + by);
      await page.send("Input.insertText", { text: "Can I bring my cat?" });
      await sleep(300);
      assert.deepEqual(await page.run(() => ({ words: document.querySelector("#q").value, go: window.s.shown(document.querySelector("#go")) && window.s.hit(document.querySelector("#go")) })), { words: "Can I bring my cat?", go: true }, size([width, height]) + ", " + by + ": it can be typed and sent");
    }
  }
});

test("as today: on a screen 600 px high or more the question box stands open, and there is no round ask button", LIMIT, async (t) => {
  for (const [width, height] of [[390, 844], [375, 667], [820, 1180], [1180, 820], [1280, 800], [1280, 700]]) {
    const page = await visit(t, { width, height });
    if (!page) return;
    assert.ok(await page.run(() => { const q = document.querySelector("#q"); return window.s.shown(q) && window.s.hit(q); }), size([width, height]) + ": the box");
    assert.deepEqual(await page.run(() => window.s.askButtons()), [], size([width, height]));
  }
});

test("at least 290 px of reading space at 844 x 390 and 640 x 400: a flat, a flat with a question open, and All flats", LIMIT, async (t) => {
  for (const [width, height] of [[844, 390], [640, 400]]) {
    const page = await visit(t, { width, height });
    if (!page) return;
    for (const [at, panel] of [["kreuzberg", null], ["kreuzberg", "night"], ["marzahn", null], ["list", null]]) {
      await page.open(at, panel);
      const rows = await page.run(() => window.s.reading());
      assert.ok(rows >= 290, size([width, height]) + ", " + at + " " + (panel ?? "") + ": " + rows + " px to read");
    }
  }
});

test("as today: on a low screen the row of questions scrolls with the content and every question can still be pressed", LIMIT, async (t) => {
  for (const [width, height] of [[844, 390], [640, 400], [320, 568]]) {
    const page = await visit(t, { width, height, at: "list" });
    if (!page) return;
    const found = await page.run(async () => {
      const chips = () => [...document.querySelectorAll('#pages [aria-label="Questions for all flats"] [data-id]')], p = window.s.page();
      p.scrollTop = 0;
      const from = chips()[0].getBoundingClientRect().top;
      p.scrollTop = 40;
      const scrolled = p.scrollTop, moved = Math.round(from - chips()[0].getBoundingClientRect().top), covered = [];
      for (const chip of chips()) {
        chip.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
        await new Promise((done) => setTimeout(done, 60));
        if (!window.s.hit(chip)) covered.push(chip.textContent);
      }
      return { count: chips().length, scrolled, moved, covered };
    });
    assert.ok(found.count > 1 && found.scrolled > 0, "premise: there are questions and the page scrolls");
    assert.deepEqual([found.moved, found.covered], [Math.round(found.scrolled), []], size([width, height]));
  }
});

/* ---- shape: left and right, or above and below ---- */

test("wider than high: the sheet stands at the left over the whole height, and the picture has the right", LIMIT, async (t) => {
  for (const [width, height] of WIDE) {
    const page = await visit(t, { width, height });
    if (!page) return;
    for (const at of ["kreuzberg", "list"]) {
      await page.open(at);
      const s = await page.sheet(), said = size([width, height]) + ", " + at + ": " + JSON.stringify([s.left, s.top, s.width, s.height].map(Math.round));
      assert.ok(s.left >= 0 && s.left <= 24 && s.width <= width * 0.65 && s.height >= height * 0.85 && s.bottom <= height + 1, said);
    }
  }
});

test("higher than wide: the picture is on top and the sheet below, over the whole width", LIMIT, async (t) => {
  for (const [width, height] of TALL) {
    const page = await visit(t, { width, height });
    if (!page) return;
    const s = await page.sheet(), said = size([width, height]) + ": " + JSON.stringify([s.left, s.top, s.width, s.height].map(Math.round));
    assert.ok(s.width >= width * 0.8 && s.bottom >= height - 24 && s.top >= height * 0.25, said);
  }
});

// BH-024
test("the flat map stands where the picture is: right of the sheet on a wide screen, above it on a tall one", LIMIT, async (t) => {
  for (const [width, height] of [...WIDE, [390, 844], [820, 1180], [1024, 1366]]) {
    const page = await visit(t, { width, height, flat2d: true });
    if (!page) return;
    await page.run(async () => { for (let i = 0; i < 100 && !document.querySelector("#sky svg .own"); i++) await new Promise((done) => setTimeout(done, 50)); });
    const s = await page.sheet(), map = await page.run(() => window.s.box(document.querySelector("#sky svg")));
    const said = size([width, height]) + ": map " + JSON.stringify([map.left, map.top, map.right, map.bottom].map(Math.round)) + ", sheet " + JSON.stringify([s.left, s.top, s.right].map(Math.round));
    assert.ok(map.width > 100 && map.height > 80 && map.right <= width + 1 && map.bottom <= height + 1, said);
    if (width > height) assert.ok(map.left >= s.right - 1, said);
    else assert.ok(map.bottom <= s.top + 1, said);
  }
});

test("turned on its side and back, the sheet follows the shape of the screen", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  const middle = await page.sheet();
  await tap(page);
  isFull(await page.sheet(), "premise");
  await page.resize(844, 390);
  const side = await page.sheet();
  assert.ok(side.left <= 24 && side.width <= 844 * 0.65 && side.top >= 0 && side.bottom <= 391 && side.height >= 390 * 0.85, "on its side: " + JSON.stringify(side));
  await page.resize(390, 844);
  const back = await page.sheet();
  assert.ok(Math.abs(back.top - middle.top) <= 3 || back.height >= 844 * 0.85, "upright again it is at a stop: " + back.top);
  assert.ok((await page.handle()).seen);
});

test("as today: no sideways scrolling at any of the seven sizes, at the start, on a flat and on All flats", LIMIT, async (t) => {
  for (const [width, height] of SEVEN) {
    const page = await visit(t, { width, height, at: null });
    if (!page) return;
    for (const at of [null, "kreuzberg", "list"]) {
      if (at) await page.open(at);
      const s = await page.sheet();
      assert.deepEqual([s.sideways <= 0, at ? s.inside <= 0 : true], [true, true], size([width, height]) + ", " + (at ?? "start") + ": " + s.sideways + ", " + s.inside);
    }
  }
});

/* ---- the checker's scenarios, repair round 1 ---- */

const press = (page, action) => page.press('#pages [data-action="' + action + '"]', { wait: 900 });
/** A sentence of the page that says what happened, on the screen inside the sheet's page. */
const TOLD = () => [...document.querySelectorAll("#pages .page :is(.asking, [role=status], .who)")].some((e) => {
  const r = e.getBoundingClientRect(), p = window.s.page().getBoundingClientRect();
  return r.height > 0 && r.top >= p.top - 1 && r.bottom <= Math.min(p.bottom, window.s.box(document.querySelector("#dock")).top) + 1;
});

// BH-022
test("on All flats, what happened to the registration guide's card is in view after Send it and after Do not send", LIMIT, async (t) => {
  for (const act of ["register-decline", "register-send"]) {
    const page = await visit(t, { at: "list" });
    if (!page) return;
    await page.press("#pages .guide summary");
    await press(page, "register");
    await press(page, act);
    assert.ok(await page.run(TOLD), act);
  }
});

test("a card that is gone leaves the sheet at the middle at once, so that the next press does not meet a moving button", LIMIT, async (t) => {
  const page = await visit(t, { at: "list", less: false });
  if (!page) return;
  const middle = await page.sheet();
  await page.press('#pages [data-action="all"][data-id]', { wait: 1000 });
  isFull(await page.sheet(), "premise");
  await page.run(SHOW, "list", null);
  await sleep(60);
  isAt(await page.sheet(), middle, "right after");
});

test("while the tour plays on a phone, the sheet keeps the tour's height", LIMIT, async (t) => {
  for (const [width, height] of [[320, 568], [375, 667]]) {
    const page = await visit(t, { width, height, at: null });
    if (!page) return;
    await page.press('#land [data-action="tour"]', { wait: 500 });
    await page.until(() => Boolean(window.view.find('#pages [data-action="send"]')), 40_000);
    await sleep(1500);
    const s = await page.sheet();
    assert.ok(s.height >= height * 0.6, size([width, height]) + ": the sheet is " + Math.round(s.height) + " of " + height);
  }
});

test("a sheet drawn down under a consent card is full again for the next card", LIMIT, async (t) => {
  for (const [width, height] of [[390, 844], [320, 568]]) {
    const page = await visit(t, { width, height, at: "list" });
    if (!page) return;
    await page.press('#pages [data-action="all"][data-id]', { wait: 1000 });
    isFull(await page.sheet(), "premise");
    await tap(page);
    await press(page, "all-decline");
    await page.press('#pages [data-action="all"][data-id]', { wait: 1000 });
    isFull(await page.sheet(), size([width, height]) + ", the second card");
  }
});

test("in the narrow left panel of a low wide screen no name of a flat is cut, and the button reads + Add", LIMIT, async (t) => {
  for (const [width, height] of [[640, 400], [568, 320]]) {
    const page = await visit(t, { width, height });
    if (!page) return;
    assert.deepEqual(await page.run(() => ({
      cut: [...document.querySelectorAll('#strip [data-action="open"] span')].filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent),
      long: window.s.shown(document.querySelector("#strip .add-tab span")),
    })), { cut: [], long: false }, size([width, height]));
  }
});

/* ---- the checker's scenarios, repair round 2 ---- */

// BH-022
test("the handle's aria-expanded says where the sheet stands, also when something else moved it", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  const said = () => page.run(() => window.s.grab().getAttribute("aria-expanded"));
  const agrees = async (where) => {
    const s = await page.sheet(), full = s.height >= s.H * 0.85;
    assert.equal(await said(), String(full), where + ": the sheet is " + Math.round(s.height) + " of " + s.H);
  };
  await tap(page);
  await agrees("tapped");
  await page.open(null); // the start screen
  await page.open("kreuzberg");
  await agrees("a flat, after the start screen");
  await page.open("list");
  await page.press('#pages [data-action="all"][data-id]', { wait: 1000 });
  isFull(await page.sheet(), "premise");
  await agrees("a consent card");
  await page.press('#pages [data-action="all-decline"]', { wait: 900 });
  await agrees("the card declined");
  await page.press('[data-action="add-flat"]', { wait: 900 });
  await page.run(() => window.view.find("#add-text").focus());
  await settle();
  await agrees("a field is typed in");
});

test("the stops of the sheet are one list, and a sheet let go finds its stop among any number of them", async () => {
  const { STOPS, nearestStop } = await import("../js/ui/sheet.js");
  assert.deepEqual(STOPS.map((stop) => stop.name), ["low", "middle", "full"]);
  const two = [400, 800], three = [72, 400, 800]; // low, middle, full
  assert.equal(nearestStop(590, 0, two), 0);
  assert.equal(nearestStop(610, 0, two), 1);
  assert.equal(nearestStop(420, 1, two), 1);
  assert.equal(nearestStop(780, -1, two), 0);
  assert.equal(nearestStop(400, -1, two), 0, "never closed: below the lowest it rests on the lowest");
  assert.equal(nearestStop(800, 1, two), 1);
  assert.equal(nearestStop(200, 0, three), 0);
  assert.equal(nearestStop(300, 0, three), 1);
  assert.equal(nearestStop(700, -1, three), 1, "a flick down from high goes to the next stop below");
  assert.equal(nearestStop(390, -1, three), 0);
  assert.equal(nearestStop(410, 1, three), 2);
});

test("whether a label of the row of flats is short follows the width of the sheet, not of the screen", LIMIT, async (t) => {
  // In a tall window the sheet is as wide as the screen; a sheet at the left of a low wide one is narrow.
  for (const [width, height, short] of [[390, 844, true], [820, 1180, false], [640, 400, true], [568, 320, true], [1280, 800, false]]) {
    const page = await visit(t, { width, height });
    if (!page) return;
    const found = await page.run(async () => {
      const long = () => window.s.shown(document.querySelector("#strip .add-tab span")), before = long();
      document.querySelector("#sheet").style.width = "320px";
      await new Promise((done) => setTimeout(done, 100));
      return { before, narrowed: long() };
    });
    assert.deepEqual(found, { before: !short, narrowed: false }, size([width, height]));
  }
});

test("while the tour plays on a short phone, its bar does not cover the card it shows", LIMIT, async (t) => {
  for (const [width, height] of [[320, 568], [375, 667]]) {
    const page = await visit(t, { width, height, at: null });
    if (!page) return;
    await page.press('#land [data-action="tour"]', { wait: 500 });
    await page.until(() => Boolean(window.view.find('#pages [data-action="send"]')), 40_000);
    await sleep(1500);
    assert.deepEqual(await page.run(() => {
      const send = window.view.find('#pages [data-action="send"]'), bar = document.querySelector("#tour").getBoundingClientRect();
      return { covered: !window.s.hit(send), under: send.getBoundingClientRect().bottom > bar.top + 1 };
    }), { covered: false, under: false }, size([width, height]));
  }
});

/* ---- the checker's scenario, repair round 3 ---- */

test("at the tour's last step the bar stays low and its words keep their width, also in a narrow panel", LIMIT, async (t) => {
  for (const [width, height] of [[640, 400], [568, 320], [320, 568]]) {
    const page = await visit(t, { width, height, at: null });
    if (!page) return;
    await page.press('#land [data-action="tour"]', { wait: 500 });
    await page.until(() => window.s.shown(document.querySelector("#tour-start")), 90_000);
    await sleep(800);
    const found = await page.run(() => {
      const box = (id) => window.s.box(document.querySelector(id)), says = box("#tour-says"), start = box("#tour-start"), words = document.querySelector("#tour-says");
      return {
        bar: Math.round(box("#tour").height), words: Math.round(says.width), spill: words.scrollWidth - words.clientWidth,
        under: says.right > start.left + 1 && says.bottom > start.top + 1, pressable: window.s.hit(document.querySelector("#tour-start")),
      };
    });
    const said = size([width, height]) + ": " + JSON.stringify(found);
    assert.ok(found.bar <= 140 && found.words >= 200, said);
    assert.ok(found.spill <= 0 && !found.under && found.pressable, said);
    // and the sheet scrolls its last words out from under the bar
    assert.ok(await page.run(() => {
      const p = window.s.page();
      p.scrollTop = p.scrollHeight;
      return Math.max(...[...p.children].map((e) => e.getBoundingClientRect().bottom)) <= document.querySelector("#tour").getBoundingClientRect().top + 1;
    }), said + ": the end of the page is above the bar");
  }
});

test("while the tour plays on a low wide screen, its bar does not cover the Send it that it shows", LIMIT, async (t) => {
  for (const [width, height] of [[640, 400], [568, 320]]) {
    const page = await visit(t, { width, height, at: null });
    if (!page) return;
    await page.press('#land [data-action="tour"]', { wait: 500 });
    await page.until(() => Boolean(window.view.find('#pages [data-action="send"]')), 40_000);
    await sleep(1500);
    assert.deepEqual(await page.run(() => {
      const send = window.view.find('#pages [data-action="send"]'), bar = document.querySelector("#tour").getBoundingClientRect();
      return { covered: !window.s.hit(send), under: send.getBoundingClientRect().bottom > bar.top + 1 };
    }), { covered: false, under: false }, size([width, height]));
  }
});

/* ---- the checker's scenario, repair round 4 ---- */

test("after the tour is closed, the page's foot is what it was before the tour", LIMIT, async (t) => {
  const foot = () => getComputedStyle(window.s.page()).paddingBottom;
  for (const [[width, height], by] of [[[390, 844], "Escape"], [[1280, 800], "outside"], [[640, 400], "start"], [[375, 812], "Escape"]]) {
    const page = await visit(t, { width, height });
    if (!page) return;
    const before = await page.run(foot);
    await page.open(null);
    await page.press('#land [data-action="tour"]', { wait: 500 });
    await page.until(() => window.s.shown(document.querySelector("#tour-start")), 90_000);
    if (by === "start") await page.press("#tour-start", { wait: 900 });
    else if (by === "Escape") await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    else {
      await mouse(page, "mousePressed", width - 5, height / 2);
      await mouse(page, "mouseReleased", width - 5, height / 2, 0);
    }
    await settle();
    assert.ok(await page.run(() => document.querySelector("#tour").hidden), size([width, height]) + ": " + by + " closes the tour");
    await page.open("kreuzberg");
    assert.equal(await page.run(foot), before, size([width, height]) + ", closed by " + by);
  }
});

/* ---- review round 1 of pull request 58 ---- */

const NOTICE = "Nothing was sent. There is no question in the box, so write one first, or take one of the questions above the box.";

test("the black notice takes its width from the picture beside the sheet: whole, and on the screen", LIMIT, async (t) => {
  for (const [width, height] of [[844, 390], [640, 400]]) {
    const page = await visit(t, { width, height, at: "list" });
    if (!page) return;
    const found = await page.run(async (words) => {
      const isle = document.querySelector("#isle");
      isle.textContent = words;
      isle.classList.add("on");
      await new Promise((done) => setTimeout(done, 800));
      const r = isle.getBoundingClientRect(), sheet = document.querySelector("#sheet").getBoundingClientRect();
      return { left: r.left - sheet.right, right: innerWidth - r.right, cut: isle.scrollWidth - isle.clientWidth };
    }, NOTICE);
    assert.ok(found.left >= 0 && found.right >= 0 && found.cut <= 0, size([width, height]) + ": " + JSON.stringify(found));
  }
});

/** A real press in the middle of what this selector names. */
async function press_(page, selector) {
  const at = await page.run((selector) => window.s.box(document.querySelector(selector)), selector);
  await mouse(page, "mousePressed", at.left + at.width / 2, at.top + at.height / 2);
  await mouse(page, "mouseReleased", at.left + at.width / 2, at.top + at.height / 2, 0);
  await sleep(600);
}
const BOX = () => { const q = document.querySelector("#q"); return window.s.shown(q) && window.s.hit(q); };
/** As Safari and iOS leave it: the field has lost the focus, and no pressed button gets it. */
const AS_SAFARI = () => {
  window.reached = [];
  document.querySelector("#dock").addEventListener("mousedown", (event) => event.preventDefault());
  document.querySelector("#dock").addEventListener("click", (event) => { const b = event.target.closest("button"); if (b) window.reached.push(b.id || b.dataset.id); }, true);
  document.activeElement.blur();
};

test("on a low screen the open box stays for a press whose button gets no focus, and a press outside or a send puts it away", LIMIT, async (t) => {
  for (const [width, height] of [[844, 390], [320, 568]]) {
    for (const button of ['#dock [data-id="wants"]', "#go"]) {
      const page = await visit(t, { width, height });
      if (!page) return;
      const said = size([width, height]) + ", " + button + ": ";
      await press_(page, "#askround");
      await page.run(AS_SAFARI);
      await sleep(400);
      assert.ok(await page.run(BOX), said + "the box is still there without the focus");
      await press_(page, button);
      assert.deepEqual(await page.run(() => window.reached), [button === "#go" ? "go" : "wants"], said + "the press reaches its button");
    }
    const page = await visit(t, { width, height });
    const said = size([width, height]) + ": ";
    await press_(page, "#askround");
    await press_(page, "#strip");
    assert.equal(await page.run(BOX), false, said + "a press outside the box puts it away");
    await press_(page, "#askround");
    await press_(page, "#go");
    assert.equal(await page.run(() => document.querySelector("#dock").classList.contains("boxopen")), false, said + "after a send it is not held open");
  }
});

test("a press in the question box draws no loading ring and does not grow the dock, and a send leaves none", LIMIT, async (t) => {
  for (const [width, height] of [[390, 844], [1280, 800]]) {
    const page = await visit(t, { width, height });
    if (!page) return;
    const dock = () => page.run(() => {
      const d = document.querySelector("#dock");
      return { ring: getComputedStyle(d, "::before").content, height: Math.round(d.getBoundingClientRect().height) };
    });
    assert.deepEqual(await dock(), { ring: "none", height: 72 }, size([width, height]) + ": before the press");
    await press_(page, "#q");
    assert.deepEqual(await dock(), { ring: "none", height: 72 }, size([width, height]) + ": after a press in the box");
    await press_(page, "#go");
    await sleep(800);
    assert.ok(!(await page.run(() => document.querySelector("#dock").matches(".asking"))), size([width, height]) + ": after a send the dock itself does not wait");
  }
});

test("Escape in the question box gives the focus back to the round button, and words keep the box on a low screen", LIMIT, async (t) => {
  const page = await visit(t, { width: 844, height: 390 });
  if (!page) return;
  await press_(page, "#askround");
  await key(page, "Escape");
  assert.deepEqual([await page.run(BOX), await page.run(() => document.activeElement.id)], [false, "askround"]);
  await press_(page, "#askround");
  await page.send("Input.insertText", { text: "Is it quiet at night?" });
  await press_(page, "#strip");
  assert.ok(await page.run(BOX), "words in the box, pressed outside");
  for (const slot of [".meant", ".free"]) {
    await page.run((slot) => {
      document.querySelector("#q").value = "";
      for (const one of document.querySelectorAll("#dock .meant, #dock .free")) one.textContent = "";
      document.querySelector("#dock " + slot).textContent = "Something to say";
    }, slot);
    await press_(page, "#strip");
    assert.ok(await page.run(BOX), slot + " holds text");
  }
});

test("at the tour's last step nothing of the page shows between the bar and the foot of a low sheet", LIMIT, async (t) => {
  for (const [width, height] of [[844, 390], [640, 400], [320, 568]]) {
    const page = await visit(t, { width, height, at: null });
    if (!page) return;
    await page.press('#land [data-action="tour"]', { wait: 500 });
    await page.until(() => window.s.shown(document.querySelector("#tour-start")), 90_000);
    await sleep(800);
    assert.equal(await page.run(() => {
      const bar = document.querySelector("#tour").getBoundingClientRect(), p = window.s.page();
      let rows = 0;
      for (let y = Math.ceil(bar.bottom) + 0.5; y < innerHeight; y++) if (p.contains(document.elementFromPoint(bar.left + bar.width / 2, y))) rows++;
      return rows;
    }), 0, size([width, height]) + ": rows of the page under the bar");
  }
});

test("a sheet drawn down while the add form is typed in stays down at a redraw", LIMIT, async (t) => {
  const page = await visit(t, { at: "list" });
  if (!page) return;
  const middle = await page.sheet();
  await page.press('[data-action="add-flat"]', { wait: 900 });
  await page.run(() => window.view.find("#add-text").focus());
  await settle();
  isFull(await page.sheet(), "premise");
  await tap(page);
  isAt(await page.sheet(), middle, "drawn down");
  await page.run(() => import("/agents/page_link.js").then(({ page: p }) => p.update({ ...p.get() })));
  await settle();
  isAt(await page.sheet(), middle, "after a redraw");
});

test("check_scene takes the picture to be beside a sheet at the left, also on a screen under 860 px wide", LIMIT, async (t) => {
  for (const [width, height] of [[844, 390], [640, 400]]) {
    const page = await visit(t, { width, height, flat2d: true });
    if (!page) return;
    await sleep(1500);
    const seen = (await page.run((look) => (0, eval)(look), LOOK)).shapes;
    const beside = await page.run(() => {
      const left = document.querySelector("#sheet").getBoundingClientRect().right;
      return [...document.querySelectorAll("#sky svg :is(polygon,rect,circle,path)")].filter((shape) => {
        const r = shape.getBoundingClientRect();
        return Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, left)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) > 20;
      }).length;
    });
    assert.ok(beside > 0, size([width, height]) + ": premise: the flat map is drawn beside the sheet");
    assert.equal(seen, beside, size([width, height]) + ": shapes that check_scene counts");
  }
});

test("a flick whose events come late under load is still a flick, and a finger that rests before it is let go is not", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  const middle = await page.sheet();
  await flick(page, -120, { gap: 120, rest: 180 }); // 0.5 px a millisecond, every event late
  isFull(await page.sheet(), "late events");
  await flick(page, 120, { gap: 120, rest: 180 });
  isAt(await page.sheet(), middle, "late events, down");
  await flick(page, -120, { gap: 120, rest: 600 });
  isAt(await page.sheet(), middle, "rested, then let go: the nearer stop");
});

// BH-086
test("a flick after the finger has gone past a stop rests at that stop, not at the next one", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  const middle = await page.sheet();
  await flick(page, 600); // down to the low stop
  const low = await page.sheet();
  assert.ok(low.height < 200, "premise: the low stop");
  const start = await page.run(() => { const c = document.querySelector("#capsule"), r = c.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; return { x, y, seen: c.contains(document.elementFromPoint(x, y)) }; });
  await flick(page, -(low.top - middle.top + 40), { start }); // the handle is not shown at the capsule
  isAt(await page.sheet(), middle, "flicked on past the middle");
});
