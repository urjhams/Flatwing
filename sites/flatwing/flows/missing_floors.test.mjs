// F3 of Quân's order of 27 December 2026: every missing floor is drawn, up to the one the listing names, with
// "City: 3 floors" and "Listing: 5th floor" in the scene. Lead's ruling: the count is levels. "3 floors" is levels
// 0, 1 and 2, a "5. OG" is level 5, so three floors are missing: 3, 4 and 5. One block of 2.8 m each (D-021).
//
//   drawn      createRooms().sign(house, facts) in js/world/flat.js and the world's setFloorSign (contract "World")
//   said       the names the world sends with onLabels, and the canvas's aria-label for a screen reader
//   only when  the listing check (checkFlat) has the floor sign: the page hands the world nothing else
import test from "node:test";
import assert from "node:assert/strict";
import { T, createRooms, edges, hex, houseIn, openPage, openWorld } from "../js/world/tests/stage.mjs";
import { CITY } from "../js/world/tests/helpers.mjs";
import { HOMES, houseFrom } from "../js/world/houses.js";
import { createBridge } from "../js/ui/world_bridge.js";
import { checkFlat, createState, dismiss, open, openFit } from "../js/ui/store.js";

const LIMIT = { timeout: 120_000 };
const FLOOR = 2.8;
const RED = ["#e2562b", "#b8371a"], NEUTRAL = ["#d9dde5", "#4a5266"]; // a soft sign: pale grey, lead's ruling of 27 December
const near = (got, want, gap, what) => assert.ok(Math.abs(got - want) <= gap, `${what}: ${got} is not ${want}`);

/** The drawn floors among these things, from the bottom: every mesh in a sign colour, those at one height as one floor. */
function floorsIn(things) {
  const floors = new Map();
  for (const thing of things) thing.traverse((o) => {
    if (!o.isMesh || !o.material.color || ![...RED, ...NEUTRAL].includes(hex(o.material.color))) return;
    const [low, top] = edges(o).y, key = `${low.toFixed(1)} ${top.toFixed(1)}`;
    if (!floors.has(key)) floors.set(key, { low, top, parts: 0, colours: new Set(), looks: new Set(), opacity: [] });
    const floor = floors.get(key);
    floor.parts++;
    floor.colours.add(hex(o.material.color));
    floor.looks.add(`${hex(o.material.color)} ${o.material.opacity}`);
    floor.opacity.push(o.material.opacity);
  });
  return [...floors.values()].sort((a, b) => a.low - b.low);
}
/** n floors of one floor's height each, stacked from the real top of the house, none inside another. */
function stacked(floors, n, roof, what) {
  assert.equal(floors.length, n, `${what}: ${n} floors can be counted`);
  floors.forEach((f, i) => {
    assert.ok(f.top - f.low > 2.2 && f.top - f.low <= FLOOR + 0.01, `${what}: floor ${i} is one floor high, not ${f.top - f.low}`);
    near(f.low, floors[0].low + i * FLOOR, 0.05, `${what}: floor ${i} stands 2.8 m above the one below`);
    if (i) assert.ok(f.low >= floors[i - 1].top - 0.01, `${what}: floor ${i} does not run into the one below`);
  });
  near(floors[0].low, roof, 0.6, `${what}: the first missing floor begins at the real top`);
}
/** The listed floor, the top one, looks different from those below it, and those look alike. */
function toldApart(floors, what) {
  const look = (f) => [...f.looks].sort().join(), listed = look(floors.at(-1)), below = new Set(floors.slice(0, -1).map(look));
  assert.equal(below.size, 1, `${what}: the floors below the listed one look alike`);
  assert.ok(!below.has(listed), `${what}: the listed floor is told apart, all look like ${listed}`);
}

const KARL_ROOF = Math.max(...CITY.houses.karlshorst.roofs.flat().map((p) => p[2]));
const bare = (house) => ({ house, g: new T.Group(), spot: new T.Group(), flat: null, layer: null, sign: null });
const INSIDE = { day: 1, glass: 1, flat: 0, lift: 1 };

/* What is drawn */

