// Plan part D1: a typed address never shows an empty dark scene. The flat map stands until the 3D is ready, the 3D begins
// where the map looks, and where there is no 3D the map stays and one line says so.
//
//   js/world/flat_map.js    draws the map from what the page holds, and asks for nothing
//   js/world/camera.js      above(): the camera that sees what the map shows
//   js/world/index.js       flyTo(flat, { map, onHouse }): builds unseen, then takes over. flies(flat)
//   js/ui/world_bridge.js   DRAWING, why(flat): "soon", and "slow" after that limit
//
// Browser, city and graphics card are stand-ins. What a person sees was measured in Chrome, see the pull request.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { DRAWING, createBridge } from "../js/ui/world_bridge.js";
import { addText, createState, found, learned, open } from "../js/ui/store.js";
import { flatView, NO_3D } from "../js/ui/views/flat.js";
import { page as link } from "../agents/page_link.js";
import { above, screenAt, screenOf, shot } from "../js/world/camera.js";
import { mapOf, mapViewOf } from "../js/world/flat_map.js";
import { HOMES, houseFrom } from "../js/world/houses.js";
import { buildingsAt } from "../js/world/near.js";
import { ANSWERS, registerOf, within } from "../js/world/tests/answers.mjs";
import { mountWorld, openPage, openWorld } from "../js/world/tests/stage.mjs";
import { fading } from "./fading_canvas.mjs";

const LIMIT = { timeout: 60_000 };
const real = { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout }; // the stage has a clock of its own
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const count = (html, what) => html.split(what).length - 1;
const AT = ANSWERS.kreuzberg.at;
const FIGURE = await within(buildingsAt(AT, registerOf(ANSWERS.kreuzberg).get));
const ADDRESS = { id: "a1", label: "Oranienstraße 25, 10999 Kreuzberg", at: AT };
const placed = (state) => { const next = addText(state, "Oranienstraße 25, 10999 Berlin"); return found(next, next.flats.at(-1).id, [ADDRESS]); };
const told = (state) => learned(state, state.flats.at(-1).id, { house: FIGURE }, false);
const last = (state) => state.flats.at(-1);
/** Where a map of 270 px stands on a phone: 80 m to each side of the point. */
const SEEN = { at: [0, 0], scale: 270 / 160, x: 195, y: 182 };

/* The map */

// BH-003, BH-004, BH-024
test("before the register has given the house the map has the address point, its name and rings of a known size", () => {
  const html = mapOf(last(placed(createState())));
  assert.equal(count(html, 'class="point"'), 1);
  assert.equal(count(html, 'class="ring"'), 3);
  assert.doesNotMatch(html, /class="(own|near)"/, "no house is made up");
  assert.match(words(html), /^Oranienstraße 25 The amber point is the address, north is up\. The rings are 25 m apart\.$/);
  const listing = last(addText(createState(), "Oranienstraße 25, 10999 Berlin"));
  assert.equal(mapOf(listing), null, "nobody knows yet where it is");
});

// BH-003
test("a look-up next door lends its houses to the point, with their source and day, until the own answer is there", () => {
  const first = told(placed(createState())), second = addText(first, "Oranienstraße 27, 10999 Berlin");
  const state = found(second, last(second).id, [{ id: "a2", label: "Oranienstraße 27, 10999 Kreuzberg", at: [AT[0] + 20, AT[1]] }]);
  const html = mapOf(last(state), { flats: state.flats });
  assert.ok(count(html, 'class="near"') > 20, "the houses around");
  assert.equal(count(html, 'class="point"'), 1);
  assert.match(words(html), /The houses: Berlin city register of buildings \(ALKIS\), read \d{1,2} \w+ 20\d\d$/);
  const far = found(second, last(second).id, [{ id: "a2", label: "Oranienstraße 27", at: [AT[0] + 5000, AT[1]] }]);
  assert.doesNotMatch(mapOf(last(far), { flats: far.flats }), /class="near"/, "houses 5 km away are not on this map");
});

