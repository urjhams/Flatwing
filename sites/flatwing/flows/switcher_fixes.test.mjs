// The findings of the first review of B1. Measured in headless Chrome on the real page (the harness of
// scripts/check_view.mjs); without Chrome the tests of the running page are skipped.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromePath, openPage, SCENES, startChrome } from "../scripts/check_view.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const LIMIT = { timeout: 90_000 };
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const AMBER = "rgb(255, 181, 46)";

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

/* ---- amber is the first place's, selected is black ---- */

const badges = () => [...document.querySelectorAll('#strip [data-action="open"]')].map((tab) => {
  const i = tab.querySelector("i");
  return { id: tab.dataset.id, no: i.textContent, open: tab.getAttribute("aria-current") === "true", ground: getComputedStyle(i).backgroundColor, ink: getComputedStyle(i).color };
});

test("the badge is amber for rank 1 alone, open or not; rank 2 and the unranked flat are not, also when open", LIMIT, async (t) => {
  const page = await visit(t, { less: true });
  if (!page) return;
  for (const at of ["list", "kreuzberg", "marzahn", "karlshorst"]) {
    await show(page, at, 400);
    const row = await page.run(badges);
    assert.deepEqual(row.map((b) => b.no), ["1", "2", "-"], "premise");
    for (const b of row) {
      assert.equal(b.ground === AMBER, b.no === "1", at + " open: " + b.no + " is " + b.ground);
      assert.notEqual(b.ground, b.ink, "the number can be read");
    }
  }
  // Where no flat has a rank, no badge is amber.
  await page.run(() => import("/agents/page_link.js").then(({ page }) => page.update({ ...page.get(), flats: page.get().flats.filter((f) => f.id === "karlshorst"), at: "karlshorst" })));
  await sleep(400);
  assert.deepEqual((await page.run(badges)).map((b) => [b.no, b.ground === AMBER]), [["-", false]]);
});

/* ---- to All flats the highlight fades, it is not cut ---- */

const glide = () => {
  const g = document.querySelector("#strip .glide"), style = getComputedStyle(g);
  return { there: style.display !== "none" && style.visibility !== "hidden" ? Number(style.opacity) : 0,
    inks: [...document.querySelectorAll('#strip [data-action="open"]')].map((tab) => ({ id: tab.dataset.id, ink: getComputedStyle(tab).color })) };
};
const atTime = (ms) => new Promise((done) => {
  document.querySelector("#strip .all").click();
  const g = document.querySelector("#strip .glide"), tab = document.querySelector('#strip [data-id="karlshorst"]');
  // The clocks of the transitions are stopped at this time, so that a slow machine reads the same moment.
  requestAnimationFrame(() => {
    for (const a of document.getAnimations()) if ([g, tab].includes(a.effect?.target)) { a.pause(); a.currentTime = ms; }
    done([Number(getComputedStyle(g).opacity), getComputedStyle(g).display, getComputedStyle(tab).color]);
  });
});

test("from a flat to All the highlight fades out, and the name on it stays light while it is still dark", LIMIT, async (t) => {
  const page = await visit(t);
  if (!page) return;
  await show(page, "karlshorst");
  const [opacity, display, ink] = await page.run(atTime, 60);
  assert.ok(display !== "none" && opacity > 0.3 && opacity < 1, "it is on its way out: " + display + " " + opacity);
  assert.equal(ink, "rgb(255, 255, 255)", "white on the pill that is still dark");
});

test("under reduce motion the highlight is gone at once", LIMIT, async (t) => {
  const page = await visit(t, { less: true });
  if (!page) return;
  await show(page, "karlshorst", 300);
  await page.run(() => document.querySelector("#strip .all").click());
  await sleep(100);
  const now = await page.run(glide);
  assert.equal(now.there, 0);
  assert.ok(now.inks.every((one) => one.ink !== "rgb(255, 255, 255)"), JSON.stringify(now.inks));
});

/* ---- names use the room ---- */

const cuts = () => [...document.querySelectorAll('#strip [data-action="open"]')].map((tab) => { const span = tab.querySelector("span"); return { name: span.textContent, open: tab.getAttribute("aria-current") === "true", cut: span.scrollWidth > span.clientWidth + 0.5 }; });

test("320 px: the three sample names stand whole", LIMIT, async (t) => {
  const page = await visit(t, { width: 320, height: 568 });
  if (!page) return;
  for (const at of ["kreuzberg", "marzahn", "karlshorst"]) {
    await show(page, at);
    assert.deepEqual((await page.run(cuts)).filter((tab) => tab.cut), [], at);
  }
});

test("an only tab keeps no room for a next one: a long name uses the whole row", LIMIT, async (t) => {
  const page = await visit(t, { width: 1440, height: 900 });
  if (!page) return;
  for (const name of ["Schönhauser Allee 101", "Karl-Marx-Allee 90, fourth floor", "A"]) {
    await page.run((name) => import("/agents/page_link.js").then(({ page }) => page.update({ ...page.get(), flats: [{ ...page.get().flats[0], name }], at: page.get().flats[0].id })), name);
    await sleep(700);
    const [tab, run] = await page.run(() => [document.querySelector('#strip [data-action="open"]').getBoundingClientRect().width, document.querySelector("#strip .run").clientWidth - 16]);
    const [{ cut }] = await page.run(cuts);
    assert.ok(!cut || tab >= run - 1, name + ": " + tab + " of " + run);
  }
});

/* ---- the night check and the contract ---- */

// BH-022
test("the night check's rule for All flats takes the row of ready questions as a scroller, and still sees a chip no scroll reaches", LIMIT, async (t) => {
  for (const [reachable, width] of [[true, 390], [false, 390]]) {
    const page = await visit(t, { width });
    if (!page) return;
    if (!reachable) await page.run(() => { const style = document.createElement("style"); style.textContent = '[aria-label="Questions for all flats"]{overflow:clip!important}'; document.head.append(style); });
    const heard = new Map();
    await SCENES.look(page, (what, wrong) => heard.set(what, wrong));
    const wrong = heard.get("All flats, its wishes and questions");
    assert.equal(wrong.length === 0, reachable, JSON.stringify(wrong));
  }
});

test("the World contract's Shape line names prepare, uncross and the cross option", () => {
  const shape = readFileSync(new URL("../../../docs/agent/CONTRACTS.md", import.meta.url), "utf8").split("\n").find((line) => line.startsWith("- Shape: `mountWorld"));
  for (const part of [/prepare\(flat\)/, /uncross\(now\)/, /cross\b[^}]*\}/]) assert.match(shape, part);
});
