// Review round 4 on pull request 15, the taste lens: the names of a trip, the goal under the switch, the house over a pin.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { SAMPLE_STOPS } from "../data/baked/sample_stops.js";
import { PLACES } from "../js/ui/sample_places.js";
import { goalClear, ringOf, screenAt, screenOf, shot, ringOn } from "../js/world/camera.js";
import { HOMES } from "../js/world/houses.js";
import { showOf } from "../js/world/shows.js";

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
async function trip(t, { width, height, sheet, controls }, address = null, panel = "work") {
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
  await press("panel", panel);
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

// The trip of the sample Kreuzberg on a wide screen. In headless Chrome the goal's marker stood at 852, 28: behind the switch.
const WINDOW = screenOf({ width: 1280, height: 820 });
const PHONE_WINDOW = screenOf({ width: 390, height: 844, sheet: 456 });
const show = showOf("work", HOMES.kreuzberg, PLACES.kreuzberg);
const goal = show.marks.find((mark) => mark.edge);
const spot = (pose, screen, m) => screenAt(pose, HOMES.kreuzberg, screen, [m.x, m.y, m.z]);

// BH-005
test("on a wide screen the trip is framed with the goal's marker below the switch, and the listed stops stay in the picture", () => {
  const pose = shot("work", HOMES.kreuzberg, WINDOW, show.more), framed = goalClear(pose, HOMES.kreuzberg, WINDOW, show.marks);
  assert.ok(spot(pose, WINDOW, goal)[1] < 66, "premise: the goal stands at the switch");
  assert.ok(spot(framed, WINDOW, goal)[1] >= 135, `room for the marker and the name above it: ${spot(framed, WINDOW, goal)}`);
  assert.deepEqual({ ...framed, offy: pose.offy }, pose, "the picture only moves down");
  for (const mark of show.marks.filter((m) => !m.edge)) {
    const [, before] = spot(pose, WINDOW, mark), [, after] = spot(framed, WINDOW, mark);
    if (before <= WINDOW.height) assert.ok(after <= WINDOW.height - 60, `${mark.title} stays in the picture: ${after}`);
  }
});

// BH-005
test("a phone, and a goal far above the screen, keep the frame they had", () => {
  const phone = shot("work", HOMES.kreuzberg, PHONE_WINDOW, show.more);
  assert.equal(goalClear(phone, HOMES.kreuzberg, PHONE_WINDOW, show.marks), phone);
  const pose = shot("work", HOMES.kreuzberg, WINDOW, show.more), far = [{ ...goal, z: 4000 }];
  assert.equal(goalClear(pose, HOMES.kreuzberg, WINDOW, far), pose);
  assert.equal(goalClear(pose, HOMES.kreuzberg, WINDOW, []), pose, "no goal");
});

// BH-005
test("the world shows the goal below the switch once the trip is opened", LIMIT, async () => {
  const { openPage, mountWorld } = await import("../js/world/tests/stage.mjs");
  const page = openPage({ width: 1280, height: 820, reduced: true });
  let names = [];
  const world = mountWorld(page.canvas, { onLabels: (list) => (names = list) });
  const flown = world.flyTo("kreuzberg");
  for (let i = 0; i < 40; i++) await page.frame(100);
  assert.equal(await flown, true);
  world.showLayer("work", PLACES.kreuzberg);
  for (let i = 0; i < 10; i++) await page.frame(100);
  const at = names.find((name) => name.title === "Alexanderplatz");
  world.dispose();
  assert.ok(at?.top >= 135, `the goal is drawn at ${at?.left}, ${at?.top}`);
});

// Groceries at Karl-Marx-Allee 90 on a phone, as the world sent it in headless Chrome: the nearest shop stands beside the house.
const SHOPS = [[176, 176], [216, 133], [64, 193], [271, 96]];
const groceries = (at) => [...SHOPS.map(([left, top], i) => ({ title: `Shop ${i + 1}`, small: "108 m", left, top })), house(...at)];

// BH-005
test("the house's name slides off a numbered pin: the pin is never under it, and its arrow stays on the house", LIMIT, async (t) => {
  const send = await trip(t, PHONE, "Karl-Marx-Allee 90, 10243 Berlin", "food");
  const { Marzahn } = send(groceries([195, 218]));
  assert.ok(Marzahn);
  for (const [left, top] of SHOPS) assert.ok(!near(Marzahn.box, headOf(left, top)), `pin at ${left},${top} under ${Marzahn.box}`);
  const moved = (Marzahn.box[0] + Marzahn.box[2]) / 2 - 195;
  assert.ok(Math.abs(moved + Marzahn.arrow) <= 20, `the arrow is ${moved + Marzahn.arrow} px from the house`);
});

// BH-005
test("the house's name goes upwards when that is the shorter way off a pin", LIMIT, async (t) => {
  const send = await trip(t, PHONE, "Karl-Marx-Allee 90, 10243 Berlin", "food");
  const { Marzahn } = send([{ title: "Shop", small: "20 m", left: 195, top: 200 }, house(195, 250)]);
  assert.ok(!near(Marzahn.box, headOf(195, 200)), `${Marzahn.box}`);
  assert.ok(Math.abs((Marzahn.box[0] + Marzahn.box[2]) / 2 - 195) < 1, "still over the house");
  assert.ok(Marzahn.box[3] <= 200 && Marzahn.box[3] >= 250 - 48 * 0.2 - 60, `${Marzahn.box}`);
});

// BH-005
test("on a trip the boarding stop's name never covers its own station ring: it stands beside or below it", LIMIT, async (t) => {
  const send = await trip(t, PHONE);
  // The ring of a listed boarding stop lies on the ground, under its pin.
  const ring = [4, 308, 36, 332];
  const listed = send(KREUZBERG.map((l) => (l.title === "Kottbusser Tor" ? { ...l, ring } : l)))["Kottbusser Tor"];
  assert.ok(listed, "the boarding stop is named");
  assert.ok(!near(listed.box, ring) && !near(listed.box, headOf(18, 280)), `ring and pin stay free: ${listed.box}`);
  // A boarding stop the panel does not list: its ring lies at the point of its name.
  const own = [181, 286, 209, 314];
  const { Boarding } = send([{ title: "Boarding", small: "3 min on foot", left: 195, top: 300, ring: own }]);
  assert.ok(Boarding && !near(Boarding.box, own), `${Boarding?.box}`);
});

// BH-005
test("the world sends the boarding stop's ring with its name, as a box on the screen", LIMIT, async () => {
  const { openPage, mountWorld } = await import("../js/world/tests/stage.mjs");
  const page = openPage({ width: 1280, height: 820, reduced: true });
  let names = [];
  const world = mountWorld(page.canvas, { onLabels: (list) => (names = list) });
  const flown = world.flyTo("kreuzberg");
  for (let i = 0; i < 40; i++) await page.frame(100);
  assert.equal(await flown, true);
  world.showLayer("work", PLACES.kreuzberg);
  for (let i = 0; i < 10; i++) await page.frame(100);
  const at = names.find((name) => name.title === "Kottbusser Tor");
  world.dispose();
  const [left, top, right, bottom] = at.ring ?? [];
  assert.ok(right - left > 4 && bottom > top, `${at.ring}`);
  assert.ok(at.left > left && at.left < right, "around the stop");
  assert.deepEqual(names.filter((name) => name.ring).map((name) => name.title), ["Kottbusser Tor"]);
});

// BH-005
test("on a wide screen the trip is framed sideways too: the boarding stop, its ring and every listed stop are right of the panel", () => {
  // As the page asks for it: with the stops the panel of the trip lists, each with its number (js/ui/world_bridge.js).
  const listed = showOf("work", HOMES.kreuzberg, { ...PLACES.kreuzberg, stops: SAMPLE_STOPS.stops.kreuzberg.places, numbered: true });
  const pose = shot("work", HOMES.kreuzberg, WINDOW, listed.more), framed = goalClear(pose, HOMES.kreuzberg, WINDOW, listed.marks, ringOf(listed));
  const on = (east, north, up) => screenAt(framed, HOMES.kreuzberg, WINDOW, [east, north, up]);
  const inside = (what, [left, top, right, bottom]) => {
    assert.ok(left >= WIDE.sheet.right && right <= WINDOW.width && top >= 0 && bottom <= WINDOW.height, `${what} is in the picture right of the panel: ${[left, top, right, bottom].map(Math.round)}`);
    for (const control of WIDE.controls) assert.ok(!near([left, top, right, bottom], boxOf(control)), `${what} is clear of the controls: ${[left, top, right, bottom].map(Math.round)}`);
  };
  const stops = listed.marks.filter((mark) => mark.small.endsWith(" m") || mark.small.endsWith(" on foot"));
  assert.equal(stops.length, SAMPLE_STOPS.stops.kreuzberg.places.length, "premise: every listed stop, the boarding one among them");
  for (const mark of stops) inside(mark.title, headOf(...on(mark.x, mark.y, mark.z)));
  const [x, y, r] = ringOf(listed);
  for (const [east, north] of [[x - r, y], [x + r, y], [x, y - r], [x, y + r]]) inside("the ring", [...on(east, north, 3), ...on(east, north, 3)]);
  inside("the house", [...on(...HOMES.kreuzberg.at, HOMES.kreuzberg.top), ...on(...HOMES.kreuzberg.at, HOMES.kreuzberg.top)]);
  const end = listed.marks.find((mark) => mark.edge), at = on(end.x, end.y, end.z);
  assert.ok(at[1] >= 135, `room for the goal's marker and name: ${at}`);
  inside("the goal", [...at, ...at]);
});

// BH-005
test("a short house name slides no further than its arrow can follow: the arrow ends on the roof", LIMIT, async (t) => {
  const send = await trip(t, PHONE, "Karl-Marx-Allee 90, 10243 Berlin", "food");
  globalThis.document.getElementById("name").offsetWidth = 60;
  // Off this pin is 42 px aside, or further up than the name may go.
  const { Marzahn } = send([{ title: "Shop", small: "20 m", left: 199, top: 180 }, house(195, 250)]);
  const centre = (Marzahn.box[0] + Marzahn.box[2]) / 2; // drawn() measures with SIZE: its centre is the name's
  assert.ok(Math.abs(centre + Marzahn.arrow - 195) <= 20, `the arrow is ${centre + Marzahn.arrow - 195} px from the house`);
});

// BH-005
test("a listed stop near the foot of the picture keeps its room below: the camera steps back for it", () => {
  const pose = shot("work", HOMES.kreuzberg, WINDOW, show.more);
  const boards = show.marks.find((mark) => mark.small.endsWith(" on foot"));
  // A stop 100 px above the foot of the window: less than the way down that the goal needs.
  const south = Array.from({ length: 4000 }, (_, i) => ({ ...boards, title: "Low", y: boards.y - i })).find((mark) => spot(pose, WINDOW, mark)[1] >= 720);
  assert.ok(south && spot(pose, WINDOW, south)[1] - spot(pose, WINDOW, goal)[1] > 0, "premise: a mark low in the picture");
  const framed = goalClear(pose, HOMES.kreuzberg, WINDOW, [goal, south]);
  assert.ok(spot(framed, WINDOW, goal)[1] >= 135, `goal: ${spot(framed, WINDOW, goal)}`);
  assert.ok(spot(framed, WINDOW, south)[1] <= WINDOW.height - 60, `the low stop: ${spot(framed, WINDOW, south)}`);
});

// BH-005
test("on a trip the boarding stop's name moves aside off a pin before it goes under its own", LIMIT, async (t) => {
  const send = await trip(t, PHONE);
  const { Boarding } = send([{ title: "Boarding", small: "3 min on foot", left: 195, top: 300 }, { title: "Shop", small: "20 m", left: 270, top: 250 }]);
  assert.ok(!near(Boarding.box, headOf(270, 250)), `${Boarding.box}`);
  assert.ok(Boarding.box[3] <= 300 && !Boarding.classes.includes("away"), `still above its point, with its arrow: ${Boarding.box}`);
  assert.ok((Boarding.box[0] + Boarding.box[2]) / 2 < 195, "moved sideways");
});

// The name above the boarding stop's point is taken by a pin that it cannot slide off.
const BOARDING = { title: "Boarding", small: "3 min on foot", left: 195, top: 300 };
const ABOVE = { title: "Above", small: "20 m", left: 195, top: 252 };

// BH-005
test("on a trip the boarding stop's name does not go under its pin onto another pin", LIMIT, async (t) => {
  const send = await trip(t, PHONE);
  assert.ok(send([BOARDING, ABOVE]).Boarding.box[1] >= 300, "premise: it goes under its pin");
  assert.equal(send([BOARDING, ABOVE, { title: "Below", small: "30 m", left: 195, top: 340 }]).Boarding, null);
});

// BH-005
test("on a trip the boarding stop's name does not go under its pin onto the house", LIMIT, async (t) => {
  const send = await trip(t, PHONE);
  // Only the roof reaches under the pin: the house's name ends above that place.
  assert.equal(send([BOARDING, ABOVE, house(195, 338)]).Boarding, null);
});

// BH-005
test("the house's name stays where it is when a pin is off only further than it may slide, aside or up", LIMIT, async (t) => {
  const send = await trip(t, PHONE, "Karl-Marx-Allee 90, 10243 Berlin", "food");
  // Off this pin is 96 px aside (the limit is 86) or 62 px up (the limit is 60).
  const { Marzahn } = send([{ title: "Shop", small: "20 m", left: 195, top: 180 }, house(195, 250)]);
  assert.ok(Math.abs((Marzahn.box[0] + Marzahn.box[2]) / 2 - 195) < 1, `not aside: ${Marzahn.box}`);
  assert.ok(Math.abs(Marzahn.box[1] - (250 - 48 * 1.2)) < 1, `not up: ${Marzahn.box}`);
});

// BH-005
test("on a trip a listed stop keeps its name, with its distance, when it has to leave its point", LIMIT, async (t) => {
  const send = await trip(t, PHONE);
  const { Listed, Way } = send([{ title: "Listed", small: "114 m", left: 195, top: 78 }, { title: "Way", left: 80, top: 78 }]);
  assert.equal(Way, null, "premise: a stop on the way at this height is left out");
  assert.ok(Listed && Listed.box[1] >= 58, `below the switch: ${Listed?.box}`);
});

/** A mark that the camera at this pose shows at [x, y]: two of its values are moved until it stands there. */
function markAt(pose, x, y, mark = {}, [a, b] = ["x", "y"], home = HOMES.kreuzberg) {
  const at = { x: 0, y: 0, z: 8, title: "Stop", small: "100 m", ...mark };
  for (let i = 0; i < 40; i++) {
    const here = spot(pose, WINDOW, at), da = spot(pose, WINDOW, { ...at, [a]: at[a] + 1 }), db = spot(pose, WINDOW, { ...at, [b]: at[b] + 1 });
    const [p, q, r, s] = [da[0] - here[0], db[0] - here[0], da[1] - here[1], db[1] - here[1]], det = p * s - q * r;
    at[a] += ((x - here[0]) * s - (y - here[1]) * q) / det;
    at[b] += ((y - here[1]) * p - (x - here[0]) * r) / det;
  }
  const there = spot(pose, WINDOW, at);
  assert.ok(Math.hypot(there[0] - x, there[1] - y) < 1, `premise: a mark at ${x}, ${y}: ${there}`);
  return at;
}
const framing = () => shot("work", HOMES.kreuzberg, WINDOW, show.more);

// BH-005
test("on a wide screen a stop behind the panel moves the picture sideways, and nothing else", () => {
  const pose = framing(), end = markAt(pose, 900, 300, { edge: true, small: "9 min" }), stop = markAt(pose, 350, 500);
  const framed = goalClear(pose, HOMES.kreuzberg, WINDOW, [end, stop]);
  assert.ok(spot(framed, WINDOW, stop)[0] - 14 >= WIDE.sheet.right, `right of the panel: ${spot(framed, WINDOW, stop)}`);
  assert.deepEqual({ ...framed, offx: pose.offx }, pose);
});

// The boarding stop far out to the south-west: its ring lies on the ground, below its pin head.
const SOUTH = { stops: [["Board", -400, -600]], trip: { legs: [["U8", "#000000", [["Board", 5, -400, -600], PLACES.kreuzberg.trip.legs.at(-1)[2].at(-1)]]] } };
/** The frame keeps 70 pixels free under the lowest listed thing. */
const FOOT = WINDOW.height - 70;

// BH-005
test("the boarding stop's ring is in the frame also where its pin head alone would be", () => {
  const south = showOf("work", HOMES.kreuzberg, SOUTH), pose = shot("work", HOMES.kreuzberg, WINDOW, south.more);
  const low = (ring) => ringOn(goalClear(pose, HOMES.kreuzberg, WINDOW, south.marks, ring), HOMES.kreuzberg, WINDOW, ringOf(south))[3];
  assert.ok(low(null) > WINDOW.height, `premise: without the ring it is out of the picture: ${low(null)}`);
  assert.ok(low(ringOf(south)) <= FOOT, `the ring ends at ${low(ringOf(south))}`);
});

// BH-005
test("the world frames the trip with the boarding stop's ring", LIMIT, async () => {
  const { openPage, mountWorld } = await import("../js/world/tests/stage.mjs");
  const page = openPage({ width: 1280, height: 820, reduced: true });
  let names = [];
  const world = mountWorld(page.canvas, { onLabels: (list) => (names = list) });
  const flown = world.flyTo("kreuzberg");
  for (let i = 0; i < 40; i++) await page.frame(100);
  assert.equal(await flown, true);
  world.showLayer("work", SOUTH);
  for (let i = 0; i < 10; i++) await page.frame(100);
  const at = names.find((name) => name.title === "Board");
  world.dispose();
  assert.ok(at?.ring?.[3] <= FOOT, `the ring ends at ${at?.ring?.[3]}`);
});

// BH-005
test("a screen without the side panel keeps its frame, also one that is wide enough to move", () => {
  const narrow = screenOf({ width: 768, height: 1024, sheet: 460 }), pose = shot("work", HOMES.kreuzberg, narrow, show.more);
  const marks = [{ ...goal, x: 0, y: 0, z: 8 }, { x: -400, y: 0, z: 8, title: "Stop", small: "400 m" }];
  assert.equal(narrow.wide, false);
  assert.notEqual(goalClear(pose, HOMES.kreuzberg, { ...narrow, wide: true }, marks), pose, "premise: these marks force a move");
  assert.equal(goalClear(pose, HOMES.kreuzberg, narrow, marks), pose);
});

// BH-005
test("a goal far above the screen forces no move down and none sideways: a stop behind the panel moves only itself in", () => {
  const pose = framing(), stop = markAt(pose, 350, 500);
  // Above the screen, and further right than the frame reaches.
  const end = markAt(pose, 1500, -300, { edge: true, small: "9 min", y: 300 }, ["x", "z"]);
  const framed = goalClear(pose, HOMES.kreuzberg, WINDOW, [end, stop]);
  assert.ok(spot(framed, WINDOW, stop)[0] - 14 >= WIDE.sheet.right, `the stop is in: ${spot(framed, WINDOW, stop)}`);
  assert.deepEqual({ ...framed, offx: pose.offx }, pose, "no step back and no move down for the goal");
});

// The sample Kreuzberg as the page asks for it, with the stops of the panel. Moritzplatz is a stop on the way.
const SAMPLE = showOf("work", HOMES.kreuzberg, { ...PLACES.kreuzberg, stops: SAMPLE_STOPS.stops.kreuzberg.places, numbered: true });
const onTheWay = (mark) => !mark.edge && !mark.small;
function framedOn(window) {
  const pose = shot("work", HOMES.kreuzberg, window, SAMPLE.more);
  const frame = (marks) => goalClear(pose, HOMES.kreuzberg, window, marks, ringOf(SAMPLE));
  return { frame, all: frame(SAMPLE.marks), without: frame(SAMPLE.marks.filter((mark) => !onTheWay(mark))) };
}
const moritz = SAMPLE.marks.find((mark) => mark.title === "Moritzplatz");

// BH-005
test("a stop on the way is part of the frame when that steps the camera back by 15 percent at most", () => {
  const { all, without } = framedOn(WINDOW);
  assert.ok(onTheWay(moritz), "premise");
  assert.ok(spot(without, WINDOW, moritz)[0] < WIDE.sheet.right, "premise: it lies behind the panel");
  assert.ok(spot(all, WINDOW, moritz)[0] - 14 >= WIDE.sheet.right, `Moritzplatz: ${spot(all, WINDOW, moritz)}`);
  assert.ok(all.dist > without.dist && all.dist <= without.dist * 1.15 + 1e-9, `${all.dist / without.dist}`);
});

// BH-005
test("a stop on the way that does not fit within 15 percent is left out of the frame, and the others still count", () => {
  const small = screenOf({ width: 1024, height: 768 }), { all, without } = framedOn(small);
  assert.ok(spot(without, small, moritz)[0] < WIDE.sheet.right, "premise: it lies behind the panel");
  assert.deepEqual(all, without);
  const pose = framing(), end = markAt(pose, 900, 300, { edge: true, small: "9 min" });
  const far = markAt(pose, -900, 500, { small: "" }), near = markAt(pose, 350, 500, { small: "" });
  const framed = goalClear(pose, HOMES.kreuzberg, WINDOW, [end, far, near]);
  assert.ok(spot(framed, WINDOW, near)[0] - 14 >= WIDE.sheet.right, `the near one: ${spot(framed, WINDOW, near)}`);
  assert.ok(spot(framed, WINDOW, far)[0] < 0 && framed.dist === pose.dist, "the far one is not followed");
});

// BH-005
test("a stop on the way does not pull a far goal down to the switch", () => {
  const home = HOMES.karlshorst;
  const trip = showOf("work", home, { ...PLACES.karlshorst, stops: SAMPLE_STOPS.stops.karlshorst.places, numbered: true });
  const framed = goalClear(shot("work", home, WINDOW, trip.more), home, WINDOW, trip.marks, ringOf(trip));
  const end = trip.marks.find((mark) => mark.edge), [, y] = screenAt(framed, home, WINDOW, [end.x, end.y, end.z]);
  assert.ok(y < -40, `the goal stays above the screen, named at the edge: ${y}`);
});

// The boarding stop's point at 195, 250 with its ring around it. A pin takes the place above it, one below it takes
// both places under it, so only the two places beside the ring are left: left first, then right.
const RINGED = { title: "Boarding", small: "3 min on foot", left: 195, top: 250, ring: [181, 236, 209, 264] };
const AROUND = [{ title: "Above", small: "20 m", left: 195, top: 202 }, { title: "Under", small: "30 m", left: 195, top: 290 }];

// BH-005
test("on a trip the boarding stop's name stands left of its ring when there is no room above or under", LIMIT, async (t) => {
  const send = await trip(t, PHONE);
  const { Boarding } = send([RINGED, ...AROUND]);
  assert.ok(Boarding, "named");
  assert.ok(Boarding.box[2] <= RINGED.ring[0] && Boarding.classes.includes("away"), `left of the ring: ${Boarding.box}`);
});

// BH-005
test("on a trip the boarding stop's name stands right of its ring when a pin takes the left side", LIMIT, async (t) => {
  const send = await trip(t, PHONE);
  const { Boarding } = send([RINGED, ...AROUND, { title: "Left", small: "40 m", left: 40, top: 240 }]);
  assert.ok(Boarding, "named");
  assert.ok(Boarding.box[0] >= RINGED.ring[2], `right of the ring: ${Boarding.box}`);
});

// BH-005
test("on a trip the boarding stop's name does not go under its pin onto the panel", LIMIT, async (t) => {
  const send = await trip(t, PHONE);
  const low = [{ ...BOARDING, top: 345 }, { ...ABOVE, top: 297 }];
  assert.equal(send(low).Boarding, null, `the place under the pin reaches the panel at ${PHONE.sheet.top}`);
});

// BH-005
test("on a trip the boarding stop's name does not go under its pin onto a control", LIMIT, async (t) => {
  const send = await trip(t, { ...PHONE, controls: [rect(123, 290, 268, 336)] });
  assert.equal(send([{ ...BOARDING, top: 250 }, { ...ABOVE, top: 202 }]).Boarding, null);
});
