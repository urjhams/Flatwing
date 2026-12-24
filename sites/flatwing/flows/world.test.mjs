// Slice PG-14: the 3D world on the page. BH-001, BH-002, BH-005, BH-023, BH-024, BH-034, BH-042.
//
// The pure part, against a stand-in world: given what happens to the page's state, which world calls follow.
//
//   createBridge({ canvas, meta, load }) -> { start(state), update(state), toggleNight(), tap(), sheet(pixels) }
//     canvas  the page's <canvas>; hidden while there is no 3D picture to see
//     meta    <meta name="theme-color">
//     load    () => import("../world/index.js"), which gives { mountWorld }
//     start   once, after the box and the samples are on the screen; resolves also when there is no 3D
//     update  after every redraw of the page
//
// The seeing (the flight, the colours, reduced motion in the picture) is done in a browser.
// Reduced motion inside the world is proved by ../js/world/tests/camera.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createBridge } from "../js/ui/world_bridge.js";
import { addText, checkFlat, createState, dismiss, open, openFit, openPanel } from "../js/ui/store.js";
import { PLACES } from "../../../prototype/places.js"; // only the test reads the prototype

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const soon = () => new Promise((done) => setImmediate(done));
const SAMPLES = ["kreuzberg", "karlshorst", "marzahn"];
const NIGHT = "#050a1f", DAY = "#b4d0ec";
const idOf = (flat) => (typeof flat === "string" ? flat : flat?.id);

/** A world that only writes down what it is asked. Like the real one, it has a house for the three samples only. */
function standIn({ flight = async () => {}, lands = (id) => SAMPLES.includes(id) } = {}) {
  const calls = [];
  const made = { calls, options: null, canvas: null, mounts: 0 };
  const note = (name, ...args) => calls.push([name, ...args]);
  made.mountWorld = (canvas, options) => {
    made.mounts++;
    made.canvas = canvas;
    made.options = options;
    const sky = (night) => options.onSky?.({ night, themeColor: night ? NIGHT : DAY });
    sky(true);
    queueMicrotask(() => options.onReady?.({}));
    return {
      flyTo: (flat) => { note("flyTo", flat); return flight().then(() => lands(idOf(flat))); },
      setNight: (night) => { note("setNight", night); sky(night); },
      showLayer: (name, places) => { note("showLayer", name, places); return true; },
      setFlat: (flat, plan) => note("setFlat", flat, plan),
      setFloorSign: (flat, facts) => { note("setFloorSign", flat, facts); return !!facts; },
      look: (name) => note("look", name),
      faster: () => note("faster"),
      setSheet: (pixels) => note("setSheet", pixels),
      setHour: () => {}, hear: () => {},
      home: () => note("home"),
      dispose: () => note("dispose"),
    };
  };
  made.of = (name) => calls.filter(([n]) => n === name).map(([, ...args]) => args);
  return made;
}

async function setUp({ state = createState(), ...world } = {}) {
  const stand = standIn(world);
  const canvas = { hidden: true }, meta = { content: "" };
  const bridge = createBridge({ canvas, meta, load: async () => ({ mountWorld: stand.mountWorld }) });
  await bridge.start(state);
  await soon();
  let now = state;
  return {
    stand, canvas, meta, bridge,
    async go(change) {
      now = change(now);
      bridge.update(now);
      await soon();
      return now;
    },
  };
}