// BH-005, BH-024
test("with the night panel open the map marks the noise points on the walls in the colours of the 3D, pale without a figure", () => {
  const flat = last(told(placed(createState()))), places = [[0, -5, 62, "street"], [0, 5, 40, "yard"]];
  const noise = (calculated) => ({ value: { street: { db: 62, faces: "S", calculated }, yard: { db: 40, faces: "N", calculated: false } }, source: "s", places });
  const dots = (html) => [...html.matchAll(/class="noise" cx="([^"]+)" cy="([^"]+)"[^>]*fill="([^"]+)"/g)].map((m) => m.slice(1));
  const known = mapOf({ ...flat, city: { ...flat.city, noise: noise(true) } }, { night: true });
  assert.deepEqual(dots(known), [["0", "5", "#ee5a2a"], ["0", "-5", "#3d7bff"]], "north is up");
  assert.match(words(known), /Orange: the street wall, 62 dB\. Blue: the yard wall, 40 dB\./);
  assert.equal(dots(mapOf({ ...flat, city: { ...flat.city, noise: noise(false) } }, { night: true }))[0][2], "#e3e7ee");
  assert.deepEqual(dots(mapOf({ ...flat, city: { ...flat.city, noise: noise(true) } })), [], "only while it is open");
  const sample = dots(mapOf(createState().flats[0], { night: true }));
  assert.ok(sample.length > 10 && new Set(sample.map(([, , colour]) => colour)).size > 1, "a sample has its own");
});

