// Review round 3 on pull request 15: the names in the 3D, the street list, the bird's name and the trip strip on a phone.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { readList } from "../js/streets.js";
import { streetsFor } from "../js/ui/suggest.js";

// The 3D, stood in for: it keeps what the page gave it, so that a test can send the names.
registerHooks({
  resolve: (specifier, context, next) => (specifier === "../world/index.js" && context.parentURL.endsWith("/world_bridge.js")
    ? { url: `data:text/javascript,${encodeURIComponent('export function mountWorld(canvas, options) { globalThis.worldOptions = options; queueMicrotask(() => options.onReady({})); return new Proxy({}, { get: (_, name) => (name === "then" ? undefined : () => true) }); }')}`, shortCircuit: true }
    : next(specifier, context)),
});

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const css = read("../styles/page.css").replace(/\/\*[^]*?\*\//g, "");
const LIMIT = { timeout: 5000 };

const rect = (left, top, right, bottom) => ({ left, top, right, bottom, width: right - left, height: bottom - top });
const PHONE = { width: 390, height: 844, sheet: rect(0, 388, 390, 844), controls: [rect(16, 12, 62, 58), rect(123, 12, 268, 58), rect(328, 12, 374, 58)] };
const WIDE = { width: 1280, height: 820, sheet: rect(20, 20, 430, 800), controls: [rect(450, 20, 496, 66), rect(784, 20, 926, 66), rect(1214, 20, 1260, 66)] };
const SIZE = { width: 160, height: 48 };

const soon = async () => {
  for (let i = 0; i < 30; i++) await new Promise((done) => setImmediate(done));
};
const element = (id) => ({ id, dataset: {}, style: { props: {}, setProperty(name, value) { this.props[name] = value; } }, textContent: "", innerHTML: "", value: "", classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, append() {}, setAttribute() {}, getAttribute: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], focus() {}, closest: () => null });
const HOUSE = { geometry: { type: "Point", coordinates: [389000, 5820000] }, properties: { adressid: "a1", str_name: "Karl-Marx-Allee", hnr: 90, plz: "10243", ort_name: "Friedrichshain", plr_nr: "02100101" } };
const BUILDING = { geometry: { type: "Polygon", coordinates: [[[388995, 5819995], [389005, 5819995], [389005, 5820005], [388995, 5820005], [388995, 5819995]]] }, properties: { aog: 5 } };
const register = (url) => (url.includes("adressen_berlin") ? [HOUSE] : url.includes("alkis_gebaeude") ? [BUILDING] : []);

