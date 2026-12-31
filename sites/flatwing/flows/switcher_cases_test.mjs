// B1 of the builder's order of 27 December 2026 (D-031): the flat switcher is a real scroll view. What a visitor sees and
// does, measured in headless Chrome at 375 and 1440 px on the real page (the harness of scripts/check_view.mjs; no port,
// nothing leaves the machine). Chrome must be able to start, so run this file outside a sandbox: without it the tests of
// the running page are skipped and say why.
import { after, before } from "node:test";
import test from "./browser_part_test.mjs";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import { chromePath, openPage, startChrome } from "../scripts/check_view.mjs";
import { createState, open } from "../js/ui/store.js";
import { tabs } from "../js/ui/views/flat.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const LIMIT = { timeout: 60_000 };
const WIDTHS = [375, 1440];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

const SHORT = ["A", "B", "C", "D", "E", "F", "G", "H"];
const LONG = SHORT.map((letter) => letter + " Schönhauser Allee Hinterhaus, fourth floor, two rooms with balcony");
const PLAIN = ["Marzahn", "Kreuzberg", "Karlshorst"];

/* ---- the markup ---- */

const flatButtons = (html) => [...html.matchAll(/<button data-action="open" data-id="([^"]+)" aria-current="([^"]+)"><i>([^<]*)<\/i><span>([^<]*)<\/span><\/button>/g)];

// BH-022
test("the strip has no arrow buttons: All, the flats and the plus are all there is", () => {
  for (const at of ["marzahn", "list"]) {
    const html = tabs(open(createState(), at));
    assert.doesNotMatch(html, /tabs-back|tabs-next|Show the flat (before|after)/, at);
    assert.equal(html.match(/<button/g).length, 5, at + ": All, three flats, the plus");
  }
});

// BH-022
test("as today: every flat has its tab with number and name, a red flat has no number, All comes first and the plus last", () => {
  const state = open(createState(), "kreuzberg");
  const html = tabs(state), found = flatButtons(html);
  assert.deepEqual(found.map(([, id]) => id).sort(), ["karlshorst", "kreuzberg", "marzahn"]);
  assert.deepEqual(found.filter(([, , current]) => current === "true").map(([, id]) => id), ["kreuzberg"]);
  assert.deepEqual(found.map(([, , , no]) => no), ["1", "2", "-"]);
  assert.match(html, /^<nav class="tabs" aria-label="Your flats">(<[^>]+>)*?<button class="all" data-action="list" aria-label="All flats"/);
  // D-041: the button at the end has words now; what it shows is measured in switcher_row_cases_test.mjs.
  assert.match(html, /<button class="add-tab" data-action="add-flat"[^>]*>(?:(?!<button)[^])*<\/button>(<\/\w+>)*<\/nav>$/);
  const named = tabs({ ...state, flats: state.flats.map((flat) => ({ ...flat, name: '<b>"' + flat.id })) });
  assert.doesNotMatch(named, /<b>/, "a name is text");
});

/* ---- the running page ---- */

let chrome, cannot = "Chrome is not on this machine";
before(async () => {
  if (!chromePath()) return;
  chrome = await startChrome().catch((error) => { cannot = "Chrome cannot start here: " + error.message; });
}, LIMIT);
after(async () => { await chrome?.stop(); });

/** Flats with these names, the first one open. Three are the samples renamed; other numbers are copies of them. */
const SEED = async (names, at) => {
  const [{ page }, store] = await Promise.all([import("/agents/page_link.js"), import("/js/ui/store.js")]);
  const samples = store.createState().flats;
  const flats = names.length === 3 ? samples.map((flat, i) => ({ ...flat, name: names[i] }))
    : names.map((name, i) => ({ ...samples[i % 2], id: "t" + i, ref: "T-" + i, name, sample: false }));
  const before = page.get();
  page.update({ ...before, at: null, flats, keep: { ...before.keep, later: true } });
  page.update({ ...page.get(), at: at === "list" ? "list" : flats[at ?? 0].id, panel: null });
};

