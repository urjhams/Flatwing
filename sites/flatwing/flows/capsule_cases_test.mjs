// Part 1 of the builder's order of 27 December 2026 (D-040), lane "L-capsule": the row of questions and the capsule.
//   "Flow: start, first flat, add a flat, all flats on the city map, one question for all flats, one flat with the same
//   question still open, compare." "Low: a floating capsule, 72 px high, with the answer of the open question." "Capsule:
//   small picture, one big line, one small line. Cost: small donut, 'About 1,318 €'. Noise: small scale, '39 dB, quiet'.
//   Sun: two bars. Rooms: small plan. Way: line badge, '13 min'. Safety: small bar, '2.4x Berlin'. The round ask button
//   beside it has the same height, 72 px, with clear space to the bottom edge and the safe area." "A scam flat's capsule
//   always says 'Don't pay. Don't send your ID.', never a number." "The row of questions works the same way and fades at
//   the edge of the sheet."
// The lead's rulings: the nine tiles become one row of questions; a flat opens on Cost unless a question is already open,
// which then stays open across flats; the rent check is the row under the cost picture.
// Tests named "as today" hold before and after. Measured in headless Chrome on the real page (scripts/check_view.mjs; no
// port, nothing leaves the machine): run this file outside a sandbox, without Chrome every test is skipped and says why.
import { after, before } from "node:test";
import test from "./browser_part_test.mjs";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { chromePath, openPage, startChrome } from "../scripts/check_view.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const LIMIT = { timeout: 180_000 };
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const SCAM = "Don't pay. Don't send your ID.";
// [the question's id, the words on its button], in the row's order
const QUESTIONS = [["money", /^(Monthly )?Cost$/i], ["night", /^Night noise$/i], ["sun", /^Sun$/i], ["rooms", /^Rooms$/i], ["work", /^Way( to (the )?centre)?$/i], ["safety", /^Safety$/i], ["food", /^Groceries$/i], ["kids", /^Kitas$/i], ["green", /^Park$/i]];
const IDS = QUESTIONS.map(([id]) => id);
// invented listings
const SCAMS = [
  "Kaltmiete: 500 €\nWohnfläche: 60 m²\nPlease send the deposit by Western Union before the viewing and a copy of your passport.",
  "Kaltmiete: 900 €\nWarmmiete: 1100 €\nWohnfläche: 60 m²\nSend the deposit before the viewing, the keys come by post.",
];
const SOFT = "Kaltmiete: 600 €\nWarmmiete: 800 €\nWohnfläche: 60 m²\nZimmer: 2\nI am abroad.";
const WARM = "Kaltmiete: 600 €\nWarmmiete: 800 €\nWohnfläche: 60 m²\nZimmer: 2";
const BARE = "Kaltmiete: 300 €\nWohnfläche: 60 m²";

/* ---------- what is measured in the page ---------- */

const TOOLS = (ids) => {
  const $ = (selector) => document.querySelector(selector);
  const box = (e) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; };
  const shown = (e) => {
    if (!e) return false;
    for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); if (s.display === "none" || s.visibility === "hidden" || +s.opacity === 0) return false; }
    const r = e.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight;
  };
  const chips = () => ids.map((id) => $('#sheet [data-action="panel"][data-id="' + id + '"]')).filter(Boolean);
  const row = () => {
    for (let e = chips()[0]?.parentElement; e && e.id !== "sheet" && !e.classList.contains("page"); e = e.parentElement) if (/auto|scroll/.test(getComputedStyle(e).overflowX)) return e;
    return null;
  };
  const askButtons = () => [...document.querySelectorAll("button, [role=button]")].filter((b) => shown(b) && !b.closest("#pages, #strip, #land, #q"))
    .filter((b) => /\bask\b|question/i.test(b.getAttribute("aria-label") ?? b.getAttribute("title") ?? b.textContent))
    .map((b) => ({ ...box(b), radius: parseFloat(getComputedStyle(b).borderTopLeftRadius) }))
    .filter((b) => Math.abs(b.width - b.height) <= 1);
  /** The words seen in the foot of the screen, where the capsule stands. */
  const words = () => {
    const found = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode());) {
      const e = n.parentElement, said = n.data.replace(/\s+/g, " ").trim();
      if (!said || e.closest("#top, #name, #isle, .tag, #q, #dock, script, style") || !shown(e)) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      if (r.width < 1 || r.top < innerHeight - 140 || r.bottom > innerHeight) continue;
      const hit = document.elementFromPoint(r.left + Math.min(3, r.width / 2), r.top + r.height / 2);
      if (!hit || !(e.contains(hit) || hit.contains(e))) continue;
      const size = parseFloat(getComputedStyle(e).fontSize);
      found.push({ e, said, size, left: r.left, right: r.right, middle: r.top + r.height / 2, height: r.height, cut: e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== "visible" || r.right > innerWidth });
    }
    return found;
  };
  /** The capsule: the box of 72 px around the biggest words of the foot. null where there is none. */
  const capsule = () => {
    const all = words();
    if (!all.length) return null;
    const big = all.reduce((a, b) => (b.size > a.size ? b : a));
    let e = big.e;
    while (e && Math.abs(e.getBoundingClientRect().height - 72) > 1.5) e = e.parentElement;
    if (!e) return null;
    const b = box(e), inside = all.filter((w) => w.middle > b.top && w.middle < b.bottom && w.left >= b.left - 1 && w.right <= b.right + 1);
    const column = inside.filter((w) => w.left >= big.left - 2).sort((a, z) => a.middle - z.middle || a.left - z.left);
    const lines = [];
    for (const w of column) {
      const last = lines.at(-1);
      if (last && Math.abs(last.middle - w.middle) < 8) { last.said += " " + w.said; last.size = Math.max(last.size, w.size); }
      else lines.push({ said: w.said, size: w.size, middle: w.middle });
    }
    // the small picture stands before the words
    const painted = (x) => { const s = getComputedStyle(x); return /^(svg|img|canvas)$/i.test(x.tagName) || s.backgroundColor !== "rgba(0, 0, 0, 0)" || s.backgroundImage !== "none" || parseFloat(s.borderTopWidth) > 0; };
    const picture = [...e.querySelectorAll("*")].filter((x) => { const r = x.getBoundingClientRect(); return !x.parentElement.closest("svg") && shown(x) && painted(x) && r.right <= big.left + 1 && r.width >= 4 && r.height >= 4; });
    const s = getComputedStyle(e);
    return {
      ...b, W: innerWidth, H: innerHeight, radius: parseFloat(s.borderTopLeftRadius),
      said: inside.sort((a, z) => a.middle - z.middle || a.left - z.left).map((w) => w.said).join(" "),
      big: lines.reduce((a, l) => (l.size > a.size ? l : a), lines[0]).said,
      lines: lines.map(({ said, size }) => ({ said, size })),
      smallest: Math.min(...inside.map((w) => w.size)), cut: inside.filter((w) => w.cut).map((w) => w.said),
      picture: picture.map((x) => x.outerHTML).join(""),
      pictureBox: picture.length ? Math.max(...picture.map((x) => x.getBoundingClientRect().width)) : 0,
      shapes: picture.flatMap((x) => [x, ...x.querySelectorAll("*")]).filter((x) => /^(rect|line|path|circle|i|b|s|u|span|div)$/i.test(x.tagName) && painted(x) || /^(rect|line|path|circle)$/i.test(x.tagName)).length,
    };
  };
  const sheet = () => ({ ...box($("#sheet")), W: innerWidth, H: innerHeight, sideways: document.documentElement.scrollWidth - innerWidth });
  const rowSeen = () => {
    const run = row(), s = box($("#sheet"));
    return {
      sheet: s, run: run && box(run), left: run ? run.scrollLeft : 0, room: run ? run.scrollWidth - run.clientWidth : 0,
      wide: document.documentElement.scrollWidth - innerWidth,
      items: chips().map((e) => ({ ...box(e), id: e.dataset.id, said: (e.textContent || "").replace(/\s+/g, " ").trim(), size: parseFloat(getComputedStyle(e).fontSize), seen: shown(e), on: e.getAttribute("aria-pressed") === "true" || e.getAttribute("aria-current") === "true", ground: getComputedStyle(e).backgroundColor })),
    };
  };
  window.c = { $, box, shown, chips, row, askButtons, capsule, sheet, rowSeen };
};

let chrome, cannot = "Chrome is not on this machine";
before(async () => {
  if (!chromePath()) return;
  chrome = await startChrome().catch((error) => { cannot = "Chrome cannot start here: " + error.message; });
}, { timeout: 60_000 });
after(async () => { await chrome?.stop(); });

/** A fresh page at this size on the start screen, or null and the test is skipped. */
async function visit(t, { width = 390, height = 844 } = {}) {
  if (!chrome) return void t.skip(cannot);
  const page = await openPage(chrome, ROOT, { size: "390", less: true });
  t.after(() => page.close());
  const touches = width < 1100;
  await page.send("Emulation.setTouchEmulationEnabled", { enabled: touches });
  await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: touches });
  await page.load();
  await page.run(TOOLS, IDS);
  await page.still(700);
  page.tapOn = (selector) => page.press(selector, { wait: 900 });
  page.first = (id) => page.sample(id, 900);
  page.flat = (id) => page.tapOn('#strip [data-action="open"][data-id="' + id + '"]');
  page.ask = (id) => page.tapOn('#pages [data-action="panel"][data-id="' + id + '"]');
  page.capsule = () => page.run(() => window.c.capsule());
  page.sheet = () => page.run(() => window.c.sheet());
  page.row = () => page.run(() => window.c.rowSeen());
  page.key = async (name) => {
    const code = { ArrowUp: 38, ArrowDown: 40 }[name];
    for (const type of ["rawKeyDown", "keyUp"]) await page.send("Input.dispatchKeyEvent", { type, key: name, code: name, windowsVirtualKeyCode: code });
    await page.still(900);
  };
  const handle = () => page.run(() => { window.c.$("#grab").focus(); });
  /** Draws the sheet down to its low stop with the keyboard, and back to the middle. */
  // Lead's ruling of 28 December: a test reads the stop the sheet is at before it moves it.
  const stop = () => page.run(() => { const c = window.c.$("#sheet").classList; return c.contains("low") ? "low" : c.contains("tall") ? "full" : "middle"; });
  page.middle = async () => {
    const at = await stop();
    if (at === "middle") return;
    await handle();
    await page.key(at === "low" ? "ArrowUp" : "ArrowDown");
  };
  page.low = async () => {
    await page.middle();
    if ((await stop()) === "middle") { await handle(); await page.key("ArrowDown"); }
    return page.capsule();
  };
  /** Puts the page on a flat with this question, without a press. */
  page.show = async (at, panel) => {
    await page.run((at, panel) => import("/agents/page_link.js").then(({ page }) => page.update({ ...page.get(), at, panel, card: null, notice: null, all: null, keep: { ...page.get().keep, later: true } })), at, panel);
    await page.still(800);
  };
  return page;
}