// BH-042
test("a 5. OG in a house with 3 floors: three red floors, one for each of the levels 3, 4 and 5", () => {
  const rooms = createRooms(), h = bare(HOMES.karlshorst);
  rooms.sign(h, { listed: 5, register: 3, colour: "red" });
  const floors = floorsIn(h.g.children);
  stacked(floors, 3, KARL_ROOF, "Karlshorst");
  for (const f of floors) assert.ok([...f.colours].every((c) => RED.includes(c)), `the red of a hard sign: ${[...f.colours]}`);
  for (const f of floors) assert.equal(f.parts, CITY.houses.karlshorst.roofs.length, "each floor stands on every part of the house");
  toldApart(floors, "Karlshorst");
});

// BH-034
test("as many floors as are missing, whatever the listing names and however high the house", () => {
  const block = (floors) => houseFrom({ id: "h", centre: [0, 0], outline: [[-10, -6], [10, -6], [10, 6], [-10, 6]], floors });
  for (const [register, listed, missing] of [[3, 6, 4], [5, 7, 3], [2, 9, 8], [3, 5, 3], [5, 5, 1], [1, 3, 3]]) {
    const rooms = createRooms(), house = block(register), h = bare(house);
    rooms.sign(h, { listed, register, colour: "red" });
    stacked(floorsIn(h.g.children), missing, house.top, `level ${listed} of ${register} floors`);
    if (missing > 1) toldApart(floorsIn(h.g.children), `level ${listed} of ${register} floors`);
  }
});

// BH-034
test("alone, a soft sign, the same floors are pale grey, neither amber nor red", () => {
  const rooms = createRooms(), h = bare(HOMES.karlshorst);
  for (const colour of ["amber", undefined]) {
    rooms.sign(h, { listed: 5, register: 3, colour });
    const floors = floorsIn(h.g.children);
    stacked(floors, 3, KARL_ROOF, String(colour));
    for (const f of floors) assert.ok([...f.colours].every((c) => NEUTRAL.includes(c)), `no red without hard evidence: ${[...f.colours]}`);
    toldApart(floors, String(colour));
  }
});

// BH-034: as today
test("no floor named, or a floor the house has: nothing is drawn; a new answer takes the old floors away", () => {
  const rooms = createRooms(), h = bare(HOMES.karlshorst), facts = { listed: 5, register: 3, colour: "red" };
  for (const none of [null, undefined, { register: 3 }, { listed: 5 }, { listed: 0, register: 3 }, { listed: 2, register: 3 }]) {
    rooms.sign(h, facts);
    rooms.sign(h, none);
    assert.deepEqual([h.g.children.length, floorsIn(h.g.children).length], [0, 0], JSON.stringify(none));
  }
});

// BH-034: as today
test("the floors fade on the way into the flat, and are not there inside it", () => {
  const rooms = createRooms(), h = bare(HOMES.karlshorst);
  rooms.sign(h, { listed: 5, register: 3, colour: "red" });
  rooms.update(INSIDE, h);
  const whole = floorsIn(h.g.children).flatMap((f) => f.opacity);
  rooms.update({ ...INSIDE, flat: 0.5 }, h);
  floorsIn(h.g.children).flatMap((f) => f.opacity).forEach((o, i) => near(o, whole[i] / 2, 1e-6, "half gone"));
  rooms.update({ ...INSIDE, flat: 1 }, h);
  assert.ok(h.g.children.every((o) => !o.visible));
});

/* What the scene says */

const square = (x, y, r) => [[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]];
const invent = (floors) => houseFrom({ id: "a", centre: [0, 0], outline: [[-10, -6], [10, -6], [10, 6], [-10, 6]], floors, floor: 0, street: [0, -1], around: [{ outline: square(40, 0, 6), floors: 4 }] });
/** The world at one flat with the floor sign, as the listing check's panel shows it. */
async function ghost(flat, facts, size = { width: 375, height: 812 }, sheet = 0) {
  const all = await openWorld([flat], { page: openPage(size) });
  all.world.setSheet(sheet);
  all.world.flyTo(flat.id);
  await all.page.play(9000);
  all.world.setFloorSign(flat.id, facts);
  all.world.showLayer("ghost");
  await all.page.play(3000);
  return all;
}
const KARL = { id: "karlshorst", name: "Karlshorst" };
const titles = (heard) => heard.labels.map((l) => l.title);
const find = (heard, start) => heard.labels.find((l) => l.title.startsWith(start));

