// Part 2 of the builder's order of 27 December 2026, "THE ROW OF FLATS" (D-041), added to the switcher of D-031: All
// stays at the left, one labelled button at the right, 8 px between items, the row runs under both ends and is masked
// away exactly there, and the row of ready questions does the same at the sheet's edges. Measured in headless Chrome on
// the real page (the harness of scripts/check_view.mjs; no port, nothing leaves the machine). Chrome must be able to
// start, so run this file outside a sandbox: without it every test is skipped and says why.
import { after, before } from "node:test";
import test from "./browser_part_test.mjs";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { chromePath, openPage, startChrome } from "../scripts/check_view.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const LIMIT = { timeout: 180_000 };
const WIDTHS = [320, 375, 768, 1440];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const SHORT = ["A", "B", "C", "D", "E", "F", "G", "H"];
const LONG = SHORT.map((letter) => letter + " Schönhauser Allee Hinterhaus, fourth floor, two rooms with balcony");
const PLAIN = ["Marzahn", "Kreuzberg", "Karlshorst"];
const CASES = [1, 3, 8].flatMap((n) => [[n + " flats, short names", SHORT.slice(0, n)], [n + " flats, long names", LONG.slice(0, n)]]);

/** Flats with these names. Three are the samples renamed; other numbers are copies of them. at: an index, or "list". */
const SEED = async (names, at) => {
  const [{ page }, store] = await Promise.all([import("/agents/page_link.js"), import("/js/ui/store.js")]);
  const samples = store.createState().flats;
  const flats = names.length === 3 ? samples.map((flat, i) => ({ ...flat, name: names[i] }))
    : names.map((name, i) => ({ ...samples[i % 2], id: "t" + i, ref: "T-" + i, name, sample: false }));
  const before = page.get();
  page.update({ ...before, at: null, flats, all: null, keep: { ...before.keep, later: true } });
  page.update({ ...page.get(), at: at === "list" || !flats.length ? "list" : flats[at].id, panel: null });
};

/* What a test measures, sent to the page as text. */
const TOOLS = () => {
  const $ = (selector) => document.querySelector(selector);
  const box = (e) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; };
  const shown = (e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return s.display !== "none" && s.visibility === "visible" && r.width > 1 && r.height > 1; };
  const GROUP = '#sheet [aria-label="Questions for all flats"]';
  const items = (which) => [...document.querySelectorAll(which === "flats" ? '#strip [data-action="open"]' : GROUP + ' [data-action="all"][data-id]')];
  /** What holds the items and scrolls sideways; where nothing does, what holds them. */
  const row = (which) => {
    for (let e = items(which)[0]?.parentElement; e && e.id !== "sheet" && !e.classList.contains("page"); e = e.parentElement) if (/auto|scroll/.test(getComputedStyle(e).overflowX)) return e;
    return which === "flats" ? null : $(GROUP);
  };
  /** The words a button shows, with those a style sheet writes into it. */
  const words = (e) => {
    if (e.nodeType === 3) return e.data;
    if (e.nodeType !== 1 || !shown(e)) return "";
    const written = (at) => /^"(.*)"$/.exec(getComputedStyle(e, at).content)?.[1] ?? "";
    return written("::before") + [...e.childNodes].map(words).join("") + written("::after");
  };
  const measure = (which) => {
    const run = row(which);
    return {
      strip: box($("#strip")), all: box($('#strip [data-action="list"]')), add: $('#strip [data-action="add-flat"]') && box($('#strip [data-action="add-flat"]')),
      sheet: box($("#sheet")), run: run && box(run), left: run ? run.scrollLeft : 0, room: run ? run.scrollWidth - run.clientWidth : 0,
      wide: document.documentElement.scrollWidth - innerWidth,
      items: items(which).map((e) => ({ ...box(e), id: e.dataset.id, seen: shown(e), current: e.getAttribute("aria-current") === "true" })),
    };
  };
  const adds = () => [...document.querySelectorAll('[data-action="add-flat"]')].filter(shown);
  const add = () => {
    const e = $('#strip [data-action="add-flat"]'), before = getComputedStyle(e, "::before"), said = words(e).replace(/\s+/g, " ").trim();
    return {
      said, plus: said.includes("+") || Boolean(e.querySelector("svg")) || before.backgroundImage.includes("gradient"),
      name: (e.getAttribute("aria-label") ?? e.textContent).trim(), cut: e.scrollWidth > e.clientWidth + 0.5 || e.scrollHeight > e.clientHeight + 1,
      ground: getComputedStyle(e).backgroundColor, count: adds().length, inStrip: adds().every((one) => one.closest("#strip")),
      elsewhere: [...document.querySelectorAll("#pages button, #pages a, #dock button")].filter((one) => shown(one) && /add a flat/i.test(one.textContent)).map((one) => one.textContent.trim()),
    };
  };
  /** Puts the row into view, and at a place: 0, "middle" or "end". Snapping is set aside, so that it is the place asked for. */
  const scroll = (which, to) => {
    const run = row(which);
    if (which !== "flats") run.scrollIntoView({ block: "center", inline: "nearest" });
    run.style.scrollSnapType = "none";
    const room = run.scrollWidth - run.clientWidth;
    run.scrollTo({ left: to === "end" ? room : to === "middle" ? Math.round(room / 2) : to, behavior: "instant" });
  };
  /** The row's own ground in one colour and what it holds unseen: a picture of this shows the mask and nothing else. */
  const paint = (which, colour) => {
    const run = row(which);
    run.style.background = colour ?? "";
    for (const child of run.children) child.style.visibility = colour ? "hidden" : "";
  };
  /** Where the row must be gone: at the edges of the two fixed buttons, or at the edges of the sheet. */
  const edges = (which) => {
    const all = box($('#strip [data-action="list"]'));
    if (which === "flats") return { left: all.right, right: box($('#strip [data-action="add-flat"]')).left, y: all.top + all.height / 2 };
    const sheet = box($("#sheet")), one = box(items(which)[0]);
    return { left: sheet.left, right: sheet.right, y: one.top + one.height / 2 };
  };
  window.r = { $, row, items, measure, add, adds, scroll, paint, edges, shown };
};