/** The tour's address with its recorded figures and no listing: a flat whose bedroom side nobody has said. Its id. */
const ADDRESS = () => Promise.all([import("/agents/page_link.js"), import("/js/ui/store.js"), fetch("/recorded_address.json").then((r) => r.json())]).then(([{ page }, store, record]) => {
  let state = store.addText(page.get(), record.address.label.split(",")[0]);
  const id = state.waiting;
  state = store.learned(store.found(state, id, [record.address]), id, record.facts, false, new Date().toISOString().slice(0, 10));
  page.update({ ...state, keep: { ...state.keep, later: true } });
  return id;
});
/** A pasted listing with no address. Its id. */
const PASTE = (text) => Promise.all([import("/agents/page_link.js"), import("/js/ui/store.js")]).then(([{ page }, store]) => {
  const state = store.addText(page.get(), text);
  page.update({ ...state, keep: { ...state.keep, later: true } });
  return state.flats.at(-1).id;
});

const open = (row) => row.items.filter((i) => i.on).map((i) => i.id);
const panelShown = (page) => page.run(() => { const p = window.c.$("#pages .pan:not(#assistant)"); return p && window.c.shown(p) ? p.textContent.replace(/\s+/g, " ") : null; });

/* ---------- the row of questions ---------- */

// BH-084, changed by D-122: nine tiles, three in a row, where the row of questions was.
test("a flat's questions are nine tiles, three in a row, in the lead's order", LIMIT, async (t) => {
  for (const [width, height] of [[390, 844], [320, 568], [1280, 800]]) {
    const page = await visit(t, { width, height });
    if (!page) return;
    for (const id of ["kreuzberg", "marzahn"]) {
      await page.show(id, null);
      const row = await page.row(), at = width + " x " + height + ", " + id;
      assert.deepEqual(row.items.map((i) => i.id), IDS, at);
      QUESTIONS.forEach(([q, words], i) => assert.match(row.items[i].said, new RegExp(words.source.replace(/\$$/, ""), "i"), at + ", " + q));
      row.items.forEach((item, i) => assert.ok(Math.abs(item.top - row.items[i - (i % 3)].top) <= 1, at + ": three in a row"));
      assert.equal(new Set(row.items.map((i) => Math.round(i.top))).size, 3, at + ": three rows");
      assert.ok(row.items.every((i) => i.height >= 44 && i.size >= 14), at + ": 44 px to press, 14 px to read");
      row.items.forEach((item, i) => i % 3 && assert.ok(Math.abs(item.left - row.items[i - 1].right - 8) <= 0.6, at + ": 8 px before " + item.id));
      assert.ok(row.wide <= 0, at + ": no sideways scrolling of the page");
    }
  }
});

// BH-350
test("no tile stands outside the sheet, on a phone and in the panel at the left", LIMIT, async (t) => {
  for (const [width, height] of [[390, 844], [320, 568], [1280, 800]]) {
    const page = await visit(t, { width, height });
    if (!page) return;
    await page.show("kreuzberg", null);
    const row = await page.row(), at = width + " x " + height;
    assert.ok(row.items.every((i) => i.left >= row.sheet.left && i.right <= row.sheet.right), at + ": inside the sheet " + JSON.stringify(row.items.map((i) => [i.left, i.right])));
    assert.ok(row.wide <= 0, at);
  }
});

// BH-084
test("the tiles have no row that scrolls and no fade at an edge", LIMIT, async (t) => {
  for (const [width, height] of [[390, 844], [320, 568], [1280, 800]]) {
    const page = await visit(t, { width, height });
    if (!page) return;
    await page.show("kreuzberg", null);
    assert.deepEqual(await page.run(() => { const s = getComputedStyle(document.querySelector("#pages .nine")); return [s.overflowX, s.maskImage, Boolean(window.c.row())]; }), ["visible", "none", false], width + " px");
  }
});

// BH-084
test("on a low screen every tile stays reachable and opens its answer", LIMIT, async (t) => {
  for (const [width, height] of [[844, 390], [640, 400], [320, 568]]) {
    const page = await visit(t, { width, height });
    if (!page) return;
    await page.show("kreuzberg", null);
    const at = width + " x " + height;
    assert.ok(await page.run(() => Boolean(document.querySelector("#pages .page .nine"))), at + ": they are part of what scrolls");
    for (const id of IDS) {
      await page.ask(id);
      assert.deepEqual(open(await page.row()), [id], at + ": " + id + " is reached and opened");
    }
  }
});

// BH-084
test("the open question's button is the selected one: black, one only, and in view", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  await page.first("kreuzberg");
  for (const id of ["night", "green"]) {
    await page.ask(id);
    const row = await page.row(), item = row.items.find((i) => i.id === id);
    assert.deepEqual(open(row), [id]);
    const [r, g, b] = item.ground.match(/[\d.]+/g).map(Number);
    assert.ok(r + g + b < 150, "selected is black, not amber: " + item.ground);
  }
  await page.flat("marzahn");
  const row = await page.row(), park = row.items.find((i) => i.id === "green");
  assert.ok(park.on && park.left >= row.sheet.left && park.right <= row.sheet.right, "at the next flat the open question is seen in the row " + JSON.stringify(park));
});

/* ---------- the flow: the same question stays open ---------- */

// BH-089, changed by D-122: "a flat opens on Cost" ends.
test("the first flat opens with every tile closed", LIMIT, async (t) => {
  for (const id of ["kreuzberg", "karlshorst", "marzahn"]) {
    const page = await visit(t);
    if (!page) return;
    await page.first(id);
    assert.deepEqual(open(await page.row()), [], id);
    assert.equal(await panelShown(page), null, id + ": no answer is open");
  }
});

// BH-089
test("an added flat opens with every tile closed too, when no question was open", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  await page.run(PASTE, WARM);
  await page.still(900);
  assert.deepEqual(open(await page.row()), []);
  assert.equal(await panelShown(page), null);
});

// BH-089
test("the open question stays open at the next flat, at an added one and after All flats", LIMIT, async (t) => {
  for (const id of ["night", "sun", "work", "safety", "green"]) {
    const page = await visit(t);
    if (!page) return;
    await page.first("kreuzberg");
    await page.ask(id);
    await page.flat("marzahn");
    await sleep(900); // fixed: the assertion is that nothing happens
    assert.deepEqual(open(await page.row()), [id], id + " at the next flat");
    // It stands under its tile, which may be below what the sheet shows: the flat opens at its headline.
    assert.ok(await page.run(() => Boolean(document.querySelector("#pages .nine > .pan"))), id + ": with its answer");
    await page.tapOn('#strip [data-action="list"]');
    await page.flat("marzahn");
    await sleep(900); // fixed: the assertion is that nothing happens
    assert.deepEqual(open(await page.row()), [id], id + " after All flats");
    // Not onto the scam warning: there every tile is closed, and the question waits for the next flat.
    await page.flat("karlshorst");
    await sleep(900); // fixed: the assertion is that nothing happens
    assert.deepEqual(open(await page.row()), [], id + " at the flat with the warning");
    await page.run(PASTE, WARM);
    await sleep(900); // fixed: the assertion is that nothing happens
    assert.deepEqual(open(await page.row()), [id], id + " at a flat that was just added");
  }
});

/** Keeps hold of what the 3D draws. */
const EYE = async () => {
  const T = await import("/js/vendor/three.module.js");
  let scene = null;
  T.Scene.prototype.onBeforeRender = function (renderer, drawn) { if (!renderer.getScissorTest()) scene = drawn; };
  // 0: the house. 1: inside the flat, whose floor plan lies on the calm floor.
  window.into = () => { const pad = scene?.children.find((o) => o.isMesh && o.geometry.parameters?.radius === 900); return !pad ? null : pad.visible ? Math.sqrt(pad.material.opacity) : 0; };
};

// Order of 2 January 2027, part A: from a flat with an open tile to the scam warning, the 3D shows the house.
test("the scam warning's flat opens on its house, whatever tile was open, by tap and by keyboard", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  await page.run(EYE);
  await page.first("kreuzberg");
  const house = async (what) => {
    await sleep(2500); // fixed: the camera is on its way
    assert.deepEqual(open(await page.row()), [], what);
    assert.equal(await page.run(() => window.into()), 0, what + ": the house");
  };
  const inside = async (what) => { await sleep(2500); assert.ok(await page.run(() => window.into()) > 0.99, what + ": the floor plan"); };
  for (const id of ["rooms", "night", "sun", "work"]) {
    await page.ask(id);
    if (id === "rooms") await inside("Kreuzberg");
    await page.flat("karlshorst");
    await house(id + " by tap");
    if (process.env.SHOTS && id === "rooms") await page.shot(process.env.SHOTS + "/karlshorst-after-rooms.png");
    await page.flat("kreuzberg");
    assert.deepEqual(open(await page.row()), [id], id + " is open again at the flat without a warning");
    await page.ask(id);
  }
  // The other way round: a plan he opens at the warning's flat goes along, and goes when he comes back.
  await page.flat("karlshorst");
  await page.ask("rooms");
  await inside("Karlshorst, asked there");
  await page.flat("kreuzberg");
  await inside("Kreuzberg");
  // By keyboard: the arrow keys go along the row of flats, Enter opens.
  await page.run(() => document.querySelector('#strip [data-action="open"][aria-current="true"]').focus());
  const key = async (name, code, text) => { for (const type of ["keyDown", "keyUp"]) await page.send("Input.dispatchKeyEvent", { type, key: name, code: name, windowsVirtualKeyCode: code, ...(type === "keyDown" && text && { text }) }); };
  const order = await page.run(() => [...document.querySelectorAll('#strip .run [data-action="open"]')].map((b) => b.dataset.id));
  const steps = order.indexOf("karlshorst") - order.indexOf("kreuzberg");
  for (let i = 0; i < Math.abs(steps); i++) await key(steps > 0 ? "ArrowRight" : "ArrowLeft", steps > 0 ? 39 : 37);
  await key("Enter", 13, "\r");
  await house("rooms by keyboard");
  assert.deepEqual(page.errors, []);
});

