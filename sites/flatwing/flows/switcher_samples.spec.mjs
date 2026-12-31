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

/* ---- the pill is gone ---- */

test("the pill Samples is gone from the start page, a flat and All flats", LIMIT, async (t) => {
  assert.doesNotMatch(INDEX, /id="about"|>Samples</);
  const page = await visit(t);
  if (!page) return;
  for (const at of [null, "kreuzberg", "list"]) {
    await show(page, at);
    assert.equal(await page.run(() => document.querySelectorAll("#about").length), 0, String(at));
  }
});