// BH-042
test("Karlshorst as the listing check reads it: three floors and the two short labels", LIMIT, async () => {
  const state = open(createState(), "karlshorst"), facts = checkFlat(state.flats.find((f) => f.id === "karlshorst")).floor;
  assert.deepEqual(facts, { listed: 5, register: 3, colour: "red" }, "premise: 5. OG, the city counts 3 floors");
  const { page, world, heard } = await ghost(KARL, facts);
  stacked(floorsIn(houseIn(page.scene).more), 3, KARL_ROOF, "in the picture");
  assert.ok(titles(heard).includes("City: 3 floors"), titles(heard).join(" | "));
  assert.ok(titles(heard).includes("Listing: 5th floor"), titles(heard).join(" | "));
  assert.ok(!titles(heard).some((t) => t.includes("?")), "no question instead of the figures");
  for (const l of [find(heard, "City:"), find(heard, "Listing:")]) assert.deepEqual([l.small, l.first], ["", true], `${l.title}: short, and always shown`);
  world.dispose();
});

// BH-034
test("the labels say the city's number and the floor as the listing names it, in English", LIMIT, async () => {
  for (const [register, listed, city, listing] of [[1, 3, "City: 1 floor", "Listing: 3rd floor"], [2, 4, "City: 2 floors", "Listing: 4th floor"], [5, 11, "City: 5 floors", "Listing: 11th floor"], [6, 22, "City: 6 floors", "Listing: 22nd floor"], [5, 21, "City: 5 floors", "Listing: 21st floor"]]) {
    const { world, heard } = await ghost({ id: "a", name: "Flat A", house: invent(register) }, { listed, register, colour: "red" });
    assert.ok(titles(heard).includes(city) && titles(heard).includes(listing), `${city}, ${listing}: ${titles(heard).join(" | ")}`);
    world.dispose();
  }
});

// BH-034
test("City stands at the real top of the house, Listing at the listed floor", LIMIT, async () => {
  for (const [register, listed] of [[3, 5], [5, 7], [5, 5]]) {
    const house = invent(register), { world, heard } = await ghost({ id: "a", name: "Flat A", house }, { listed, register, colour: "red" });
    const city = find(heard, "City:"), said = find(heard, "Listing:"), from = house.top - 0.4 + (listed - register) * FLOOR;
    assert.ok(city && said, titles(heard).join(" | "));
    near(city.at.z, house.top, 1, "City");
    assert.ok(said.at.z >= from - 0.1 && said.at.z <= from + FLOOR + 1.7, `Listing at level ${listed}: ${said.at.z}, the floor begins at ${from}`);
    world.dispose();
  }
});