// BH-089
test("the rent check is a row in the Cost panel", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  await page.first("kreuzberg");
  await page.ask("money");
  await page.tapOn('#pages .pan [data-action="panel"][data-id="rent"]');
  assert.match(await panelShown(page) ?? "", /official range/);
});

// BH-089
test("an added flat keeps its address above the row while a question is open", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  const id = await page.run(ADDRESS);
  await page.show(id, "money");
  assert.ok(await page.run(() => {
    const line = [...document.querySelectorAll("#pages .page *")].find((e) => !e.children.length && /Karl-Marx-Allee|\d{5} /.test(e.textContent) && !e.closest(".pan") && window.c.shown(e));
    return Boolean(line) && line.getBoundingClientRect().top < window.c.chips()[0].getBoundingClientRect().top;
  }));
});

// BH-089, BH-035
test("as today: a scam flat's warning is seen when it opens, also from an open question", LIMIT, async (t) => {
  for (const text of SCAMS) {
    const page = await visit(t);
    if (!page) return;
    const id = await page.run(PASTE, text);
    await page.show("kreuzberg", "night");
    await page.flat(id);
    assert.ok(await page.run(() => [...document.querySelectorAll("#pages h2, #pages p, #pages b")].some((e) => /don't send (it|your id)|pay nothing|don't pay/i.test(e.textContent) && window.c.shown(e) && e.getBoundingClientRect().bottom <= innerHeight)), text);
  }
});

/* ---------- the capsule ---------- */

/** The capsule at this flat with this question, drawn down from the middle. */
async function lowAt(page, at, panel) {
  await page.show(at, panel);
  const cap = await page.low();
  assert.ok(cap, at + ", " + panel + ": a capsule of 72 px");
  return cap;
}

// BH-086
test("the low stop is a floating capsule, 72 px high, round at its ends, and the round ask button of 72 px stands beside it", LIMIT, async (t) => {
  for (const [width, height] of [[390, 844], [320, 568], [820, 1180]]) {
    const page = await visit(t, { width, height });
    if (!page) return;
    await page.first("kreuzberg");
    const cap = await page.low(), at = width + " x " + height;
    assert.ok(cap, at + ": a capsule");
    assert.ok(Math.abs(cap.height - 72) <= 1, at + ": " + cap.height);
    assert.ok(cap.radius >= 36, at + ": half its height, " + cap.radius);
    assert.ok(cap.left >= 8 && cap.H - cap.bottom >= 8, at + ": it floats, clear of the edges " + JSON.stringify([cap.left, cap.bottom, cap.H]));
    const asks = await page.run(() => window.c.askButtons());
    assert.equal(asks.length, 1, at + ": one ask button");
    const [ask] = asks;
    assert.ok(Math.abs(ask.width - 72) <= 1 && Math.abs(ask.height - 72) <= 1 && ask.radius >= 36, at + ": 72 px and round " + JSON.stringify(ask));
    assert.ok(Math.abs(ask.bottom - cap.bottom) <= 1, at + ": on one line with the capsule");
    assert.ok(ask.left - cap.right >= 8 && ask.right <= width - 8, at + ": beside it, not touching " + JSON.stringify([cap.right, ask.left, ask.right]));
    assert.ok((await page.sheet()).sideways <= 0, at);
  }
});

// BH-086
test("the capsule and the ask button keep clear of the safe area", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  try { await page.send("Emulation.setSafeAreaInsetsOverride", { insets: { bottom: 34 } }); } catch { return t.skip("this Chrome cannot set a safe area"); }
  await page.first("kreuzberg");
  const cap = await page.low();
  assert.ok(cap, "a capsule");
  const [ask] = await page.run(() => window.c.askButtons());
  assert.ok(cap.H - cap.bottom >= 34 + 4 && cap.H - ask.bottom >= 34 + 4, JSON.stringify([cap.H - cap.bottom, cap.H - ask.bottom]));
});

// BH-086
test("the ask button beside the capsule opens the question box with the keyboard in it", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  await page.first("kreuzberg");
  assert.ok(await page.low(), "a capsule");
  const [ask] = await page.run(() => window.c.askButtons());
  for (const type of ["mousePressed", "mouseReleased"]) await page.send("Input.dispatchMouseEvent", { type, x: ask.left + 36, y: ask.top + 36, button: "left", clickCount: 1 });
  await page.still(900);
  assert.ok(await page.run(() => document.activeElement?.id === "q" && window.c.shown(document.activeElement)));
});

// BH-086
test("the handle reaches the capsule and leaves it, by drag, by keys and by a tap: it is never closed", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  await page.first("kreuzberg");
  const middle = await page.sheet();
  const grab = (what = "#grab") => page.run((what) => { const g = window.c.$(what), r = g.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; return { x, y, seen: window.c.shown(g) && g.contains(document.elementFromPoint(x, y)) }; }, what);
  const focused = () => page.run(() => document.activeElement?.id);
  const ring = () => page.run(() => getComputedStyle(window.c.$("#capsule")).outlineStyle !== "none");
  const touch = (type, x, y) => page.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  const drag = async (to, what, mid) => {
    const h = await grab(what);
    assert.ok(h.seen, "something to take hold of");
    await touch("touchStart", h.x, h.y);
    for (let i = 1; i <= 6; i++) { await touch("touchMove", h.x, h.y + ((to - h.y) * i) / 6); await sleep(20); if (i === 3) await mid?.(); }
    await touch("touchEnd");
    await page.still(900);
  };
  const atMiddle = async (said) => assert.ok(Math.abs((await page.sheet()).top - middle.top) <= 3 && !(await page.capsule()), said + ": the middle");
  // The keyboard was the last way of input (a flat opened with it): the finger that follows still draws no ring.
  for (const type of ["rawKeyDown", "keyUp"]) await page.send("Input.dispatchKeyEvent", { type, key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
  for (const [way, what] of [["drag", "#grab"], ["flick again", "#capsule"]]) {
    await drag(843, what);
    assert.ok(await page.capsule(), way + ": the capsule");
    assert.ok(!(await grab()).seen, way + ": without the handle");
    assert.equal(await focused(), "capsule", way + ": the focus is on the capsule");
    assert.equal(await ring(), false, way + ": no focus ring after a finger");
  }
  const low = await page.sheet();
  await drag(middle.top, "#capsule", async () => {
    if (process.env.MIDSHOT) await page.shot(process.env.MIDSHOT);
    const now = await page.sheet();
    assert.ok(now.top < low.top - 20 && (await grab()).seen, "in the middle of the drag the sheet is seen and follows the finger " + JSON.stringify([low.top, now.top]));
  });
  await atMiddle("drawn up");
  assert.ok((await grab()).seen, "the handle is back");
  await page.low();
  await page.key("ArrowDown");
  await sleep(900); // fixed: the assertion is that nothing happens
  assert.ok(await page.capsule(), "lower than the capsule there is nothing");
  assert.equal(await focused(), "capsule", "arrow down: the focus is on the capsule");
  assert.ok(await ring(), "arrow down: the focus ring is there");
  await page.middle();
  await atMiddle("arrow up");
  await page.low();
  const h = await grab("#capsule");
  await touch("touchStart", h.x, h.y);
  await sleep(40);
  await touch("touchEnd");
  await page.still(900);
  await atMiddle("a tap on the capsule");
  assert.ok((await grab()).seen, "the handle is back");
});

// BH-086
test("as today: a screen wider than high has no capsule, its panel at the left stays", LIMIT, async (t) => {
  for (const [width, height] of [[1280, 800], [844, 390]]) {
    const page = await visit(t, { width, height });
    if (!page) return;
    await page.first("kreuzberg");
    assert.ok(await page.run(() => !window.c.shown(window.c.$("#grab"))), "no handle");
    assert.equal(await page.capsule(), null, width + " x " + height);
    assert.ok((await page.sheet()).height > height * 0.8);
  }
});

/** A capsule has a small picture, one big line and one small line, whole and at least 14 px. */
function shaped(cap, at) {
  assert.equal(cap.lines.length, 2, at + ": two lines, " + JSON.stringify(cap.lines));
  assert.equal(cap.big, cap.lines[0].said, at + ": the big line stands first");
  assert.ok(cap.lines[0].size > cap.lines[1].size, at + ": big over small " + JSON.stringify(cap.lines));
  assert.ok(cap.smallest >= 14, at + ": " + cap.smallest);
  assert.deepEqual(cap.cut, [], at + ": no cut text");
  assert.ok(cap.picture && cap.pictureBox <= 72, at + ": a small picture before the words");
}

// BH-086
test("Cost: a small donut and About with the month, while a part of it is an average", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  for (const [id, figure] of [["kreuzberg", "About 1,318 €"], ["marzahn", "About 700 €"]]) {
    await page.middle();
    const cap = await lowAt(page, id, "money");
    shaped(cap, id);
    assert.equal(cap.big, figure, id);
    assert.match(cap.picture, /<circle|conic-gradient/, id + ": a donut");
  }
});

// BH-086
test("Cost from the listing's warm rent says no About, and without a figure there is no number", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  const warm = await page.run(PASTE, WARM), bare = await page.run(PASTE, BARE);
  let cap = await lowAt(page, warm, "money");
  assert.equal(cap.big, "800 €", "the figure of the listing, as it is");
  await page.middle();
  cap = await lowAt(page, bare, "money");
  // 300 € is the cold rent and is said as that (2 January): no month is made of it.
  assert.equal(cap.big, "300 € cold", cap.said);
  assert.match(cap.said, /charges not known/);
  assert.doesNotMatch(cap.said, /About|a month/, "nothing is invented: " + cap.said);
});