/** The trip of the sample Marzahn, or of a typed address, is open. send(labels) is what the world does after a picture. */
let visits = 0;
async function trip(t, { width, height, sheet, controls }, address = null) {
  const made = {}, listeners = {}, tags = [];
  const byId = (id) => (made[id] ||= element(id));
  const body = Object.assign(element("body"), { className: "night land", appendChild: (tag) => tags.push(tag) });
  const document = { baseURI: new URL("../", import.meta.url).href, body, head: element("head"), activeElement: body, getElementById: byId, querySelector: (selector) => (/^#[\w-]+$/.test(selector) ? byId(selector.slice(1)) : element(selector)), querySelectorAll: (selector) => (selector === "#views, #top .round" ? controls.map((r) => ({ getBoundingClientRect: () => r })) : []), createElement: (tag) => Object.assign(element(tag), { offsetWidth: SIZE.width, offsetHeight: SIZE.height }), addEventListener: (type, listener) => (listeners[type] ??= []).push(listener) };
  Object.assign(byId("name"), { offsetWidth: SIZE.width, offsetHeight: SIZE.height });
  byId("sheet").getBoundingClientRect = () => sheet;
  const store = () => ({ getItem: () => null, setItem() {}, removeItem() {} });
  const globals = { innerWidth: width, innerHeight: height, document, location: { hostname: "flatwing.example", origin: "https://flatwing.example", href: "https://flatwing.example/", pathname: "/", search: "", hash: "" }, sessionStorage: store(), localStorage: store(), fetch: async (url) => ({ ok: true, status: 200, json: async () => ({ features: register(String(url)) }) }), addEventListener() {} };
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import(`../js/ui/dom.js?review15_round3b=${++visits}`);
  await soon();
  const press = async (action, id) => {
    const button = { dataset: { action, id }, closest: (selector) => (selector === "[data-action]" ? button : null) };
    for (const listener of listeners.click) listener({ target: button });
    await soon();
  };
  if (address) {
    byId("q").value = address;
    for (const listener of listeners.submit) listener({ preventDefault() {} });
    await soon();
  } else await press("open", "marzahn");
  await press("panel", "work");
  assert.ok(globalThis.worldOptions, "premise: the page asked the world for its names");

  /** What is drawn under this title: its box as [left, top, right, bottom], its arrow and its classes. Null if not drawn. */
  const drawn = (tag) => {
    if (tag?.style.opacity !== "1") return null;
    const [, x, y, ax, ay] = /^translate\((-?[\d.]+)px, (-?[\d.]+)px\) translate\((.+), (.+)\)$/.exec(tag.style.transform);
    const left = Number(x) + (ax === "26px" ? 26 : ax.startsWith("calc") ? -SIZE.width - 26 : -SIZE.width / 2);
    const top = Number(y) - SIZE.height * (ay === "-120%" ? 1.2 : 0.5);
    return { box: [left, top, left + SIZE.width, top + SIZE.height], arrow: parseFloat(tag.style.props["--a"] ?? "0"), classes: tag.className.split(" ") };
  };
  return (labels) => {
    const list = labels.map((l, i) => ({ id: `mark${i}`, small: "", kind: "roof", front: true, ...l }));
    globalThis.worldOptions.onLabels(list);
    return Object.fromEntries(list.map((l) => [l.title, drawn(l.id === "house" ? byId("name") : tags.find((tag) => tag.innerHTML === l.title))]));
  };
}
const house = (left, top) => ({ id: "house", title: "Marzahn", kind: "house", left, top });
/** Two boxes come closer than gap. */
const near = ([left, top, right, bottom], [l, t, r, b], gap = 0) => left < r + gap && right > l - gap && top < b + gap && bottom > t - gap;
const boxOf = (r) => [r.left, r.top, r.right, r.bottom];
const headOf = (left, top) => [left - 14, top, left + 14, top + 28];
const roofOf = (left, top) => [left - 20, top, left + 20, top + 40];

// BH-005
test("on a sample's trip the house's name is placed first: a stop that would cover it is left out", LIMIT, async (t) => {
  const send = await trip(t, PHONE);
  // The world sends the house last, and the first stop asks to be shown.
  const { Marzahn, Stop, Far } = send([{ title: "Stop", left: 230, top: 250, first: true }, { title: "Far", left: 90, top: 340 }, house(195, 250)]);
  assert.ok(Marzahn, "the house keeps its name");
  assert.ok(Math.abs((Marzahn.box[0] + Marzahn.box[2]) / 2 - 195) < 1, "over its house");
  assert.equal(Stop, null);
  assert.ok(Far, "a stop that is clear of it keeps its name");
});

// BH-005
test("at a typed address a stop's name slides off the house or is left out", LIMIT, async (t) => {
  const send = await trip(t, PHONE, "Karl-Marx-Allee 90, 10243 Berlin");
  for (const left of [200, 240, 260, 320]) {
    const { Marzahn, Weberwiese } = send([{ title: "Weberwiese", left, top: 240 }, house(195, 250)]);
    assert.ok(Marzahn, `the house, with a stop at ${left}`);
    if (!Weberwiese) continue;
    assert.ok(!near(Weberwiese.box, Marzahn.box), `names apart at ${left}: ${Weberwiese.box}`);
    assert.ok(!near(Weberwiese.box, roofOf(195, 250)), `the roof stays free at ${left}: ${Weberwiese.box}`);
  }
});

// BH-005
test("the house's name is not dropped for the pin of a stop", LIMIT, async (t) => {
  for (const address of [null, "Karl-Marx-Allee 90, 10243 Berlin"]) {
    const send = await trip(t, PHONE, address);
    assert.ok(send([{ title: "Stop", left: 195, top: 220 }, house(195, 250)]).Marzahn, `${address}`);
  }
});

// BH-005
test("a goal in view that would cover the house moves and keeps its name", LIMIT, async (t) => {
  const send = await trip(t, PHONE, "Karl-Marx-Allee 90, 10243 Berlin");
  const { Marzahn, Goal } = send([{ title: "Goal", left: 195, top: 240, edge: true, first: true }, house(195, 250)]);
  assert.ok(Goal);
  assert.ok(!near(Goal.box, Marzahn.box) && !near(Goal.box, roofOf(195, 250)), `${Goal.box}`);
});

// BH-005
test("a goal that is off the screen is a note: no arrow, 8 px clear of the pins, the buttons and the switch", LIMIT, async (t) => {
  for (const [screen, places] of [[PHONE, [[283, 105], [240, 40], [195, -300], [380, 70]]], [WIDE, [[930, 45], [760, 90], [1250, -20], [200, 300]]]]) {
    const send = await trip(t, screen);
    for (const [left, top] of places) {
      const stops = [{ title: "Three", left: 300, top: 110 }, { title: "Four", left: 130, top: 120 }, { title: "Five", left: 900, top: 100 }];
      const { Goal } = send([...stops, { title: "Goal", left, top, edge: true, first: true }]);
      const at = `goal at ${left},${top} on ${screen.width}: ${Goal?.box}`;
      assert.ok(Goal, at);
      assert.ok(Goal.classes.includes("away"), at);
      assert.equal(Goal.arrow, 0, at);
      for (const stop of stops) if (stop.left <= screen.width) assert.ok(!near(Goal.box, headOf(stop.left, stop.top), 7.9), `${at}, pin ${stop.title}`);
      for (const r of [...screen.controls, screen.sheet]) assert.ok(!near(Goal.box, boxOf(r), 7.9), `${at}, control at ${r.left}`);
      assert.ok(Goal.box[0] >= 10 && Goal.box[2] <= screen.width - 10 && Goal.box[1] >= 10, at);
    }
  }
  assert.match(css, /\.tag\.away::after\{display:none\}/);
  // The class is the tag's own: ".note" is a block of the panel, whose box would move the name.
  assert.equal(css.match(/\.away\b/g).length, 1);
});

// BH-005
test("a goal in view keeps its arrow", LIMIT, async (t) => {
  const send = await trip(t, PHONE);
  const { Goal } = send([{ title: "Goal", left: 195, top: 250, edge: true, first: true }]);
  assert.ok(!Goal.classes.includes("away"));
});

// BH-017
test("the street list: what begins so, then a later word, and no stranger", () => {
  const streets = readList(JSON.parse(read("../data/baked/streets.json")));
  const names = (text, list = streets) => streetsFor(text, list).map((s) => s.name);
  for (const text of ["Oranienstr", "oranienstr.", "Oranienstrasse", "Oranienstraße"]) assert.deepEqual(names(text), ["Oranienstraße"], text);
  const oranien = names("Oranien");
  for (const name of ["Oranienstraße", "Oranienburger Straße", "Oranienplatz"]) assert.ok(oranien.includes(name), name);
  assert.ok(oranien.every((name) => name.startsWith("Oranien")), `${oranien}`);
  const made = (...list) => readList({ districts: ["Mitte"], streets: list.map((name, i) => [name, String(i), [0], [10115]]) });
  // Fewer than three begin so: a look-alike with the same first two letters is listed, one without them is not.
  assert.deepEqual(names("Lindenweg", made("Lindenwegchen", "Lindemweg", "Rindenweg", "Alte Lindenweg")), ["Lindenwegchen", "Alte Lindenweg", "Lindemweg"]);
  // Three begin so: no look-alike at all.
  assert.deepEqual(names("Lindenw", made("Lindenweg", "Lindenwall", "Lindenwerder", "Lindemw")), ["Lindenweg", "Lindenwall", "Lindenwerder"]);
});

// BH-022
test("the bird at the top left is named for where it goes, and only the plus adds a flat", () => {
  const top = /<header id="top">.*?<\/header>/s.exec(read("../index.html"))[0];
  assert.match(top, /data-action="home" aria-label="Start screen" title="Start screen">/);
  assert.doesNotMatch(top, /Add a flat/);
});

test("on a phone the trip strip scrolls and fades at its cut edge, and a wide screen stays as it is", () => {
  // By the order of 27 December a phone is told by the screen's shape: any condition, not only "up to 859 px".
  const phone = [...css.matchAll(/@media[^{]*\{((?:[^{}]*\{[^{}]*\})*)\}/g)].map(([, body]) => body).join("");
  assert.match(css, /\.trip\{[^}]*overflow-x:auto/);
  assert.match(phone, /\.trip\{[^}]*[;{]?mask-image:linear-gradient\(90deg,#000 calc\(100% - 36px\),transparent\)/);
  assert.match(phone, /\.trip::after\{content:"";flex:none;width:22px\}/);
  assert.equal(css.match(/\.trip[^{]*\{[^}]*mask-image/g).length, 1, "only inside the phone's rule");
});