// BH-001, BH-002
test("the world is loaded when the page starts it, and gets the three samples with what stands around them", async () => {
  let loads = 0;
  const stand = standIn();
  const canvas = { hidden: true };
  const bridge = createBridge({ canvas, meta: { content: "" }, load: async () => { loads++; return { mountWorld: stand.mountWorld }; } });
  assert.equal(loads, 0, "nothing is loaded before the page says that its box is there");
  await bridge.start(createState());
  await soon();
  assert.equal(loads, 1);
  assert.equal(stand.mounts, 1);
  assert.equal(stand.canvas, canvas);
  assert.equal(canvas.hidden, false, "the canvas is shown");
  assert.notEqual(stand.options.calm, false, "reduced motion is not overruled (BH-023)");
  assert.deepEqual(stand.options.flats.map((f) => f.id), SAMPLES);
  const cost = createState().flats.map((f) => f.facts.monthly_eur.value);
  stand.options.flats.forEach((flat, i) => {
    for (const key of ["shops", "parks", "kitas", "school", "trip", "area"]) assert.deepEqual(flat.places[key], PLACES[flat.id][key], `${flat.id} ${key}`);
    const shares = flat.places.cost;
    assert.equal(shares.reduce((sum, c) => sum + c.value, 0), cost[i], `${flat.id}: the parts of the month add up`);
    assert.ok(Math.abs(shares.reduce((sum, c) => sum + c.share, 0) - 1) < 1e-9, `${flat.id}: the shares add up to 1`);
    for (const c of shares) assert.ok(c.title && c.colour, "each part has a name and a colour");
  });
});

// BH-001, BH-024
test("a world that cannot load or has no WebGL leaves the page as it is", async (t) => {
  const cases = {
    "the import fails": async () => { throw new Error("no three"); },
    "mountWorld gives null": async () => ({ mountWorld: () => null }),
    "mountWorld throws": async () => ({ mountWorld: () => { throw new Error("broken"); } }),
    "the import never ends": () => new Promise(() => {}),
  };
  for (const [name, load] of Object.entries(cases)) {
    await t.test(name, async () => {
      const canvas = { hidden: true }, meta = { content: NIGHT };
      const bridge = createBridge({ canvas, meta, load });
      const started = bridge.start(createState());
      if (name !== "the import never ends") await started; // it resolves, it does not reject
      bridge.update(openPanel(open(createState(), "karlshorst"), "food"));
      bridge.toggleNight();
      bridge.tap();
      bridge.sheet(400);
      await soon();
      assert.equal(canvas.hidden, true);
      assert.equal(meta.content, NIGHT);
    });
  }
});

// BH-002
test("opening a flat flies there, once, and the wings button goes home", async () => {
  const page = await setUp();
  assert.equal(page.stand.of("flyTo").length, 0, "the start page stays where it is");
  await page.go((s) => open(s, "marzahn"));
  assert.deepEqual(page.stand.of("flyTo").map(([f]) => idOf(f)), ["marzahn"]);
  await page.go((s) => ({ ...s })); // a redraw, for example when a figure of the city arrives
  assert.equal(page.stand.of("flyTo").length, 1, "a redraw does not fly again");
  await page.go((s) => open(s, "kreuzberg"));
  assert.deepEqual(page.stand.of("flyTo").map(([f]) => idOf(f)), ["marzahn", "kreuzberg"]);
  await page.go((s) => open(s, null));
  assert.equal(page.stand.of("home").length, 1);
});

// BH-002
test("a flat that was opened while the world was still loading is flown to", async () => {
  const page = await setUp({ state: open(createState(), "karlshorst") });
  assert.deepEqual(page.stand.of("flyTo").map(([f]) => idOf(f)), ["karlshorst"]);
});

// BH-002
test("a tap during a flight makes it faster", async () => {
  let land;
  const page = await setUp({ flight: () => new Promise((done) => (land = done)) });
  await page.go((s) => open(s, "marzahn"));
  page.bridge.tap();
  assert.equal(page.stand.of("faster").length, 1);
  land();
});

// BH-024
test("an added address has no detailed house yet: its screen shows the flat picture, a sample the 3D again", async () => {
  const page = await setUp();
  await page.go((s) => open(addText(s, "Turmstr. 21, 10559 Berlin"), "added-1"));
  assert.equal(page.canvas.hidden, true, "no house, so no canvas over the flat picture");
  await page.go((s) => open(s, "kreuzberg"));
  assert.equal(page.canvas.hidden, false);
});