// BH-086
test("Noise: a small scale, and the bedroom's figure with the word quiet", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  for (const [id, figure] of [["kreuzberg", "39 dB"], ["marzahn", "37 dB"]]) {
    await page.middle();
    const cap = await lowAt(page, id, "night");
    shaped(cap, id);
    assert.equal(cap.big, figure + ", quiet", id);
  }
});

// BH-086
test("Noise: a bedroom on the street is not called quiet, and an unknown side shows both figures", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  await page.run(() => Promise.all([import("/agents/page_link.js"), import("/js/ui/store.js")]).then(([{ page }, store]) => {
    const state = page.get();
    page.update({ ...state, flats: state.flats.map((f) => (f.id === "kreuzberg" ? { ...f, got: { ...f.got, side: { value: "street", source: "visitor" } }, facts: { ...f.facts, night_db: { ...f.facts.night_db, value: 60 } } } : f)) });
  }));
  let cap = await lowAt(page, "kreuzberg", "night");
  assert.match(cap.big, /^60 dB/);
  assert.doesNotMatch(cap.said, /quiet/i);
  await page.middle();
  const id = await page.run(ADDRESS);
  const both = await page.run((id) => Promise.all([import("/agents/page_link.js"), import("/js/ui/views/city.js")]).then(([{ page }, city]) => city.tileWords(page.get().flats.find((f) => f.id === id), "night").value), id);
  const figures = both.match(/\d+/g);
  assert.equal(figures?.length, 2, "premise: two walls, no side known: " + both);
  cap = await lowAt(page, id, "night");
  for (const db of figures) assert.match(cap.said, new RegExp("\\b" + db + "\\b"), "both figures: " + cap.said);
  assert.doesNotMatch(cap.big, /quiet/i);
});

// BH-086
test("Sun: two bars and the hours", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  for (const [id, hours] of [["kreuzberg", "0.4 h"], ["marzahn", "1.3 h"]]) {
    await page.middle();
    const cap = await lowAt(page, id, "sun");
    shaped(cap, id);
    assert.ok(cap.said.includes(hours), id + ": " + cap.said);
    assert.ok(cap.shapes >= 2, id + ": two bars");
  }
});

// BH-086
test("Rooms: a small plan and the count of rooms", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  for (const [id, rooms] of [["kreuzberg", /3 rooms/], ["marzahn", /4 rooms/]]) {
    await page.middle();
    const cap = await lowAt(page, id, "rooms");
    shaped(cap, id);
    assert.match(cap.big, rooms, id);
  }
});

// BH-086, BH-006
test("Rooms: a storage room is not counted", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  await page.run(() => import("/agents/page_link.js").then(({ page }) => page.update({ ...page.get(), plans: { ...page.get().plans, marzahn: { rooms: ["Wohnzimmer", "Küche", "Abstellraum", "Abstellkammer", "Storage room"].map((name, id) => ({ id, name })) } } })));
  const cap = await lowAt(page, "marzahn", "rooms");
  assert.match(cap.big, /^1 room$/);
});

// BH-086
test("Way: the line's badge and the minutes", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  for (const [id, minutes, line] of [["kreuzberg", "13 min", "U8"], ["marzahn", "28 min", "S7"]]) {
    await page.middle();
    const cap = await lowAt(page, id, "work");
    assert.equal(cap.big, minutes, id);
    assert.ok(cap.picture.includes(">" + line), id + ": the badge " + line + " stands as the picture, " + cap.said);
    assert.equal(cap.lines.length, 2, id + ": one big line, one small line");
    assert.ok(cap.smallest >= 14 && !cap.cut.length, id);
  }
});

// BH-086
test("Safety: a small bar and the times of Berlin's rate", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  for (const [id, times] of [["kreuzberg", "2.4× Berlin"], ["marzahn", "1.05× Berlin"]]) {
    await page.middle();
    const cap = await lowAt(page, id, "safety");
    shaped(cap, id);
    assert.equal(cap.big, times, id);
  }
});

// BH-086
test("Groceries, Kitas and Park answer with their own figure", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  for (const [panel, figure] of [["food", "151 m"], ["kids", "19 Kitas"], ["green", "233 m"]]) {
    await page.middle();
    const cap = await lowAt(page, "kreuzberg", panel);
    shaped(cap, panel);
    assert.ok(cap.big.includes(figure), panel + ": " + cap.said);
  }
});

// BH-086
test("the capsule answers the question that is open, each with its own picture, also after a press on the row", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  await page.first("kreuzberg");
  const pictures = new Set(), said = new Set();
  for (const id of ["money", "night", "sun", "rooms", "work", "safety"]) {
    await page.ask(id);
    const cap = await page.low();
    assert.ok(cap, id);
    pictures.add(cap.picture);
    said.add(cap.said);
    await page.middle();
    assert.deepEqual(open(await page.row()), [id], id + ": back at the middle the question is still open");
  }
  assert.deepEqual([pictures.size, said.size], [6, 6]);
});

/* ---------- a scam flat ---------- */

// BH-087
test("a scam flat's capsule says Don't pay. Don't send your ID. at every question, and never a number", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  for (const text of SCAMS) {
    const id = await page.run(PASTE, text);
    for (const panel of [null, ...IDS, "rent"]) {
      await page.middle();
      const cap = await lowAt(page, id, panel);
      assert.ok(cap.said.replace(/’/g, "'").includes(SCAM), panel + ": " + cap.said);
      assert.doesNotMatch(cap.said, /\d/, panel + ": " + cap.said);
      assert.ok(Math.abs(cap.height - 72) <= 1 && cap.smallest >= 14 && !cap.cut.length, panel + ": whole, in 72 px");
    }
  }
});

// BH-087
test("a scam flat's words fit the capsule on a small phone, without a number", LIMIT, async (t) => {
  const page = await visit(t, { width: 320, height: 568 });
  if (!page) return;
  const id = await page.run(PASTE, SCAMS[0]);
  const cap = await lowAt(page, id, "money");
  assert.ok(cap.said.replace(/’/g, "'").includes(SCAM), cap.said);
  assert.doesNotMatch(cap.said, /\d/);
  assert.deepEqual(cap.cut, []);
});

// BH-087, BH-036
test("a flat with only a soft sign, or an honest one, keeps its figure and gets no scam words", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  for (const text of [SOFT, WARM]) {
    const id = await page.run(PASTE, text);
    await page.middle();
    const cap = await lowAt(page, id, "money");
    assert.equal(cap.big, "800 €", text);
    assert.doesNotMatch(cap.said, /don't pay|your ID/i);
  }
});

// BH-087. Lead's ruling of 28 December: the sample with a hard sign is tested for the warning on every question.
test("the Karlshorst sample's capsule says the warning at every question, and never a number", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  for (const panel of [null, ...IDS, "rent"]) {
    const cap = await lowAt(page, "karlshorst", panel);
    assert.ok(cap.said.replace(/’/g, "'").includes(SCAM), panel + ": " + cap.said);
    assert.doesNotMatch(cap.said, /\d/, panel + ": " + cap.said);
  }
});

// BH-086
test("no capsule line is cut on a small phone, at any question of an honest sample or an address alone", LIMIT, async (t) => {
  const page = await visit(t, { width: 320, height: 568 });
  if (!page) return;
  for (const id of ["kreuzberg", "marzahn", await page.run(ADDRESS)]) {
    for (const panel of IDS) assert.deepEqual((await lowAt(page, id, panel)).cut, [], id + " " + panel);
  }
});

// BH-089, BH-022. Lead's ruling of 28 December: with Cost open the headline is out of view, so the rent row says it.
test("a rent above the official range is still said on the screen while Cost is open", LIMIT, async (t) => {
  for (const [width, height] of [[390, 844], [320, 568], [1280, 800]]) {
    const page = await visit(t, { width, height });
    if (!page) return;
    await page.first("kreuzberg");
    // BH-354: the sentence stands under the headline.
    assert.match(await page.run(() => window.c.$("#pages .lead").textContent), /above the official range/, "premise");
    await page.ask("money");
    const row = await page.run(() => { const e = window.c.$('#pages .pan [data-id="rent"]'); e.scrollIntoView({ block: "center" }); return window.c.shown(e) && e.innerText.replace(/\s+/g, " "); });
    assert.match(row || "", /€ above.*official range/i, width + " x " + height);
  }
});

/* ---------- the checker's findings, repair round 1 ---------- */

/** "Ask the owner" under "Can I register here?": it opens the owner's card (BH-314, BH-325). */
const OWNER_CARD = '#pages [data-action="register-owner"]';
/** Is the flat's headline there to be read on the screen? */
const headline = (page) => page.run(() => { const h = window.c.$("#pages .lead h2"); return h && window.c.shown(h) ? h.textContent : ""; });

// BH-089
test("a flat the owner says is let shows those words when it opens, after the reply is read", LIMIT, async (t) => {
  const page = await visit(t, { width: 375, height: 812 });
  if (!page) return;
  await page.first("kreuzberg");
  // the reply field stands on the flat's page (BH-326), and what was read is ticked off by his yes (picture 18)
  await page.run(() => { const box = window.c.$("#reply"), fold = box.closest("details"); if (fold) fold.open = true; box.value = "Nein, leider schon vergeben"; });
  await page.tapOn('#pages [data-action="read"]');
  await page.tapOn('#pages [data-action="heard"][data-id="yes"]');
  await page.flat("marzahn");
  await page.flat("kreuzberg");
  assert.match(await headline(page), /Already taken\. Leave this one\./);
});

// BH-089, BH-022. Lead's ruling of 28 December 20:52: a headline that warns or says what to do is never hidden from view.
test("a flat that is out keeps its words at every question, let or not theirs, on every size", LIMIT, async (t) => {
  for (const [width, height] of [[320, 568], [390, 844], [1280, 800]]) {
    for (const [knows, words] of [[undefined, /Already taken\. Leave this one\./], [false, /Not theirs\. Leave this one\./]]) {
      const page = await visit(t, { width, height });
      if (!page) return;
      await page.run((knows) => import("/agents/page_link.js").then(({ page }) => {
        const state = page.get();
        page.update({ ...state, flats: state.flats.map((f) => (f.id === "kreuzberg" ? { ...f, got: { ...f.got, genuine: { value: "no", date: "2026-12-28", by: "the owner" } }, ...(knows === false && { company: { ...f.company, knows } }) } : f)) });
      }), knows);
      for (const panel of ["money", "night", "rooms", "rent"]) {
        await page.show("kreuzberg", panel);
        await sleep(800); // fixed: the assertion is that nothing happens
        assert.match(await headline(page), words, width + " x " + height + " " + panel);
      }
    }
  }
});

