// What a visitor presses comes into view (the judge's report of 2026-12-25). js/ui/dom.js on a stand-in page that has a
// layout: the places of its parts are numbers. The same rule on the real page, in Chrome: scripts/check_view.mjs.
import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromePath, openPage, SCENES, says, startChrome } from "../scripts/check_view.mjs";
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

/** The consent card of the desk or a site: its question, its words and its two buttons, in a panel that starts at 100. end: where "Do not send" starts. */
function cardIn(put, end) {
  const panel = put(".pan:not(#assistant)", 100), no = put("no", end, { offsetHeight: 54 }), at = { ".page": panel.closest(".page"), ".pan": panel };
  const heading = put("heading", 400, { textContent: "Ask Lindenhof Homes?", firstElementChild: { tagName: "B" }, closest: (wanted) => at[wanted] ?? null, parentElement: { querySelectorAll: () => [no] } });
  const words = put("words", 430, { textContent: "Are pets allowed?", firstElementChild: null, previousElementSibling: heading });
  put('[data-action$="send"]', end, { dataset: { action: "send" }, previousElementSibling: words });
  return heading;
}

test("a consent card that is too far down in its panel stands with its own heading at the top, and the keyboard is in it", LIMIT, async (t) => {
  const { sheet, put, press, focused, page } = await laidOut(t);
  await press("open", "kreuzberg");
  const heading = cardIn(put, 560);
  focused.length = 0;
  await press("ask", "pets");
  assert.equal(sheet.scrollTop, 394, "6 px above the heading");
  assert.deepEqual(focused.at(-1), ["heading", { preventScroll: true }]);
  assert.equal(heading.tabIndex, -1);
  // He scrolls on, and something of the page is drawn anew: his place stays, and so does the keyboard.
  sheet.scrollTop = 420;
  focused.length = 0;
  document.activeElement = heading;
  const { page: link } = await import("../agents/page_link.js");
  delete heading.tabIndex; // the redraw makes a new heading
  link.update({ ...page.state() });
  assert.equal(heading.tabIndex, -1);
  assert.equal(sheet.scrollTop, 420);
  assert.deepEqual(focused, [["heading", { preventScroll: true }]]);
});

test("a consent card that fits under the first line of its panel leaves that line in view", LIMIT, async (t) => {
  const { sheet, put, press } = await laidOut(t);
  await press("open", "kreuzberg");
  cardIn(put, 300);
  await press("ask", "pets");
  assert.equal(sheet.scrollTop, 88);
});

test("a card that another agent opens is shown too, but takes no keyboard from somebody who types", LIMIT, async (t) => {
  const { sheet, put, press, focused, page } = await laidOut(t);
  await press("open", "kreuzberg");
  cardIn(put, 560);
  const box = page.get("q");
  box.value = "half a sentence";
  document.activeElement = box;
  focused.length = 0;
  const { page: link } = await import("../agents/page_link.js");
  link.update({ ...page.state(), desk: { flat: "kreuzberg", company: "degewo", value: "x" } });
  assert.equal(sheet.scrollTop, 394);
  assert.deepEqual(focused, []);
});

test("the start screen begins with its name again after another screen, and after everything was forgotten at its foot", LIMIT, async (t) => {
  const { press, page } = await laidOut(t), land = page.get("land");
  await press("open", "kreuzberg");
  land.scrollTop = 54;
  await press("home");
  assert.equal(land.scrollTop, 0);
  await press("open", "kreuzberg");
  await press("panel", "night");
  await press("home");
  land.scrollTop = 40;
  await press("keep-forget");
  assert.equal(land.scrollTop, 40, "a redraw of the start screen itself moves nothing");
  await press("keep-forget-yes");
  for (let i = 0; i < 200 && land.scrollTop !== 0; i++) await new Promise((done) => setTimeout(done, 10)); // the kept houses go first
  assert.equal(land.scrollTop, 0);
});

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
const ROW = /After you have chosen(?:: what you need to register at this address| a flat: what you need to register there)\. Asks the Ankommen registration guide, a site by another team\./;