// BH-005
test("a pressed tile shows its layer with the flat's places, and closing it shows the house", async () => {
  const page = await setUp();
  await page.go((s) => open(s, "kreuzberg"));
  for (const tile of ["night", "sun", "work", "food", "kids", "safety"]) {
    await page.go((s) => openPanel(s, tile));
    const [name, places] = page.stand.of("showLayer").at(-1) ?? [];
    assert.equal(name, tile);
    assert.deepEqual(places?.shops, PLACES.kreuzberg.shops, `${tile}: the places of this flat`);
  }
  await page.go((s) => open(s, "kreuzberg")); // the cross of the panel
  assert.equal(page.stand.of("showLayer").at(-1)[0], null);
});

// BH-034, BH-042
test("Really on offer? puts the floor the city does not know above the house, red only beside a hard sign", async () => {
  const page = await setUp();
  const signs = () => page.stand.of("setFloorSign").filter(([f]) => idOf(f) === "karlshorst").map(([, facts]) => facts);
  await page.go((s) => open(s, "karlshorst"));
  assert.ok(signs().every((facts) => !facts), "no sign before the question is asked");

  let state = await page.go(openFit);
  assert.deepEqual(signs().at(-1), { listed: 5, register: 3, colour: "red" });
  assert.equal(page.stand.of("showLayer").at(-1)?.[0], "ghost", "the camera looks at it");

  // without the deposit before the viewing, the floor stands alone
  const money = checkFlat(state.flats.find((f) => f.id === "karlshorst")).signs.find((s) => s.check === "money_before_viewing");
  state = await page.go((s) => dismiss(s, "karlshorst", money.id));
  assert.deepEqual(signs().at(-1), { listed: 5, register: 3, colour: "amber" });

  // "That is not what it says" on the floor takes it away
  await page.go((s) => dismiss(s, "karlshorst", "floor"));
  assert.equal(signs().at(-1), null);
});

// BH-034
test("a flat whose floor the city knows gets no sign", async () => {
  const page = await setUp();
  await page.go((s) => open(s, "kreuzberg"));
  await page.go(openFit);
  assert.ok(page.stand.of("setFloorSign").every(([, facts]) => !facts));
});

test("the sun and moon button turns night into day and back", async () => {
  const page = await setUp();
  page.bridge.toggleNight();
  page.bridge.toggleNight();
  assert.deepEqual(page.stand.of("setNight"), [[false], [true]]);
});

test("Safari's bars follow the sky, also after the page redraws", async () => {
  const page = await setUp();
  assert.equal(page.meta.content, NIGHT);
  page.bridge.toggleNight();
  assert.equal(page.meta.content, DAY);
  page.meta.content = "#e9edf3"; // what a redraw writes
  await page.go((s) => open(s, "kreuzberg"));
  assert.equal(page.meta.content, DAY);
});

test("the world is told how high the sheet is on a phone, also when that was said before it loaded", async () => {
  const page = await setUp();
  page.bridge.sheet(452);
  assert.deepEqual(page.stand.of("setSheet").at(-1), [452]);

  const stand = standIn();
  const bridge = createBridge({ canvas: { hidden: true }, meta: { content: "" }, load: async () => ({ mountWorld: stand.mountWorld }) });
  const started = bridge.start(createState());
  bridge.sheet(300);
  await started;
  await soon();
  assert.deepEqual(stand.of("setSheet").at(-1), [300]);
});