// BH-089, BH-022. The same ruling: what to do stays; only a plain summary of good facts makes room, on a low screen.
test("a headline that says what to do stays with a panel open; a plain summary makes room only on a low screen", LIMIT, async (t) => {
  for (const [width, height, low] of [[320, 568, true], [390, 844, false], [1280, 800, false]]) {
    const page = await visit(t, { width, height });
    if (!page) return;
    const id = await page.run(ADDRESS);
    await page.show(id, "money");
    assert.match(await headline(page), /where is the bedroom\?/i, width + " x " + height);
    await page.show("marzahn", "money");
    const all = await page.run(() => window.c.$("#pages .lead h2").textContent);
    assert.match(all, /^Sleep in the quiet/, "premise");
    assert.equal(await headline(page), low ? "" : all, width + " x " + height);
  }
});

// BH-089, BH-022. The same ruling for every question of the row: Rooms, too, keeps the headline, the address and the facts in the
// page. A plain summary is hidden from view only on a low screen.
test("every question's panel, Rooms too, keeps a plain summary on a screen with room and in the page on a low one", LIMIT, async (t) => {
  for (const [width, height, low] of [[320, 568, true], [390, 844, false], [1280, 800, false]]) {
    const page = await visit(t, { width, height });
    if (!page) return;
    await page.show("marzahn", null);
    const lead = () => page.run(() => [...document.querySelectorAll("#pages .lead :is(h2, .sub)")].map((e) => e.textContent));
    const all = await lead();
    assert.match(all[0], /^Sleep in the quiet/, "premise");
    assert.ok(all.length >= 2, "premise: the headline and a line under it");
    for (const panel of [...IDS, "rent"]) {
      await page.show("marzahn", panel);
      await sleep(800); // fixed: the assertion is that nothing happens
      assert.deepEqual(await lead(), all, width + " x " + height + " " + panel);
      assert.equal(await headline(page), low ? "" : all[0], width + " x " + height + " " + panel);
    }
  }
});

// BH-089
test("after the company card, Do not send and Send it leave the line that says what happened in view", LIMIT, async (t) => {
  for (const [answer, line] of [["decline", /Nothing was sent/], ["send", /./]]) {
    const page = await visit(t);
    if (!page) return;
    await page.show("kreuzberg", null);
    await page.tapOn(OWNER_CARD);
    await page.press('#pages [data-action="consent-' + (answer === "send" ? "yes" : "no") + '"]', { wait: 100 });
    const seen = await page.run(() => [...document.querySelectorAll("#pages :is(.asking, [role=status]), #isle.on")].filter((e) => e.id === "isle" || window.view.inside(window.view.line(e))).map((e) => e.textContent).join(" ")); // the pill at the top is on the screen too
    assert.match(seen, line, answer);
  }
});

// BH-089
test("the question pressed last stays open, also when an owner's panel was open at the change of flat", LIMIT, async (t) => {
  // one owner's panel is left on a flat's page: "Really on offer?" (the offered questions open the owner's card, BH-325, BH-326)
  for (const [before, asked, owner] of [["sun", "safety", '[data-action="offer"][data-id="genuine"]'], [null, "night", '[data-action="offer"][data-id="genuine"]'], ["night", "rooms", '[data-action="offer"][data-id="genuine"]']]) {
    const page = await visit(t);
    if (!page) return;
    await page.first("kreuzberg");
    if (before) await page.ask(before);
    await page.flat("marzahn");
    await page.ask(asked);
    await page.tapOn("#pages " + owner);
    await page.flat("kreuzberg");
    await sleep(900); // fixed: the assertion is that nothing happens
    assert.deepEqual(open(await page.row()), [asked], asked + ", after " + owner);
  }
});

// BH-089
test("a panel the visitor closed is no open question: the next flat opens with all closed", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  await page.first("kreuzberg");
  await page.ask("night");
  await page.tapOn('#pages .pan:not(#assistant) .x');
  await page.flat("marzahn");
  assert.deepEqual(open(await page.row()), []);
});

// BH-089. Lead's ruling of 28 December 20:52: an owner's panel changes nothing, also when it is closed.
test("an owner's panel, closed again, leaves the question that was open before it", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  await page.first("kreuzberg");
  await page.ask("night");
  await page.tapOn('#pages [data-action="offer"][data-id="genuine"]');
  await page.tapOn('#pages .pan:not(#assistant) .x');
  await page.flat("marzahn");
  await sleep(900); // fixed: the assertion is that nothing happens
  assert.deepEqual(open(await page.row()), ["night"]);
});

// Lead's ruling of 28 December 20:52, order of 27 December F2: a warning, or what to do, stays on the screen through real presses.
const SEEN = () => {
  const page = document.querySelector("#pages .page"), h = page.querySelector(".lead h2"), row = page.querySelector(".nine"), pan = page.querySelector(".pan:not(#assistant)");
  const box = (e) => e.getBoundingClientRect(), view = box(page), sheet = box(document.querySelector("#sheet"));
  const floor = Math.min(view.bottom, sheet.bottom, innerHeight);
  const whole = (e) => { const r = box(e); return r.top >= view.top - 1 && r.bottom <= floor + 1; };
  const hit = (e, y) => { const r = box(e); return e.contains(document.elementFromPoint(r.left + r.width / 2, y ?? r.top + r.height / 2)); };
  const line = pan && box(pan).top + 24;
  return { words: h.textContent, whole: whole(h), uncovered: whole(h) && hit(h), sticky: getComputedStyle(h).position === "sticky",
    row: whole(row) && box(row).top >= box(h).bottom - 1, first: !!pan && line <= floor && hit(pan, line),
    heights: { view: Math.round(floor - view.top), headline: Math.round(box(h).height), row: Math.round(box(row).height), rowTop: Math.round(box(row).top - view.top) } };
};
const WARNED = [["taken", "kreuzberg", undefined, /Already taken\. Leave this one\./], ["not theirs", "kreuzberg", false, /Not theirs\. Leave this one\./], ["hard signs", "karlshorst", null, /floor that isn't there/]];
const OUT = (knows) => import("/agents/page_link.js").then(({ page }) => {
  const state = page.get();
  page.update({ ...state, flats: state.flats.map((f) => (f.id === "kreuzberg" ? { ...f, got: { ...f.got, genuine: { value: "no", date: "2026-12-28", by: "the owner" } }, ...(knows === false && { company: { ...f.company, knows } }) } : f)) });
});

// BH-089, BH-022
test("real presses on the tiles keep a warning headline whole and uncovered, with the answer in view under it", LIMIT, async (t) => {
  const wrong = [];
  for (const [width, height] of [[320, 568], [390, 844], [1280, 800]]) {
    for (const [name, id, knows, words] of WARNED) {
      const page = await visit(t, { width, height });
      if (!page) return;
      if (knows !== null) await page.run(OUT, knows);
      await page.show(id, null);
      for (const panel of ["money", "night", "rooms"]) {
        await page.ask(panel);
        await sleep(900); // fixed: the assertion is that nothing happens
        const seen = await page.run(SEEN), at = [width, height, name, panel].join(" ");
        assert.match(seen.words, words, at);
        // pressing the open question shuts it: then there is no panel to see
        const shut = await page.run((panel) => document.querySelector('#pages [data-id="' + panel + '"]').getAttribute("aria-pressed") !== "true", panel);
        if (!seen.uncovered || (!shut && !seen.first)) wrong.push(at + " " + JSON.stringify({ ...seen, words: undefined }));
      }
    }
  }
  assert.deepEqual(wrong, []);
});

// BH-089
test("as today: a plain summary does not stick, and the opened answer comes into view", LIMIT, async (t) => {
  for (const [width, height] of [[320, 568], [390, 844], [1280, 800]]) {
    const page = await visit(t, { width, height });
    if (!page) return;
    // Kreuzberg's rent above the range stands before a plain summary: its Cost panel says it (the rent row)
    for (const [id, panel] of ["marzahn", "kreuzberg"].flatMap((id) => ["money", "night", "rooms"].map((panel) => [id, panel]))) {
      if (panel === "money") await page.show(id, null);
      await page.ask(panel);
      await sleep(900); // fixed: the assertion is that nothing happens
      const seen = await page.run(SEEN), at = [width, height, id, panel].join(" ");
      assert.match(seen.words, /Sleep in the quiet/, at);
      assert.equal(seen.sticky, false, at);
      // BH-350: whole above the floor, or at the top of the room when it is higher than that.
      const pan = await page.run(() => { const p = document.querySelector("#pages .page"), r = document.querySelector("#pages .nine > .pan")?.getBoundingClientRect(), v = p.getBoundingClientRect(); return r && { top: r.top - v.top, below: r.bottom - v.bottom, high: r.height - v.height }; });
      if (pan) assert.ok(pan.top >= -1 && (pan.high > 0 || pan.below <= 1), at + ": " + JSON.stringify(pan));
    }
  }
});

/* ---------- review round 1 of pull request 69 ---------- */

/** Is the flat's headline whole on the screen, with nothing over it? */
const headWhole = (page) => page.run(() => { const h = document.querySelector("#pages .lead h2"), r = h.getBoundingClientRect(); return [r.top + 3, r.bottom - 3].every((y) => h.contains(document.elementFromPoint(r.left + 20, y))) && window.c.shown(h); });

// BH-089
test("a question to the assistant keeps the open question: the next flat shows it again", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  await page.first("kreuzberg");
  await page.ask("night");
  await page.flat("marzahn");
  const submit = () => page.run(() => { const box = document.querySelector("#q"); box.value = "Would my grandmother like living here, do you think?"; box.dispatchEvent(new Event("input", { bubbles: true })); box.form.requestSubmit(); });
  await submit();
  await page.still(900);
  if (await page.run(() => document.querySelector("#assistant").hidden)) await submit(); // without a key the line about the model comes first
  await page.still(900);
  assert.equal(await page.run(() => document.querySelector("#assistant").hidden), false, "premise: the question was asked");
  await page.flat("karlshorst");
  await page.flat("kreuzberg");
  await sleep(900); // fixed: the assertion is that nothing happens
  assert.deepEqual(open(await page.row()), ["night"]);
});

// BH-089, BH-084
test("after a reload a kept flat opens with every tile closed", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  const id = await page.run(ADDRESS);
  await page.show(id, "money");
  await page.run(() => import("/agents/page_link.js").then(({ page }) => page.update({ ...page.get(), keep: { on: true } })));
  await sleep(500); // the kept flat is written to the store late
  await page.load();
  await page.run(TOOLS, IDS);
  await page.still(1200);
  assert.deepEqual(open(await page.row()), []);
  assert.equal(await panelShown(page), null);
});