let chrome, cannot = "Chrome is not on this machine";
before(async () => {
  if (!chromePath()) return;
  chrome = await startChrome().catch((error) => { cannot = "Chrome cannot start here: " + error.message; });
}, { timeout: 60_000 });
after(async () => { await chrome?.stop(); });

/** A fresh page at this width with these flats, or null and the test is skipped. Motion is reduced, so nothing is caught midway. */
async function visit(t, { width = 375, names = PLAIN, at = 0 } = {}) {
  if (!chrome) return void t.skip(cannot);
  const page = await openPage(chrome, ROOT, { size: width < 860 ? "390" : "1280", less: true });
  t.after(() => page.close());
  page.width = async (width) => {
    await page.send("Emulation.setDeviceMetricsOverride", { width, height: width < 860 ? 812 : 900, deviceScaleFactor: 1, mobile: width < 860 });
    await sleep(600);
  };
  await page.width(width);
  await page.load();
  await page.run(TOOLS);
  page.seed = async (names, at = 0) => {
    await page.run(SEED, names, at);
    await sleep(700); // the sheet comes up and settles
  };
  page.measure = (which = "flats") => page.run((which) => window.r.measure(which), which);
  page.scroll = async (which, to) => {
    await page.run((which, to) => window.r.scroll(which, to), which, to);
    await sleep(200);
  };
  await page.seed(names, at);
  return page;
}

/* ---- the mask, read from a picture of the screen ---- */

async function light(page, points) {
  const { data } = await page.send("Page.captureScreenshot", { format: "png" });
  return page.run(async (png, points) => {
    const picture = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))], { type: "image/png" }));
    const canvas = new OffscreenCanvas(picture.width, picture.height), pen = canvas.getContext("2d");
    pen.drawImage(picture, 0, 0);
    return points.map(([x, y]) => { const [r, g, b] = pen.getImageData(Math.floor(x), Math.floor(y), 1, 1).data; return 0.21 * r + 0.72 * g + 0.07 * b; });
  }, data, points);
}

const INWARD = [1, 4, 9, 12, 48]; // px from an edge towards the middle of the row
/** How much of the row is there at each distance from its two edges: 0 gone, 1 whole. */
async function mask(page, which) {
  const at = await page.run((which) => window.r.edges(which), which);
  const points = [...INWARD.map((d) => [at.left + d, at.y]), ...INWARD.map((d) => [at.right - d - 0.5, at.y])];
  const taken = [];
  for (const colour of ["#000000", "#ffffff"]) {
    await page.run((which, colour) => window.r.paint(which, colour), which, colour);
    await sleep(120);
    taken.push(await light(page, points));
  }
  await page.run((which) => window.r.paint(which, null), which);
  const alpha = taken[1].map((white, i) => (white - taken[0][i]) / 255);
  const side = (from) => Object.fromEntries(INWARD.map((d, i) => [d, Math.round(alpha[from + i] * 100) / 100]));
  return { left: side(0), right: side(INWARD.length) };
}