// BH-025
test("every flat and All flats show the way to the registration guide from the start, once, after the flat's own questions", LIMIT, async (t) => {
  const { page, press } = await laidOut(t);
  for (const id of ["kreuzberg", "karlshorst", "marzahn", "list"]) {
    await (id === "list" ? press("list") : press("open", id));
    const html = page.html();
    assert.match(words(html), ROW, id);
    assert.equal(html.split('data-action="register"').length, 2, id + ": the choices are there once");
    assert.ok(html.indexOf('class="guide"') > html.lastIndexOf(id === "list" ? 'data-action="all"' : 'class="tile'), id + ": under the questions");
  }
  assert.deepEqual(page.seen.asked, []);
});

// BH-021
test("on a flat the guide's card stands under the row, and it neither follows to another flat nor moves All flats", LIMIT, async (t) => {
  const { page, press, put, sheet } = await laidOut(t);
  await press("open", "kreuzberg");
  await press("register");
  assert.match(words(page.html()), /Ask the Ankommen registration guide\?.*Only these three choices are sent\. Nothing is sent before you agree\./);
  await press("open", "marzahn");
  assert.doesNotMatch(page.html(), /register-send/);
  const heading = cardIn(put, 560);
  heading.parentElement.querySelector = () => ({});
  await press("list");
  assert.match(page.html(), /register-send/, "premise: it still waits there");
  assert.equal(page.html().split('data-action="register"').length, 2, "the choices are there once");
  assert.equal(sheet.scrollTop, 0);
});

test("a line that unfolds below the visible part goes to its top, one with room stays", LIMIT, async (t) => {
  const { page, put, press, sheet } = await laidOut(t);
  await press("open", "kreuzberg");
  const unfold = async (depth) => {
    const fold = put("fold", depth, { open: false, offsetHeight: 200 });
    sheet.scrollTop = 100;
    await page.fire("click", { closest: (wanted) => (wanted === "summary" ? { parentElement: fold } : null) });
    await new Promise((done) => setTimeout(done, 5));
    return sheet.scrollTop;
  };
  assert.equal(await unfold(350), 338);
  assert.equal(await unfold(150), 100);
});

test("a card that grows while its site's line is read is placed again, unless he scrolled meanwhile", LIMIT, async (t) => {
  const { page, press, put, sheet, parts } = await laidOut(t), { page: link } = await import("../agents/page_link.js");
  await press("open", "kreuzberg");
  cardIn(put, 300);
  await press("ask", "pets");
  assert.equal(sheet.scrollTop, 88, "premise: it fits");
  parts.no.move(560);
  link.update({ ...page.state() });
  assert.equal(sheet.scrollTop, 394);
  sheet.scrollTop = 410;
  link.update({ ...page.state() });
  assert.equal(sheet.scrollTop, 410);
});

test("the scripted model of the Chrome check gives each of its lines once, as the relay streams them", () => {
  const script = [{ tool: "website_ask_owner", args: { flat: "kreuzberg" } }, { text: "Sample words." }];
  const parts = () => says(script).body.toString().split("\n\n").filter((one) => one.startsWith("data: {")).map((one) => JSON.parse(one.slice(6)).choices[0]);
  const [call, end] = parts();
  assert.deepEqual(call.delta.tool_calls[0].function, { name: "website_ask_owner", arguments: '{"flat":"kreuzberg"}' });
  assert.equal(end.finish_reason, "tool_calls");
  assert.equal(parts()[0].delta.content, "Sample words.");
  assert.deepEqual(says(script), {});
});

// The whole check is node sites/flatwing/scripts/check_view.mjs <the staged site>: some minutes, so only its shortest scene is here.
test("in Chrome the guide's card is whole in view after the first press of a visit", { timeout: 90_000 }, async (t) => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  if (!chromePath()) return t.skip("Chrome is not on this machine");
  if (!existsSync(root + "js/vendor/three.module.js")) return t.skip("three.js is not copied in: node sites/flatwing/copy-three.mjs");
  const chrome = await startChrome().catch((error) => error);
  if (chrome instanceof Error) return t.skip("Chrome cannot start here: " + chrome.message);
  const wrong = [];
  try {
    const page = await openPage(chrome, root, { size: "390", less: true });
    await page.load();
    await SCENES.first(page, (_what, faults) => wrong.push(...faults));
  } finally {
    await chrome.stop();
  }
  assert.deepEqual(wrong, []);
});