// BH-089
test("an assistant's answer does not hide a headline that warns or says what to do", LIMIT, async (t) => {
  for (const [knows, words] of [[undefined, /Already taken/], [false, /Not theirs/]]) {
    const page = await visit(t);
    if (!page) return;
    await page.run((knows) => import("/agents/page_link.js").then(({ page }) => {
      const state = page.get();
      page.update({ ...state, flats: state.flats.map((f) => (f.id === "kreuzberg" ? { ...f, got: { ...f.got, genuine: { value: "no", date: "2026-12-28", by: "the owner" } }, ...(knows === false && { company: { ...f.company, knows } }) } : f)) });
    }), knows);
    await page.show("kreuzberg", null);
    await page.run(ANSWER, "Is there a lift?", null);
    await sleep(600); // fixed: the assertion is that nothing happens
    assert.match(await headline(page), words);
    assert.ok(await headWhole(page), String(words) + ": nothing over it");
    assert.equal(await page.run(() => document.querySelector("#assistant").hidden), false, "premise: the answer shows");
  }
});

/** An answer of the assistant as the runtime leaves it in its panel: with a consent card where one is asked for. No model runs. */
const ANSWER = (question, card) => import("/js/ui/assistant.js").then(({ AssistantMount }) => {
  const one = AssistantMount.answers.begin(question), node = document.createElement("div");
  node.className = card ? "ns-msg ns-consent" : "ns-msg";
  node.innerHTML = card
    ? '<div class="ns-consent-title">Contact Lindenhof Homes on your behalf?</div><div class="ns-consent-sub">lindenhof.example</div><div class="ns-consent-req">' + card + '</div><div class="ns-consent-stays">Only this is sent. Other flats, @ and numbers of three digits or more stay here.</div><div class="ns-consent-actions"><button data-d="allow">Allow</button><button class="ghost" data-d="decline">Cancel</button></div>'
    : "<p>I do not know.</p>";
  one.host.append(node);
  one.words = card ? null : node;
  AssistantMount.answers.paint();
  AssistantMount.answers.rest();
});
const LONG = "About flat WS-101: I have two kids, a cargo bicycle and a small old dog that does not like stairs. Would this place work for us, and is there a room to keep the bicycle in at night?";

/** The buttons of the consent card: whole in the page above the question box, and nothing over them. */
const BUTTONS = () => [...document.querySelectorAll('#pages [data-action="send"], #pages [data-action="decline"], #ask-card [data-action^="consent-"], #pages .ns-consent-actions button')]
  .filter((b) => b.getClientRects().length).map((b) => {
    const r = b.getBoundingClientRect(), foot = b.closest(".page").getBoundingClientRect().bottom, dock = document.querySelector("#dock");
    // Where the page's foot fades out, over its last 44 px (page.css, .page.more), a button does not rest in it.
    const fade = getComputedStyle(b.closest(".page")).maskImage === "none" ? 0 : 44;
    const top = dock && +getComputedStyle(dock).opacity > 0 && getComputedStyle(dock).visibility === "visible" && getComputedStyle(dock).display !== "none" && dock.offsetHeight ? Math.min(foot, dock.getBoundingClientRect().top) : foot;
    // Its left end, its middle and its right end: a button of 72 px beside the box once lay on one end only.
    const points = [[r.left + 4, r.top + r.height / 2], [r.left + r.width / 2, r.top + 3], [r.left + r.width / 2, r.bottom - 3], [r.right - 4, r.top + r.height / 2]];
    return { said: b.textContent, below: Math.round(r.bottom - Math.min(top, foot - fade, innerHeight)), hit: points.map(([x, y]) => b.contains(document.elementFromPoint(x, y))).join() === "true,true,true,true" };
  });
/** Scrolls the sheet to the end of the assistant's card: what is scrolled to is at the foot, nothing of the card comes after it. */
const TO_END = () => { const card = document.querySelector("#pages .ns-consent"), p = card.closest(".page"); p.scrollTop += card.getBoundingClientRect().bottom - p.getBoundingClientRect().bottom + parseFloat(getComputedStyle(p).paddingBottom); };
const whole = async (page, at) => {
  const buttons = await page.run(BUTTONS);
  assert.equal(buttons.length, 2, at + ": two buttons");
  for (const b of buttons) assert.ok(b.below <= 0 && b.hit, at + ": " + JSON.stringify(b));
  assert.deepEqual(await page.run(TITLE), { above: 0, hit: true }, at + ": the card's title is read");
  assert.deepEqual(await page.run(OVER), [], at + ": printed over the card");
};
/** The card's title: not scrolled out above its page, and nothing over its first and its last line. */
const TITLE = () => {
  let title = document.querySelector("#pages .ns-consent-title") ?? document.querySelector("#ask-card h3");
  if (!title) for (title = document.querySelector('#pages [data-action="send"]').previousElementSibling; !(title.firstElementChild?.tagName === "B" && title.textContent.trim().endsWith("?")); ) title = title.previousElementSibling;
  const r = title.getBoundingClientRect(), view = title.closest(".page").getBoundingClientRect();
  return { above: Math.max(0, Math.round(view.top - r.top)), hit: [r.top + 4, r.bottom - 4].every((y) => title.contains(document.elementFromPoint(r.left + 8, y))) };
};
/** What is hit instead of the card, on a grid over the part of it that its page shows: the headline, the ask button, the box. */
const OVER = () => {
  let card = document.querySelector('#pages .ns-consent') ?? document.querySelector('#ask-card'), from = card;
  if (!card) { // the page's card is the end of its panel: from its "Ask ...?" line on, what is above it has been read
    const send = document.querySelector('#pages [data-action="send"]');
    card = send.closest(".pan");
    for (from = send.previousElementSibling; !(from.firstElementChild?.tagName === "B" && from.textContent.trim().endsWith("?")); ) from = from.previousElementSibling;
  }
  const r = card.getBoundingClientRect(), view = card.closest(".page").getBoundingClientRect(), found = new Set();
  const top = Math.max(from.getBoundingClientRect().top, view.top) + 4, bottom = Math.min(r.bottom, view.bottom, innerHeight) - 2; // 4: its own top padding, no words; the longest card at 320x568 is 2 px taller than the room under the headline
  for (let y = top; y <= bottom; y += 6) for (let x = r.left + 24; x <= r.right - 24; x += 16) { // 24: past the rounded corners
    const hit = document.elementFromPoint(x, y);
    if (hit && !card.contains(hit)) found.add((hit.id || hit.className || hit.tagName) + " " + hit.textContent.trim().slice(0, 30));
  }
  return [...found];
};

