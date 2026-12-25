// Fix round 1 on pull request 15, the look of a typed address: the label Sample, the names in the 3D, the shops on the map.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

// The 3D, stood in for: it keeps what the page gave it, so that a test can send the names.
registerHooks({
  resolve: (specifier, context, next) => (specifier === "../world/index.js" && context.parentURL.endsWith("/world_bridge.js")
    ? { url: `data:text/javascript,${encodeURIComponent('export function mountWorld(canvas, options) { globalThis.worldOptions = options; queueMicrotask(() => options.onReady({})); return new Proxy({}, { get: (_, name) => (name === "then" ? undefined : () => true) }); }')}`, shortCircuit: true }
    : next(specifier, context)),
});

const css = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8").replace(/\/\*[^]*?\*\//g, "");
const declared = (selector) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, s]) => s.trim().split(",").includes(selector)).map(([, , body]) => body).join(";");
const px = (rule, property) => Number(new RegExp(`(?:^|;)${property}:(-?[\\d.]+)px`).exec(rule)?.[1]);

test("the label Sample is 14 px, sits half over its button's edge and takes no line", () => {
  const rule = declared("#tries em");
  assert.ok(px(rule, "font-size") >= 14, "text is at least 14 px");
  assert.ok(px(rule, "line-height") >= px(rule, "font-size"), "its line holds its letters");
  assert.equal(px(rule, "top"), -px(rule, "line-height") / 2, "its middle is on the button's edge");
  assert.match(rule, /position:absolute/);
});

// ---- the names in the 3D, with the boxes a browser would measure ----
const rect = (left, top, right, bottom) => ({ left, top, right, bottom, width: right - left, height: bottom - top });
const PHONE = { width: 390, height: 844, sheet: rect(0, 388, 390, 844), controls: [rect(16, 12, 62, 58), rect(95, 12, 295, 58), rect(328, 12, 374, 58)] };
const WIDE = { width: 1280, height: 820, sheet: rect(20, 20, 430, 800), controls: [rect(450, 20, 496, 66), rect(737, 20, 871, 66), rect(1214, 20, 1260, 66)] };
const SIZE = { width: 160, height: 48 };

const soon = async () => {
  for (let i = 0; i < 30; i++) await new Promise((done) => setImmediate(done));
};
const element = (id) => ({ id, dataset: {}, style: { props: {}, setProperty(name, value) { this.props[name] = value; } }, textContent: "", innerHTML: "", value: "", classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, append() {}, setAttribute() {}, getAttribute: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], focus() {}, closest: () => null });