/** What a name takes on the screen, placed as js/ui/dom.js places it. */
function boxOf({ title, kind, left, top }) {
  const width = 24 + title.length * 7.6, height = 28, above = kind === "roof" || kind === "house";
  const x = left + (kind === "right" ? 26 : kind === "left" ? -26 - width : -width / 2), y = top - height * (above ? 1.2 : 0.5);
  return [x, y, x + width, y + height];
}
const overlap = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
/** The street wall of the real house on the screen, below its top edge. */
function frontOf(page, house, { width, height }) {
  const corners = [[-10, -6, 0], [10, -6, 0], [10, -6, house.top - 1], [-10, -6, house.top - 1]].map(([x, y, z]) => new T.Vector3(x, z, -y).project(page.lens));
  const xs = corners.map((v) => ((v.x + 1) / 2) * width), ys = corners.map((v) => ((1 - v.y) / 2) * height);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

// BH-034
test("both labels can be read at 375 and 1440 px, by day and by night, and leave the house's front free", LIMIT, async () => {
  for (const [size, sheet] of [[{ width: 375, height: 812 }, 0], [{ width: 375, height: 812 }, 440], [{ width: 1440, height: 900 }, 0]]) {
    for (const [register, listed] of [[3, 5], [5, 5]]) {
      const house = invent(register), { page, world, heard } = await ghost({ id: "a", name: "Flat A", house }, { listed, register, colour: "red" }, size, sheet);
      for (const night of [false, true]) {
        world.setNight(night);
        await page.play(3000);
        const what = `${size.width} px, sheet ${sheet}, ${night ? "night" : "day"}, level ${listed} of ${register}`;
        const mine = [find(heard, "City:"), find(heard, "Listing:")];
        assert.ok(mine.every(Boolean), `${what}: ${titles(heard).join(" | ")}`);
        const boxes = mine.map(boxOf);
        for (const [i, box] of boxes.entries()) {
          assert.ok(box[0] >= (size.width >= 860 ? 470 : 0) && box[2] <= size.width && box[1] >= 0 && box[3] <= size.height - sheet, `${what}: ${mine[i].title} is in the free part, ${box.map(Math.round)}`);
          assert.ok(!overlap(box, frontOf(page, house, size)), `${what}: ${mine[i].title} covers the front of the house`);
        }
        assert.ok(!overlap(...boxes), `${what}: one label covers the other`);
        assert.equal(floorsIn(houseIn(page.scene).more).length, listed - register + 1, `${what}: the floors are there`);
      }
      world.dispose();
    }
  }
});

// BH-034
test("floors far above the picture still have their labels", LIMIT, async () => {
  for (const size of [{ width: 375, height: 812 }, { width: 1440, height: 900 }]) {
    const { world, heard } = await ghost(KARL, { listed: 12, register: 3, colour: "red" }, size);
    for (const start of ["City:", "Listing:"]) {
      const l = find(heard, start);
      assert.ok(l && (l.edge || (l.left >= 0 && l.left <= size.width && l.top >= 0 && l.top <= size.height)), `${size.width} px, ${start} is on the screen or held at its edge: ${JSON.stringify(l)}`);
    }
    world.dispose();
  }
});

// BH-034: as today
test("a floor the house has: no red, no label about floors, only the flat's name", LIMIT, async () => {
  const { page, world, heard } = await ghost({ id: "a", name: "Flat A", house: invent(5) }, { listed: 2, register: 5, colour: "red" });
  assert.equal(floorsIn(houseIn(page.scene).more).length, 0);
  assert.deepEqual(titles(heard), ["Flat A"]);
  world.dispose();
});

/* The checker's scenarios, round 1 */

/** Everything red on the screen: the box around the missing floors, and their faces as triangles. */
function redOf(page, { width, height }) {
  const xs = [], ys = [], faces = [];
  for (const thing of houseIn(page.scene).more) thing.traverse((o) => {
    if (!o.isMesh || !o.material.color || !RED.includes(hex(o.material.color))) return;
    o.updateWorldMatrix(true, false);
    const at = o.geometry.getAttribute("position"), v = new T.Vector3();
    const seen = [];
    for (let i = 0; i < at.count; i++) {
      v.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld).project(page.lens);
      seen.push([((v.x + 1) / 2) * width, ((1 - v.y) / 2) * height]);
      xs.push(seen[i][0]); ys.push(seen[i][1]);
    }
    const index = o.geometry.index?.array ?? seen.map((_, i) => i);
    for (let i = 0; i < index.length; i += 3) faces.push([seen[index[i]], seen[index[i + 1]], seen[index[i + 2]]]);
  });
  return { around: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], faces };
}
/** True when a point of the box, looked at every 2 px, lies on one of the faces. */
function onRed([l, t, r, b], faces) {
  const side = ([ax, ay], [bx, by], x, y) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
  for (let x = l; x <= r; x += 2) for (let y = t; y <= b; y += 2) {
    if (faces.some(([p, q, s]) => { const all = [side(p, q, x, y), side(q, s, x, y), side(s, p, x, y)]; return all.every((n) => n > 0) || all.every((n) => n < 0); })) return true;
  }
  return false;
}
/** A name as js/ui/dom.js draws it: fully inside the screen. */
function drawnBox(label, { width }) {
  const [l, t, r, b] = boxOf(label), in_ = Math.max(0, 10 - l) - Math.max(0, r - (width - 10));
  return [l + in_, t, r + in_, b];
}
const SIZES = [[{ width: 375, height: 812 }, 0], [{ width: 375, height: 812 }, 438], [{ width: 1440, height: 900 }, 0]];

