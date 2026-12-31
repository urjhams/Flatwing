// D-016: a flat is added from a plus at the end of the flat tabs and from a row on All flats; both open the form in the
// sheet. And the grey box an iPhone drew behind a closed tab: the tab's markup and rules that WebKit can paint.
// Safari itself is not run here: these tests hold the markup and the rules.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { createState, found, listed, open, openPanel, undo } from "../js/ui/store.js";
import * as store from "../js/ui/store.js";
import { tabs } from "../js/ui/views/flat.js";
import { listView } from "../js/ui/views/list.js";
import { addText, seeing } from "./see_flat.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const css = read("styles/page.css").replace(/\/\*[^]*?\*\//g, "");
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, s, body]) => [s.trim(), body]);
const declared = (selector) => rules.filter(([s]) => s.split(",").includes(selector)).map(([, body]) => body).join(";");
const LIMIT = { timeout: 5000 };

// No behavior in BEHAVIORS.md fits the look of a tab ("nothing overlaps or cuts off").
test("a tab's name stands in its own span, which takes the ellipsis: the button has no overflow and no clip", () => {
  const html = tabs(open(createState(), "marzahn"));
  assert.match(html, /<button data-action="open" data-id="marzahn" aria-current="true"><i>\d<\/i><span>Marzahn<\/span><\/button>/);
  const span = declared(".tabs button span");
  for (const needed of [/min-width:0/, /overflow:hidden/, /text-overflow:ellipsis/, /white-space:nowrap/]) assert.match(span, needed);
  const onButton = rules.filter(([s]) => s.split(",").some((one) => /^(\.night )?\.tabs (button|\.all|\.prev|\.next)(\[[^\]]*\])*(:[\w-]+)?$/.test(one)));
  assert.ok(onButton.length > 3, "premise: rules of the tab buttons are read");
  for (const [selector, body] of onButton) assert.doesNotMatch(body, /overflow|(^|;)(-webkit-)?clip/, selector);
});