/* What a test measures, sent to the page as text. The scroller is whatever in the strip scrolls sideways. */
const TOOLS = () => {
  const $ = (selector) => document.querySelector(selector);
  const flats = () => [...document.querySelectorAll('#strip [data-action="open"]')];
  const scroller = () => {
    for (let e = flats()[0]?.parentElement; e && e.id !== "strip"; e = e.parentElement) if (/auto|scroll/.test(getComputedStyle(e).overflowX)) return e;
    return null;
  };
  const box = (e) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width }; };
  const opacity = (e) => { let all = 1; for (; e; e = e.parentElement) all *= Number(getComputedStyle(e).opacity); return all; };
  const frame = () => new Promise((done) => requestAnimationFrame(done));
  const measure = () => {
    const run = scroller(), all = $("#strip .all"), plus = $("#strip .add-tab");
    return {
      // D-041: the row runs under All and the plus. "run" is the part of it that can be seen, "scroller" all of it.
      strip: box($("#strip")), all: box(all), plus: box(plus), scroller: run && box(run),
      run: run && ((r, left = Math.max(r.left, box(all).right), right = Math.min(r.right, box(plus).left)) => ({ ...r, left, right, width: right - left }))(box(run)),
      left: run?.scrollLeft, room: run ? run.scrollWidth - run.clientWidth : 0,
      wide: document.documentElement.scrollWidth - innerWidth,
      tabs: flats().map((tab) => {
        const name = tab.querySelector("span"), style = getComputedStyle(tab);
        return { ...box(tab), id: tab.dataset.id, current: tab.getAttribute("aria-current") === "true", name: name.textContent,
          seen: style.visibility === "visible" && style.display !== "none" && opacity(tab) > 0.5, cut: name.scrollWidth > name.clientWidth + 0.5,
          ellipsis: getComputedStyle(name).textOverflow === "ellipsis", number: box(tab.querySelector("i")).width };
      }),
    };
  };
  /** The headline of the sheet's page, as it stands now. */
  const headline = () => {
    const title = $("#pages .page h2");
    return title ? { x: title.getBoundingClientRect().left, y: title.getBoundingClientRect().top, opacity: opacity(title), words: title.textContent.trim(), pages: document.querySelectorAll("#pages .page").length }
      : { x: NaN, y: NaN, opacity: 0, words: "", pages: document.querySelectorAll("#pages .page").length };
  };
  /** Presses the tabs one after another, "gap" ms apart, and takes down the headline at once and in every frame after the last press. */
  const watch = async (targets, ms = 800, gap = 50) => {
    for (const [i, target] of targets.entries()) {
      if (i) await new Promise((done) => setTimeout(done, gap));
      $(target === "list" ? "#strip .all" : '#strip [data-id="' + target + '"]').click();
    }
    const start = performance.now(), seen = [{ t: 0, ...headline() }];
    while (performance.now() - start < ms) { await frame(); seen.push({ t: performance.now() - start, ...headline() }); }
    return seen;
  };
  window.s = { $, flats, scroller, box, frame, measure, headline, watch };
};

/** A fresh page at this width with these flats, or null and the test is skipped. */
async function visit(t, { width = 375, less = false, names = PLAIN, at = 0 } = {}) {
  if (!chrome) return void t.skip(cannot);
  const page = await openPage(chrome, ROOT, { size: width < 860 ? "390" : "1280", less });
  t.after(() => page.close());
  await page.send("Emulation.setDeviceMetricsOverride", { width, height: width < 860 ? 812 : 900, deviceScaleFactor: 1, mobile: width < 860 });
  await page.load();
  await page.run(TOOLS);
  page.seed = async (names, at = 0) => {
    await page.run(SEED, names, at);
    await sleep(900); // the sheet comes up and settles
  };
  page.measure = () => page.run(() => window.s.measure());
  await page.seed(names, at);
  return page;
}

/** How light each point is, 0 black to 255 white, read from a picture of the screen. */
async function light(page, points) {
  const { data } = await page.send("Page.captureScreenshot", { format: "png" });
  return page.run(async (png, points) => {
    const picture = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))], { type: "image/png" }));
    const canvas = new OffscreenCanvas(picture.width, picture.height), pen = canvas.getContext("2d");
    pen.drawImage(picture, 0, 0);
    return points.map(([x, y]) => { const [r, g, b] = pen.getImageData(Math.round(x), Math.round(y), 1, 1).data; return 0.21 * r + 0.72 * g + 0.07 * b; });
  }, data, points);
}

const whole = (tab, run) => tab.left >= run.left - 1 && tab.right <= run.right + 1;
const shownPart = (tab, run) => Math.max(0, Math.min(tab.right, run.right) - Math.max(tab.left, run.left));