// BH-034
test("City is not drawn on the red floors: it stands at the roof, where the real house ends", LIMIT, async () => {
  for (const [size, sheet] of SIZES) {
    for (const [flat, register, listed] of [[KARL, 3, 5], [KARL, 3, 9], [{ id: "a", name: "Flat A", house: invent(3) }, 3, 5]]) {
      const { page, world, heard } = await ghost(flat, { listed, register, colour: "red" }, size, sheet);
      const what = `${flat.name}, level ${listed}, ${size.width} px, sheet ${sheet}`, city = find(heard, "City:"), box = drawnBox(city, size), { around: red, faces } = redOf(page, size);
      assert.ok(!onRed(box, faces), `${what}: City ${box.map(Math.round)} lies on the red floors ${red.map(Math.round)}`);
      near(city.at.z, flat === KARL ? KARL_ROOF : flat.house.top, 1, `${what}: at the height of the real top`);
      assert.ok(box[1] < red[3] + 5 && box[3] > red[3] - 60, `${what}: City stays beside the roof, not far from it, ${box.map(Math.round)} and red ${red.map(Math.round)}`);
      world.dispose();
    }
  }
});

// BH-042
test("the camera holds the whole stack: the listed floor is in the picture, and Listing stands on it", LIMIT, async () => {
  for (const [size, sheet] of SIZES) {
    for (const [flat, listed] of [[KARL, 9], [{ id: "a", name: "Flat A", house: invent(3) }, 9], [KARL, 15]]) {
      const { page, world, heard } = await ghost(flat, { listed, register: 3, colour: "red" }, size, sheet);
      const what = `${flat.name}, level ${listed}, ${size.width} px, sheet ${sheet}`, [l, t, r, b] = redOf(page, size).around;
      assert.ok(t >= (size.width >= 860 ? 66 : 58), `${what}: the top of the stack is at ${Math.round(t)}, under the switch or above the picture`);
      assert.ok(l >= (size.width >= 860 ? 430 : 0) && r <= size.width && b <= size.height - sheet, `${what}: the stack is in the free part, ${[l, t, r, b].map(Math.round)}`);
      const said = find(heard, "Listing:"), top = Math.max(...floorsIn(houseIn(page.scene).more).map((f) => f.top));
      assert.ok(said.at.z > top - FLOOR && said.at.z <= top, `${what}: Listing is anchored in the top block`);
      assert.ok(said.top > t && said.top < b, `${what}: and there on the screen, ${said.top}`);
      world.dispose();
    }
  }
});

/* Only when the listing check has the sign, and in words for a screen reader */

const PLAIN = "3D view of the house and its neighbourhood."; // index.html
const soon = () => new Promise((done) => setImmediate(done));

/** The page's side of the world: what it is told, and what the canvas says to a screen reader. */
async function page() {
  const signs = [], attrs = { "aria-label": PLAIN };
  const canvas = {
    hidden: true,
    getAttribute: (name) => attrs[name] ?? null,
    setAttribute: (name, value) => { attrs[name] = String(value); },
    removeAttribute: (name) => { delete attrs[name]; },
    get ariaLabel() { return attrs["aria-label"] ?? null; },
    set ariaLabel(value) { attrs["aria-label"] = String(value); },
  };
  const mountWorld = (_, options) => {
    queueMicrotask(() => options.onReady({}));
    return { flyTo: () => Promise.resolve(true), setFloorSign: (id, facts) => { signs.push(facts); return !!facts; }, showLayer: () => true, setNight() {}, look() {}, setFlat() {}, setSheet() {}, home() {}, shows: () => true };
  };
  const bridge = createBridge({ canvas, meta: { content: "" }, load: async () => ({ mountWorld }) });
  let state = createState();
  await bridge.start(state);
  await soon();
  return {
    sign: () => signs.at(-1) ?? null,
    look: (name) => bridge.look(name),
    said: () => attrs["aria-label"],
    async go(change) { state = change(state); bridge.update(state); await soon(); return state; },
  };
}
/** The Karlshorst sample with its rooms read. */
const withRooms = (state) => ({ ...state, plans: { ...state.plans, karlshorst: { rooms: [] } } });
/** The Karlshorst sample with another line where the listing says "Etage: 5. OG". */
const withFloorLine = (line) => (state) => ({ ...state, flats: state.flats.map((f) => (f.id === "karlshorst" ? { ...f, text: f.text.replace("Etage: 5. OG", line) } : f)) });
const checked = async (change = (s) => s) => {
  const p = await page();
  await p.go(change);
  await p.go((s) => open(s, "karlshorst"));
  await p.go(openFit);
  return p;
};