/** A sample flat is open on a screen of this size. send(labels) is what the world does after a picture. */
let visits = 0;
async function screen(t, { width, height, sheet, controls }) {
  const made = {}, listeners = {}, tags = [];
  const byId = (id) => (made[id] ||= element(id));
  const body = Object.assign(element("body"), { className: "night land", appendChild: (tag) => tags.push(tag) });
  const document = { baseURI: new URL("../", import.meta.url).href, body, head: element("head"), activeElement: body, getElementById: byId, querySelector: (selector) => (/^#[\w-]+$/.test(selector) ? byId(selector.slice(1)) : element(selector)), querySelectorAll: (selector) => (selector === "#views, #top .round" ? controls.map((r) => ({ getBoundingClientRect: () => r })) : []), createElement: (tag) => Object.assign(element(tag), { offsetWidth: SIZE.width, offsetHeight: SIZE.height }), addEventListener: (type, listener) => (listeners[type] ??= []).push(listener) };
  Object.assign(byId("name"), { offsetWidth: SIZE.width, offsetHeight: SIZE.height });
  byId("sheet").getBoundingClientRect = () => sheet;
  const store = () => ({ getItem: () => null, setItem() {}, removeItem() {} });
  const globals = { innerWidth: width, innerHeight: height, document, location: { hostname: "flatwing.example", origin: "https://flatwing.example", href: "https://flatwing.example/", pathname: "/", search: "", hash: "" }, sessionStorage: store(), localStorage: store(), fetch: async () => ({ ok: true, status: 200, json: async () => ({ features: [] }) }), addEventListener() {} };
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import(`../js/ui/dom.js?review15_round1b=${++visits}`);
  await soon();
  const button = { dataset: { action: "open", id: "marzahn" }, closest: (selector) => (selector === "[data-action]" ? button : null) };
  for (const listener of listeners.click) listener({ target: button });
  await soon();
  assert.ok(globalThis.worldOptions, "premise: the page asked the world for its names");

  /** Where the name is drawn, as [left, top, right, bottom], or null when it is not. */
  const boxOf = (tag) => {
    if (tag?.style.opacity !== "1") return null;
    const [, x, y, ax, ay] = /^translate\((-?[\d.]+)px, (-?[\d.]+)px\) translate\((.+), (.+)\)$/.exec(tag.style.transform);
    const left = Number(x) + (ax === "26px" ? 26 : ax.startsWith("calc") ? -SIZE.width - 26 : -SIZE.width / 2);
    const top = Number(y) - SIZE.height * (ay === "-120%" ? 1.2 : 0.5);
    return [left, top, left + SIZE.width, top + SIZE.height];
  };
  return (label) => {
    const house = label.id === "house";
    globalThis.worldOptions.onLabels([{ small: "", kind: "roof", front: true, title: house ? "Marzahn" : "Weberwiese", id: "mark0", ...label }]);
    const tag = house ? byId("name") : tags.find((each) => each.style.opacity === "1") ?? null;
    return { box: boxOf(tag), arrow: parseFloat(tag?.style.props["--a"] ?? "0") };
  };
}

const crosses = ([left, top, right, bottom], r) => left < r.right && right > r.left && top < r.bottom && bottom > r.top;
function clear(box, { width, height, sheet, controls }, message) {
  assert.ok(box, `${message}: it is drawn`);
  assert.ok(box[0] >= 0 && box[1] >= 0 && box[2] <= width && box[3] <= height, `${message}: whole on the screen, ${box}`);
  for (const r of [sheet, ...controls]) assert.ok(!crosses(box, r), `${message}: ${box} lies under a control at ${r.left},${r.top}`);
}
const LIMIT = { timeout: 5000 };

test("on a phone a name moves clear of the round buttons, the switch and the sheet", LIMIT, async (t) => {
  const send = await screen(t, PHONE);
  clear(send({ title: "Alexanderplatz", left: 340, top: -300, edge: true, first: true }).box, PHONE, "the goal, pinned under the night button");
  clear(send({ left: 200, top: 100 }).box, PHONE, "a stop under the switch");
  clear(send({ left: 195, top: 375, kind: "street" }).box, PHONE, "a name half under the sheet");
  clear(send({ id: "house", left: 195, top: 90, kind: "house" }).box, PHONE, "the house");
});

test("on a wide screen a name moves clear of the panel and the round buttons", LIMIT, async (t) => {
  const send = await screen(t, WIDE);
  clear(send({ left: 470, top: 400 }).box, WIDE, "beside the panel");
  clear(send({ left: 1200, top: -40, edge: true, first: true }).box, WIDE, "the goal");
  clear(send({ id: "house", left: 440, top: 400, kind: "house" }).box, WIDE, "the house");
});

test("a name whose place is off the screen or under the sheet is dropped", LIMIT, async (t) => {
  const send = await screen(t, PHONE);
  for (const [left, top] of [[420, 200], [-5, 200], [200, -5], [200, 500]]) assert.equal(send({ left, top }).box, null, `${left},${top}`);
  assert.equal(send({ id: "house", left: 420, top: 200, kind: "house" }).box, null, "the house too");
});

test("a name the screen's edge would cut is shifted fully inside, and its arrow stays on it", LIMIT, async (t) => {
  const send = await screen(t, PHONE);
  for (const [left, top, kind] of [[385, 200], [5, 200], [300, 200, "right"], [60, 200, "left"], [200, 30, "street"]]) {
    const { box, arrow } = send({ left, top, ...(kind && { kind }) });
    clear(box, { ...PHONE, controls: [] }, `${left},${top}`);
    assert.ok(Math.abs(arrow) <= SIZE.width / 2 - 14, "the arrow stays on the name");
  }
});