/** Fading: gone at the edge itself, coming in from the first pixel on, soft, and whole a little further in. */
function faded(a, said) {
  const here = said + ", faded " + JSON.stringify(a);
  assert.ok(a[1] < 0.15 && a[4] < 0.4, here + ": gone exactly at the edge");
  assert.ok(a[9] > 0.15, here + ": with no gap before the edge");
  assert.ok(a[9] < 0.85 && a[12] > a[4], here + ": a soft fade, not a cut");
  assert.ok(a[48] > 0.95, here + ": and whole further in");
}
/** Nothing more on this side: whole from where the first item stands. */
const plain = (a, said) => assert.ok(a[9] > 0.95 && a[48] > 0.95, said + ", not faded " + JSON.stringify(a) + ": nothing more is hidden there");

/** The mask at the start, the middle and the end of the row: a side fades only while more is hidden there. */
async function fades(page, which, said) {
  const { room } = await page.measure(which);
  if (room <= 1) {
    await page.scroll(which, 0);
    const m = await mask(page, which);
    plain(m.left, said + ", all fits, left");
    plain(m.right, said + ", all fits, right");
    return;
  }
  for (const to of room > 40 ? [0, "middle", "end"] : [0, "end"]) {
    await page.scroll(which, to);
    const { left } = await page.measure(which), m = await mask(page, which);
    for (const [side, more] of [["left", left > 1], ["right", left < room - 1]]) (more ? faded : plain)(m[side], said + ", at " + to + ", " + side);
  }
}

/* ---- "All" stays at the left, one labelled button at the right ---- */

const label = (width) => (width < 600 ? "Add" : "Add a flat");

/** The one button to add a flat: at the right of the row, its words whole. */
async function labelled(page, width, said) {
  const add = await page.run(() => window.r.add()), m = await page.measure();
  assert.equal(add.said.replace("+", "").trim(), label(width), said + ": it reads + " + label(width));
  assert.ok(add.plus, said + ": with a plus");
  assert.ok(add.name.toLowerCase().includes(label(width).toLowerCase()), said + ": its spoken name has the words it shows, " + add.name);
  assert.ok(!add.cut, said + ": its words are not cut");
  assert.equal(add.count, 1, said + ": one control to add a flat on the whole page");
  assert.ok(add.inStrip, said + ": and it is the one in the row");
  assert.deepEqual(add.elsewhere, [], said + ": no second add card");
  assert.ok(m.add.height >= 44 && m.add.width >= 44, said + ": easy to press");
  assert.ok(m.add.left > m.all.right && m.add.right <= m.strip.right + 0.5 && m.add.right >= m.strip.right - 24, said + ": at the right end");
  assert.ok(m.all.left >= m.strip.left && m.all.left <= m.strip.left + 24, said + ": All at the left end");
  assert.ok(m.wide <= 0, said + ": the page does not scroll sideways");
  return m;
}

// BH-022
for (const width of WIDTHS) {
  test(width + " px: All stays at the left and one button, + " + label(width) + ", at the right, with 1, 3 and 8 flats", LIMIT, async (t) => {
    const page = await visit(t, { width });
    if (!page) return;
    for (const [said, names] of CASES) {
      await page.seed(names);
      await page.scroll("flats", 0);
      const start = await labelled(page, width, said);
      await page.scroll("flats", "end");
      const end = await page.measure();
      assert.deepEqual([end.all, end.add], [start.all, start.add], said + ": neither moves when the flats do");
    }
  });
}

// BH-022
test("the button reads + Add under 600 px of width and + Add a flat from there, also after the window changed", LIMIT, async (t) => {
  const page = await visit(t, { width: 599, names: SHORT });
  if (!page) return;
  for (const width of [599, 600, 599, 1440, 320]) {
    await page.width(width);
    await labelled(page, width, width + " px");
  }
});

// BH-022
test("All flats has no add card: the button of the row is the one way to add, with no, one, three or eight flats", LIMIT, async (t) => {
  for (const width of [375, 1440]) {
    const page = await visit(t, { width, at: "list" });
    if (!page) return;
    for (const names of [[], ["A"], PLAIN, LONG]) {
      await page.seed(names, "list");
      const add = await page.run(() => window.r.add()), said = width + " px, " + names.length + " flats";
      assert.equal(add.count, 1, said + ": controls to add a flat");
      assert.ok(add.inStrip, said);
      assert.deepEqual(add.elsewhere, [], said);
      assert.equal(await page.run(() => document.querySelectorAll("#pages .addrow").length), 0, said + ": the add card is gone");
    }
  }
});