const KEYS = { Tab: 9, Enter: 13, End: 35, Home: 36, ArrowLeft: 37, ArrowRight: 39 };
async function key(page, name) {
  const code = { key: name, code: name, windowsVirtualKeyCode: KEYS[name] };
  await page.send("Input.dispatchKeyEvent", { type: name === "Enter" ? "keyDown" : "rawKeyDown", ...code, ...(name === "Enter" && { text: "\r" }) });
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", ...code });
  await sleep(450);
}
const focused = (page) => page.run(() => {
  const e = document.activeElement;
  return e.closest("#strip") ? (e.dataset.action === "open" ? e.dataset.id : e.dataset.action) : "outside";
});
async function wheel(page, deltaX, deltaY, at) {
  const [x, y] = at ?? await page.run(() => { const r = (window.s.scroller() ?? window.s.$("#strip")).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  await page.send("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX, deltaY });
  await sleep(600);
}
/** Puts the row at a place. Snapping is set aside for it, so that the place is the one asked for. */
const scrollTo = async (page, left) => {
  await page.run((left) => { const run = window.s.scroller(); run.style.scrollSnapType = "none"; run.scrollTo({ left, behavior: "instant" }); }, left);
  await sleep(250);
};

/* ---- as many flats as fit ---- */

for (const width of WIDTHS) {
  // BH-022
  test(width + " px: 1, 3 and 8 flats with very short and very long names: no tab is hidden, All and the plus stay whole, the open one is in view", LIMIT, async (t) => {
    const page = await visit(t, { width });
    if (!page) return;
    for (const [count, kind, names] of [3, 8, 1].flatMap((n) => [[n, "short", SHORT.slice(0, n)], [n, "long", LONG.slice(0, n)]])) {
      for (const at of count === 1 ? [0] : [0, count - 1]) {
        await page.seed(names, at);
        const m = await page.measure(), here = count + " flats, " + kind + " names, tab " + at + " open";
        assert.ok(m.run, here + ": the flats stand in a row that scrolls sideways");
        assert.equal(m.tabs.length, count, here);
        assert.deepEqual(m.tabs.filter((tab) => !tab.seen).map((tab) => tab.name), [], here + ": hidden tabs");
        assert.ok(m.all.left >= m.strip.left && m.plus.right <= m.strip.right + 0.5, here + ": All and the plus stand at the ends");
        assert.ok(m.scroller.left <= m.all.right + 0.5 && m.scroller.right >= m.plus.left - 0.5, here + ": the flats scroll under both of them");
        assert.ok(m.wide <= 0, here + ": the page does not scroll sideways");
        const chosen = m.tabs.find((tab) => tab.current);
        assert.ok(whole(chosen, m.run), here + ": the open flat's tab is whole in view, " + JSON.stringify([chosen.left, chosen.right, m.run.left, m.run.right]));
        for (const tab of m.tabs) {
          assert.ok(tab.number >= 24, here + ": the number keeps its size");
          assert.ok(tab.width <= m.run.width + 1, here + ": a name never makes a tab wider than the row");
          if (tab.cut) assert.ok(tab.ellipsis, here + ": a cut name ends in an ellipsis");
          if (kind === "short") assert.ok(!tab.cut, here + ": a short name is not cut");
        }
        // More flats than the row can hold: the next one peeks in, partly.
        if (at === 0 && count > 1 && m.room > 0) assert.ok(m.tabs.some((tab) => !whole(tab, m.run) && shownPart(tab, m.run) >= 12), here + ": a tab that does not fit is partly visible");
      }
    }
  });
}

// BH-022
test("375 px: as many flats as fit are shown: three of eight short names whole, and both of two short ones", LIMIT, async (t) => {
  const page = await visit(t, { names: SHORT });
  if (!page) return;
  let m = await page.measure();
  assert.ok(m.tabs.filter((tab) => tab.seen && m.run && whole(tab, m.run)).length >= 3, "three whole tabs of eight");
  await page.seed(["Mitte", "Buch"]);
  m = await page.measure();
  assert.deepEqual(m.tabs.map((tab) => tab.seen && !tab.cut && whole(tab, m.run)), [true, true]);
});

// BH-022
test("375 px: All is made smaller, so that a second name of the three samples can be seen, and it still says All", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  const m = await page.measure();
  assert.ok(m.all.width <= 60, "All is " + m.all.width + " px wide");
  assert.ok(m.tabs.filter((tab) => tab.seen && shownPart(tab, m.run) >= 40).length >= 2, "a second tab shows its number and part of its name");
  assert.deepEqual(await page.run(() => { const all = window.s.$("#strip .all"); return [all.getAttribute("aria-label"), getComputedStyle(all, "::after").content]; }), ["All flats", '"All"']);
  assert.ok(m.all.bottom - m.all.top >= 44 && m.plus.width >= 44, "both are still easy to press");
});

// BH-022
test("375 px: a tab that does not fit fades out softly at the edge, on each side that has more, and only there", LIMIT, async (t) => {
  const page = await visit(t, { names: LONG.slice(0, 3) });
  if (!page) return;
  const press = async (i) => { await page.run((i) => window.s.flats()[i].click(), i); await sleep(900); };
  await press(1); // the middle one of the row, whichever flat that is
  let m = await page.measure();
  assert.ok(m.run, "the flats stand in a row that scrolls sideways");
  const y = (tab) => tab.top + 5; // inside the filled tab, above its words
  // The filled tab is moved half out on the right, then half out on the left.
  for (const side of ["right", "left"]) {
    let chosen = m.tabs[1];
    await scrollTo(page, side === "right" ? m.left + chosen.left - (m.run.right - 90) : m.left + chosen.right - (m.run.left + 90));
    m = await page.measure();
    chosen = m.tabs[1];
    const [edge, inner] = side === "right" ? [m.run.right - 2, m.run.right - 45] : [m.run.left + 2, m.run.left + 45];
    assert.ok(chosen.seen, side + ": the tab that does not fit is shown, not hidden");
    assert.ok(side === "right" ? chosen.right > m.run.right + 20 : chosen.left < m.run.left - 20, side + ": premise, the tab is cut here");
    const [atEdge, inside] = await light(page, [[edge, y(chosen)], [inner, y(chosen)]]);
    assert.ok(inside < 90, side + ": premise, the open tab is filled dark, " + inside);
    assert.ok(atEdge - inside > 90, side + ": the tab fades out towards the edge, " + Math.round(inside) + " inside and " + Math.round(atEdge) + " at the edge");
  }
  // At the end of the row nothing more is on the right: the last tab is not faded there.
  await press(2);
  await scrollTo(page, 10_000);
  m = await page.measure();
  const last = m.tabs[2];
  const [end] = await light(page, [[last.right - 14, y(last)]]);
  assert.ok(end < 90, "the last tab is filled to its end, " + Math.round(end));
});

/* ---- scrolling it ---- */

// BH-022
test("375 px: a finger and a trackpad scroll the flats, and All and the plus stay where they are", LIMIT, async (t) => {
  const page = await visit(t, { names: SHORT });
  if (!page) return;
  const start = await page.measure();
  assert.ok(start.run && start.room > 100, "premise: more flats than fit");
  await wheel(page, 150, 0);
  const tracked = await page.measure();
  assert.ok(tracked.left > 50, "a trackpad scrolls it, " + tracked.left);
  for (const part of ["all", "plus"]) assert.deepEqual(tracked[part], start[part], part + " stays put");
  await scrollTo(page, 0);
  await page.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  const [x, y] = await page.run(() => { const r = window.s.scroller().getBoundingClientRect(); return [r.right - 30, r.top + r.height / 2]; });
  await page.send("Input.synthesizeScrollGesture", { x, y, xDistance: -160, yDistance: 0, gestureSourceType: "touch" });
  await sleep(700);
  assert.ok((await page.measure()).left > 50, "a finger scrolls it");
  // Momentum is the browser's own: the row scrolls natively and leaves a sideways finger to it.
  assert.match(await page.run(() => getComputedStyle(window.s.scroller()).touchAction), /auto|pan-x|manipulation/);
});

for (const width of WIDTHS) {
  // BH-022
  test(width + " px: a mouse wheel over the flats scrolls them both ways", LIMIT, async (t) => {
    const page = await visit(t, { width, names: SHORT });
    if (!page) return;
    await wheel(page, 0, 160);
    const on = (await page.measure()).left;
    assert.ok(on > 50, "the wheel scrolls the row on, " + on);
    await wheel(page, 0, -600);
    assert.ok((await page.measure()).left < 2, "and back to its start");
  });
}

// BH-022
test("as today: a wheel elsewhere does not move the flats, and one flat has nothing to scroll", LIMIT, async (t) => {
  const page = await visit(t, { names: SHORT });
  if (!page) return;
  const before = (await page.measure()).left;
  await wheel(page, 0, 300, [188, 640]);
  assert.equal((await page.measure()).left, before);
  await page.seed(["A"]);
  await wheel(page, 0, 160);
  assert.equal((await page.measure()).left, 0);
});

/* ---- the keyboard ---- */

// BH-022
test("keyboard: the flats are one tab stop between All and the plus, on a flat and on All flats", LIMIT, async (t) => {
  const page = await visit(t, { names: SHORT, at: 2 });
  if (!page) return;
  for (const [screen, stop] of [["a flat", "t2"], ["All flats", null]]) {
    if (!stop) await page.seed(SHORT, "list");
    await page.run(() => window.s.$("#strip .all").focus());
    await key(page, "Tab");
    const first = await focused(page);
    if (stop) assert.equal(first, stop, "the stop is the open flat");
    else assert.match(first, /^t\d$/);
    await key(page, "Tab");
    assert.equal(await focused(page), "add-flat", screen + ": the next stop is the plus");
  }
});

// BH-022
test("keyboard: arrow keys move from flat to flat, Home and End go to the ends, the focused tab is scrolled into view, Enter opens it", LIMIT, async (t) => {
  const page = await visit(t, { names: LONG, at: 0 });
  if (!page) return;
  const ids = (await page.measure()).tabs.map((tab) => tab.id);
  await page.run(() => window.s.$('#strip [aria-current="true"]').focus());
  const inView = async (id, said) => {
    assert.equal(await focused(page), id, said);
    const m = await page.measure(), tab = m.tabs.find((one) => one.id === id);
    assert.ok(tab.seen && whole(tab, m.run), said + ": it is scrolled into view");
  };
  await key(page, "ArrowRight");
  await inView(ids[1], "ArrowRight");
  await key(page, "ArrowRight");
  await inView(ids[2], "ArrowRight again");
  await key(page, "ArrowLeft");
  await inView(ids[1], "ArrowLeft");
  await key(page, "End");
  await inView(ids.at(-1), "End");
  await key(page, "Home");
  await inView(ids[0], "Home");
  await key(page, "End");
  await key(page, "Enter");
  const m = await page.measure();
  assert.equal(m.tabs.find((tab) => tab.current).id, ids.at(-1), "Enter opens the focused flat");
  await inView(ids.at(-1), "and the keyboard stays on it");
});

// BH-022
test("as today: arrow keys and End in the question box move in its text, not in the flats", LIMIT, async (t) => {
  const page = await visit(t, { names: SHORT });
  if (!page) return;
  await page.run(() => { const box = window.s.$("#q"); box.value = "quiet"; box.focus(); box.setSelectionRange(0, 0); });
  await key(page, "ArrowRight");
  await key(page, "End");
  assert.deepEqual(await page.run(() => [document.activeElement.id, document.activeElement.selectionStart]), ["q", 5]);
  assert.equal((await page.measure()).tabs.find((tab) => tab.current).id, "t0");
});

/* ---- the open flat: highlighted, in view, and the highlight glides ---- */

for (const width of WIDTHS) {
  // BH-022
  test(width + " px: the open flat's tab is filled dark and no other one is, also after a change", LIMIT, async (t) => {
    const page = await visit(t, { width });
    if (!page) return;
    for (const next of [null, 1]) {
      if (next !== null) {
        await page.run((i) => window.s.flats()[i].click(), next);
        await sleep(900);
      }
      const m = await page.measure(), seen = m.tabs.filter((tab) => shownPart(tab, m.run ?? m.strip) >= 40);
      const lights = await light(page, seen.map((tab) => [tab.left + 24, tab.top + 4]));
      seen.forEach((tab, i) => assert.ok(tab.current ? lights[i] < 90 : lights[i] > 150, tab.name + (tab.current ? " is the open one" : " is not open") + ": " + Math.round(lights[i])));
      assert.equal(seen.filter((tab) => tab.current).length, 1);
    }
  });
}

/** Opens a flat as the assistant, the tour or a pin does, and takes down where the row stands in every frame. */
const OPEN_AND_FOLLOW = async (id) => {
  const [{ page }, { open }] = await Promise.all([import("/agents/page_link.js"), import("/js/ui/store.js")]);
  const from = window.s.scroller()?.scrollLeft, seen = [], start = performance.now();
  page.update(open(page.get(), id));
  while (performance.now() - start < 1200) { await window.s.frame(); seen.push(window.s.scroller()?.scrollLeft); }
  return { from, seen };
};

test("a flat that is opened out of sight scrolls smoothly into view", LIMIT, async (t) => {
  const page = await visit(t, { names: SHORT });
  if (!page) return;
  const { from, seen } = await page.run(OPEN_AND_FOLLOW, "t7");
  const to = seen.at(-1);
  assert.ok(to - from > 100, "it scrolled, from " + from + " to " + to);
  assert.ok(new Set(seen.filter((left) => left > from + 2 && left < to - 2).map(Math.round)).size >= 3, "over several frames: " + seen.slice(0, 8).join(", "));
  const m = await page.measure();
  assert.ok(whole(m.tabs[7], m.run));
});

// BH-022
test("375 px: two quick taps, the row still gliding to the first: the last tapped tab is whole in view", LIMIT, async (t) => {
  const page = await visit(t, { names: SHORT });
  if (!page) return;
  for (const gap of [0, 30, 100]) {
    await page.seed(PLAIN); // a fresh row, at its start
    await page.seed(SHORT);
    let m = await page.measure();
    const [first, last] = [m.tabs.find((tab) => !whole(tab, m.run) && shownPart(tab, m.run) > 0), m.tabs[1]];
    assert.ok(m.left === 0 && first && whole(last, m.run), "the row is at its start, the second tab whole and one tab partly in view");
    await page.run((ids, gap) => window.s.watch(ids, 1200, gap), [first.id, last.id], gap);
    m = await page.measure();
    const chosen = m.tabs.find((tab) => tab.current);
    assert.equal(chosen.id, last.id, "the last tap wins");
    assert.ok(whole(chosen, m.run), gap + " ms apart: the tapped tab is whole in view, " + JSON.stringify([m.left, chosen.left, chosen.right, m.run.left, m.run.right]));
  }
});

// BH-023
test("under reduce motion the row is at the open flat at once", LIMIT, async (t) => {
  const page = await visit(t, { names: SHORT, less: true });
  if (!page) return;
  const { seen } = await page.run(OPEN_AND_FOLLOW, "t7");
  assert.equal(seen[0], seen.at(-1));
  const m = await page.measure();
  assert.ok(whole(m.tabs[7], m.run));
});

/** Presses a tab and collects what moves inside the strip: the CSS transitions and animations of a place or a width. */
const GLIDE = async (id) => {
  const moving = new Map(), strip = window.s.$("#strip"), start = performance.now();
  window.s.$('#strip [data-id="' + id + '"]').click();
  while (performance.now() - start < 700) {
    for (const one of document.getAnimations()) {
      const target = one.effect?.target;
      if (!target || !strip.contains(target)) continue;
      if (!one.effect.getKeyframes().some((frame) => ["transform", "translate", "left", "width", "insetInlineStart"].some((p) => p in frame))) continue;
      const seen = moving.get(one) ?? { pseudo: one.effect.pseudoElement, ms: one.effect.getTiming().duration, at: [] };
      seen.at.push(target.getBoundingClientRect().left);
      moving.set(one, seen);
    }
    await window.s.frame();
  }
  return [...moving.values()];
};

test("the highlight glides from the old tab to the new one", LIMIT, async (t) => {
  const page = await visit(t, { names: SHORT.slice(0, 3), at: 0 });
  if (!page) return;
  for (const [from, to] of [["marzahn", "karlshorst"], ["karlshorst", "kreuzberg"]]) {
    await page.run((id) => window.s.$('#strip [data-id="' + id + '"]').click(), from);
    await sleep(700);
    const before = await page.measure(), moving = await page.run(GLIDE, to), now = await page.measure();
    assert.ok(moving.some((one) => one.ms >= 100), from + " to " + to + ": something in the strip glides");
    const x = (m, id) => m.tabs.find((tab) => tab.id === id).left;
    const [low, high] = [x(before, from), x(now, to)].sort((a, b) => a - b);
    assert.ok(moving.some((one) => one.pseudo || one.at.some((left) => left > low + 4 && left < high - 4)), from + " to " + to + ": it is seen between the two");
  }
});

// BH-023
test("under reduce motion nothing glides", LIMIT, async (t) => {
  const page = await visit(t, { names: SHORT.slice(0, 3), less: true });
  if (!page) return;
  assert.deepEqual((await page.run(GLIDE, "karlshorst")).filter((one) => one.ms > 20), []);
});

/* ---- the strip is kept ---- */

for (const width of WIDTHS) {
  test(width + " px: the strip stays the same element, and where it was scrolled to, while the page is drawn again", LIMIT, async (t) => {
    const page = await visit(t, { width, names: SHORT });
    if (!page) return;
    assert.ok(await page.run(() => Boolean(window.s.scroller())), "premise: the row scrolls");
    await scrollTo(page, 90);
    await page.run(() => { window.kept = { run: window.s.scroller(), tab: window.s.flats()[3] }; });
    const same = async (said) => {
      await sleep(600);
      assert.deepEqual(await page.run(() => [window.kept.run === window.s.scroller(), window.kept.run.isConnected, window.kept.tab === window.s.flats()[3], window.kept.run.scrollLeft]), [true, true, true, 90], said);
    };
    const redraw = (work) => page.run(async (work) => {
      const [{ page }, store] = await Promise.all([import("/agents/page_link.js"), import("/js/ui/store.js")]);
      const state = page.get();
      page.update(work === "same" ? { ...state } : work === "wish" ? store.setWeight(state, "quiet", 0) : store.openPanel(state, "night"));
    }, work);
    await redraw("same");
    await same("a redraw, as when a figure of the city arrives");
    await redraw("wish");
    await same("a changed wish");
    await redraw("panel");
    await same("an opened panel");
    // A change to a flat that is already in view moves the row no further than needed.
    await page.run(() => window.s.flats()[3].click());
    await same("a press on a tab that is in view");
  });
}

test("the strip is the same element after a visit to All flats, and leaves with the start screen as today", LIMIT, async (t) => {
  const page = await visit(t, { names: SHORT });
  if (!page) return;
  await page.run(() => { window.kept = window.s.scroller(); window.s.$("#strip .all").click(); });
  await sleep(700);
  assert.deepEqual(await page.run(() => [window.kept === window.s.scroller(), window.s.$("#strip .all").getAttribute("aria-current"), document.querySelectorAll('#strip [aria-current="true"]').length]), [true, "true", 1]);
  await page.run(() => window.s.flats()[1].click());
  await sleep(700);
  assert.ok(await page.run(() => window.kept === window.s.scroller()));
  await page.run(() => window.s.$('[data-action="home"]').click());
  await sleep(700);
  assert.equal(await page.run(() => window.s.$("#strip").childElementCount), 0);
});

/* ---- the panel moves towards the new tab ---- */

/** Where each screen's headline rests. */
async function rests(page, targets) {
  const at = {};
  for (const target of targets) at[target] = (await page.run((t) => window.s.watch([t]), target)).at(-1);
  return at;
}
/** side 1: the new content comes in from the right (a later tab), -1: from the left (an earlier one, or All). */
function moved(seen, rest, side, said) {
  assert.ok(seen.every((f) => f.pages === 1 && f.words && f.opacity > 0.2), said + ": no blank frame");
  assert.ok(seen.every((f) => f.words === rest.words), said + ": the new flat's words from the first frame on");
  const off = seen.map((f) => (f.x - rest.x) * side);
  assert.ok(off[0] > 6 || off[1] > 6, said + ": it starts towards the " + (side > 0 ? "right" : "left") + ", " + off.slice(0, 4).map(Math.round).join(", "));
  assert.ok(off.every((d) => d > -4 && d < 80), said + ": a soft move, never to the other side");
  assert.ok(new Set(off.filter((d) => d > 1).map(Math.round)).size >= 3, said + ": over several frames");
  assert.ok(Math.abs(off.at(-1)) < 1, said + ": and comes to rest");
  assert.ok(seen.every((f) => Math.abs(f.y - rest.y) < 2), said + ": no jump up or down");
}

for (const width of WIDTHS) {
  test(width + " px: on a change of flat the content moves softly in from the side of the new tab, with no blank frame", LIMIT, async (t) => {
    const page = await visit(t, { width });
    if (!page) return;
    const ids = (await page.measure()).tabs.map((tab) => tab.id);
    const rest = await rests(page, ["list", ...ids, ids[0]]);
    for (const [from, to, side] of [[ids[0], ids[1], 1], [ids[1], ids[2], 1], [ids[2], ids[0], -1], [ids[0], "list", -1], ["list", ids[1], 1]]) {
      await page.run((t) => window.s.watch([t]), from);
      moved(await page.run((t) => window.s.watch([t]), to), rest[to], side, from + " to " + to);
    }
  });
}

// BH-002
test("a redraw in the middle of the slide carries it on: the headline does not jump back to its start", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  const ids = (await page.measure()).tabs.map((tab) => tab.id);
  const rest = await rests(page, [ids[1], ids[0]]);
  const seen = await page.run(async (to) => {
    const { page } = await import("/agents/page_link.js");
    window.s.$('#strip [data-id="' + to + '"]').click();
    await new Promise((done) => setTimeout(done, 80));
    const before = window.s.headline().x, old = document.querySelector("#pages .page");
    page.update({ ...page.get() });
    const after = window.s.headline().x, drawn = document.querySelector("#pages .page") !== old;
    return { before, after, drawn };
  }, ids[1]);
  assert.ok(seen.drawn, "premise: the page was drawn again");
  const off = (x) => x - rest[ids[1]].x;
  assert.ok(off(seen.before) < 24, "premise: it was on its way, " + off(seen.before));
  assert.ok(off(seen.after) <= off(seen.before) + 1 && off(seen.after) > -4, off(seen.before) + " then " + off(seen.after));
});

test("fast taps do not queue up: the last tap wins, and its content comes from its side", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  const ids = (await page.measure()).tabs.map((tab) => tab.id);
  const rest = await rests(page, [...ids, ids[0]]);
  for (const [taps, side] of [[[ids[1], ids[2]], 1], [[ids[2], ids[0]], -1], [[ids[1], ids[2], ids[1]], -1]]) {
    await page.run((t) => window.s.watch([t]), ids[0]);
    const last = taps.at(-1), seen = await page.run((t) => window.s.watch(t, 800, 40), taps);
    moved(seen, rest[last], side, taps.join(", "));
    assert.ok(seen.filter((f) => f.t > 500).every((f) => Math.abs(f.x - rest[last].x) < 1), "nothing waits behind the last tap");
    assert.equal((await page.measure()).tabs.find((tab) => tab.current).id, last);
  }
});

