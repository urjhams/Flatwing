// Pull request 25, fix round 1: after "Read it" the visitor sees what his reply changed. js/ui/dom.js on a stand-in page whose
// parts have places. The same press on the real page, in Chrome: the scene "reply" of scripts/check_view.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { visit } from "./remembered_page.mjs";

const LIMIT = { timeout: 20_000 };

/** The page with a sheet of 300 px, a panel that starts at 212, and a reply pasted into its field. told: where the reply's own line stands. */
async function read(t, reply, told) {
  const page = await visit(t), pages = page.get("pages");
  const sheet = { clientHeight: 300, scrollTop: 0, classList: { contains: () => false, toggle() {} }, querySelector: () => null, getBoundingClientRect: () => ({ top: 100, bottom: 400 }) };
  const at = (depth) => ({ offsetTop: depth, offsetParent: sheet, offsetHeight: 40, dataset: {}, hidden: false, classList: { contains: () => false, toggle() {}, add() {}, remove() {} }, querySelector: () => null, querySelectorAll: () => [], setAttribute() {}, focus() {}, closest: (wanted) => (wanted === ".page" ? sheet : null), getBoundingClientRect: () => ({ top: 100 + depth - sheet.scrollTop, bottom: 140 + depth - sheet.scrollTop }) });
  const press = async (action, id) => {
    const own = at(900);
    own.dataset = { action, id };
    own.closest = (wanted) => (wanted === "[data-action]" ? own : wanted === ".page" ? sheet : null);
    await page.fire("click", own);
  };
  await press("open", "marzahn");
  await press("ask", "heating");
  const parts = { ".page": sheet, ".pan:not(#assistant)": at(212), ".pan:not(#assistant) [data-reply]": at(told) };
  pages.querySelector = (selector) => (selector.includes("data-reply") && !pages.innerHTML.includes("data-reply") ? null : parts[selector] ?? null);
  page.get("reply").value = reply;
  sheet.scrollTop = 900;
  await press("read");
  if (pages.innerHTML.includes('data-id="yes"')) {
    sheet.scrollTop = 900;
    await press("heard", "yes"); // nothing counts before the yes
  }
  return { sheet, html: pages.innerHTML, field: page.get("reply").value };
}

// BH-011
test("after a reply is read the panel stands at its first line, with the answer and the quoted reply under it", LIMIT, async (t) => {
  const { sheet, html, field } = await read(t, "Die Heizung läuft nicht.", 330);
  assert.equal(field, "");
  assert.match(html, /<p data-reply>The owner wrote: “Die Heizung läuft nicht\.”<\/p>/);
  assert.equal(sheet.scrollTop, 200, "12 px above the panel's first line");
});

// BH-011
test("where the quoted reply is too far down in its panel, it stands at the top itself", LIMIT, async (t) => {
  const { sheet } = await read(t, "Die Heizung läuft nicht.", 600);
  assert.equal(sheet.scrollTop, 588);
});

// BH-012
test("a reply that settles nothing leads to the sentence that says so", LIMIT, async (t) => {
  const { sheet, html } = await read(t, "Melden Sie sich gern noch einmal.", 600);
  assert.match(html, /<p class="say" role="status" data-reply>/);
  assert.equal(sheet.scrollTop, 588);
});