// BH-042
test("a screen reader hears what the two labels say, while the missing floors are drawn", async () => {
  const p = await checked();
  assert.deepEqual(p.sign(), { listed: 5, register: 3, colour: "red" });
  for (const part of [PLAIN, "City: 3 floors", "Listing: 5th floor"]) assert.ok(p.said().includes(part), `"${part}" in: ${p.said()}`);
  const higher = await checked(withFloorLine("Etage: 7. OG"));
  for (const part of ["City: 3 floors", "Listing: 7th floor"]) assert.ok(higher.said().includes(part), `"${part}" in: ${higher.said()}`);
});

// BH-034
test("when the floors go, their words go with them", async () => {
  const p = await checked();
  assert.ok(p.said().includes("Listing: 5th floor"), `premise: said: ${p.said()}`);
  await p.go((s) => open(s, "kreuzberg"));
  assert.equal(p.said(), PLAIN, "another flat");
  const rejected = await checked();
  await rejected.go((s) => dismiss(s, "karlshorst", "floor"));
  assert.deepEqual([rejected.sign(), rejected.said()], [null, PLAIN], "\"That is not what it says\"");
});

// BH-034: as today
test("no floor named, the ground floor, a Dachgeschoss without a number, or a floor the check allows: nothing", async () => {
  for (const line of ["", "Erdgeschoss", "Dachgeschoss", "Etage: 1. OG", "Etage: 2. OG", "Etage: 3. OG", "Etage: 4. OG"]) {
    const p = await checked(withFloorLine(line));
    assert.deepEqual([p.sign(), p.said()], [null, PLAIN], JSON.stringify(line));
  }
  const unknown = await checked((s) => ({ ...s, flats: s.flats.map((f) => (f.id === "karlshorst" ? { ...f, city: { ...f.city, house: undefined } } : f)) }));
  assert.deepEqual([unknown.sign(), unknown.said()], [null, PLAIN], "the city has no number of floors");
});

/* The lead's rulings after round 2 */

// BH-034
test("a floor sign alone is grey in every part of it, faces, outlines and lines: amber is for the main action, red needs hard evidence", () => {
  for (const colour of ["amber", undefined, "soft"]) {
    const rooms = createRooms(), h = bare(HOMES.karlshorst), c = new T.Color();
    rooms.sign(h, { listed: 7, register: 3, colour });
    h.g.traverse((o) => {
      if (!o.material) return;
      const tints = o.material.vertexColors ? o.geometry.getAttribute("color") : null;
      for (let i = 0; i < (tints?.count ?? 1); i++) {
        c.copy(o.material.color);
        if (tints) c.multiply(new T.Color(tints.getX(i), tints.getY(i), tints.getZ(i)));
        const shown = c.getHex(), [r, g, b] = [shown >> 16, (shown >> 8) & 255, shown & 255];
        assert.ok(Math.max(r, g, b) - Math.min(r, g, b) <= 40, `${colour}: #${shown.toString(16)} is no grey`);
      }
    });
  }
});

/** The triangles of one block: flat ones (top and bottom) and upright ones, each with how strongly it is seen. */
function facesOf(mesh) {
  const at = mesh.geometry.getAttribute("position"), tint = mesh.material.vertexColors ? mesh.geometry.getAttribute("color") : null;
  const index = mesh.geometry.index?.array ?? Array.from({ length: at.count }, (_, i) => i), faces = [];
  for (let i = 0; i < index.length; i += 3) {
    const three = [index[i], index[i + 1], index[i + 2]], up = three.map((k) => at.getZ(k)); // the shape is extruded along z
    faces.push({ low: Math.min(...up), high: Math.max(...up), seen: mesh.material.opacity * (tint?.itemSize === 4 ? tint.getW(three[0]) : 1) });
  }
  return faces;
}
/** The heights of the strong upright strips of a block, as [from, to] above its own floor. */
const outlines = (mesh) => [...new Set(facesOf(mesh).filter((f) => f.high > f.low && f.seen >= 0.85).map((f) => `${f.low.toFixed(2)} ${f.high.toFixed(2)}`))].map((s) => s.split(" ").map(Number)).sort((a, b) => a[0] - b[0]);
const meshesOf = (h) => { const all = []; h.g.traverse((o) => { if (o.isMesh) all.push(o); }); return all.sort((a, b) => a.position.y - b.position.y); };