test("a tab's background is opaque by day and by night, the look of --fill over the sheet", () => {
  assert.match(declared(".tabs button"), /background:var\(--tab\)/);
  assert.doesNotMatch(declared(".tabs button"), /var\(--fill\)/);
  const over = (top, alpha, below) => top.map((c, i) => Math.round(alpha * c + (1 - alpha) * below[i]));
  const hex = (rgb) => `#${rgb.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
  assert.match(declared(".tabs"), new RegExp(`--tab:${hex(over([112, 116, 130], 0.14, [243, 245, 248]))}`));
  assert.match(declared(".night .tabs"), new RegExp(`--tab:${hex(over([255, 255, 255], 0.13, [17, 25, 56]))}`));
});

// ---- the plus ----
const PLUS = /<button class="add-tab" data-action="add-flat"[^>]*>(?:(?!<button)[^])*<\/button>(<\/\w+>)*<\/nav>$/; // D-041: it has words

// No behavior in BEHAVIORS.md fits the strip itself. D-031: no arrow stands before the plus.
test("a plus ends the tab strip on a flat and on All flats, also when only the samples are listed", () => {
  for (const at of ["marzahn", "list"]) {
    const html = tabs(open(createState(), at));
    assert.match(html, PLUS, at);
    assert.doesNotMatch(html, /tabs-back|tabs-next/, at);
  }
});

// D-041: it is a labelled button, so it is as wide as its words and no longer a circle.
test("the plus is a quiet button of 44 px height, fill and no line, as wide as its words, and no rule of an arrow is left beside it", () => {
  const plus = declared(".tabs .add-tab");
  assert.doesNotMatch(plus, /(^|;)width:44px/);
  // the lead's ruling after check 3, point 4: a quiet button, the tabs' own grey fill and no line
  assert.doesNotMatch(plus, /(^|;)(border|background)[\w-]*:/);
  assert.match(declared(".tabs button"), /height:44px;border-radius:22px/);
  assert.equal(declared(".tabs .next"), "");
  assert.equal(declared(".tabs.after .next"), "");
});

// ---- the running page ----
// The 3D, stood in for: nothing of it is needed here.
registerHooks({
  resolve: (specifier, context, next) => (specifier === "../world/index.js" && context.parentURL.endsWith("/world_bridge.js")
    ? { url: `data:text/javascript,${encodeURIComponent('export function mountWorld(canvas, options) { queueMicrotask(() => options.onReady({})); return new Proxy({}, { get: (_, name) => (name === "then" ? undefined : () => true) }); }')}`, shortCircuit: true }
    : next(specifier, context)),
});
const HOUSE = { geometry: { type: "Point", coordinates: [389000, 5820000] }, properties: { adressid: "a1", str_name: "Karl-Marx-Allee", hnr: 90, plz: "10243", ort_name: "Friedrichshain", plr_nr: "02500101" } };
const TWIN = { ...HOUSE, properties: { ...HOUSE.properties, adressid: "a2", plz: "10178", ort_name: "Mitte" } };
const soon = async () => {
  for (let i = 0; i < 30; i++) await new Promise((done) => setImmediate(done));
};
const element = (id) => {
  const on = new Set();
  return { id, on, dataset: {}, style: { setProperty() {} }, textContent: "", innerHTML: "", value: "", hidden: false, focused: 0, classList: { add: (c) => on.add(c), remove: (c) => on.delete(c), toggle() {}, contains: (c) => on.has(c) }, append() {}, setAttribute() {}, getAttribute: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], focus() { this.focused++; }, closest: () => null };
};
let visits = 0;
async function visit(t, { features = [HOUSE], status = 200, hold = false } = {}) {
  const made = {}, listeners = {}, windows = {}, moves = [];
  const byId = (id) => (made[id] ||= element(id));
  const body = Object.assign(element("body"), { className: "night land" });
  const document = { baseURI: new URL("../", import.meta.url).href, body, head: element("head"), activeElement: body, getElementById: byId, querySelector: (selector) => (/^#[\w-]+$/.test(selector) ? byId(selector.slice(1)) : element(selector)), querySelectorAll: () => [], createElement: element, addEventListener: (type, listener) => (listeners[type] ??= []).push(listener) };
  const stored = () => ({ getItem: () => null, setItem() {}, removeItem() {} });
  let release;
  const held = new Promise((done) => (release = done));
  const fetch = async (url) => {
    const register = /adress/i.test(String(url));
    if (hold && register) await held;
    return { ok: status === 200, status, json: async () => ({ features: register ? features : [] }) };
  };
  const history = { pushState: () => moves.push("push"), back: () => moves.push("back") };
  const globals = { document, history, location: { hostname: "flatwing.example", origin: "https://flatwing.example", href: "https://flatwing.example/", pathname: "/", search: "", hash: "" }, sessionStorage: stored(), localStorage: stored(), fetch, addEventListener: (type, listener) => (windows[type] ??= []).push(listener) };
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import(`../js/ui/dom.js?add_flat=${++visits}`);
  await soon();
  const fire = async (type, event, on = listeners) => {
    for (const listener of on[type] ?? []) listener(event);
    await soon();
  };
  const press = (action, id) => {
    const button = { dataset: { action, id }, closest: (selector) => (selector === "[data-action]" ? button : null) };
    return fire("click", { target: button });
  };
  const page = {
    byId, press, fire, moves, windows,
    release: async () => { release(); await soon(); },
    html: () => byId("pages").innerHTML,
    /** Fill a field of the form and send it: "street" or "text". */
    async give(which, text) {
      byId(`add-${which}`).value = text;
      await seeing(() => fire("submit", { target: { id: which === "street" ? "add-bar" : "add-more" }, preventDefault() {} }));
    },
    key: (key) => fire("keydown", { key, target: {}, preventDefault() {} }),
  };
  /** A sample is open, and the plus was pressed. */
  page.form = async () => {
    await press("open", "marzahn");
    await press("add-flat");
  };
  return page;
}
const FORM = /<h2>Add a flat to compare<\/h2>/;

test("the plus opens the form where the flat's content stands: the tabs and the open flat stay, the box at the bottom goes", LIMIT, async (t) => {
  const page = await visit(t);
  await page.press("open", "marzahn");
  assert.doesNotMatch(page.html(), FORM);
  await page.press("add-flat");
  const html = page.html();
  assert.match(html, FORM);
  assert.match(html, /aria-current="true"><i>\d<\/i><span>Marzahn</, "the flat stays the open one");
  assert.doesNotMatch(html, /What the city knows|id="q"/);
  assert.equal(page.byId("dock").hidden, true);
  assert.match(page.byId("dock").innerHTML, /id="q"/, "the page keeps its one question box");
  for (const needed of [
    /<label for="add-street">Berlin street and house number<\/label>/,
    /<input id="add-street"[^>]* data-suggest="street"/,
    /<button class="go">Go<\/button>/,
    />The address is enough for the house and the city figures\.</,
    /<label for="add-text">Or the listing text<\/label>/,
    /<textarea id="add-text"[^>]*placeholder="Paste the text of the listing\. It adds rent, size and the checks\."/,
    /<button class="big q">Add<\/button>/,
    />Portal links cannot be opened\. Copy the page and paste it here\.</,
    /data-action="add-close" aria-label="Close"/,
  ]) assert.match(html, needed);
  assert.doesNotMatch(html, /data-agent-check/);
  assert.ok(!html.includes(String.fromCharCode(8212)), "no em dash");
});

// BH-022
test("the X, Escape and the back gesture each close the form and leave the visitor where he was", LIMIT, async (t) => {
  const page = await visit(t);
  await page.press("open", "marzahn");
  await page.press("panel", "night");
  const before = page.html();
  for (const close of [() => page.press("add-close"), () => page.key("Escape"), () => page.fire("popstate", {}, page.windows)]) {
    await page.press("add-flat");
    assert.match(page.html(), FORM, "premise");
    await close();
    assert.equal(page.html(), before);
    assert.equal(page.byId("dock").hidden, false);
  }
  // Each opening adds one step to the browser's history, and a close by the page takes it back; the gesture already has.
  assert.deepEqual(page.moves, ["push", "back", "push", "back", "push"]);
});

test("a tab leaves the form too", LIMIT, async (t) => {
  const page = await visit(t);
  await page.form();
  await page.press("open", "kreuzberg");
  assert.doesNotMatch(page.html(), FORM);
  await page.press("add-flat");
  await page.press("list");
  assert.doesNotMatch(page.html(), FORM);
});

// BH-004
test("while the register is asked the form says so and the visitor stays; then the new flat opens", LIMIT, async (t) => {
  const page = await visit(t, { hold: true });
  await page.form();
  await page.give("street", "Karl-Marx-Allee 90");
  assert.match(page.html(), /<p class="asking" role="status">Asking the city of Berlin for this address<\/p>/);
  assert.match(page.html(), FORM);
  assert.equal(page.byId("add-street").value, "Karl-Marx-Allee 90", "the typed text stays");
  assert.match(page.byId("land").innerHTML, /inert/, "never the start screen");
  assert.doesNotMatch(page.html(), /data-action="open" data-id="added-1"/, "no tab before there is a house");
  await page.release();
  assert.doesNotMatch(page.html(), FORM);
  assert.match(page.html(), /data-id="added-1" aria-current="true"><i>\d<\/i><span>Karl-Marx-Allee 90</);
  assert.equal(page.byId("dock").hidden, false);
});

// BH-017
test("a refusal and an address the register does not know stand under the field, and the typed text is kept", LIMIT, async (t) => {
  const page = await visit(t, { features: [] });
  await page.form();
  await page.give("street", "Karl-Marx-Allee");
  assert.match(page.html(), /id="add-street"[\s\S]*?<p class="wait" role="status">[^<]*no house number[\s\S]*?The address is enough/);
  await page.give("street", "Karl-Marx-Allee 90");
  assert.match(page.html(), /register does not know this address[\s\S]*?The address is enough/);
  assert.equal(page.byId("add-street").value, "Karl-Marx-Allee 90");
  await page.give("text", "Hello there");
  assert.match(page.html(), /id="add-text"[\s\S]*?<p class="wait" role="status">I can&#39;t find an address/, "under the field that was sent");
  assert.equal(page.byId("add-text").value, "Hello there");
});

// BH-004
test("a register that cannot be reached is named in the form, and Try again sends the address once more", LIMIT, async (t) => {
  const page = await visit(t, { status: 503 });
  await page.form();
  await page.give("street", "Karl-Marx-Allee 90");
  assert.match(page.html(), /needs a connection[\s\S]*?data-action="retry">Try again</);
  assert.match(page.html(), FORM);
  let asked = 0;
  const fetch = globalThis.fetch;
  globalThis.fetch = (url) => (asked++, fetch(url));
  await page.press("retry");
  assert.ok(asked > 0, "the register is asked again");
  assert.match(page.html(), FORM);
});

// BH-017
test("a choice between several houses is offered in the form, and one press settles it", LIMIT, async (t) => {
  const page = await visit(t, { features: [HOUSE, TWIN] });
  await page.form();
  await page.give("street", "Karl-Marx-Allee 90");
  assert.match(page.html(), FORM);
  assert.match(page.html(), /Which one do you mean\?[\s\S]*data-action="choose" data-id="a2"/);
  await page.press("choose", "a2");
  assert.doesNotMatch(page.html(), FORM);
  assert.match(page.html(), /data-id="added-1" aria-current="true"/);
  assert.match(page.html(), /10178 Mitte/);
});

test("closing the form while it waits adds nothing", LIMIT, async (t) => {
  const page = await visit(t, { hold: true });
  await page.form();
  await page.give("street", "Karl-Marx-Allee 90");
  await page.press("add-close");
  await page.release();
  assert.doesNotMatch(page.html(), /added-1/);
});

// BH-018
test("Undo takes an added flat away again", LIMIT, async (t) => {
  const page = await visit(t);
  await page.form();
  await page.give("street", "Karl-Marx-Allee 90");
  assert.match(page.html(), /data-action="undo"/);
  await page.press("undo");
  assert.doesNotMatch(page.html(), /added-1/);
});

test("on a phone the sheet goes to its full height once a field of the form has the focus, until the form closes", LIMIT, async (t) => {
  const page = await visit(t);
  await page.form();
  await page.fire("focusin", { target: { id: "q" } });
  assert.ok(!page.byId("sheet").on.has("typing"));
  await page.fire("focusin", { target: { id: "add-text" } });
  assert.ok(page.byId("sheet").on.has("typing"));
  await page.press("add-close");
  assert.ok(!page.byId("sheet").on.has("typing"));
  // That a typed field has the sheet's full stop is measured in sheet_stops_cases_test.mjs.
});

test("the form starts at its top on All flats too, and closing it goes back to where the list stood", LIMIT, async (t) => {
  const page = await visit(t);
  // A page element as the browser has it: writing the pages anew puts it back to its top.
  const scroller = { scrollTop: 0 };
  const pages = page.byId("pages");
  let written = "";
  Object.defineProperty(pages, "innerHTML", { get: () => written, set: (html) => { written = html; scroller.scrollTop = 0; } });
  pages.querySelector = (selector) => (selector === ".page" ? scroller : null);
  await page.press("list");
  scroller.scrollTop = 320;
  await page.press("add-flat");
  assert.equal(scroller.scrollTop, 0, "the heading and the first field are in view");
  await page.press("add-close");
  assert.equal(scroller.scrollTop, 320);
  scroller.scrollTop = 200;
  await page.press("add-flat");
  await page.press("open", "marzahn");
  assert.equal(scroller.scrollTop, 0, "another screen starts at its top");
});

// ---- a listing given in the form ----
const MATCH = { id: "a1", label: "Oranienstraße 25, 10999 Berlin", district: "Kreuzberg", area: "020101", at: [392000, 5818000] };
const LISTING = "2-Zimmer-Wohnung\nOranienstr. 25, 10999 Berlin\nKaltmiete 900 €\nWohnfläche 60 m²";
const byAddress = () => found(addText(createState(), "Oranienstraße 25, 10999 Berlin"), "added-1", [MATCH]);
const inForm = (state) => addText(store.openAdd(state), LISTING, { join: true });

test("a listing for an address the visitor has without a listing fills that flat, and the page says so", () => {
  const state = inForm(byAddress());
  assert.equal(listed(state).length, 1);
  assert.equal(state.flats.find((f) => f.id === "added-1").text, LISTING);
  assert.equal(state.at, "added-1");
  assert.equal(state.notice, "This is the address of flat 1. The listing text was added to it.");
  assert.ok(!state.adding, "the form is done");
  assert.ok(!undo(state).flats.find((f) => f.id === "added-1").text, "BH-018: Undo takes the text away again");
});

test("any other listing in the form is a new flat", () => {
  for (const [name, before, text] of [
    ["another address", byAddress(), LISTING.replace("Oranienstr. 25, 10999", "Leipziger Straße 47, 10117")],
    ["no address", byAddress(), "2-Zimmer-Wohnung\nKaltmiete 900 €\nWohnfläche 60 m²"],
    ["the flat has a listing already", inForm(byAddress()), LISTING],
  ]) {
    const state = addText(store.openAdd(before), text, { join: true });
    assert.equal(listed(state).length, listed(before).length + 1, name);
    assert.equal(state.at, "added-2", name);
    assert.doesNotMatch(state.notice ?? "", /was added to it/, name);
  }
});

test("a listing sent from the form joins the flat in the running page", LIMIT, async (t) => {
  const page = await visit(t);
  await page.form();
  await page.give("street", "Karl-Marx-Allee 90");
  await page.press("open", "added-1");
  await page.press("add-flat");
  await page.give("text", "Wohnung\nKarl-Marx-Allee 90\nKaltmiete 800 €");
  assert.match(page.html(), /This is the address of flat 1\. The listing text was added to it\./);
  assert.doesNotMatch(page.html(), /added-2/);
});

test("a house in another district than the typed one is offered in the form, not on the start", () => {
  const asked = addText(store.openAdd(open(createState(), "marzahn")), "Oranienstraße 25, Pankow");
  const state = found(asked, asked.waiting, [MATCH]);
  assert.equal(state.at, "marzahn");
  assert.ok(state.adding);
  assert.match(state.notice, /not in Pankow/);
});

test("a panel that is opened closes the form, and a form without an open screen is none", () => {
  const form = store.openAdd(open(createState(), "marzahn"));
  assert.ok(!openPanel(form, "night").adding);
  assert.ok(!open(form, null).adding);
  assert.equal(store.closeAdd(form).at, "marzahn");
  assert.ok(!store.closeAdd(form).adding);
});

// ---- All flats ----
// D-041: the second add card is gone; the button of the row is the one way to add.
test("All flats has one control to add a flat, the button of the row, and no add card under the list", () => {
  const two = addText(byAddress(), LISTING.replace("Oranienstr. 25, 10999", "Leipziger Straße 47, 10117"));
  for (const state of [createState(), byAddress(), two]) {
    const html = listView(open(state, "list"));
    assert.equal(html.match(/data-action="add-flat"/g).length, 1);
    assert.match(/<nav class="tabs"[^]*?<\/nav>/.exec(html)[0], /data-action="add-flat"/);
    assert.doesNotMatch(html, /class="addrow"/);
    assert.doesNotMatch(html, /data-action="home"/);
  }
});