// BH-089
test("a consent card's buttons are whole above the question box on a phone, its ground opaque, the warning headline whole", LIMIT, async (t) => {
  for (const [width, height] of [[390, 844], [320, 568]]) {
    for (const id of ["kreuzberg", "karlshorst"]) {
      for (const card of [null, "Is there a lift?", LONG]) {
        const page = await visit(t, { width, height });
        if (!page) return;
        const at = [width, id, card === null ? "the page's card" : card.length].join(" ");
        await page.show(id, null);
        if (card === null) await page.tapOn(OWNER_CARD);
        else await page.run(ANSWER, card, card);
        await page.still(900);
        // At 320 karlshorst the long card (349 px) is taller than its room (344 px): it is read first, its buttons are scrolled to.
        if (at === "320 karlshorst 181") {
          assert.deepEqual(await page.run(TITLE), { above: 0, hit: true }, at + ": the card's title is read");
          assert.deepEqual(await page.run(OVER), [], at + ": printed over the card");
          await page.run(TO_END);
          await sleep(400); // the scroll to the end comes late
          const buttons = await page.run(BUTTONS);
          assert.equal(buttons.length, 2, at + ": two buttons");
          for (const b of buttons) assert.ok(b.below <= 0 && b.hit, at + ": after scrolling " + JSON.stringify(b));
        } else await whole(page, at);
        const ground = await page.run(() => getComputedStyle(document.querySelector('#pages .ns-consent') ?? document.querySelector('#ask-card')).backgroundColor);
        assert.match(ground, /^rgb\(/, at + ": opaque " + ground);
        if (id === "karlshorst") assert.ok(await headWhole(page), at + ": the headline");
        if (card !== null) continue;
        await page.tapOn('#pages [data-action="consent-no"]');
        assert.equal(await page.run(() => window.c.$("#sheet").classList.contains("carded")), false, at + ": the card is gone, the sheet is down");
      }
    }
  }
});

/** The kit's own style sheet, as the runtime puts it into the page when it mounts (runtime/ui.js). */
const KIT = () => Promise.all([fetch("/runtime/ui.js").then((r) => r.text()), import("/runtime/cruse-render.js")]).then(([js, { PRESENTATION_CSS }]) => {
  document.head.appendChild(document.createElement("style")).textContent = PRESENTATION_CSS + js.match(/const BASE_CSS = PRESENTATION_CSS \+ `([\s\S]*?)`;/)[1];
});
/** An assistant's consent card as it really arrives: into the unseen thread, then AssistantMount.focusConsentCard(). No rest(). */
const ARRIVE = (question, begun) => import("/js/ui/assistant.js").then(({ AssistantMount }) => {
  let thread = document.querySelector("#ns-msgs");
  if (!begun) {
    thread = document.body.appendChild(Object.assign(document.createElement("div"), { id: "ns-msgs", hidden: true }));
    AssistantMount.answers.watch(thread, null);
    AssistantMount.answers.begin(question);
  }
  const card = document.createElement("div");
  card.className = "ns-msg ns-consent";
  card.innerHTML = '<div class="ns-consent-title">Contact Lindenhof Homes on your behalf?</div><div class="ns-consent-sub">lindenhof.example</div><div class="ns-consent-req">' + question + '</div><div class="ns-consent-stays">Only this is sent. Other flats, @ and numbers of three digits or more stay here.</div><div class="ns-consent-actions"><button data-d="allow">Allow</button><button class="ghost" data-d="decline">Cancel</button></div>';
  thread.append(card);
  AssistantMount.focusConsentCard();
});
const asks = (page) => page.run(() => getComputedStyle(window.c.$("#askround")).display !== "none");

// BH-086, BH-089
test("an assistant's card that arrives while the sheet is low raises it: both buttons whole, no ask button over them", LIMIT, async (t) => {
  for (const [width, height] of [[390, 844], [320, 568]]) {
    for (const id of ["kreuzberg", "karlshorst"]) {
      for (const question of ["Really on offer?", "Pets allowed?", LONG]) {
        const page = await visit(t, { width, height });
        if (!page) return;
        const at = [width, id, question.length].join(" ");
        await page.show(id, null);
        await page.low();
        assert.equal(await low(page), true, at + ": premise");
        await page.run(ARRIVE, question);
        await page.still(900);
        assert.equal(await low(page), false, at + ": raised");
        // The one card here that is taller than its room is read first: its buttons are scrolled to.
        if (at === "320 karlshorst 181") {
          assert.deepEqual(await page.run(TITLE), { above: 0, hit: true }, at + ": the card's title is read");
          await page.run(TO_END);
          await sleep(400); // the scroll to the end comes late
          for (const b of await page.run(BUTTONS)) assert.ok(b.below <= 0 && b.hit, at + ": after scrolling " + JSON.stringify(b));
        } else await whole(page, at);
        assert.equal(await asks(page), false, at + ": no ask button");
        // Answered as the kit answers it (runtime/ui.js): the buttons give way to a line.
        await page.run(() => { document.querySelector("#pages .ns-consent-actions").outerHTML = '<div class="ns-consent-done">Declined</div>'; });
        assert.equal(await asks(page), height < 600, at + ": the ask button is back on a low screen");
      }
    }
  }
});

// BH-086, BH-089
test("while a consent card waits there is no ask button and no low stop; both come back with its answer", LIMIT, async (t) => {
  for (const [width, height] of [[390, 844], [320, 568]]) {
    for (const id of ["kreuzberg", "karlshorst"]) {
      for (const fact of ["register-owner"]) { // the one card a sample's page opens without a listing of its own (BH-325)
        const page = await visit(t, { width, height });
        if (!page) return;
        const at = [width, id, fact].join(" "), ask = '#pages [data-action="' + fact + '"]';
        await page.show(id, null);
        await page.tapOn(ask);
        await page.still(900);
        await whole(page, at);
        assert.equal(await asks(page), false, at + ": no ask button");
        for (let i = 0; i < 2; i += 1) {
          await page.run(() => { window.c.$("#grab").focus(); });
          await page.key("ArrowDown");
          await sleep(900); // fixed: the assertion is that nothing happens
        }
        assert.equal(await low(page), false, at + ": never low");
        await page.tapOn('#pages [data-action="consent-no"]');
        await sleep(900); // fixed: the assertion is that nothing happens
        assert.equal(await asks(page), height < 600, at + ": the ask button is back on a low screen");
        await page.low();
        assert.equal(await low(page), true, at + ": and the low stop");
        assert.equal(await asks(page), true, at);
      }
    }
  }
});

// BH-086, BH-089
test("a consent card that arrives while the focus is on the body rests at its title; its buttons are whole at rest where it fits, else after a scroll", LIMIT, async (t) => {
  for (const [width, height, id, stop, card, tall] of [
    [320, 568, "karlshorst", "middle", LONG, true], [320, 568, "karlshorst", "full", LONG, true],
    [640, 400, "kreuzberg", "middle", LONG, true], [640, 400, "karlshorst", "middle", LONG, true],
    [640, 400, "karlshorst", "middle", null], [390, 844, "karlshorst", "middle", LONG],
  ]) {
    const page = await visit(t, { width, height });
    if (!page) return;
    const at = [width, id, stop, card === null ? "the page's card" : "the assistant's card"].join(" ");
    await page.run(KIT);
    await page.show(id, null);
    if (stop === "full") {
      await page.run(() => { window.c.$("#grab").focus(); });
      await page.key("ArrowUp");
      assert.equal(await page.run(() => window.c.$("#sheet").classList.contains("tall")), true, at + ": premise");
    }
    if (card === null) {
      await page.tapOn(OWNER_CARD);
    } else {
      await page.run(() => document.activeElement?.blur());
      await page.run(ARRIVE, card);
    }
    await page.still(900);
    if (!tall) { await whole(page, at); continue; }
    // A card taller than its room is read first: it stands at its title, and its buttons are scrolled to.
    assert.deepEqual(await page.run(TITLE), { above: 0, hit: true }, at + ": the card's title is read");
    await page.run(TO_END);
    await sleep(400); // the scroll to the end comes late
    for (const b of await page.run(BUTTONS)) assert.ok(b.below <= 0 && b.hit, at + ": after scrolling " + JSON.stringify(b));
  }
});

/** How the assistant's card stands: what sticks in it, whether its sentence and its line end above the buttons, the foot's fade. */
const RESTS = () => {
  const card = document.querySelector("#pages .ns-consent"), page = card.closest(".page");
  const top = card.querySelector(".ns-consent-actions").getBoundingClientRect().top;
  return { sticky: [card, ...card.querySelectorAll("*")].filter((e) => getComputedStyle(e).position === "sticky").map((e) => e.className),
    under: [".ns-consent-req", ".ns-consent-stays"].filter((part) => card.querySelector(part).getBoundingClientRect().bottom > top + 0.5),
    fits: card.offsetHeight <= page.clientHeight - (parseFloat(getComputedStyle(page).scrollPaddingTop) || 0),
    fade: getComputedStyle(page).maskImage !== "none" };
};
const LONGEST = LONG + " The landlord also asks who else will live there, whether we smoke, which floor we would accept, and if the cellar is dry enough for the tools.";
/** A question the assistant is answering: its card is still to come (ARRIVE, with begun). */
const BEGIN = (question) => import("/js/ui/assistant.js").then(({ AssistantMount }) => {
  const thread = document.body.appendChild(Object.assign(document.createElement("div"), { id: "ns-msgs", hidden: true }));
  AssistantMount.answers.watch(thread, null);
  AssistantMount.answers.begin(question);
});

// BH-086, BH-089
test("the exact sentence of an assistant's card is never under its buttons: they follow the text, nothing sticks, and they are whole at rest or at the sheet's end", LIMIT, async (t) => {
  for (const [width, height, id, question] of [
    [640, 400, "karlshorst", LONG], [640, 400, "kreuzberg", LONG], [640, 400, "karlshorst", LONG.slice(0, 65)],
    [320, 568, "karlshorst", LONG], [320, 568, "karlshorst", LONGEST], [390, 844, "karlshorst", LONG],
  ]) {
    for (const how of ["as it arrives", "after his own wheel", "drawn down to the middle"]) {
      const page = await visit(t, { width, height });
      if (!page) return;
      const at = [width, id, question.length, how].join(" ");
      await page.run(KIT);
      await page.show(id, null);
      const wheel = how === "after his own wheel";
      if (wheel) {
        await page.run(BEGIN, question);
        await page.still(600);
        const [x, y] = await page.run(() => { const r = window.c.$("#pages .page").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
        await page.send("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: 0, deltaY: 60 });
        await sleep(400); // the page hears the wheel late
        assert.equal(await page.run(() => import("/js/ui/assistant.js").then(({ AssistantMount }) => Boolean(AssistantMount.answers.running?.his))), true, at + ": premise: the page is his");
      }
      await page.run(ARRIVE, question, wheel);
      await sleep(900); // fixed: the assertion is that nothing happens
      if (how === "drawn down to the middle") {
        await page.run(() => { window.c.$("#grab").focus(); });
        await page.key("ArrowDown");
        assert.equal(await page.run(() => window.c.$("#sheet").classList.contains("tall") || window.c.$("#sheet").classList.contains("low")), false, at + ": premise: the middle");
      }
      const rest = await page.run(RESTS);
      assert.deepEqual([rest.sticky, rest.under], [[], []], at + ": " + JSON.stringify(rest));
      // Where the card fits, nothing is left to do: unless he has put the page somewhere himself.
      if (rest.fits && how === "as it arrives") await whole(page, at);
      const below = (await page.run(BUTTONS)).some((b) => !b.hit);
      if (below || (!rest.fits && how === "as it arrives")) assert.equal(rest.fade, true, at + ": the foot's fade says there is more");
      await page.run(TO_END);
      await sleep(400); // the scroll to the end and the fade come late
      assert.equal((await page.run(RESTS)).fade, false, at + ": no fade at the end");
      const buttons = await page.run(BUTTONS);
      assert.equal(buttons.length, 2, at + ": two buttons");
      for (const b of buttons) assert.ok(b.below <= 0 && b.hit, at + ": at the end " + JSON.stringify(b));
    }
  }
});

// BH-089
test("a consent card's sheet that was drawn down to the middle stays there at a redraw", LIMIT, async (t) => {
  const page = await visit(t, { width: 320, height: 568 });
  if (!page) return;
  await page.show("kreuzberg", null);
  await page.tapOn(OWNER_CARD);
  const short = () => page.run(() => window.c.$("#sheet").classList.contains("short"));
  assert.equal(await page.run(() => window.c.$("#sheet").classList.contains("carded")), true, "premise: full for the card");
  await page.run(() => { window.c.$("#grab").focus(); });
  await page.key("ArrowDown");
  assert.equal(await short(), true, "premise: drawn down");
  await page.run(() => import("/agents/page_link.js").then(({ page }) => page.update({ ...page.get() })));
  await sleep(900); // fixed: the assertion is that nothing happens
  assert.equal(await short(), true);
});

// BH-089
test("the sticking headline does not cover the line after it", LIMIT, async (t) => {
  for (const [width, height] of [[320, 568], [390, 844], [1280, 800]]) {
    const page = await visit(t, { width, height });
    if (!page) return;
    await page.first("karlshorst");
    const [bottom, top] = await page.run(() => [window.c.$("#pages .lead h2").getBoundingClientRect().bottom, window.c.$("#pages .lead .sub").getBoundingClientRect().top]);
    assert.ok(bottom <= top + 0.5, width + " x " + height + ": " + bottom + " over " + top);
  }
});

// BH-089
test("the sticking headline's ground follows the sheet: no white strip on the lavender sheet of Night noise", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  const ground = async (panel) => {
    await page.show("karlshorst", panel);
    return page.run(() => getComputedStyle(window.c.$("#pages .lead h2")).backgroundColor);
  };
  assert.equal(await ground("money"), "rgb(243, 245, 248)");
  assert.equal(await ground("night"), "rgb(198, 201, 218)"); // opaque: nothing that scrolls under it shows
  await ground("money");
  await page.tapOn("#light"); // the round light button makes the night too
  assert.equal(await page.run(() => getComputedStyle(window.c.$("#pages .lead h2")).backgroundColor), "rgb(198, 201, 218)");
});

// BH-086
test("a press on the capsule raises the sheet to the middle, the same question open and the keyboard on the handle", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  await lowAt(page, "marzahn", "sun");
  await page.tapOn("#capsule");
  assert.deepEqual(await page.run(() => { const s = window.c.$("#sheet").classList; return [s.contains("short"), s.contains("low"), document.activeElement?.id]; }), [true, false, "grab"]);
  assert.deepEqual(open(await page.row()), ["sun"]);
});

const low = (page) => page.run(() => window.c.$("#sheet").classList.contains("low"));
// BH-086
test("a low sheet is raised by a panel that is opened", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  await lowAt(page, "marzahn", "sun");
  await page.show("marzahn", "night");
  assert.equal(await low(page), false);
  assert.ok(await panelShown(page), "the answer is seen");
});
// BH-086
test("a low sheet is raised by a new consent card on the same panel", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  await page.show("kreuzberg", null);
  await page.tapOn(OWNER_CARD);
  await page.run(() => import("/agents/page_link.js").then(({ page }) => { window.saved = page.get(); page.update({ ...window.saved, consent: null }); }));
  await page.low();
  assert.equal(await low(page), true, "premise");
  await page.run(() => import("/agents/page_link.js").then(({ page }) => page.update({ ...page.get(), consent: window.saved.consent })));
  await page.still(900);
  assert.equal(await low(page), false);
  await whole(page, "the card is seen");
});