test("the map asks for nothing: no request, no picture and no address of another place in it", (t) => {
  const asked = t.mock.method(globalThis, "fetch", () => { throw new Error("the map asked"); });
  const state = placed(createState());
  for (const html of [mapOf(last(state)), mapOf(last(told(state))), ...createState().flats.map((f) => mapOf(f, { night: true }))]) {
    assert.match(html, /<(polygon|circle)/);
    assert.doesNotMatch(html, /<(image|img|use|iframe|script)\b|href=|src=|url\(/);
  }
  assert.equal(asked.mock.callCount(), 0);
  assert.doesNotMatch(readFileSync(new URL("../js/world/flat_map.js", import.meta.url), "utf8"), /\bfetch\b|import\(|near\.js|XMLHttpRequest/);
});

test("the page can tell the 3D where the map stands on the screen", () => {
  const drawn = (matrix, at) => ({ querySelector: (selector) => (selector === "svg[data-at]" ? { dataset: { at }, getScreenCTM: () => matrix } : null) });
  assert.deepEqual(mapViewOf(drawn({ a: 1.5, e: 195, f: 180 }, "2.05,-2.67")), { at: [2.05, -2.67], scale: 1.5, x: 195, y: 180 });
  for (const none of [null, {}, { querySelector: () => null }, drawn(null, "0,0"), drawn({ a: 0, e: 0, f: 0 }, "0,0")]) assert.equal(mapViewOf(none), null);
  assert.match(mapOf(createState().flats[0]), /data-at="2\.05,-2\.67"/, "the middle of a sample's map is its flat");
});

/* The camera */

// BH-002
test("the 3D begins where the map looks: every place of the ground is within a few pixels of its place on the map", () => {
  const added = houseFrom({ ...FIGURE.value.ground, id: "k" });
  for (const [house, seen, size] of [[added, SEEN, { width: 390, height: 844, sheet: 450 }], [added, { at: [0, 0], scale: 3.9, x: 855, y: 390 }, { width: 1280, height: 820 }], [HOMES.kreuzberg, { ...SEEN, at: HOMES.kreuzberg.at }, { width: 390, height: 844 }]]) {
    const screen = screenOf(size), pose = { ...shot("house", house, screen), ...above(house, screen, seen) };
    for (const [east, north] of [[0, 0], [60, 0], [-60, 0], [0, 60], [0, -60]]) {
      const [x, y] = screenAt(pose, house, screen, [seen.at[0] + east, seen.at[1] + north, house.z]);
      assert.ok(Math.hypot(x - seen.x - east * seen.scale, y - seen.y + north * seen.scale) < 6 * seen.scale / 1.7, `${east}, ${north}: ${x}, ${y}`);
    }
  }
});

/* The world on the stage */
const HOUSE = () => ({ id: "added-1", name: "A", house: houseFrom({ ...FIGURE.value.ground, id: "added-1", later: true }) });
const poseOf = ({ lens }) => ({ height: lens.position.y, offset: [lens.view.offsetX, lens.view.offsetY] });

// BH-002, BH-003
test("behind the map nothing is drawn until the house is built, then the picture begins at the map's view, by day, and goes down", LIMIT, async (t) => {
  t.after(() => Object.assign(globalThis, real));
  const { page, world, heard } = await openWorld([{ id: "kreuzberg", name: "K" }]), taken = [];
  await page.play(3000);
  const drawn = page.pictures.length;
  const landed = world.flyTo(HOUSE(), { map: () => SEEN, onHouse: () => taken.push({ pictures: page.pictures.length, ...poseOf(page.last), shows: world.shows("added-1") }) });
  assert.equal(world.busy, true);
  await page.until(() => taken.length, 600, 16);
  assert.deepEqual([taken[0].pictures, taken[0].shows], [drawn + 1, true], "one picture, of the house, and it is there when the page is told");
  assert.deepEqual(taken[0].offset, [0, 844 / 2 - SEEN.y]);
  assert.ok(taken[0].height > 270, `from high above: ${taken[0].height}`);
  assert.equal(heard.sky.at(-1).night, false, "the first flat brings the day");
  for (let i = 0; i < 90; i++) { await page.frame(40); assert.equal(world.shows("added-1"), true, "no haze on the way"); }
  assert.equal(await within(landed), true);
  assert.ok(poseOf(page.last).height < taken[0].height, "down at the house");
  assert.equal(taken.length, 1);
  world.dispose();
});

// BH-023
test("with reduced motion the picture is the house at once", LIMIT, async (t) => {
  t.after(() => Object.assign(globalThis, real));
  const { page, world } = await openWorld([{ id: "kreuzberg", name: "K" }], { page: openPage({ reduced: true }) });
  let told = 0;
  const landed = world.flyTo(HOUSE(), { map: () => SEEN, onHouse: () => told++ });
  await page.until(() => told, 600, 16);
  await page.frame();
  const first = poseOf(page.last);
  assert.equal(await within(landed), true);
  await page.play(3000);
  assert.deepEqual(poseOf(page.last), first, "nothing moves afterwards");
  world.dispose();
});

test("another flight ends the wait behind the map, a night that was asked for stays, and what is asked meanwhile comes after the landing", LIMIT, async (t) => {
  t.after(() => Object.assign(globalThis, real));
  const { page, world, heard } = await openWorld([{ id: "kreuzberg", name: "K" }]);
  let told = 0;
  const left = world.flyTo(HOUSE(), { map: () => SEEN, onHouse: () => told++ }), back = world.flyTo("kreuzberg");
  await page.play(9000);
  assert.deepEqual([await within(left), await within(back), told], [false, true, 0]);
  world.setNight(true);
  await page.play(2000);
  const second = { ...HOUSE(), id: "added-2" };
  second.house.id = "added-2";
  const landed = world.flyTo(second, { map: () => null, onHouse: () => told++ });
  world.showLayer("food", { shops: [["Shop", 100, 0]] });
  await page.until(() => told, 600, 16);
  await page.play(6000);
  assert.equal(await within(landed), true);
  assert.equal(heard.sky.at(-1).night, true, "still night");
  assert.ok(heard.labels.some((l) => l.title === "Shop"), "the shops are named");
  world.dispose();
});

test("the world says whether a flight shows no long haze: the house stands, and the machine keeps up", LIMIT, async (t) => {
  t.after(() => Object.assign(globalThis, real));
  const { page, world } = await openWorld([{ id: "kreuzberg", name: "K" }]);
  await page.play(3000, 16);
  assert.deepEqual([world.flies("kreuzberg"), world.flies(HOUSE())], [true, false]);
  for (let i = 0; i < 20; i++) await page.frame(1000);
  assert.equal(world.flies("kreuzberg"), false, "a second for each picture");
  world.dispose();
});

/* The bridge with the real world on the stage */
// BH-002, BH-024
test("the canvas never shows anything but the open flat's own house, on a quick machine and on a slow one, and the map gives way once", LIMIT, async (t) => {
  for (const [ms, id] of [[16, "added-1"], [300, "added-1"], [300, "marzahn"]]) {
    const page = openPage();
    page.canvas.hidden = true;
    const fade = fading(page.canvas, () => page.now);
    let state = createState(), world;
    const bridge = createBridge({ canvas: page.canvas, meta: {}, mapView: () => SEEN, load: async () => ({ mountWorld: (...all) => (world = mountWorld(...all)) }) });
    await within(bridge.start(state));
    await page.until(() => !page.canvas.hidden, 1200, ms);
    for (let i = 0; i < 10; i++) await page.frame(ms);
    state = id === "added-1" ? told(placed(state)) : open(state, id);
    bridge.update(state);
    // changed by item B1 of 27 December (D-031): the map does not cut in, the 3D fades out over it
    assert.deepEqual([page.canvas.hidden, fade.running().length], [false, 1], "the old picture fades out, it does not cut");
    await fade.end();
    let changes = 0, before = page.canvas.hidden;
    assert.equal(before, true, "then the map stands");
    for (let i = 0; i < 1200 && (page.canvas.hidden || world.busy); i++) {
      await page.frame(ms);
      if (!page.canvas.hidden) assert.equal(world.shows(id), true, `${id} at ${ms} ms a frame`);
      changes += page.canvas.hidden !== before;
      before = page.canvas.hidden;
    }
    assert.deepEqual([page.canvas.hidden, changes], [false, 1]);
    world.dispose();
    Object.assign(globalThis, real);
  }
});

/* The words */
// BH-024
test("the sheet says Drawing the house while it waits, and at the limit that the 3D could not be drawn", () => {
  const state = told(placed(createState())), says = (no3d, from = state) => words(flatView({ ...from, no3d }));
  assert.match(says("soon"), /What the city knows Drawing the house\.\.\./);
  assert.ok(says("slow").includes("The 3D of this house could not be drawn. The map and the figures are complete."));
  for (const why of [null, "slow", "webgl", "failed"]) assert.doesNotMatch(says(why), /Drawing the house/, String(why));
  assert.doesNotMatch(says("soon", open(createState(), "kreuzberg")), /Drawing the house/);
  assert.doesNotMatch(NO_3D.slow, /\p{Pd}(?<!-)/u, "no long dash");
});

test("the 3D fades in over the map in at most 400 ms, and not at all with reduced motion", () => {
  const css = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8");
  const [, seconds] = /#c\{animation:come ([\d.]+)s/.exec(css) ?? [];
  assert.ok(+seconds > 0 && +seconds <= 0.4, seconds);
  assert.match(css, /@keyframes come\{from\{opacity:0\}\}/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{\*\{animation:none!important/);
});

/* The running page */
const WORLD = `export function mountWorld(canvas, options) {
  const d1 = globalThis.d1World;
  if (!d1.on) return null;
  d1.ready = () => options.onReady({});
  if (!d1.late) queueMicrotask(d1.ready);
  options.onSky({ night: true, themeColor: "#050a1f" });
  return new Proxy({}, { get: (_, name) => (...args) => {
    if (name === "flies") return args[0] === "kreuzberg";
    if (name !== "flyTo") return true;
    return new Promise((land) => d1.flights.push({ flat: args[0], ...args[1], land }));
  } });
}`;
registerHooks({
  resolve: (specifier, context, next) => (specifier === "../world/index.js" && context.parentURL.includes("/world_bridge.js")
    ? { url: `data:text/javascript,${encodeURIComponent(WORLD)}`, shortCircuit: true }
    : next(specifier, context)),
});
const POINT = { geometry: { type: "Point", coordinates: AT }, properties: { adressid: "o25", str_name: "Oranienstraße", hnr: 25, plz: "10999", ort_name: "Kreuzberg", plr_nr: "02300314" } };
let visits = 0;
/** city: "answers", "fails" or "held" (no answer until free() is called). address: the same for the register of addresses. */
async function visit(t, { city = "answers", address = "answers", webgl = true, late = false } = {}) {
  const d1 = (globalThis.d1World = { on: webgl, late, flights: [] }), asked = [], made = {}, listeners = {}, limits = [], held = [];
  let freed = false;
  const free = () => { freed = true; held.splice(0).forEach((go) => go()); };
  const classes = () => { const all = new Set(); return { all, add: (c) => all.add(c), remove: (c) => all.delete(c), toggle: (c, on) => (on ? all.add(c) : all.delete(c)) }; };
  const element = () => ({ innerHTML: "", textContent: "", value: "", style: {}, classList: classes(), focus() {}, setAttribute() {}, querySelector: () => null });
  const get = (id) => (made[id] ||= element());
  get("c").hidden = true;
  get("sky").querySelector = (selector) => {
    const at = selector === "svg[data-at]" && /data-at="([^"]+)"/.exec(get("sky").innerHTML)?.[1];
    return at ? { dataset: { at }, getScreenCTM: () => ({ a: SEEN.scale, e: SEEN.x, f: SEEN.y }) } : null;
  };
  const document = { body: { className: "", appendChild() {} }, activeElement: null, getElementById: get, querySelector: () => ({ content: "" }), createElement: element, addEventListener: (type, listener) => (listeners[type] = listener) };
  const fetch = async (url) => {
    const u = String(url), isAddress = u.includes("adressen_berlin"), how = isAddress ? address : city;
    asked.push(u);
    if (how === "held" && !freed) await new Promise((free) => held.push(free));
    if (how === "fails") throw new Error("no connection");
    const answer = u.includes("propertyName=geom,aog,bezgfk") ? ANSWERS.kreuzberg : { features: isAddress ? [POINT] : [], journeys: [], areas: {}, berlin: {}, groups: [] };
    return { ok: true, status: 200, json: async () => answer };
  };
  const setTimeout = (f, ms, ...more) => (ms === DRAWING ? (limits.push(f), 0) : real.setTimeout(f, ms, ...more));
  for (const [name, value] of Object.entries({ document, fetch, setTimeout })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  t.after(free);
  await import(`../js/ui/dom.js?d1=${++visits}`);
  const until = async (what, why, ms = 2000) => { for (const end = Date.now() + ms; !what(); ) { assert.ok(Date.now() < end, why); await new Promise((done) => real.setTimeout(done, 5)); } };
  const map = () => get("sky").innerHTML, scene = () => (get("c").hidden ? count(map(), "<polygon") + count(map(), "<circle") + count(map(), "<rect") : "3D");
  await until(() => scene() === "3D" || scene() > 0, "the start has a picture within 2 s");
  return {
    d1, asked, limits, get, map, scene, until, night: () => get("sky").classList.all.has("night"),
    shown: () => words(get("pages").innerHTML), free,
    press(id) { listeners.click({ target: { closest: (selector) => (selector === "[data-action]" ? { dataset: { action: "open", id } } : null) } }); },
    type() { get("q").value = "Oranienstraße 25, 10999 Berlin"; listeners.submit({ target: {}, preventDefault() {} }); },
  };
}

// BH-004, BH-003
test("the houses are held back: the map of the address stands within 2 s of the press, by day, and the 3D takes over from it", LIMIT, async (t) => {
  const page = await visit(t, { city: "held" });
  await page.until(() => page.scene() === "3D", "the night city");
  page.type();
  await page.until(() => page.get("c").hidden && page.map().includes('class="point"'), "the point within 2 s");
  assert.ok(page.scene() >= 4, "the point and its rings are drawn");
  assert.match(words(page.map()), /^Oranienstraße 25 /);
  assert.equal(page.night(), false);
  assert.match(page.shown(), /Drawing the house/);
  assert.equal(page.d1.flights.length, 0);

  page.free();
  await page.until(() => page.d1.flights.length, "the house has come");
  assert.match(page.map(), /class="own"/);
  assert.equal(page.get("c").hidden, true, "the 3D is made behind the map");
  const [flight] = page.d1.flights;
  assert.deepEqual(flight.map(), SEEN, "the camera begins where the map looks");
  assert.match(page.shown(), /Drawing the house/);
  flight.onHouse();
  assert.equal(page.get("c").hidden, false, "the map goes");
  assert.doesNotMatch(page.shown(), /Drawing the house/);
  flight.land(true);
  await page.until(() => !link.get().flats.at(-1).asking, "the page has every figure");
  assert.equal(page.get("c").hidden, false);
});

// BH-004
test("the register of addresses is held back too: the start keeps a picture, also before its 3D is there", LIMIT, async (t) => {
  const page = await visit(t, { city: "held", address: "held", late: true });
  page.type();
  assert.equal(page.get("c").hidden, true, "premise: no 3D yet");
  assert.ok(page.scene() > 20, "the houses of the start's own night city");
  assert.equal(page.night(), true);
  await page.until(() => page.d1.ready, "the 3D has loaded");
  page.d1.ready();
  assert.equal(page.scene(), "3D");
});

// BH-024
test("the city fails: the map of the address stays and the sheet says why there is no 3D", LIMIT, async (t) => {
  const page = await visit(t, { city: "fails" });
  page.type();
  await page.until(() => page.shown().includes(NO_3D.failed), "the reason");
  assert.match(page.map(), /class="point"/);
  assert.deepEqual([page.get("c").hidden, page.d1.flights.length], [true, 0]);
});

// BH-024
test("no WebGL: the map stands within 2 s of the press and stays, with its line, for an address and a sample", LIMIT, async (t) => {
  const page = await visit(t, { webgl: false, city: "held" });
  page.type();
  await page.until(() => page.map().includes('class="point"'), "the point");
  assert.ok(page.shown().includes(NO_3D.webgl));
  page.free();
  await page.until(() => page.map().includes('class="own"'), "the houses");
  assert.equal(page.get("c").hidden, true);
  page.press("marzahn");
  assert.match(page.map(), /Map of Marzahn/);
  assert.equal(page.night(), false);
});

// BH-024
test("the 3D is not there at the limit: the map stays, nobody says that it could not be drawn, and a 3D that comes later still takes over", LIMIT, async (t) => {
  const page = await visit(t);
  page.type();
  await page.until(() => page.d1.flights.length && !link.get().flats.at(-1).asking, "the house has come");
  const limits = page.limits.length;
  page.press("added-1");
  assert.deepEqual([page.limits.length, DRAWING], [limits, 10_000], "a redraw starts no new limit");
  assert.ok(!page.shown().includes(NO_3D.slow));
  page.limits.forEach((over) => over()); // the register's own limit is as long, and it has answered
  // changed by the judge's defect 8: the 3D is still on its way, so the sentence would be untrue
  assert.ok(!page.shown().includes(NO_3D.slow));
  assert.deepEqual([page.get("c").hidden, page.map().includes('class="own"')], [true, true]);
  page.d1.flights[0].onHouse();
  assert.equal(page.get("c").hidden, false);
  assert.ok(!page.shown().includes(NO_3D.slow));
});

// BH-002
test("a sample whose house is not built yet has its map until it is, and one that is built is flown to", LIMIT, async (t) => {
  const page = await visit(t);
  await page.until(() => page.scene() === "3D", "the night city");
  page.press("marzahn");
  assert.equal(page.get("c").hidden, true);
  assert.match(page.map(), /Map of Marzahn/);
  assert.deepEqual(page.d1.flights[0].map(), { ...SEEN, at: HOMES.marzahn.at });
  page.d1.flights[0].onHouse();
  assert.equal(page.get("c").hidden, false);
  page.press("kreuzberg");
  assert.deepEqual([page.get("c").hidden, page.d1.flights[1].map], [false, undefined]);
});
