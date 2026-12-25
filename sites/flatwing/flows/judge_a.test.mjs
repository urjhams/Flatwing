// What a visitor presses comes into view (the judge's report of 2026-12-25). js/ui/dom.js on a stand-in page that has a
// layout: the places of its parts are numbers. The same rule on the real page, in Chrome: scripts/check_view.mjs.
import assert from "node:assert/strict";
import { test } from "node:test";
import { visit } from "./remembered_page.mjs";

const LIMIT = { timeout: 20_000 };
const EDGE = 100; // where the scrolling page starts on the screen

/**
 * The page with a layout. parts: { selector: { depth, more } }, how far each part stands below the top of the page. The
 * assistant's hidden panel is the first ".pan", as in index.html.
 */
async function laidOut(t) {
  const page = await visit(t), pages = page.get("pages"), hidden = page.get("assistant"), focused = [];
  const sheet = { clientHeight: 300, scrollTop: 0, classList: { contains: () => false, toggle() {} }, querySelector: () => null, getBoundingClientRect: () => ({ top: EDGE, bottom: EDGE + 300 }) };
  const parts = { ".pan": hidden, ".page": sheet };
  hidden.hidden = true;
  /** A part inside a frame that is positioned itself, as an element that moves is. */
  const put = (selector, depth, more = {}) => {
    const frame = { offsetTop: depth - 5, offsetParent: sheet };
    return parts[selector] = {
      offsetTop: 5, offsetParent: frame, dataset: {}, hidden: false, classList: { contains: () => false, toggle() {}, add() {}, remove() {} }, querySelector: () => null, querySelectorAll: () => [], setAttribute() {},
      closest: (wanted) => (wanted === ".page" ? sheet : null), getBoundingClientRect: () => ({ top: EDGE + parts[selector].at() - sheet.scrollTop, bottom: EDGE + parts[selector].at() - sheet.scrollTop + 40 }),
      at: () => frame.offsetTop + 5, move: (to) => { frame.offsetTop = to - 5; }, focus: (how) => { focused.push([selector, how]); }, ...more,
    };
  };
  pages.querySelector = (selector) => (selector === ".pan:not(#assistant)" && !pages.innerHTML.includes('class="pan') ? null : parts[selector] ?? null);
  /** A press as the browser hears it: the pressed button is the one in the page. */
  const press = async (action, id) => {
    const selector = '[data-action="' + action + '"]' + (id ? "[data-id=" + JSON.stringify(id) + "]" : ""), own = parts[selector] ?? put(selector, 0);
    own.dataset = { action, id };
    const { closest } = own;
    own.closest = (wanted) => (wanted === "[data-action]" ? own : closest(wanted));
    document.activeElement = own;
    await page.fire("click", own);
    return selector;
  };
  return { page, sheet, parts, put, press, focused };
}

test("a pressed tile's panel stands at its first line, although the assistant's hidden panel comes before it", LIMIT, async (t) => {
  const { sheet, put, press } = await laidOut(t);
  await press("open", "kreuzberg");
  put(".pan:not(#assistant)", 212);
  for (const [action, id] of [["panel", "safety"], ["offer", "genuine"], ["ask", "side"]]) {
    sheet.scrollTop = 900;
    await press(action, id);
    assert.equal(sheet.scrollTop, 200, action + ": 12 px above its first line");
  }
});

test("the keyboard stays at the pressed tile without moving the page to it", LIMIT, async (t) => {
  const { press, focused } = await laidOut(t);
  await press("open", "kreuzberg");
  focused.length = 0;
  const tile = await press("panel", "safety");
  assert.deepEqual(focused, [[tile, { preventScroll: true }]]);
});

test("a press that stays on its screen keeps its button where it is, also when more lines come above it", LIMIT, async (t) => {
  const { sheet, put, press } = await laidOut(t);
  await press("list");
  const pill = '[data-action="want"][data-id="late"]';
  const button = put(pill, 400), box = button.getBoundingClientRect;
  sheet.scrollTop = 250;
  let looks = 0; // the second look is after the redraw
  button.getBoundingClientRect = () => { if (looks++) button.move(520); return box(); };
  await press("want", "late");
  assert.equal(sheet.scrollTop, 370, "120 px came above it");
});

test("Undo that is the last one on All flats shows the ranking, which is what it changed", LIMIT, async (t) => {
  const { sheet, put, press, parts, page } = await laidOut(t);
  await press("list");
  await press("want", "late");
  put(".flats", 312);
  const undo = put('[data-action="undo"]', 900);
  sheet.scrollTop = 700;
  undo.getBoundingClientRect = () => { delete parts['[data-action="undo"]']; return { top: 300, bottom: 340 }; };
  await press("undo");
  assert.equal(page.state().history.length, 0, "premise: nothing is left to undo");
  assert.equal(sheet.scrollTop, 300);
});