// BH-086
test("All flats at the low stop says how many flats there are", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  await page.show("list", null);
  const cap = await page.low();
  assert.match(cap.said, /^3 flats all flats$/);
});

// BH-350
const NINE_TILES = () => {
  const page = document.querySelector("#pages .page"), sheet = document.querySelector("#sheet"), pan = page.querySelector(".nine > .pan");
  const box = (e) => e.getBoundingClientRect(), tops = [...page.querySelectorAll(".nine > button")].map((b) => Math.round(box(b).top));
  const stuck = page.querySelector("[data-says]~.lead>h2"), round = document.querySelector("#askround");
  const top = box(page).top + (stuck ? stuck.offsetHeight : 0);
  const floor = Math.min(box(page).bottom, innerHeight, getComputedStyle(round).display === "none" ? Infinity : box(round).top);
  return { rows: [...new Set(tops)].map((y) => tops.filter((one) => one === y).length), wide: [page, sheet].map((e) => e.scrollWidth - e.clientWidth),
    seen: pan && { top: Math.round(box(pan).top - top), below: Math.round(box(pan).bottom - floor), room: Math.round(floor - top), high: Math.round(box(pan).height) } };
};
test("BH-350 three tiles in a row, and the opened answer in view", LIMIT, async (t) => {
  const wrong = [];
  for (const [width, height] of [[320, 568], [390, 844], [1280, 800]]) {
    const page = await visit(t, { width, height });
    if (!page) return;
    await page.show("kreuzberg", null);
    for (const id of ["money", "safety", "green"]) { // one of each row
      await page.tapOn(`#pages [data-action="panel"][data-id="${id}"]`);
      await page.still(900);
      const { rows, wide, seen } = await page.run(NINE_TILES), at = `${width} x ${height}, ${id}`;
      if (rows.join() !== "3,3,3" || wide.some((px) => px > 0)) wrong.push(`${at}: rows ${rows}, sideways ${wide}`);
      // whole in view; a panel higher than the room stands with its top at the top of the room
      if (!seen || seen.top < -1 || (seen.high <= seen.room ? seen.below > 1 : seen.top > 16)) wrong.push(`${at}: ${JSON.stringify(seen)}`);
    }
  }
  assert.deepEqual(wrong, []);
});

/* ---------- waiting for an owner's agent ---------- */

/** What moves, as [class, length in ms, state]. */
const moving = (page) => page.run(() => document.getAnimations().filter((a) => a.playState === "running").map((a) => [a.effect?.target?.className, a.effect?.getTiming().duration]));
const motion = (page, value) => page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value }] });
/** The wait as dom.js holds it, without a request: asking, and later answered. */
const wait = (page, state) => page.run((state) => import("/agents/page_link.js").then(({ page }) => page.update({ ...page.get(), wait: { at: "kreuzberg", by: "Lindenhof", shows: "#owner-answer", state, steps: ["Flatwing", "Lindenhof"], since: Date.now() } })), state);
const edge = (page) => page.run(() => [...document.querySelectorAll("#pages .clock, #capsule .clock")].filter((e) => window.c.shown(e.parentElement)).map((e) => ({ done: e.classList.contains("done"), colour: getComputedStyle(e).backgroundColor, share: e.getBoundingClientRect().width / e.offsetWidth })));

// BH-359
test("the edge of the waiting card is a clock of 10 s, green and gone at the answer, and still with reduced motion", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  await page.show("kreuzberg", null);
  await wait(page, "asking");
  assert.deepEqual((await moving(page)).filter(([name]) => name !== "clock"), [], "reduced motion: nothing moves");
  assert.equal((await moving(page)).length, 0, "reduced motion: the clock stands too");
  assert.match(await page.run(() => document.querySelector("#pages .waiting").textContent), /Lindenhof/);
  await motion(page, "no-preference");
  await wait(page, "asking");
  assert.ok((await moving(page)).some(([name, ms]) => name === "clock" && ms === 10_000), JSON.stringify(await moving(page)));
  await sleep(5000);
  assert.deepEqual((await moving(page)).map(([name]) => name), ["clock"], "after 5 s only the clock moves");
  await wait(page, "answered");
  await sleep(100);
  const [done] = await edge(page);
  assert.ok(done.done && done.share > 0.99 && done.colour === "rgb(21, 122, 74)", JSON.stringify(done));
  await sleep(5000);
  assert.equal(await page.run(() => getComputedStyle(document.querySelector("#pages .clock")).visibility), "hidden");
});

// BH-362
test("the sheet stays folded while it waits and when the answer comes; a tap on the capsule opens it", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  await motion(page, "no-preference");
  await page.show("kreuzberg", null);
  await wait(page, "asking");
  assert.equal((await page.low()).said, "Asking Lindenhof You can look around");
  assert.ok((await moving(page)).some(([name]) => name === "clock"), "the clock goes on along the capsule");
  await wait(page, "answered");
  await sleep(1000);
  assert.equal((await page.capsule()).said, "Lindenhof answered Tap to read");
  assert.ok(await page.run(() => document.querySelector("#sheet").classList.contains("low")), "still folded");
  await page.tapOn("#capsule");
  assert.deepEqual(await page.run(() => [...document.querySelector("#sheet").classList].filter((c) => c === "low" || c === "tall")), []);
});

/* ---------- found by tapping the preview, 2 January ---------- */

// BH-089, BH-350: a headline that sticks has nothing cut off under it.
test("no tile is cut off under the sticking headline, whichever tile is tapped", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  await page.first("karlshorst");
  await page.middle();
  await page.run(() => window.c.$("#grab").focus());
  await page.key("ArrowUp");
  for (const id of ["money", "night", "safety", "sun", "work", "green", "money"]) {
    await page.ask(id);
    await sleep(700); // the panel rises to its place
    const cut = await page.run(() => {
      const head = window.c.$("#pages [data-says]~.lead>h2").getBoundingClientRect();
      return [...document.querySelectorAll('#pages .nine>[data-action="panel"]')].map((e) => [e.dataset.id, e.getBoundingClientRect()])
        .filter(([, r]) => r.top < head.bottom - 1 && r.bottom > head.bottom + 1).map(([tile, r]) => tile + " shows " + Math.round(r.bottom - head.bottom) + " px");
    });
    assert.deepEqual(cut, [], id);
  }
});

// BH-370: "Set aside 2" stands under the rows of the flats that can go, on a phone never over one.
test("the button that sets flats aside covers no row and no button on a phone", LIMIT, async (t) => {
  for (const [width, height] of [[390, 844], [320, 568]]) {
    const page = await visit(t, { width, height });
    if (!page) return;
    await page.run(() => import("/agents/page_link.js").then(({ page }) => {
      const state = page.get(), let_ = { genuine: { value: "no", source: "site", by: "Lindenhof Homes", date: "2026-12-30" } };
      const copies = ["kreuzberg", "marzahn"].map((id, i) => ({ ...state.flats.find((f) => f.id === id), id: "added-" + (i + 1), name: ["Dora", "Emil"][i], got: let_ }));
      page.update({ ...state, flats: [...state.flats, ...copies], at: "list", panel: null, keep: { ...state.keep, later: true } });
    }));
    await page.still(900);
    const over = await page.run(() => {
      const float = window.c.$("#pages .float"), scroller = float.closest(".page"), found = [];
      if (document.querySelectorAll("#pages .go-row").length < 2) return ["premise: two flats can go"];
      for (let y = 0; y <= scroller.scrollHeight; y += 60) {
        scroller.scrollTop = y;
        const a = float.getBoundingClientRect();
        for (const e of scroller.querySelectorAll(".go-row, button")) {
          const b = e.getBoundingClientRect();
          if (!float.contains(e) && !e.closest(".chips.asks") && b.height && b.left < a.right && b.right > a.left && b.top < a.bottom - 1 && b.bottom > a.top + 1) found.push(y + ": " + e.textContent.slice(0, 40));
        }
      }
      return found;
    });
    assert.deepEqual(over, [], width + " x " + height);
  }
});
