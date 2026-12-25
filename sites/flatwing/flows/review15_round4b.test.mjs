// Review round 4 on pull request 15, the taste lens: the names of a trip, the goal under the switch, the house over a pin.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// The 3D, stood in for: it keeps what the page gave it, so that a test can send the names.
registerHooks({
  resolve: (specifier, context, next) => (specifier === "../world/index.js" && context.parentURL.endsWith("/world_bridge.js")
    ? { url: `data:text/javascript,${encodeURIComponent('export function mountWorld(canvas, options) { globalThis.worldOptions = options; queueMicrotask(() => options.onReady({})); return new Proxy({}, { get: (_, name) => (name === "then" ? undefined : () => true) }); }')}`, shortCircuit: true }
    : next(specifier, context)),
});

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
  await import(`../js/ui/dom.js?review15_round4b=${++visits}`);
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
    return Object.fromEntries(list.map((l) => [l.title, drawn(l.id === "house" ? byId("name") : tags.find((tag) => tag.innerHTML.startsWith(l.title)))]));
  };
}
const house = (left, top) => ({ id: "house", title: "Marzahn", kind: "house", left, top });
/** Two boxes come closer than gap. */
const near = ([left, top, right, bottom], [l, t, r, b], gap = 0) => left < r + gap && right > l - gap && top < b + gap && bottom > t - gap;
const boxOf = (r) => [r.left, r.top, r.right, r.bottom];
const headOf = (left, top) => [left - 14, top, left + 14, top + 28];
const roofOf = (left, top) => [left - 20, top, left + 20, top + 40];


// The names as the world sent them in headless Chrome: the sample Kreuzberg, its trip, on a phone.
const KREUZBERG = [
  { title: "Alexanderplatz", small: "13 min", left: 193, top: -48, first: true, edge: true },
  { title: "Kottbusser Tor", small: "6 min on foot", left: 18, top: 280 },
  { title: "Adalbertstr./Oranienstr.", small: "114 m", left: 133, top: 228 },
  { title: "Rio-Reiser-Platz", small: "160 m", left: 255, top: 273 },
  { title: "Heinrich-Heine-Str.", left: 183, top: 78 },
  house(192, 272),
];

// BH-005
test("on a trip the stop where the visitor boards keeps its name: under its pin when there is no room above", LIMIT, async (t) => {
  const send = await trip(t, PHONE);
  const drawn = send(KREUZBERG), boarding = drawn["Kottbusser Tor"];
  assert.ok(boarding, "the boarding stop is named");
  assert.ok(!near(boarding.box, headOf(18, 280)), `its own pin stays free: ${boarding.box}`);
  assert.ok(!near(boarding.box, drawn.Marzahn.box) && !near(boarding.box, roofOf(192, 272)), `the house stays free: ${boarding.box}`);
  assert.ok(boarding.classes.includes("away"), "no arrow that would point away from it");
  assert.ok(boarding.box[0] >= 10 && boarding.box[3] <= PHONE.sheet.top, `on the map: ${boarding.box}`);
});

// BH-005
test("on a trip a stop on the way that would have to leave its point is not named", LIMIT, async (t) => {
  const send = await trip(t, PHONE);
  assert.equal(send(KREUZBERG)["Heinrich-Heine-Str."], null, "its place is under the switch");
  const clear = send([{ title: "Moritzplatz", left: 100, top: 200 }])["Moritzplatz"];
  assert.ok(clear && !clear.classes.includes("away"), "a stop with room above its point keeps its name");
});

// BH-005
test("the goal of a trip gives way to the boarding stop, not the other way round", LIMIT, async (t) => {
  const send = await trip(t, PHONE);
  const { Goal, Boarding } = send([{ title: "Goal", small: "9 min", left: 200, top: 250, edge: true, first: true }, { title: "Boarding", small: "3 min on foot", left: 200, top: 250 }]);
  assert.ok(Math.abs((Boarding.box[0] + Boarding.box[2]) / 2 - 200) < 1 && !Boarding.classes.includes("away"), `${Boarding.box}`);
  assert.ok(Goal && !near(Goal.box, Boarding.box), `${Goal?.box}`);
});
