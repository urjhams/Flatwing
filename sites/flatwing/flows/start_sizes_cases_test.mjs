// BH-279: the start page at three sizes with none, one and five rows, in real Chrome, and walked by keyboard.
// Run it outside a sandbox: without Chrome every test is skipped and says why. One part: start_sizes.1of1.spec.mjs.
// ponytail: not browser_part_test.mjs, which reads "_sizes" in a name as its third-size unit.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { chromePath, openPage, startChrome } from "../scripts/check_view.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const LIMIT = { timeout: 120_000 };
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

let chrome, cannot = "Chrome is not on this machine";
before(async () => {
  if (!chromePath()) return;
  chrome = await startChrome().catch((error) => { cannot = "Chrome cannot start here: " + error.message; });
}, { timeout: 60_000 });
after(async () => { await chrome?.stop(); });

const ROWS = (count) => Promise.all([import("/agents/page_link.js"), import("/js/ui/rows.js")]).then(([{ page }, rows]) => {
  let state = count >= 3 ? rows.addSamples(page.get()) : page.get();
  if (count === 5) state = rows.putInBox(state, "https://www.immowelt.de/expose/2ab3c4d");
  if (count === 1 || count === 5) state = rows.putInBox(state, "Karl-Marx-Allee 90, 10243 Berlin");
  page.update(state);
});

/** Every row, button, label and line of the page: what lies on what, what is too small, and which words are shown. */
const LOOK = () => {
  const land = document.querySelector("#land"), seen = (e) => e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().width > 1;
  const name = (e) => e.tagName.toLowerCase() + " '" + (e.getAttribute("aria-label") ?? e.textContent).trim().replace(/\s+/g, " ").slice(0, 30) + "'";
  const things = [...land.querySelectorAll(".brand, h1, p, label.ask, textarea, button, summary, a[href], input:not([type=hidden])")].filter(seen);
  const wrong = [];
  things.forEach((a, i) => things.slice(i + 1).forEach((b) => {
    if (a.contains(b) || b.contains(a)) return;
    const p = a.getBoundingClientRect(), q = b.getBoundingClientRect();
    if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) wrong.push("overlap: " + name(a) + " and " + name(b));
  }));
  for (const e of things) {
    const box = e.getBoundingClientRect();
    if (box.left < 0 || box.right > innerWidth + 0.5) wrong.push("cut at the side: " + name(e));
    if (parseFloat(getComputedStyle(e).fontSize) < 14) wrong.push("text under 14 px: " + name(e));
    if (e.matches("button, summary, a[href], input, textarea") && (box.height < 43.5 || box.width < 43.5)) wrong.push("a target of " + Math.round(box.width) + " x " + Math.round(box.height) + ": " + name(e));
  }
  return { wrong, words: land.innerText, night: document.querySelector('meta[name="theme-color"]').content };
};

for (const [width, height] of [[390, 844], [768, 1024], [1280, 800]]) {
  for (const rows of [0, 1, 5]) {
    test(`${width} x ${height}, ${rows} rows: nothing overlaps, and the keyboard reaches every control`, LIMIT, async (t) => {
      if (!chrome) return void t.skip(cannot);
      const phone = width < 860, page = await openPage(chrome, ROOT, { size: phone ? "390" : "1280", less: true });
      t.after(() => page.close());
      await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: phone });
      await page.load();
      await sleep(500);
      await page.run(ROWS, rows);
      await sleep(400);
      assert.equal(await page.run(() => document.querySelectorAll("#land .row").length), rows);
      const seen = await page.run(LOOK);
      assert.deepEqual(seen.wrong, []);
      assert.equal(seen.night, "#050a1f", "the night view of the city stands behind");
      assert.equal(seen.words.includes("Drop PDFs here"), !phone, "the laptop label on a laptop only");
      assert.equal(seen.words.includes("Choose files"), !phone, "a phone says PDF");
      assert.match(seen.words, phone ? /^PDF( or photo)?$/m : /Choose files/);

      // Tab from the top of the page reaches every control, and each stands in the window when it has the focus.
      const count = await page.run(() => {
        document.activeElement?.blur();
        const all = [...document.querySelectorAll("#land :is(button, textarea, summary, a[href], input:not([type=hidden]))")].filter((e) => e.checkVisibility({ visibilityProperty: true }));
        all.forEach((e) => { e.dataset.walk = "due"; });
        return all.length;
      });
      for (let i = 0; i < count + 6; i++) {
        for (const type of ["rawKeyDown", "keyUp"]) await page.send("Input.dispatchKeyEvent", { type, key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
        await page.run(() => {
          const e = document.activeElement, r = e.getBoundingClientRect();
          if (e.dataset.walk) e.dataset.walk = r.top >= -1 && r.bottom <= innerHeight + 1 ? "reached" : "out of view";
        });
      }
      assert.deepEqual(await page.run(() => [...document.querySelectorAll('#land [data-walk]:not([data-walk="reached"])')].map((e) => e.dataset.walk + ": " + (e.getAttribute("aria-label") ?? e.textContent ?? e.id).trim().slice(0, 30))), []);
      assert.deepEqual(page.errors, [], "no script errors");
    });
  }
}

// BH-365: on a phone the headline stays readable over the lit building. The ground behind the letters is measured in a
// picture of the page taken with the letters gone.
const BEHIND = async (png) => {
  const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
  const picture = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
  const canvas = new OffscreenCanvas(picture.width, picture.height), g = canvas.getContext("2d");
  g.drawImage(picture, 0, 0);
  const scale = picture.width / innerWidth, range = document.createRange();
  range.selectNodeContents(document.querySelector("#land h1"));
  const light = [];
  const linear = (v) => (v <= 10.3 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  for (const box of range.getClientRects()) {
    const { data } = g.getImageData(box.x * scale, box.y * scale, box.width * scale, box.height * scale);
    for (let i = 0; i < data.length; i += 4) light.push(0.2126 * linear(data[i]) + 0.7152 * linear(data[i + 1]) + 0.0722 * linear(data[i + 2]));
  }
  light.sort((a, b) => a - b);
  return 1.05 / (light[Math.floor(light.length * 0.99)] + 0.05); // white letters against all but the brightest hundredth
};
for (const [width, height] of [[390, 844], [320, 568]]) {
  for (const rows of [3, 5]) {
    test(`BH-365 ${width} x ${height}, ${rows} rows: the headline stands on a dark shade, 3 to 1 or better`, LIMIT, async (t) => {
      if (!chrome) return void t.skip(cannot);
      const page = await openPage(chrome, ROOT, { size: "390", less: true });
      t.after(() => page.close());
      await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: true });
      await page.load();
      await page.run(ROWS, rows);
      await sleep(1200);
      assert.match(await page.run(() => getComputedStyle(document.querySelector("#land h1")).borderImageSource), /gradient/, "the shade");
      await page.run(() => { const h = document.querySelector("#land h1"); h.style.color = "transparent"; h.style.textShadow = "none"; });
      await sleep(200);
      const ratio = await page.run(BEHIND, (await page.send("Page.captureScreenshot", { format: "png" })).data);
      assert.ok(ratio >= 3, "contrast " + ratio.toFixed(2));
    });
  }
}
