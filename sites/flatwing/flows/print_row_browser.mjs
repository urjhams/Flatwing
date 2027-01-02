// The lane "real print" in a real browser at iPhone size (390 by 844): the row on a phone, Search that is never silent,
// and the full path: the invented portal print in, its row, Search, the flat opens with its facts and its plan.
// Run it outside a sandbox, after the copy-*.mjs of a fresh worktree (copy-readers.mjs too: the page's own pdf.js reads
// the PDF):  python3 scripts/studio/studio.py heavy -- node --test sites/flatwing/flows/print_row_browser.mjs
// It is no .spec.mjs yet: flows/browser_map.test.mjs wants every spec in profile.testing.areas, which the lead writes.
// Then it becomes print_row_cases_test.mjs with print_row.1of1.spec.mjs. Without Chrome a case fails and says why.
import { after, before } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { test } from "../../../scripts/waiting.mjs";
import { chromePath, openPage, startChrome } from "../scripts/check_view.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const PRINT = fileURLToPath(new URL("../../../packages/plan-reader/tests/print/portal_print.pdf", import.meta.url));
const LIMIT = { timeout: 180_000 };
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

let chrome, cannot = "Chrome is not on this machine";
before(async () => {
  if (!chromePath()) return;
  chrome = await startChrome().catch((error) => { cannot = "Chrome cannot start here: " + error.message; });
}, { timeout: 60_000 });
after(async () => { await chrome?.stop(); });

async function phone(t) {
  assert.ok(chrome, cannot);
  const page = await openPage(chrome, ROOT, { size: "390", less: true });
  t.after(() => page.close());
  await page.load();
  await sleep(500);
  return page;
}

const LONG = "Expose_Wohnung_Wiener_Strasse_12_Kreuzberg_3_OG_links_final_Version_2.pdf";
/** Rows as the readers would leave them: a long name with three pictures to choose from, and a file with one picture. */
const ROWS = (long) => Promise.all([import("/agents/page_link.js"), import("/js/ui/rows.js")]).then(([{ page }, rows]) => {
  const picture = () => new ImageData(new Uint8ClampedArray(60 * 90 * 4).fill(200), 60, 90);
  const result = (more) => ({ facts: { address: "Wiener Straße 12, 10999 Berlin" }, unsure: {}, streets: [], plan: null, why: null, text: "x", ...more });
  let state = rows.fileRow(page.get(), long, result({ pictures: [picture(), picture(), picture()] }));
  // another house, so that the page does not ask whether the two files are one flat
  state = rows.fileRow(state, "grundriss.pdf", result({ facts: { address: "Ohlauer Straße 3, 10999 Berlin" }, pictures: [picture()] }));
  page.update(state);
});
const LOOK = () => {
  const box = (e) => { const r = e.getBoundingClientRect(); return { top: r.top, right: r.right, bottom: r.bottom, left: r.left, width: r.width, height: r.height }; };
  return [...document.querySelectorAll("#land .row")].map((row) => {
    const name = row.querySelector("b"), remove = row.querySelector('[data-action="remove-row"]');
    return {
      row: box(row), remove: box(remove), name: { cut: name.scrollWidth > name.clientWidth, overflow: getComputedStyle(name).textOverflow, ...box(name) },
      picks: [...row.querySelectorAll(".picks button")].filter((b) => !b.querySelector("canvas")).map((b) => ({ text: b.textContent.trim(), radius: parseFloat(getComputedStyle(b).borderTopLeftRadius), ...box(b) })),
    };
  });
};

test("BH-385 the row at 390 px: a long name ends with dots, the answers are plain buttons of 44 px, the remove button stands top right", LIMIT, async (t) => {
  const page = await phone(t);
  await page.run(ROWS, LONG);
  await sleep(400);
  const [long, one] = await page.run(LOOK);
  assert.ok(long.row.right <= 390.5 && long.row.left >= 0, "the row stays inside the screen");
  assert.ok(long.name.cut && long.name.overflow === "ellipsis", "the long name is cut with dots");
  assert.ok(long.name.height < 30, "on one line: " + long.name.height);
  for (const [row, texts] of [[long, ["None of these", "Let AI look at these pictures"]], [one, ["Yes", "No"]]]) {
    assert.deepEqual(row.picks.map((b) => b.text), texts);
    for (const b of row.picks) {
      assert.ok(b.height >= 43.5 && b.height <= 46, b.text + " is " + Math.round(b.height) + " px high");
      assert.ok(b.radius <= 14, b.text + " is no oval: corner of " + b.radius + " px");
    }
    assert.ok(row.remove.top - row.row.top <= 10 && row.row.right - row.remove.right <= 10, "the remove button stands at the top right of its row");
  }
});