test("a redraw of the same flat and an opened panel do not slide the page", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  const moved = await page.run(async () => {
    const [{ page }, store] = await Promise.all([import("/agents/page_link.js"), import("/js/ui/store.js")]);
    const lefts = () => [...document.querySelectorAll("#pages .page > *")].map((e) => e.getBoundingClientRect()).filter((r) => r.width).map((r) => Math.round(r.left)).join(" ");
    const wrong = [];
    for (const [said, next] of [["redraw", (state) => ({ ...state })], ["panel", (state) => store.openPanel(state, "night")]]) {
      page.update(next(page.get()));
      const seen = [lefts()];
      for (let i = 0; i < 30; i++) { await window.s.frame(); seen.push(lefts()); }
      if (seen.some((one) => !one || one !== seen.at(-1))) wrong.push(said + ": " + [...new Set(seen)].join(" | "));
    }
    return wrong;
  });
  assert.deepEqual(moved, [], "it stands still sideways");
});

// BH-023
test("under reduce motion a change of flat is there at once, also after fast taps", LIMIT, async (t) => {
  const page = await visit(t, { less: true });
  if (!page) return;
  const ids = (await page.measure()).tabs.map((tab) => tab.id);
  const rest = await rests(page, [...ids, ids[0]]);
  for (const taps of [[ids[1]], [ids[0]], [ids[1], ids[2]]]) {
    const seen = await page.run((t) => window.s.watch(t, 300, 20), taps), to = rest[taps.at(-1)];
    assert.ok(seen.every((f) => Math.abs(f.x - to.x) < 1 && f.opacity > 0.99 && f.words === to.words), taps.join(", "));
  }
});