// BH-022
test("as today: the button opens the form, the X closes it and the keyboard is back on the button; the row has no arrows", LIMIT, async (t) => {
  for (const at of [0, "list"]) {
    const page = await visit(t, { at });
    if (!page) return;
    await page.run(() => window.r.$('#strip [data-action="add-flat"]').click());
    await sleep(500);
    assert.ok(await page.run(() => Boolean(window.r.$('#pages [data-action="add-close"]'))), "the form is open");
    await page.run(() => window.r.$('#pages [data-action="add-close"]').click());
    await sleep(500);
    assert.equal(await page.run(() => document.activeElement?.dataset?.action), "add-flat");
    assert.deepEqual(await page.run(() => [...document.querySelectorAll("#strip button")].map((b) => b.dataset.action)), ["list", "open", "open", "open", "add-flat"]);
    assert.notEqual((await page.run(() => window.r.add())).ground, "rgb(255, 181, 46)", "it is no amber button");
  }
});

/* ---- 8 px between items, and the row runs under both ends ---- */

const near = (a, b) => Math.abs(a - b) <= 0.6;

// BH-022
for (const width of WIDTHS) {
  test(width + " px: the gap between items is 8 px: from All, between the flats, and to the button", LIMIT, async (t) => {
    const page = await visit(t, { width });
    if (!page) return;
    for (const [said, names] of CASES) {
      await page.seed(names);
      await page.scroll("flats", 0);
      let m = await page.measure();
      assert.ok(near(m.items[0].left - m.all.right, 8), said + ": All to the first flat, " + (m.items[0].left - m.all.right));
      const between = m.items.slice(1).map((tab, i) => tab.left - m.items[i].right);
      assert.ok(between.every((gap) => near(gap, 8)), said + ": between the flats, " + between.join(", "));
      if (m.room <= 1) {
        assert.ok(m.add.left - m.items.at(-1).right >= 7.4, said + ": the button keeps at least that from the last flat");
        continue;
      }
      await page.scroll("flats", "end");
      m = await page.measure();
      assert.ok(near(m.add.left - m.items.at(-1).right, 8), said + ": the last flat to the button, " + (m.add.left - m.items.at(-1).right));
    }
  });

  test(width + " px: the row runs under both fixed ends", LIMIT, async (t) => {
    const page = await visit(t, { width, names: LONG });
    if (!page) return;
    for (const names of [LONG, SHORT, ["A"]]) {
      await page.seed(names);
      const m = await page.measure();
      assert.ok(m.run, "the flats stand in a row that scrolls");
      assert.ok(m.run.left <= m.all.right + 0.5, names.length + " flats: the row reaches All, " + (m.run.left - m.all.right) + " px short");
      assert.ok(m.run.right >= m.add.left - 0.5, names.length + " flats: the row reaches the button, " + (m.add.left - m.run.right) + " px short");
    }
  });
}

/* ---- gone exactly at the neighbour, and faded only where more is hidden ---- */

// BH-022
for (const width of WIDTHS) {
  test(width + " px: the row is gone exactly at the edge of All and of the button, and a side fades only while more is hidden there", LIMIT, async (t) => {
    const page = await visit(t, { width });
    if (!page) return;
    for (const [said, names] of CASES) {
      await page.seed(names);
      await fades(page, "flats", said);
    }
  });
}

/** Everything that would paint over a row or draw a line beside it. */
const COVERS = (which) => {
  const run = window.r.row(which), top = which === "flats" ? window.r.$("#strip") : run, found = [];
  for (const e of [top, ...top.querySelectorAll("*")]) {
    const s = getComputedStyle(e);
    for (const [name, value] of [["backdrop-filter", s.backdropFilter], ["filter", s.filter], ["box-shadow", s.boxShadow]]) if (value !== "none") found.push(e.className + " " + name);
  }
  for (const e of [run, run.parentElement]) {
    const s = getComputedStyle(e);
    if (e.id !== "pages" && !e.classList.contains("page") && parseFloat(s.borderLeftWidth) + parseFloat(s.borderRightWidth) > 0) found.push(e.className + " border");
    for (const at of ["::before", "::after"]) {
      const p = getComputedStyle(e, at);
      if (p.content !== "none" && /gradient/.test(p.backgroundImage)) found.push(e.className + " " + at + " overlay");
    }
  }
  return { found, mask: getComputedStyle(run).maskImage };
};