// BH-001
test("the page wires the world in: the import map first, the button, and no static import of the 3D", () => {
  const html = read("index.html"), dom = read("js/ui/dom.js"), bridge = read("js/ui/world_bridge.js");
  const map = /<script type="importmap">([\s\S]*?)<\/script>/.exec(html);
  assert.ok(map, "index.html has an import map");
  assert.match(JSON.parse(map[1]).imports.three, /^(\.\/|\/)?js\/vendor\/three\.module\.js$/);
  assert.ok(map.index < html.indexOf('<script type="module"'), "a browser wants the map before the first module");
  assert.match(html, /<button\b[^>]*data-action="sky"[^>]*aria-label="[^"]+"|<button\b[^>]*aria-label="[^"]+"[^>]*data-action="sky"/, "a named sun and moon button");
  assert.match(dom, /from "\.\/world_bridge\.js"/);
  for (const call of ["createBridge(", ".start(", ".update(", ".toggleNight(", ".tap(", ".sheet("]) assert.ok(dom.includes(call), `dom.js calls ${call}`);
  for (const [name, code] of [["dom.js", dom], ["world_bridge.js", bridge]]) assert.doesNotMatch(code, /^import\b[^\n]*(world\/|"three")/m, `${name} does not wait for the 3D`);
  for (const [name, code] of [["dom.js", dom], ["world_bridge.js", bridge]]) assert.doesNotMatch(code, /(from|import\()\s*"[^"]*prototype\//, `${name} takes nothing from prototype/`);
});

// What the city's figures of an added address say about where things stand (js/berlin.js), and its house.
const PLACED = {
  noise: [[4, 5, 61], [16, 5, 36]], shops: [["Shop", 40, 0]], kitas: [["Kita One", 30, 40, 40]], school: ["Sample school", 300, 400], parks: [["East park", 100, 0]],
  commute: { legs: [["U5", "#0a4c9e", [["Home stop", 4, 10, 10], ["Alexanderplatz", 11, -900, 700]]]] },
};
const OUTLINE = [[0, 0], [10, 0], [10, 8], [0, 8]];
const figureOf = (value, places) => ({ value, source: "test", date: "2026-12-24", ...(places && { places }) });
const withCity = (state, city) => ({ ...state, flats: state.flats.map((f) => (f.id === "added-1" ? { ...f, city: { ...f.city, ...city } } : f)) });
const figuresWith = (keys) => Object.fromEntries(keys.map((key) => [key, figureOf(1, PLACED[key])]));

/** An added address whose house the register gave, open, in a world that can show it. */
async function added() {
  const page = await setUp({ lands: () => true });
  const house = figureOf({ ground: { centre: [0, 0], outline: OUTLINE, floors: 4, around: [] } });
  await page.go((s) => {
    const next = addText(s, "Karl-Marx-Allee 90");
    return open({ ...next, flats: next.flats.map((f) => (f.id === "added-1" ? { ...f, address: "Karl-Marx-Allee 90", looking: false, city: { house } } : f)) }, "added-1");
  });
  assert.equal(page.stand.of("flyTo").length, 1, "the added house is flown to");
  return page;
}

// BH-005
test("a pressed tile of an added flat shows its layer with the flat's places", async () => {
  const page = await added();
  await page.go((s) => withCity(s, figuresWith(["noise", "shops", "kitas", "school", "parks", "commute"])));
  for (const tile of ["night", "work", "food", "kids", "green"]) {
    await page.go((s) => openPanel(s, tile));
    const [name, places] = page.stand.of("showLayer").at(-1) ?? [];
    assert.equal(name, tile);
    const { noise, shops, kitas, school, parks, trip } = places;
    assert.deepEqual({ noise, shops, kitas, school, parks, commute: trip }, PLACED, `${tile}: the places of this flat`);
  }
  await page.go((s) => open(s, "added-1"));
  assert.equal(page.stand.of("showLayer").at(-1)[0], null);
});

// BH-005
test("data that arrives after the tile was opened is shown, once, and other data does not move the picture", async () => {
  const page = await added();
  const shown = () => page.stand.of("showLayer");
  for (const [tile, keys, key] of [["night", ["noise"], "noise"], ["food", ["shops"], "shops"], ["green", ["parks"], "parks"], ["kids", ["kitas"], "kitas"], ["kids", ["school"], "school"], ["work", ["commute"], "trip"]]) {
    await page.go((s) => openPanel(open(s, "added-1"), tile));
    const before = shown().length;
    await page.go((s) => withCity(s, figuresWith(keys)));
    assert.equal(shown().length, before + 1, `${tile}: shown again with its places`);
    assert.equal(shown().at(-1)[0], tile);
    assert.ok(shown().at(-1)[1][key], `${tile}: ${key}`);
    await page.go((s) => ({ ...s }));
    await page.go((s) => withCity(s, { heat: figureOf("gas") }));
    assert.equal(shown().length, before + 1, `${tile}: nothing of this tile changed`);
  }
});