/* ---- the camera, as today ---- */

// The 3D, stood in for: it keeps the houses it was asked to fly to.
registerHooks({
  resolve: (specifier, context, next) => (specifier === "../world/index.js" && context.parentURL.endsWith("/world_bridge.js")
    ? { url: "data:text/javascript," + encodeURIComponent('export function mountWorld(canvas, options) { queueMicrotask(() => options.onReady({})); return new Proxy({}, { get: (_, name) => (name === "then" ? undefined : name === "flyTo" ? (to) => { (globalThis.flown ??= []).push(to?.id ?? to); return new Promise(() => {}); } : () => true) }); }'), shortCircuit: true }
    : next(specifier, context)),
});

// BH-023
test("as today: the camera flies to the new house, and after fast taps the last house is the one it flies to", { timeout: 5000 }, async (t) => {
  const made = {}, listeners = {};
  const element = (id) => ({ id, dataset: {}, style: { setProperty() {} }, textContent: "", innerHTML: "", value: "", classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, append() {}, setAttribute() {}, getAttribute: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], focus() {}, closest: () => null });
  const byId = (id) => (made[id] ||= element(id));
  const body = Object.assign(element("body"), { className: "night land" });
  const document = { baseURI: new URL("../", import.meta.url).href, body, head: element("head"), activeElement: body, getElementById: byId, querySelector: (selector) => (/^#[\w-]+$/.test(selector) ? byId(selector.slice(1)) : element(selector)), querySelectorAll: () => [], createElement: element, addEventListener: (type, listener) => (listeners[type] ??= []).push(listener) };
  const store = () => ({ getItem: () => null, setItem() {}, removeItem() {} });
  const globals = { document, location: { hostname: "flatwing.example", origin: "https://flatwing.example", href: "https://flatwing.example/", pathname: "/", search: "", hash: "" }, sessionStorage: store(), localStorage: store(), fetch: async () => ({ ok: true, status: 200, json: async () => ({ features: [] }) }), addEventListener() {} };
  for (const [name, value] of Object.entries(globals)) {
    const was = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (was ? Object.defineProperty(globalThis, name, was) : delete globalThis[name]));
  }
  const soon = async () => { for (let i = 0; i < 30; i++) await new Promise((done) => setImmediate(done)); };
  await import("../js/ui/dom.js?switcher");
  await soon();
  const press = (id) => {
    const button = { dataset: { action: "open", id }, closest: (selector) => (selector === "[data-action]" ? button : null) };
    for (const listener of listeners.click) listener({ target: button });
  };
  press("marzahn");
  await soon();
  assert.equal(globalThis.flown?.at(-1), "marzahn");
  press("kreuzberg");
  press("karlshorst");
  press("kreuzberg");
  await soon();
  assert.equal(globalThis.flown.at(-1), "kreuzberg");
});