// BH-042
test("the floors can be counted on a phone: each has a strong lower edge and a faint top, and the listed one is outlined much heavier", () => {
  const wide = houseFrom({ id: "w", centre: [0, 0], outline: [[-40, -9], [40, -9], [40, 9], [-40, 9]], floors: 3 });
  for (const [house, listed] of [[HOMES.karlshorst, 5], [wide, 5], [wide, 15], [HOMES.karlshorst, 15]]) {
    for (const colour of ["red", "amber"]) {
      const rooms = createRooms(), h = bare(house), what = `level ${listed}, ${colour}`;
      rooms.sign(h, { listed, register: 3, colour });
      const meshes = meshesOf(h), top = meshes.at(-1).position.y;
      for (const mesh of meshes) {
        for (const f of facesOf(mesh)) if (f.high === f.low) assert.ok(f.seen <= 0.12, `${what}: a top or bottom face hides the gap, ${f.seen}`);
        const strips = outlines(mesh);
        assert.ok(strips.length >= 1 && strips[0][0] === 0, `${what}: an outline along the lower edge`);
        const height = strips[0][1] - strips[0][0];
        assert.ok(height >= 0.2 && height <= 0.9, `${what}: a line, not a slab: ${height} m`);
        if (mesh.position.y === top) {
          assert.equal(strips.length, 2, `${what}: the listed floor is outlined below and above`);
          assert.ok(height >= 0.5, `${what}: clearly heavier: ${height} m`);
        } else assert.ok(strips.length === 1 && height <= 0.3, `${what}: the others have one thin line: ${JSON.stringify(strips)}`);
      }
      rooms.update({ ...INSIDE, flat: 0.5 }, h);
      for (const mesh of meshes) assert.ok(facesOf(mesh).every((f) => f.seen <= 0.5), `${what}: the outlines fade with the floors`);
    }
  }
});

// BH-042
test("in the Flat view no floor is drawn, so the picture says nothing of floors; back at the house it does", async () => {
  const p = await checked(withRooms);
  assert.ok(p.said().includes("Listing: 5th floor"), `premise: ${p.said()}`);
  p.look("flat");
  assert.equal(p.said(), PLAIN, "Flat");
  await p.go((s) => ({ ...s }));
  assert.equal(p.said(), PLAIN, "Flat, after the page was drawn again");
  for (const back of ["house", "city"]) {
    p.look("flat"); p.look(back);
    assert.ok(p.said().includes("City: 3 floors") && p.said().includes("Listing: 5th floor"), `${back}: ${p.said()}`);
  }
});

// BH-034
test("a flat without rooms has no Flat view: the words stay with the floors", async () => {
  const p = await checked();
  p.look("flat");
  assert.ok(p.said().includes("Listing: 5th floor"), p.said());
});

// BH-034
test("the rooms go while the visitor is in the Flat view: the house and its words are back", async () => {
  const p = await checked(withRooms);
  p.look("flat");
  await p.go((s) => ({ ...s, plans: {} }));
  assert.ok(p.said().includes("Listing: 5th floor"), p.said());
});

// BH-042
test("House, pressed after City, shows the floors as the panel first did: the camera holds the whole stack", LIMIT, async () => {
  for (const [size, sheet] of SIZES) {
    for (const listed of [5, 15]) {
      const { page, world, heard } = await ghost(KARL, { listed, register: 3, colour: "red" }, size, sheet);
      const first = page.lens.position.toArray(), said = find(heard, "Listing:");
      world.look("city");
      await page.play(3000);
      world.look("house");
      await page.play(3000);
      const what = `level ${listed}, ${size.width} px, sheet ${sheet}`;
      page.lens.position.toArray().forEach((v, i) => near(v, first[i], 0.5, `${what}: the same camera`));
      const [, top] = redOf(page, size).around, again = find(heard, "Listing:");
      assert.ok(top >= (size.width >= 860 ? 66 : 58), `${what}: the stack's top is at ${Math.round(top)}`);
      near(again.top, said.top, 3, `${what}: Listing stands where it stood`);
      world.dispose();
    }
  }
});