test('BH-384 at 390 px a tap on Search, when no row can open, puts the cursor in the address box of the first row that needs one', LIMIT, async (t) => {
  const page = await phone(t);
  await page.run(() => Promise.all([import("/agents/page_link.js"), import("/js/ui/rows.js")]).then(([{ page }, rows]) => {
    const result = { facts: { rent: 1000, size: 72 }, unsure: {}, streets: [], plan: null, why: null, text: "x" };
    page.update(rows.fileRow(rows.fileRow(page.get(), "expose.pdf", result), "zweites.pdf", result));
  }));
  await sleep(300);
  await page.press("#go");
  await sleep(600);
  const seen = await page.run(() => {
    const at = document.activeElement, row = at?.closest(".row"), rows = [...document.querySelectorAll("#land .row")];
    return { tag: at?.tagName, first: row === rows[0], words: rows.map((r) => r.innerText), inView: at ? at.getBoundingClientRect().bottom <= innerHeight : false };
  });
  assert.deepEqual([seen.tag, seen.first, seen.inView], ["INPUT", true, true], "the cursor stands in the first row's own address box, in view");
  assert.ok(seen.words[0].includes("Add a Berlin address here."), seen.words[0]);
  assert.ok(!seen.words[1].includes("Add a Berlin address here."), "one row at a time");
});

test("BH-380 the full path at 390 px: the portal print in, its row, Search, and the flat opens with its facts and its plan", LIMIT, async (t) => {
  const page = await phone(t);
  const { root } = await page.send("DOM.getDocument");
  const { nodeId } = await page.send("DOM.querySelector", { nodeId: root.nodeId, selector: "#files" });
  await page.send("DOM.setFileInputFiles", { nodeId, files: [PRINT] });
  const row = () => document.querySelector("#land .row .found")?.textContent ?? "";
  await page.until(() => /found|could not|cannot|Add/i.test(document.querySelector("#land .row .found")?.textContent ?? ""), 90_000);
  // The stand-in for the model gives no answer here, and the row says so after its own words.
  assert.match(await page.run(row), /^Address and floor plan found(?: The AI model did not answer, so the listing is read in your browser\.)?$/, "the row of the print");
  await page.press("#go");
  await page.until(() => Boolean(document.querySelector('[data-action="see-flat"]')), 30_000);
  // After Search the next step is in view, and it is the one amber action (checkpoint 3).
  const next = await page.run(() => {
    const box = document.querySelector('[data-action="see-flat"]').getBoundingClientRect();
    return { top: box.top, bottom: box.bottom, high: innerHeight, quiet: document.querySelector("#go").classList.contains("q") };
  });
  assert.ok(next.top >= 0 && next.bottom <= next.high, "See this flat is in view: " + JSON.stringify(next));
  assert.ok(next.quiet, "Search is quiet beside it");
  await page.press('[data-action="see-flat"]');
  await page.until(() => Boolean(document.querySelector("#pages .page")), 15_000);
  const seen = await page.run(() => import("/agents/page_link.js").then(({ page }) => {
    const state = page.get(), flat = state.flats.find((f) => f.id === state.at);
    return { words: document.querySelector("#sheet").innerText, name: flat?.name, query: flat?.query, plan: Object.values(state.filePlans ?? {}).map((p) => [p.width, p.height]) };
  }));
  assert.equal(seen.query, "Wiener Straße 12, 10999");
  for (const fact of ["72 m²", "3rd floor"]) assert.ok(seen.words.includes(fact), fact + " on the flat's page");
  assert.doesNotMatch(seen.words, /95 m²|1,450|Reichenberger|Potsdam/, "nothing of another flat, and not the office");
  assert.equal(seen.plan.length, 1, "the plan went along with the flat");
  assert.ok(Math.abs(seen.plan[0][0] / seen.plan[0][1] - 500 / 760) < 0.01, "the whole plan picture: " + seen.plan[0]);
  assert.deepEqual(page.errors, []);
});