// BH-022
test("the fade is a mask on the scrolling row itself: no blur, no line and nothing laid over it", LIMIT, async (t) => {
  for (const [which, at] of [["flats", 0], ["questions", "list"]]) {
    const page = await visit(t, { width: 320, names: which === "flats" ? LONG : PLAIN, at });
    if (!page) return;
    await page.scroll(which, "middle");
    const { found, mask: painted } = await page.run(COVERS, which);
    assert.deepEqual(found, [], which);
    assert.match(painted, /linear-gradient\(/, which + ": the row carries a mask");
    assert.match(painted, /transparent|rgba\(0, 0, 0, 0\)/, which + ": which ends in nothing");
  }
});

// BH-022
test("the fades follow the window: they come when the row gets too narrow and go when everything fits again", LIMIT, async (t) => {
  const page = await visit(t, { width: 768 });
  if (!page) return;
  assert.ok((await page.measure()).room <= 1, "premise: three short names fit at 768 px");
  await fades(page, "flats", "768 px");
  await page.scroll("flats", 0);
  await page.width(320);
  assert.ok((await page.measure()).room > 1, "premise: not at 320 px");
  faded((await mask(page, "flats")).right, "narrowed, right");
  await page.width(768);
  const wide = await mask(page, "flats");
  plain(wide.left, "wide again, left");
  plain(wide.right, "wide again, right");
});

// BH-022
test("the fades follow the flats: they come when flats are added and go when flats are removed", LIMIT, async (t) => {
  const page = await visit(t, { names: ["A"] });
  if (!page) return;
  const both = async (said) => {
    const m = await page.measure(), now = await mask(page, "flats");
    for (const [side, more] of [["left", m.left > 1], ["right", m.left < m.room - 1]]) (more ? faded : plain)(now[side], said + ", " + side);
    return m;
  };
  await both("one flat");
  await page.seed(LONG, 0);
  assert.ok((await both("eight added")).room > 1, "premise: they do not fit");
  await page.run(() => window.r.items("flats").at(-1).click());
  await sleep(600);
  await page.scroll("flats", "end");
  await both("at the last of eight");
  const remove = async (keep) => {
    await page.run(async (keep) => {
      const [{ page }, store] = await Promise.all([import("/agents/page_link.js"), import("/js/ui/store.js")]);
      let state = page.get();
      for (const flat of state.flats.slice(keep)) state = store.removeFlat(state, flat.id);
      page.update({ ...state, at: state.flats[0].id });
    }, keep);
    await sleep(600);
  };
  await remove(4);
  await both("four left");
  await remove(1);
  assert.ok((await both("one left")).room <= 1, "premise: it fits");
});

/* ---- as today in the row of flats ---- */

// BH-022
test("as today: every flat has its tab, the open one is filled, whole and clear of any fade, at every width", LIMIT, async (t) => {
  for (const width of WIDTHS) {
    const page = await visit(t, { width });
    if (!page) return;
    for (const names of [["A"], PLAIN, SHORT, LONG]) {
      for (const at of [...new Set([0, Math.floor(names.length / 2), names.length - 1])]) {
        await page.seed(names, at);
        const m = await page.measure(), said = width + " px, " + names.length + " flats, flat " + at;
        assert.equal(m.items.length, names.length, said);
        assert.ok(m.items.every((tab) => tab.seen), said + ": no tab is hidden");
        const open = m.items.filter((tab) => tab.current);
        assert.equal(open.length, 1, said);
        assert.ok(open[0].left >= m.all.right - 0.5 && open[0].right <= m.add.left + 0.5, said + ": between All and the button");
        const inked = await light(page, [[open[0].left + 3, open[0].top + 22], [open[0].right - 4, open[0].top + 22]]);
        assert.ok(inked.every((l) => l < 90), said + ": filled to both ends, " + inked.map(Math.round).join(", "));
        assert.ok(m.wide <= 0, said);
      }
    }
  }
});

/** Counts every call that scrolls something in the strip. */
const SPY = () => {
  window.scrolls = [];
  for (const name of ["scroll", "scrollTo", "scrollBy", "scrollIntoView"]) {
    const real = Element.prototype[name];
    Element.prototype[name] = function (...args) {
      if (this.closest("#strip")) window.scrolls.push(name);
      return real.apply(this, args);
    };
  }
};

// The second low of the last check of the strip: the call that is counted is one the page really makes.
test("as today: a change of flat scrolls the row, and a redraw of the same flat does not scroll it again", LIMIT, async (t) => {
  const page = await visit(t, { names: SHORT });
  if (!page) return;
  await page.run(SPY);
  await page.run(() => window.r.items("flats").at(-1).click());
  await sleep(600);
  assert.ok(await page.run(() => window.scrolls.length) > 0, "premise: the count sees the row being scrolled");
  await page.scroll("flats", 0);
  await page.run(() => { window.scrolls.length = 0; });
  await page.run(async () => {
    const [{ page }, store] = await Promise.all([import("/agents/page_link.js"), import("/js/ui/store.js")]);
    page.update({ ...page.get() });
    page.update(store.openPanel(page.get(), "night"));
    page.update(store.setWeight(page.get(), "quiet", 0));
  });
  await sleep(600);
  assert.deepEqual(await page.run(() => window.scrolls), []);
  assert.equal((await page.measure()).left, 0);
});

/* ---- a pinch is the browser's ---- */

/** A wheel event as the browser sends it, on the first item of a row: was it taken from the browser, and did the row move? */
const WHEEL = async (which, init) => {
  const run = window.r.row(which), from = run.scrollLeft;
  const event = new WheelEvent("wheel", { bubbles: true, cancelable: true, ...init });
  window.r.items(which)[0].dispatchEvent(event);
  await new Promise((done) => setTimeout(done, 200));
  return { taken: event.defaultPrevented, moved: Math.round(run.scrollLeft - from) };
};
const PINCHES = [{ ctrlKey: true, deltaY: 120 }, { ctrlKey: true, deltaY: 2.5 }, { ctrlKey: true, deltaY: -40 }, { ctrlKey: true, deltaY: 3, deltaMode: 1 }];

// The first low of the last check of the strip: ctrl and wheel is what a trackpad pinch sends.
test("ctrl and wheel, a pinch, is left to the browser over the flats and over the questions", LIMIT, async (t) => {
  for (const [which, at] of [["flats", 0], ["questions", "list"]]) {
    const page = await visit(t, { width: 320, names: which === "flats" ? SHORT : PLAIN, at });
    if (!page) return;
    await page.scroll(which, "middle");
    for (const init of PINCHES) assert.deepEqual(await page.run(WHEEL, which, init), { taken: false, moved: 0 }, which + " " + JSON.stringify(init));
  }
});

// BH-022
test("as today: a plain wheel over the flats scrolls them, and a sideways one is left to the browser", LIMIT, async (t) => {
  const page = await visit(t, { width: 320, names: SHORT });
  if (!page) return;
  await page.scroll("flats", 0);
  const down = await page.run(WHEEL, "flats", { deltaY: 100 });
  assert.ok(down.taken && down.moved > 50, JSON.stringify(down));
  assert.deepEqual(await page.run(WHEEL, "flats", { deltaX: 100, deltaY: 4 }), { taken: false, moved: 0 });
});

/* ---- the row of ready questions works the same way ---- */

// BH-022
for (const width of WIDTHS) {
  test(width + " px: the ready questions are one row, 8 px apart, that runs to both edges of the sheet", LIMIT, async (t) => {
    const page = await visit(t, { width, at: "list" });
    if (!page) return;
    for (const names of [["A"], PLAIN, LONG]) {
      await page.seed(names, "list");
      await page.scroll("questions", 0);
      let m = await page.measure("questions");
      const said = width + " px, " + names.length + " flats";
      assert.ok(m.items.length >= 3, "premise: there are ready questions");
      assert.ok(m.items.every((chip) => near(chip.top, m.items[0].top)), said + ": one row");
      const between = m.items.slice(1).map((chip, i) => chip.left - m.items[i].right);
      assert.ok(between.every((gap) => near(gap, 8)), said + ": 8 px apart, " + between.join(", "));
      assert.ok(m.run.left <= m.sheet.left + 0.6 && m.run.right >= m.sheet.right - 0.6, said + ": to the sheet's edges, " + [m.run.left - m.sheet.left, m.sheet.right - m.run.right].join(", "));
      assert.ok(m.wide <= 0, said + ": the page does not scroll sideways");
      await page.scroll("questions", "end");
      m = await page.measure("questions");
      assert.ok(m.items.at(-1).right <= m.sheet.right + 0.5, said + ": the last question can be reached whole");
    }
  });

  test(width + " px: the questions are gone exactly at the sheet's edge, and a side fades only while more is hidden there", LIMIT, async (t) => {
    const page = await visit(t, { width, at: "list" });
    if (!page) return;
    const { items, sheet } = await page.measure("questions");
    const wide = items.reduce((sum, chip) => sum + chip.width + 8, 0) > sheet.width; // more than one row of this sheet holds
    if (width < 600) assert.ok(wide, "premise: not all of them fit a phone");
    if (wide) assert.ok((await page.measure("questions")).room > 1, width + " px: the ones that do not fit are hidden at a side, to be scrolled to");
    await fades(page, "questions", width + " px");
  });
}

// BH-022
test("the questions' fades follow the window and a redrawn page", LIMIT, async (t) => {
  const page = await visit(t, { width: 320, at: "list" });
  if (!page) return;
  const matches = async (said) => {
    await page.run(() => window.r.row("questions").scrollIntoView({ block: "center" }));
    await sleep(300);
    const m = await page.measure("questions"), now = await mask(page, "questions");
    for (const [side, more] of [["left", m.left > 1], ["right", m.left < m.room - 1]]) (more ? faded : plain)(now[side], said + ", " + side);
  };
  assert.ok((await page.measure("questions")).room > 1, "premise: at 320 px the row has more than it shows");
  await matches("320 px");
  await page.width(768);
  await matches("768 px");
  await page.width(320);
  await matches("320 px again");
  await page.scroll("questions", "end");
  await page.seed(LONG, "list");
  await matches("after flats were added");
});

// BH-022
test("every ready question is still in reach on a laptop: a mouse wheel with shift scrolls the row, and the keyboard brings each into view", LIMIT, async (t) => {
  const page = await visit(t, { width: 1440, at: "list" });
  if (!page) return;
  await page.scroll("questions", 0);
  const { room, items } = await page.measure("questions");
  assert.ok(items.every((chip) => near(chip.top, items[0].top)), "premise: one row");
  if (room > 1) {
    const moved = await page.run(WHEEL, "questions", { deltaY: 200, shiftKey: true });
    assert.ok(moved.moved > 0, "the wheel scrolls it, " + JSON.stringify(moved));
  }
  for (let i = 0; i < items.length; i++) {
    await page.run((i) => window.r.items("questions")[i].focus(), i);
    await sleep(200);
    const m = await page.measure("questions");
    assert.ok(m.items[i].left >= m.sheet.left - 0.5 && m.items[i].right <= m.sheet.right + 0.5, "question " + i + " is in view");
  }
});

// BH-022
test("as today: a ready question asks all flats when it is pressed", LIMIT, async (t) => {
  for (const width of [320, 1440]) {
    const page = await visit(t, { width, at: "list" });
    if (!page) return;
    const ids = (await page.measure("questions")).items.map((chip) => chip.id);
    for (const i of [0, ids.length - 1]) {
      await page.run((i) => window.r.items("questions")[i].click(), i);
      await sleep(500);
      assert.equal(await page.run(async () => (await import("/agents/page_link.js")).page.get().all?.fact), ids[i], width + " px");
    }
  }
});

/* ---- whose wheel it is (ruling of the lead after the check of the lane) ---- */

/** Where the page of the sheet is, how far it goes, and where the row is. */
const PLACE = (which) => {
  const page = document.querySelector("#pages .page"), run = window.r.row(which);
  return { top: Math.round(page.scrollTop), most: Math.round(page.scrollHeight - page.clientHeight), left: Math.round(run.scrollLeft), room: Math.round(run.scrollWidth - run.clientWidth) };
};
const SET = (which, left, top) => {
  const page = document.querySelector("#pages .page"), run = window.r.row(which);
  run.style.scrollSnapType = "";
  page.scrollTop = top < 0 ? 1e6 : top;
  run.scrollTo({ left: left < 0 ? 1e6 : left, behavior: "instant" });
};
/** A real wheel of the browser over a place; shift as a mouse user holds it. */
async function turn(page, selector, deltaY, { deltaX = 0, shift = false } = {}) {
  const [x, y] = await page.run((selector) => {
    const r = document.querySelector(selector).getBoundingClientRect();
    return [Math.min(Math.max(r.left + r.width / 2, 20), innerWidth - 20), r.top + r.height / 2];
  }, selector);
  await page.send("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX, deltaY, modifiers: shift ? 8 : 0 });
  await sleep(600);
}
const CHIP = '#sheet [aria-label="Questions for all flats"] [data-id]';
/** The page with its ready questions in view, somewhere in its middle. */
const atQuestions = async (page, left = 0) => {
  await page.run(SET, "questions", left, 0);
  await page.run(() => { document.querySelector("#pages .page").scrollTop = 0; window.r.row("questions").scrollIntoView({ block: "center" }); });
  await sleep(300);
  return page.run(PLACE, "questions");
};

// BH-022
for (const width of [320, 375, 1440]) {
  test(width + " px: an up and down wheel over the ready questions scrolls the page, not the row", LIMIT, async (t) => {
    const page = await visit(t, { width, names: SHORT, at: "list" });
    if (!page) return;
    for (const [deltaY, left] of [[100, 0], [4, 0], [300, 0], [-100, 0], [100, -1], [-100, -1]]) {
      const from = await atQuestions(page, left), said = "a wheel of " + deltaY + ", " + JSON.stringify(from);
      await turn(page, CHIP, deltaY);
      const to = await page.run(PLACE, "questions");
      assert.equal(to.left, from.left, said + ": the row stays");
      if (deltaY > 0 ? from.top < from.most : from.top > 0) assert.ok(deltaY > 0 ? to.top > from.top : to.top < from.top, said + ": the page moves, " + to.top);
    }
  });
}

// BH-022
test("over the ready questions a sideways wheel, and a wheel with shift, move the row and not the page", LIMIT, async (t) => {
  const page = await visit(t, { width: 320, names: SHORT, at: "list" });
  if (!page) return;
  for (const [said, deltaY, more, start, sign] of [["sideways", 0, { deltaX: 150 }, 0, 1], ["shift, down", 150, { shift: true }, 0, 1], ["shift, up", -150, { shift: true }, -1, -1]]) {
    const from = await atQuestions(page, start);
    await turn(page, CHIP, deltaY, more);
    const to = await page.run(PLACE, "questions");
    assert.ok((to.left - from.left) * sign > 50, said + ": the row moves, " + from.left + " to " + to.left);
    assert.equal(to.top, from.top, said + ": the page stays");
  }
});

/** A flat or All flats, its page scrollable, and the row of flats and the page at these places. */
const both = async (page, left, top) => {
  await page.run(SET, "flats", left, top);
  await sleep(300);
  return page.run(PLACE, "flats");
};

// BH-022
for (const [at, where] of [["list", "All flats"], [0, "a flat"]]) {
  test(where + ": the wheel moves the row of flats while it can go on, and then moves the page", LIMIT, async (t) => {
    const page = await visit(t, { width: 320, names: SHORT, at });
    if (!page) return;
    let from = await both(page, 0, 0);
    assert.ok(from.room > 100 && from.most > 100, "premise: the row and the page both scroll, " + JSON.stringify(from));
    await turn(page, "#strip .run", 100);
    let to = await page.run(PLACE, "flats");
    assert.ok(to.left > 50, "the row moves");
    assert.equal(to.top, 0, "and the page stays");
    for (const deltaY of [100, 300]) {
      from = await both(page, -1, 0);
      await turn(page, "#strip .run", deltaY);
      to = await page.run(PLACE, "flats");
      assert.equal(to.left, from.left, "at the end of the row it stays");
      assert.ok(to.top > 50, "and the page goes on, " + to.top);
    }
    from = await both(page, 0, -1);
    await turn(page, "#strip .run", -100);
    to = await page.run(PLACE, "flats");
    assert.equal(to.left, 0, "at the start of the row it stays");
    assert.ok(to.top < from.top - 50, "and the page goes back, " + from.top + " to " + to.top);
    for (const fixed of ['#strip [data-action="list"]', '#strip [data-action="add-flat"]']) {
      await both(page, 0, 0);
      await turn(page, fixed, 100);
      assert.ok((await page.run(PLACE, "flats")).top > 50, fixed + ": the page moves under the wheel there too");
    }
    await both(page, -1, 0);
    await turn(page, "#strip .run", 100, { shift: true });
    assert.equal((await page.run(PLACE, "flats")).top, 0, "a wheel with shift is sideways: it never moves the page");
  });
}

// BH-022
test("one flat has nothing to scroll in its row: the wheel there moves the page", LIMIT, async (t) => {
  const page = await visit(t, { width: 320, names: ["A"], at: 0 });
  if (!page) return;
  const from = await both(page, 0, 0);
  assert.ok(from.room <= 1 && from.most > 100, "premise: " + JSON.stringify(from));
  await turn(page, "#strip .run", 100);
  assert.ok((await page.run(PLACE, "flats")).top > 50);
});

// BH-022
test("the small steps of a trackpad do not stick on the row of flats", LIMIT, async (t) => {
  const page = await visit(t, { width: 320, names: SHORT });
  if (!page) return;
  await both(page, 0, 0);
  for (let i = 0; i < 12; i++) await turn(page, "#strip .run", 8);
  const to = await page.run(PLACE, "flats");
  assert.ok(to.left > 40 || to.top > 40, "something moves: " + JSON.stringify(to));
});
