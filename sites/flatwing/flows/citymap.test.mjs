// The city map of All flats, the picture only (D-044 and D-043; the order of 27 December 2026, parts 1, 4, 5, 6, 7).
// No browser and no network. The behaviour, and the interface the tests read it through, js/ui/views/citymap.js:
//
//   placeOf(flat) -> [east, north] in metres (EPSG:25833) | null
//       a sample: HOMES[id].km; an added flat: flat.address.at; without one: null.
//   cityMap(flats, { width, height, free, selected, ground }) -> markup of the map
//       flats   [{ id, name, rank: number | null, hard: boolean, place: [east, north] | null }]
//       width, height   the picture in CSS px. free {x, y, w, h}: the part no sheet covers (the whole picture without it).
//       selected   the id of the chosen flat. ground { shops, night }: data/baked/shops.json and night.json as they are.
//   pinLayout(flats, { width, height, free }) -> [{ ids, x, y, pin: {x,y,w,h}, label: {x,y,w,h,text} }]
//       one entry per house, in rank order, unranked last. x, y: where the house is, in picture px.
//
// The markup: a root element with the class "citymap"; one <button class="pin ..." data-action="open" data-id="..."
// data-ids="... ..." aria-label="..." style="left:..px;top:..px;width:..px;height:..px"> per house, with its label
// inside as <span class="lbl" lang="de" style="left:..px;top:..px;width:..px">, left and top from the button's corner.
// Classes of a pin: "first" (rank 1), "scam", "sel". The small red sign is an element with the class "sign".
// A tap reports: data-id is the best-ranked flat of the house (the page's "open" action), data-ids are all of them.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { HOMES } from "../js/world/houses.js";
import { addText, createState, found, hardSign, open, ranking } from "../js/ui/store.js";

const map = () => import("../js/ui/views/citymap.js");
const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const GROUND = { shops: JSON.parse(read("data/baked/shops.json")), night: JSON.parse(read("data/baked/night.json")) };

const flat = (id, name, rank, place, hard = false) => ({ id, name, rank, hard, place });
const KREUZBERG = flat("kreuzberg", "Kreuzberg", 1, [392820, 5817940]);
const KARLSHORST = flat("karlshorst", "Karlshorst", 2, [400270, 5815350]);
const MARZAHN = flat("marzahn", "Marzahn", 3, [401350, 5822370]);
const ONE = [KREUZBERG];
const THREE = [KREUZBERG, KARLSHORST, MARZAHN];
// Nine flats: three in one street (60 m apart), two in one house, one with a hard warning.
const NINE = [
  flat("a", "Weserstraße 50", 1, [393900, 5817300]),
  flat("b", "Weserstraße 54", 2, [393960, 5817280]),
  flat("c", "Weserstraße 58", 3, [394020, 5817260]),
  flat("d", "Karl-Marx-Allee 90", 4, [393700, 5820200]),
  flat("e", "Karl-Marx-Allee 90, 7. OG", 5, [393700, 5820200]),
  flat("f", "Charlottenburger Chaussee 118", 6, [380500, 5820800]),
  flat("g", "Schönhauser Allee 12", 7, [392400, 5822900]),
  flat("h", "Karlshorst", 8, [400270, 5815350]),
  flat("i", "Marzahn", null, [401350, 5822370], true),
];

// The seven sizes of the order, each with the part a sheet leaves free: below the picture when higher than wide,
// right of the sheet when wider than high.
const SIZES = [
  [1280, 800, { x: 420, y: 0, w: 860, h: 800 }],
  [390, 844, { x: 0, y: 0, w: 390, h: 420 }],
  [320, 568, { x: 0, y: 0, w: 320, h: 260 }],
  [844, 390, { x: 380, y: 0, w: 464, h: 390 }],
  [640, 400, { x: 300, y: 0, w: 340, h: 400 }],
  [1180, 820, { x: 420, y: 0, w: 760, h: 820 }],
  [820, 1180, { x: 0, y: 0, w: 820, h: 620 }],
];
const opts = ([width, height, free], more) => ({ width, height, free, ground: GROUND, ...more });
const PHONE = SIZES[1], DESK = SIZES[0];

const unescape = (s) => s.replace(/&#39;/g, "'").replace(/&quot;|&#34;/g, '"').replace(/&lt;|&#60;/g, "<").replace(/&gt;|&#62;/g, ">").replace(/&amp;|&#38;/g, "&");
const text = (html) => unescape(html.replace(/<svg[^]*?<\/svg>/g, (s) => (s.match(/<text[^]*?<\/text>/g) ?? []).join(" ")).replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
const attr = (tag, name) => { const m = new RegExp("\\s" + name + '="([^"]*)"').exec(tag); return m ? unescape(m[1]) : null; };
const style = (tag, name) => Number(new RegExp("(?:^|;)\\s*" + name + ":\\s*(-?[\\d.]+)(?:px)?").exec(attr(tag, "style") ?? "")?.[1] ?? NaN);
const pins = (html) => [...html.matchAll(/<button\b([^>]*)>([^]*?)<\/button>/g)].map(([, head, inside]) => ({
  head, inside, id: attr(head, "data-id"), ids: (attr(head, "data-ids") ?? "").split(/\s+/).filter(Boolean),
  name: attr(head, "aria-label"), classes: (attr(head, "class") ?? "").split(/\s+/), shown: text(inside),
}));
const pinOf = (html, id) => pins(html).find((p) => p.ids.includes(id));
const hasSign = (pin) => /class="[^"]*\bsign\b/.test(pin.inside);

const covers = (a, b) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;
const within = (box, area) => box.x >= area.x - 0.5 && box.y >= area.y - 0.5 && box.x + box.w <= area.x + area.w + 0.5 && box.y + box.h <= area.y + area.h + 0.5;
const boxes = (l) => `pin ${JSON.stringify(l.pin)} label ${JSON.stringify(l.label)}`;
const fromHouse = (l) => Math.hypot(l.pin.x + l.pin.w / 2 - l.x, l.pin.y + l.pin.h / 2 - l.y);

/** No label covers another label or another pin, every pin can be tapped, and all of it is in the free part. */
function clear(layout, area, where) {
  for (const [i, one] of layout.entries()) {
    assert.ok(within(one.pin, area), `${where}: the pin of ${one.ids} is in the free part, ${boxes(one)}`);
    assert.ok(within(one.label, area), `${where}: the label of ${one.ids} is in the free part, ${boxes(one)}`);
    assert.ok(one.pin.w >= 44 && one.pin.h >= 44, `${where}: the pin of ${one.ids} is large enough to tap`);
    for (const two of layout.slice(i + 1)) {
      const at = `${where}: ${one.ids} and ${two.ids}`;
      assert.ok(!covers(one.label, two.label), `${at}: the labels cover each other`);
      assert.ok(!covers(one.label, two.pin) && !covers(two.label, one.pin), `${at}: a label covers a pin`);
      assert.ok(!covers(one.pin, two.pin), `${at}: the pins cover each other`);
    }
  }
}

// ---- "City map with every flat" ----

test("every flat is on the map as a pin with its name and its rank", async () => {
  const { cityMap } = await map();
  for (const flats of [ONE, THREE, [MARZAHN, KREUZBERG, KARLSHORST]]) {
    const all = pins(cityMap(flats, opts(DESK)));
    assert.equal(all.length, flats.length);
    for (const f of flats) {
      const pin = all.find((p) => p.id === f.id);
      assert.ok(pin, f.name);
      assert.ok(pin.shown.includes(f.name), `${f.name} is written at its pin: ${pin.shown}`);
      assert.match(pin.shown, new RegExp(`(^|\\D)${f.rank}(\\D|$)`), `rank ${f.rank} is visible`);
    }
  }
});

test("all nine flats are on the map, the two of one house behind one pin", async () => {
  const { cityMap } = await map();
  for (const size of SIZES) {
    const all = pins(cityMap(NINE, opts(size)));
    assert.equal(all.length, 8, `${size[0]}x${size[1]}`);
    assert.deepEqual(all.flatMap((p) => p.ids).sort(), NINE.map((f) => f.id), "no flat is left out and none is twice");
  }
});

test("north is up, east is right, and both have one scale", async () => {
  const { pinLayout } = await map();
  const flats = [flat("o", "Mitte", 1, [392000, 5820000]), flat("n", "Nord", 2, [392000, 5828000]), flat("e", "Ost", 3, [400000, 5820000])];
  for (const size of SIZES) {
    const at = Object.fromEntries(pinLayout(flats, opts(size)).map((l) => [l.ids[0], l]));
    const up = at.o.y - at.n.y, right = at.e.x - at.o.x;
    assert.ok(up > 0 && right > 0, `${size[0]}x${size[1]}: north ${up}, east ${right}`);
    assert.ok(Math.abs(at.n.x - at.o.x) < 1 && Math.abs(at.e.y - at.o.y) < 1, "straight up and straight right");
    assert.ok(Math.abs(up - right) <= 0.02 * up, `8 km are as long both ways: ${up} and ${right}`);
  }
});

test("a flat stands where its house is: pins far apart are not moved away from it", async () => {
  const { pinLayout } = await map();
  for (const size of SIZES) assert.equal(pinLayout(THREE, opts(size)).length, 3);
  for (const size of SIZES) for (const l of pinLayout(THREE, opts(size))) {
    assert.ok(fromHouse(l) <= 48, `${size[0]}x${size[1]}, ${l.ids}: ${Math.round(fromHouse(l))} px from its house`);
    assert.ok(within({ x: l.x, y: l.y, w: 0, h: 0 }, size[2]), "the house itself is in the free part");
  }
});

test("a flat's place is its house: the known one of a sample, the register's one of an added flat", async () => {
  const { placeOf } = await map();
  for (const f of createState().flats) assert.deepEqual(placeOf(f).map(Math.round), HOMES[f.id].km.map((km) => Math.round(km * 1000)), f.id);
  const house = { id: "h1", label: "Oranienstraße 25, 10999 Berlin", district: "Kreuzberg", at: [391800, 5819100], lonLat: [13.4, 52.5], area: "01" };
  const asked = addText(createState(), house.label), mine = found(asked, asked.waiting, [house]).flats.find((f) => f.id === "added-1");
  assert.deepEqual(placeOf(mine), [391800, 5819100]);
  // Still looked up: nobody knows where it is, so no place is made up.
  assert.equal(placeOf(asked.flats.find((f) => f.id === "added-1")), null);
});

test("a flat without a known place gets no pin, and the map says that it is not on it", async () => {
  const { cityMap } = await map();
  const html = cityMap([KREUZBERG, flat("x", "Sonnenallee 4", 2, null)], opts(PHONE));
  assert.deepEqual(pins(html).map((p) => p.id), ["kreuzberg"]);
  assert.match(text(html), /Sonnenallee 4[^.]*not on the map|not on the map[^.]*Sonnenallee 4/i);
  assert.doesNotMatch(text(cityMap(THREE, opts(PHONE))), /not on the map/i, "all placed: nothing is said");
});

test("the ground is drawn from the baked points, with OpenStreetMap's credit and the dates of the data", async () => {
  const { cityMap } = await map();
  const html = cityMap(THREE, opts(DESK));
  assert.match(html, /<svg\b/);
  assert.ok(html.length - cityMap(THREE, opts(DESK, { ground: undefined })).length > 5000, "some 3,400 points are drawn");
  assert.match(text(html), /© OpenStreetMap contributors/);
  assert.match(text(html), /\b24( to| and)? (December 2026|25 December 2026)/, "the shops' date");
  assert.match(text(html), /\b25 December 2026/, "the bars' date");
  assert.doesNotMatch(html.replace(/xmlns(:\w+)?="[^"]*"/g, ""), /<image\b|<img\b|<iframe\b|https?:\/\/(?!www\.openstreetmap\.org\/copyright)/, "no tiles and no outside service");
});

// ---- "Flats in one house share one pin ("2 flats")" ----

test("two flats in one house share one pin that says 2 flats and speaks of both", async () => {
  const { cityMap } = await map();
  const pin = pinOf(cityMap(NINE, opts(PHONE)), "d");
  assert.deepEqual(pin.ids, ["d", "e"]);
  assert.match(pin.shown, /2 flats/);
  assert.match(pin.name, /Karl-Marx-Allee 90\b[^]*rank 4[^]*rank 5/);
});

test("three flats in one house share one pin that says 3 flats, also in another order of the list", async () => {
  const { cityMap } = await map();
  const house = [flat("p", "Hinterhaus", 3, [392000, 5820000]), flat("q", "Vorderhaus", 1, [392000, 5820000]), flat("r", "Dach", 2, [392000.4, 5820000])];
  for (const flats of [house, [...house].reverse()]) {
    const all = pins(cityMap(flats, opts(PHONE)));
    assert.equal(all.length, 1);
    assert.match(all[0].shown, /3 flats/);
    assert.equal(all[0].id, "q", "a tap reports the best-ranked flat of the house");
    assert.deepEqual(all[0].ids, ["q", "r", "p"], "and every flat of it, in rank order");
  }
});

test("the house next door has a pin of its own, and a house with one flat never says flats", async () => {
  const { cityMap } = await map();
  const doors = [flat("p", "Weserstraße 50", 1, [393900, 5817300]), flat("q", "Weserstraße 52", 2, [393915, 5817296])];
  const all = pins(cityMap(doors, opts(PHONE)));
  assert.deepEqual(all.map((p) => p.ids), [["p"], ["q"]]);
  for (const p of [...all, ...pins(cityMap(THREE, opts(PHONE)))]) assert.doesNotMatch(p.shown + " " + p.name, /\bflats\b/);
});

// ---- the tap ----

test("a tap on a pin reports the flat through the page's own open action", async () => {
  const { cityMap } = await map();
  const all = pins(cityMap(THREE, opts(PHONE)));
  assert.equal(all.length, 3);
  for (const [i, p] of all.entries()) {
    assert.equal(attr(p.head, "data-action"), "open");
    assert.equal(p.id, THREE[i].id);
    assert.deepEqual(p.ids, [THREE[i].id]);
  }
});

// ---- "On the map: a white pin with a small red sign." A flat with a hard warning has no rank. ----

test("a flat with a hard warning has a pin with a red sign, no rank, and says so", async () => {
  const { cityMap } = await map();
  // The second case is a careless caller: a rank beside a hard warning is not shown.
  for (const rank of [null, 1]) {
    const html = cityMap([flat("z", "Marzahn", rank, MARZAHN.place, true), flat("k", "Karlshorst", 2, KARLSHORST.place)], opts(PHONE));
    const pin = pinOf(html, "z");
    assert.ok(pin.classes.includes("scam") && !pin.classes.includes("first"), pin.classes.join(" "));
    assert.ok(hasSign(pin), "the small red sign");
    assert.equal(pin.name, "Warning signs of a scam, Marzahn, not ranked");
    assert.doesNotMatch(pin.shown, /\d/, "no rank is written");
  }
});

test("a warned flat in a house with another flat: the pin keeps the sign and speaks of the warning", async () => {
  const { cityMap } = await map();
  const pin = pins(cityMap([flat("p", "Vorderhaus", 1, [392000, 5820000]), flat("z", "Hinterhaus", null, [392000, 5820000], true)], opts(PHONE)))[0];
  assert.deepEqual(pin.ids, ["p", "z"]);
  assert.ok(hasSign(pin));
  assert.match(pin.name, /Vorderhaus, rank 1/);
  assert.match(pin.name, /Warning signs of a scam, Hinterhaus, not ranked/);
});

test("a flat without a warning has no sign and no warning words, ranked or not", async () => {
  const { cityMap } = await map();
  const all = pins(cityMap([...THREE, flat("n", "Sonnenallee 4", null, [394500, 5815800])], opts(PHONE)));
  assert.equal(all.length, 4);
  for (const p of all) {
    assert.ok(!hasSign(p) && !p.classes.includes("scam"), p.name);
    assert.doesNotMatch(p.name + p.shown, /scam/i);
  }
  assert.equal(all.at(-1).name, "Sonnenallee 4, not ranked");
  assert.ok(!all.at(-1).classes.includes("first"));
});

// ---- the colours of a pin and its spoken name ----

test("only rank 1 is the first place, and only the chosen flat is selected", async () => {
  const { cityMap } = await map();
  for (const selected of [undefined, "karlshorst", "kreuzberg", "e"]) {
    const flats = selected === "e" ? NINE : THREE, all = pins(cityMap(flats, opts(PHONE, { selected })));
    assert.deepEqual(all.filter((p) => p.classes.includes("first")).map((p) => p.id), [flats[0].id]);
    // The chosen flat may share its house with a better one: the house's pin is the chosen one.
    const chosen = all.filter((p) => p.classes.includes("sel"));
    assert.deepEqual(chosen.map((p) => p.ids.includes(selected)), selected ? [true] : []);
    for (const p of all) assert.equal(attr(p.head, "aria-pressed") === "true", p.classes.includes("sel"), p.name);
  }
});

// BH-022
test("every pin is a real button with a spoken name, reached by keyboard in rank order", async () => {
  const { cityMap } = await map();
  const warned = flat("z", "Marzahn", null, MARZAHN.place, true);
  const flats = [warned, KARLSHORST, KREUZBERG, flat("n", "Sonnenallee 4", 3, [394500, 5815800])];
  const all = pins(cityMap(flats, opts(PHONE)));
  assert.deepEqual(all.map((p) => p.name), ["Kreuzberg, rank 1", "Karlshorst, rank 2", "Sonnenallee 4, rank 3", "Warning signs of a scam, Marzahn, not ranked"]);
  for (const p of all) assert.doesNotMatch(p.head, /tabindex|disabled|aria-hidden/);
});

// ---- "Map labels stay short and never cover each other." ----

for (const [count, flats, houses] of [[1, ONE, 1], [3, THREE, 3], [9, NINE, 8]]) {
  test(`${count} flats at the seven sizes: no label covers another, and all stay in the part the sheet leaves free`, async () => {
    const { pinLayout } = await map();
    for (const size of SIZES) {
      const where = `${size[0]}x${size[1]}`;
      const under = pinLayout(flats, opts(size));
      assert.equal(under.length, houses, where);
      clear(under, size[2], where);
      const whole = pinLayout(flats, { width: size[0], height: size[1] });
      assert.equal(whole.length, houses, where);
      clear(whole, { x: 0, y: 0, w: size[0], h: size[1] }, `${where} without a sheet`);
    }
  });
}

test("flats that all but touch still have pins and labels apart", async () => {
  const { pinLayout } = await map();
  const street = [1, 2, 3, 4, 5].map((n) => flat(`s${n}`, `Weserstraße ${n}`, n, [393900 + 12 * n, 5817300]));
  for (const size of SIZES) {
    const layout = pinLayout([...street, flat("m", "Marzahn", 6, MARZAHN.place)], opts(size));
    assert.equal(layout.length, 6);
    clear(layout, size[2], `${size[0]}x${size[1]}`);
    for (const l of layout.slice(0, 5)) assert.ok(fromHouse(l) <= 160, "moved, but not across the map");
  }
});

test("what is drawn is what was placed: each button and its label stand where pinLayout says", async () => {
  const { cityMap, pinLayout } = await map();
  for (const size of [PHONE, SIZES[2], DESK]) {
    const layout = pinLayout(NINE, opts(size)), all = pins(cityMap(NINE, opts(size)));
    assert.equal(layout.length, 8);
    assert.deepEqual(all.map((p) => p.ids), layout.map((l) => l.ids));
    for (const [i, l] of layout.entries()) {
      const { head, inside } = all[i], label = /<span\b[^>]*class="lbl[^"]*"[^>]*>/.exec(inside)?.[0];
      for (const [key, css] of [["x", "left"], ["y", "top"], ["w", "width"], ["h", "height"]]) assert.ok(Math.abs(style(head, css) - l.pin[key]) <= 1, `${l.ids}: ${css} of the pin`);
      assert.ok(label, "a label in the button");
      assert.ok(Math.abs(style(label, "left") - (l.label.x - l.pin.x)) <= 1 && Math.abs(style(label, "top") - (l.label.y - l.pin.y)) <= 1, `${l.ids}: the label's place`);
      assert.ok(Math.abs(style(label, "width") - l.label.w) <= 1, `${l.ids}: the label's width`);
      assert.ok(text(inside).includes(l.label.text), `${l.ids}: "${l.label.text}" is written`);
    }
  }
});

test("a label is the short name, the rank number or the count of flats, whole and with room at 14 px", async () => {
  const { pinLayout } = await map();
  const long = [
    flat("a", "Karl-Marx-Allee 90, 10243 Berlin", 1, [393700, 5820200]),
    flat("b", "Charlottenburger Chaussee 118, 13597 Berlin", 2, [380500, 5820800]),
    flat("c", "Straße der Pariser Kommune 1234a, 10243 Berlin", 3, [393800, 5819800]),
  ];
  const SOFT_HYPHEN = String.fromCharCode(0xad);
  for (const size of SIZES) for (const flats of [long, NINE, THREE]) {
    const layout = pinLayout(flats, opts(size));
    assert.equal(layout.length, flats === NINE ? 8 : 3);
    for (const l of layout) {
      const mine = l.ids.map((id) => flats.find((f) => f.id === id));
      const short = mine[0].name.split(",")[0], words = l.label.text.split(SOFT_HYPHEN).join("");
      const allowed = mine[0].hard ? [short, ""] : [short, String(mine[0].rank), `${mine[0].rank} ${short}`];
      if (mine.length > 1) assert.match(words, /2 flats/);
      else if (mine[0].hard) assert.ok(allowed.includes(words), `the warned flat's label "${words}" has no rank`);
      else assert.ok(allowed.includes(words), `${size[0]}x${size[1]}: "${words}" is one of ${allowed.join(" | ")}`);
      assert.doesNotMatch(words, /…|\.\.\.|\b\d{5}\b|Berlin/);
      if (!words) continue;
      const lines = Math.floor(l.label.h / 16);
      assert.ok(lines >= 1 && l.label.w * lines >= 6 * words.length, `"${words}" fits in ${l.label.w}x${l.label.h}`);
    }
  }
});

test("where there is room the name is written, not only the number", async () => {
  const { pinLayout } = await map();
  for (const size of [DESK, SIZES[5], PHONE]) {
    assert.equal(pinLayout(THREE, opts(size)).length, 3);
    for (const [i, l] of pinLayout(THREE, opts(size)).entries()) assert.ok(l.label.text.includes(THREE[i].name), `${size[0]}: ${l.label.text}`);
  }
});

test("the same flats give the same map, whatever their order, and the caller's list is left as it was", async () => {
  const { pinLayout, cityMap } = await map();
  const given = structuredClone(NINE).reverse(), before = structuredClone(given);
  assert.deepEqual(pinLayout(given, opts(PHONE)), pinLayout(NINE, opts(PHONE)));
  assert.equal(cityMap(given, opts(PHONE)), cityMap(NINE, opts(PHONE)));
  assert.deepEqual(given, before);
  assert.equal(pinLayout(given, opts(PHONE)).length, 8);
});

test("no flats at all give a map without pins", async () => {
  const { cityMap, pinLayout } = await map();
  assert.deepEqual(pinLayout([], opts(PHONE)), []);
  const html = cityMap([], opts(PHONE));
  assert.equal(pins(html).length, 0);
  assert.match(text(html), /© OpenStreetMap contributors/);
});

test("a name from a listing is text, never markup, and the map's own words have no em dash", async () => {
  const { cityMap } = await map();
  const bad = '"><img src=x onerror=alert(1)>';
  const html = cityMap([flat("x", bad, 1, KREUZBERG.place), flat("y", bad, 2, null)], opts(DESK));
  assert.doesNotMatch(html, /<img/);
  assert.equal(pins(html).length, 1);
  const own = cityMap(NINE, opts(PHONE));
  assert.ok(!own.includes(String.fromCharCode(0x2014)) && !own.includes("&mdash;"));
});

// ---- the stylesheet: night, the colours, no cut text, 14 px ----

const rules = () => [...read("styles/citymap.css").replace(/\/\*[^]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => ({ sel: sel.trim(), body }));
const RED = /var\(--bad\)|\bred\b|#(?:[c-f][0-9a-f])[0-5][0-9a-f][0-5][0-9a-f]\b|#[c-f][0-4][0-4]\b/i;
const AMBER = /var\(--amber\)|#ffb52e|#f59a12/i;
const fill = (body) => /(?:^|;)\s*(?:background(?:-color)?|fill)\s*:\s*([^;]+)/.exec(body)?.[1].trim() ?? "";
const fillsOf = (cls) => rules().filter((r) => new RegExp(`\\.${cls}(?![\\w-])`).test(r.sel)).map((r) => fill(r.body)).filter(Boolean);

test("the page links the map's stylesheet", () => {
  assert.ok(existsSync(new URL("../styles/citymap.css", import.meta.url)), "styles/citymap.css");
  assert.equal(read("index.html").match(/<link[^>]*href="styles\/citymap\.css"/g)?.length, 1);
});

test("the city map is always night", async () => {
  const { cityMap } = await map();
  assert.match(cityMap(THREE, opts(DESK)), /class="[^"]*\bcitymap\b/);
  const css = read("styles/citymap.css");
  assert.doesNotMatch(css, /prefers-color-scheme|body:not\(\.night\)/);
  const ground = rules().find((r) => /(^|,)\s*\.citymap$/.test(r.sel) && fill(r.body));
  assert.match(fill(ground?.body ?? ""), /#0[0-9a-f]{5}\b|#[0-2][0-9a-f][0-2][0-9a-f][0-5][0-9a-f]\b/i, "its own dark ground");
});

test("amber is only the first place, red only the warning sign, the warned pin is white and the chosen one black", () => {
  for (const r of rules()) {
    if (AMBER.test(r.body)) assert.match(r.sel, /\.first|:focus/, `amber in "${r.sel}"`);
    if (RED.test(r.body)) assert.match(r.sel, /\.sign\b/, `red in "${r.sel}"`);
  }
  assert.ok(fillsOf("first").some((v) => AMBER.test(v)), "rank 1 is amber");
  assert.ok(rules().some((r) => /\.sign\b/.test(r.sel) && RED.test(r.body)), "the sign is red");
  assert.ok(fillsOf("scam").some((v) => /^(#fff(fff)?|white)\b/i.test(v)), "a white pin");
  assert.ok(fillsOf("sel").some((v) => /^(#000(000)?|#111318|black)\b/i.test(v)), "selected is black");
  const order = rules().map((r) => r.sel);
  assert.ok(order.findIndex((s) => /\.sel\b/.test(s)) > order.findIndex((s) => /\.first\b/.test(s)), "a chosen first place is black, not amber");
});

test("labels wrap with German hyphenation, are never cut, and no text is under 14 px", async () => {
  const { cityMap } = await map();
  assert.match(cityMap(THREE, opts(PHONE)), /class="lbl[^"]*"[^>]*lang="de"|lang="de"[^>]*class="lbl/);
  const css = read("styles/citymap.css");
  assert.match(css, /(^|[;{\s])hyphens:\s*auto/);
  assert.doesNotMatch(css, /text-overflow|line-clamp|white-space:\s*nowrap[^}]*overflow:\s*hidden/);
  for (const [, size] of css.matchAll(/font(?:-size)?:[^;}]*?(\d+(?:\.\d+)?)px/g)) assert.ok(Number(size) >= 14, `${size}px`);
});

// ---- as today: what the map stands on ----

test("as today: the page's open action, which a pin uses, opens that flat", () => {
  for (const id of ["kreuzberg", "karlshorst", "marzahn"]) assert.equal(open(open(createState(), "list"), id).at, id);
});

test("as today: every sample is ranked, only the warned one has a hard sign, and it goes last", () => {
  const state = createState();
  assert.equal(ranking(state).length, 3);
  assert.deepEqual(state.flats.filter(hardSign).map((f) => f.id), ["karlshorst"]);
  assert.equal(ranking(state).at(-1).id, "karlshorst");
});

test("as today: the page keeps its own stylesheet and the 3D picture", () => {
  const html = read("index.html");
  assert.match(html, /<link rel="stylesheet" href="styles\/page\.css">/);
  assert.match(html, /<canvas id="c"/);
});

// ---- repair round 1 ----

test("a long word that wraps to three lines has a label box of three lines, and no label covers another", async () => {
  const { pinLayout } = await map();
  const spots = [
    ["Oranienstraße 174", 392316, 5821478], ["Märkische Allee 13", 392167, 5821810], ["Mühlenstraße 98", 391027, 5819074],
    ["Kurfürstendamm 179", 392622, 5819814], ["Müggelheimer Damm 42", 393453, 5819810], ["Manteuffelstraße 229", 392592, 5822358],
    ["Weitlingstraße 113", 392770, 5819139], ["Kurfürstendamm 192", 391300, 5820748], ["Müggelheimer Damm 68", 393578, 5819170],
  ];
  const flats = spots.map(([name, e, n], i) => flat(`r${i + 1}`, name, i + 1, [e, n]));
  for (const size of [PHONE, [375, 812, { x: 0, y: 0, w: 375, h: 405 }]]) {
    const layout = pinLayout(flats, opts(size));
    clear(layout, size[2], `${size[0]}x${size[1]}`);
    // Chrome draws "Müggelhei-/mer Damm/42" in a narrow label: three lines of 18 px.
    for (const { label } of layout) {
      if (/^Müggelheimer Damm/.test(label.text) && label.w <= 110) assert.ok(label.h >= 3 * 18 + 4, `"${label.text}" in ${label.w}x${label.h}`);
    }
  }
});

test("unranked flats with long names and little room: pins stay apart and no long name is written inside a pin", async () => {
  const { pinLayout } = await map();
  const flats = [0, 1, 2, 3, 4, 5].map((i) => flat(`u${i}`, `Charlottenburger Chaussee ${110 + i}`, null, [392000 + 40 * i, 5820000]));
  for (const size of SIZES) {
    const layout = pinLayout(flats, opts(size));
    assert.equal(layout.length, 6);
    clear(layout, size[2], `${size[0]}x${size[1]}`);
    for (const { pin, label } of layout) {
      if (label.x === pin.x && label.y === pin.y) assert.equal(label.text, "", "only the dot is in the pin");
    }
  }
});

// ---- repair round 2: the centre of Berlin is marked ----

// The one fixed place every flat is measured against ("Way to the centre"): where the sample trips end.
const ALEX = async () => {
  const { PLACES } = await import("../js/ui/sample_places.js");
  const ends = Object.entries(PLACES).map(([id, { trip }]) => {
    const [name, , east, north] = trip.legs.at(-1)[2].at(-1);
    assert.equal(name, "Alexanderplatz");
    return [HOMES[id].km[0] * 1000 + east, HOMES[id].km[1] * 1000 + north];
  });
  return [0, 1].map((axis) => ends.reduce((sum, e) => sum + e[axis], 0) / ends.length);
};
const centreOf = (html) => {
  const found = /<div class="centre"[^>]*>([^]*?)<\/div>/.exec(html);
  if (!found) return null;
  const box = (tag) => ({ x: style(tag, "left"), y: style(tag, "top"), w: style(tag, "width"), h: style(tag, "height") });
  return { dot: box(/<i\b[^>]*>/.exec(found[1])[0]), name: box(/<span\b[^>]*>/.exec(found[1])[0]), text: text(found[1]), markup: found[0] };
};
const FAR = [["Spandau", 378000, 5821000], ["Marzahn", 401350, 5822370], ["Lichtenrade", 391000, 5805000], ["Buch", 397000, 5835000], ["Köpenick", 405000, 5812000]];

test("one flat anywhere in Berlin: Alexanderplatz is marked on the picture, so far and near can be told", async () => {
  const { cityMap, pinLayout } = await map();
  const [east, north] = await ALEX();
  for (const [name, e, n] of FAR) for (const size of SIZES) {
    const flats = [flat("f", name, 1, [e, n])], where = `${name} at ${size[0]}x${size[1]}`;
    const mark = centreOf(cityMap(flats, opts(size)));
    assert.ok(mark, `${where}: the centre is marked`);
    assert.equal(mark.text, "Alexanderplatz");
    assert.ok(within(mark.dot, size[2]) && within(mark.name, size[2]), `${where}: the mark is in the free part`);
    // It stands where Alexanderplatz is: seen from the flat, in its direction.
    const [house] = pinLayout(flats, opts(size));
    const dx = mark.dot.x + mark.dot.w / 2 - house.x, dy = mark.dot.y + mark.dot.h / 2 - house.y;
    const scale = Math.hypot(dx, dy) / Math.hypot(east - e, north - n);
    assert.ok(Math.abs(dx - (east - e) * scale) <= 2 && Math.abs(dy + (north - n) * scale) <= 2, `${where}: ${dx}, ${dy}`);
  }
});

test("the centre's mark is part of the ground: no button, not in the tab order, drawn under the pins", async () => {
  const { cityMap } = await map();
  const html = cityMap(THREE, opts(DESK)), mark = centreOf(html);
  assert.ok(mark);
  assert.doesNotMatch(mark.markup, /<button|<a\b|tabindex|data-action/);
  assert.match(mark.markup, /aria-hidden="true"/);
  assert.ok(html.indexOf('class="centre"') < html.indexOf("<button"), "pins are drawn over it");
  assert.equal(pins(html).length, 3);
});

test("the centre's mark never covers a pin or a pin's label: it gives way first", async () => {
  const { cityMap, pinLayout } = await map();
  const [east, north] = await ALEX();
  const around = [[0, 0], [150, 0], [0, -400], [900, 300], [-700, -700], [2500, 0]].map(([e, n], i) => flat(`c${i}`, `Rosa-Luxemburg-Straße ${i}`, i + 1, [east + e, north + n]));
  let shown = 0;
  for (const flats of [ONE, THREE, NINE, around, around.slice(0, 1), around.slice(3)]) for (const size of SIZES) {
    const mark = centreOf(cityMap(flats, opts(size)));
    if (!mark) continue;
    shown++;
    for (const l of pinLayout(flats, opts(size))) for (const mine of [mark.dot, mark.name]) {
      assert.ok(!covers(mine, l.pin) && !covers(mine, l.label), `${size[0]}x${size[1]}: ${l.ids}, ${boxes(l)}, mark ${JSON.stringify(mine)}`);
    }
  }
  assert.ok(shown > 20, `${shown} maps show it`);
  // A flat right on the centre: its pin stays where it is and the mark is left out.
  for (const size of SIZES) {
    const flats = around.slice(0, 1);
    assert.equal(centreOf(cityMap(flats, opts(size))), null, `${size[0]}x${size[1]}`);
    assert.ok(fromHouse(pinLayout(flats, opts(size))[0]) <= 1);
  }
});

// ---- repair round 2: the note under the map stays in the strip kept for it ----

const aboutOf = (html) => {
  const [, head, inside] = /<div class="about"([^>]*)>([^]*?)<\/div>/.exec(html);
  return { box: { x: style(head, "left"), y: style(head, "top"), w: style(head, "width"), h: style(head, "height") },
    paragraphs: [...inside.matchAll(/<p>([^]*?)<\/p>/g)].map((m) => text(m[1])) };
};
// Less than Chrome needs: 7 px a letter of 14 px, and no room lost at a line's end.
const atLeast = ({ box, paragraphs }) => paragraphs.reduce((sum, p) => sum + 18 * Math.ceil((p.length * 7) / (box.w - 16)), 0);
const SHORT = ["Buckow", "Wedding", "Pankow", "Britz", "Tegel", "Lankwitz", "Rudow", "Moabit", "Steglitz"];
const LONG = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `Charlottenburger Chaussee ${110 + n}`);
const unplaced = (names, count) => names.slice(0, count).map((name, i) => flat(`x${i}`, name, 4 + i, null));
const LOW = [[320, 568, { x: 0, y: 0, w: 320, h: 260 }], [390, 844, { x: 0, y: 0, w: 390, h: 260 }], [390, 844, { x: 0, y: 0, w: 390, h: 420 }]];

test("however many flats are on no map, their note stays under the pins and labels", async () => {
  const { cityMap, pinLayout } = await map();
  for (const size of [...SIZES, ...LOW]) for (const names of [SHORT, LONG]) for (let count = 1; count <= 9; count++) {
    const flats = [...THREE, ...unplaced(names, count)], where = `${size[0]}x${size[1]}, ${size[2].h} free, ${count} ${names[0]}`;
    const about = aboutOf(cityMap(flats, opts(size))), free = size[2];
    assert.ok(atLeast(about) <= about.box.h, `${where}: ${atLeast(about)} px of text in ${about.box.h}`);
    assert.ok(within(about.box, free), where);
    for (const l of pinLayout(flats, opts(size))) for (const mine of [l.pin, l.label]) {
      assert.ok(mine.y + mine.h <= about.box.y + 0.5, `${where}: ${l.ids} ends above the note, ${boxes(l)}`);
    }
    const said = about.paragraphs.join(" ");
    const all = names.slice(0, count).every((name) => said.includes(name));
    assert.ok(all || said.includes(count === 1 ? "1 flat is not on the map" : `${count} flats are not on the map`), `${where}: ${said}`);
    assert.match(said, /© OpenStreetMap contributors/);
  }
});

test("the names are written while they fit, and a count only when they do not", async () => {
  const { cityMap } = await map();
  const note = (size, names, count) => aboutOf(cityMap([...THREE, ...unplaced(names, count)], opts(size))).paragraphs[0];
  assert.equal(note(DESK, LONG, 6), `Not on the map: ${LONG.slice(0, 6).join("; ")}`);
  assert.equal(note(PHONE, SHORT, 2), "Not on the map: Buckow; Wedding");
  assert.equal(note(LOW[0], LONG, 6), "6 flats are not on the map");
  assert.equal(note(LOW[1], LONG, 8), "8 flats are not on the map");
});

// ---- repair round 3: nine flats do not crowd the centre's mark out on a phone ----

const PHONES = [PHONE, [375, 812, { x: 0, y: 0, w: 375, h: 405 }], SIZES[2], SIZES[3], SIZES[4]];

/** The mark is there with its name, in the free part, over no pin or label; and those still cover nothing. */
function marked({ cityMap, pinLayout }, flats, size, where) {
  const mark = centreOf(cityMap(flats, opts(size))), layout = pinLayout(flats, opts(size));
  assert.ok(mark, `${where}: the centre is marked`);
  assert.equal(mark.text, "Alexanderplatz", where);
  assert.ok(within(mark.dot, size[2]) && within(mark.name, size[2]), `${where}: the mark is in the free part`);
  for (const l of layout) for (const mine of [mark.dot, mark.name]) {
    assert.ok(!covers(mine, l.pin) && !covers(mine, l.label), `${where}: ${l.ids}, ${boxes(l)}, mark ${JSON.stringify(mine)}`);
  }
  clear(layout, size[2], where);
}

test("nine flats away from the centre: Alexanderplatz is still marked on a phone, under no pin and no label", async () => {
  const m = await map();
  const [east, north] = await ALEX();
  const nine = (spots, names) => spots.map(([e, n], i) => flat(`m${i}`, names[i % names.length], i + 1, [e, n]));
  const far = [[378000, 5821000], [401350, 5822370], [391000, 5805000], [397000, 5835000], [405000, 5812000], [384000, 5830000], [383000, 5812000], [400270, 5815350], [398000, 5828000]];
  const sets = [["far flats", nine(far, SHORT)], ["far flats, long addresses", nine(far, LONG)]];
  // Sets anywhere in the city, each flat more than 2.5 km from the centre; the same sets in every run.
  let seed = 7;
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let set = 0; set < 12; set++) {
    const spots = [];
    while (spots.length < 9) {
      const spot = [382000 + next() * 24000, 5810000 + next() * 22000];
      if (Math.hypot(spot[0] - east, spot[1] - north) > 2500) spots.push(spot);
    }
    sets.push([`set ${set}`, nine(spots, set % 2 ? LONG : ["Weserstraße 50", "Müggelheimer Damm 42", "Marzahn"])]);
  }
  for (const [name, flats] of sets) for (const size of PHONES) marked(m, flats, size, `${name} at ${size[0]}x${size[1]}`);
});

test("nine long addresses around the centre: the mark keeps its place among them on a phone", async () => {
  const m = await map();
  const flats = [
    ["Oranienstraße 174", 392316, 5821478], ["Märkische Allee 13", 392167, 5821810], ["Mühlenstraße 98", 391027, 5819074],
    ["Kurfürstendamm 179", 392622, 5819814], ["Müggelheimer Damm 42", 393453, 5819810], ["Manteuffelstraße 229", 392592, 5822358],
    ["Weitlingstraße 113", 392770, 5819139], ["Kurfürstendamm 192", 391300, 5820748], ["Müggelheimer Damm 68", 393578, 5819170],
  ].map(([name, e, n], i) => flat(`r${i + 1}`, name, i + 1, [e, n]));
  for (const size of PHONES.slice(0, 2)) marked(m, flats, size, `${size[0]}x${size[1]}`);
});

// ---- repair round 4: where the room runs out, names give way and no pin covers another ----

const STREETS = ["Frankfurter Allee 3", "Landsberger Allee 4", "Greifswalder Straße 5", "Prenzlauer Allee 6", "Kantstraße 7",
  "Sonnenallee 8", "Schloßstraße 9", "Wrangelstraße 10", "Boxhagener Straße 11"];
/** Flats at random places, anywhere in the city or in one quarter of it; the same ones for the same seed. */
function scattered(seed, unranked, hard, ranked, spread) {
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  return [...Array(unranked + hard + ranked)].map((_, i) => {
    const place = [392000 + (next() - 0.5) * spread, 5819000 + (next() - 0.5) * spread];
    return flat(`m${i}`, STREETS[i % STREETS.length], i < ranked ? i + 1 : null, place, i >= ranked + unranked);
  });
}

async function apart(mixes, sizes, count, from = 1) {
  const { pinLayout } = await map();
  for (const [unranked, hard, ranked] of mixes) for (const spread of [24000, 6000, 800]) for (let seed = from; seed <= count; seed++) {
    const flats = scattered(seed * 977, unranked, hard, ranked, spread);
    for (const size of sizes) {
      const layout = pinLayout(flats, opts(size));
      clear(layout, size[2], `${unranked} unranked, ${hard} hard, ${ranked} ranked, spread ${spread}, seed ${seed}, ${size[0]}x${size[1]}`);
    }
  }
}

test("nine flats without a rank on a small phone: no pin covers a pin or a label, so each can be tapped", async () => {
  await apart([[9, 0, 0]], [SIZES[2]], 4);
});

test("flats without a rank beside warned and ranked ones: no pin covers a pin or a label", async () => {
  await apart([[7, 2, 0]], [SIZES[2]], 15, 15);
  await apart([[3, 2, 0], [5, 0, 4], [3, 2, 4], [0, 9, 0]], [SIZES[2]], 2);
  await apart([[9, 0, 0], [3, 2, 0], [5, 2, 2]], [SIZES[1], SIZES[3], SIZES[4]], 1);
});

test("no rank, long names and flats on no map: the pins still stay apart in the little room left", async () => {
  const { pinLayout } = await map();
  for (let seed = 1; seed <= 4; seed++) {
    const flats = [...scattered(seed * 131, 9, 0, 0, 24000), flat("x", "Sonnenallee 4", null, null)];
    clear(pinLayout(flats, opts(SIZES[2])), SIZES[2][2], `seed ${seed}`);
  }
});

// ---- repair round 5: what the checker found ----

/** The rules of the stylesheet, in their order: [selectors, declarations]. */
const pieces = () => [...read("styles/citymap.css").replace(/\/\*[^]*?\*\//g, "").matchAll(/([^{}]+)\{([^}]*)\}/g)].map(([, s, body]) => [s.split(/,(?![^()]*\))/).map((x) => x.trim()), body]);
const ruleAt = (selector) => pieces().findLastIndex(([s]) => s.includes(selector));
const declared = (selector) => pieces().filter(([s]) => s.includes(selector)).map(([, body]) => body).join(";");
const spanOf = (pin) => /<span\b[^>]*class="lbl[^"]*"[^>]*>/.exec(pin.inside)[0];
const CHECKED = [...NINE.slice(0, 3), NINE[3], NINE[4], NINE[5], flat("s", "Straße der Pariser Kommune 12", null, [392400, 5819500]), NINE[8]];
const ROOMS = [...SIZES.map(([w, h, free]) => [w, h, free]), [320, 568, { x: 0, y: 0, w: 120, h: 190 }], [320, 568, { x: 0, y: 0, w: 100, h: 160 }]];

test("two warned flats in one pin: the count is written and the sign stays in the corner, off the words", async () => {
  const { cityMap } = await map();
  const house = [flat("p", "Vorderhaus Ostflügel", null, [392000, 5820000], true), flat("q", "Hinterhaus Westflügel", null, [392000, 5820000], true)];
  const counted = ROOMS.map((size) => pins(cityMap(house, opts(size)))[0]).filter((p) => /\binpin\b/.test(spanOf(p)));
  assert.ok(counted.length, "one of the sizes has no room for the name");
  for (const p of counted) {
    assert.match(p.shown, /2 flats/);
    assert.ok(p.inside.indexOf('class="lbl') < p.inside.indexOf('class="sign"'), "the rule below reaches the sign after the label");
  }
  const corner = ".citymap .pin.scam .lbl.inpin:not(:empty)~.sign";
  assert.match(declared(corner), /right:-2px/);
  assert.match(declared(corner), /top:-2px/);
  assert.ok(ruleAt(corner) > ruleAt(".citymap .pin.scam .sign"), "it wins over the sign in the middle");
});

test("the words inside a selected pin are white on its black, also for rank 1 and a warned house", async () => {
  const sel = ".citymap .pin.sel .lbl.inpin";
  assert.match(declared(sel), /(^|;)color:#fff/);
  for (const other of [".citymap .pin.first .lbl.inpin", ".citymap .pin.scam .lbl.inpin"]) assert.ok(ruleAt(sel) > ruleAt(other), other);
});

test("choosing a flat does not search the arrangement again, and a changed flat is placed anew", async () => {
  const { cityMap, pinLayout } = await map();
  const flats = scattered(5862, 9, 0, 0, 6000), size = SIZES[4]; // nine whose arrangement is searched for long
  const time = (more) => { const from = performance.now(); const html = cityMap(flats, opts(size, more)); return [performance.now() - from, html]; };
  const [first] = time(), [second, chosen] = time({ selected: "m3" });
  assert.ok(second < Math.max(60, first / 4), `first ${Math.round(first)} ms, then ${Math.round(second)} ms`);
  assert.equal(pinOf(chosen, "m3").classes.includes("sel"), true);
  // Every input of the arrangement still counts.
  const at = (list, s = size) => JSON.stringify(pinLayout(list, opts(s)));
  assert.notEqual(at(THREE), at(THREE, SIZES[0]), "another picture");
  assert.notEqual(at(THREE), at([{ ...KREUZBERG, place: [392000, 5825000] }, KARLSHORST, MARZAHN]), "another place");
  assert.match(cityMap([{ ...KREUZBERG, name: "Neukölln" }, KARLSHORST, MARZAHN], opts(size)), /Neukölln/);
  assert.match(cityMap([{ ...KREUZBERG, rank: 7 }, KARLSHORST, MARZAHN], opts(size)), /Kreuzberg, rank 7/);
  assert.match(cityMap([{ ...KREUZBERG, hard: true }, KARLSHORST, MARZAHN], opts(size)), /Warning signs of a scam, Kreuzberg/);
});

test("a point of the ground stands where a flat at the same place stands: north up, east right", async () => {
  const { cityMap, pinLayout } = await map();
  const [e, n] = KREUZBERG.place;
  const ground = { shops: { date: "2026-12-24", shops: [["here", e, n], ["north", e, n + 1500]] }, night: { date: "2026-12-25", bars: [["bar", e + 1500, n]] } };
  for (const size of SIZES) {
    const flats = THREE, o = opts(size, { ground });
    const flatAt = (at) => pinLayout([...THREE, flat("t", "Test", 4, at)], o).find((l) => l.ids.includes("t"));
    const drawn = [.../class="points" d="([^"]*)"/.exec(cityMap(flats, o))[1].matchAll(/M(-?[\d.]+) (-?[\d.]+)h0/g)].map((m) => [Number(m[1]), Number(m[2])]);
    assert.equal(drawn.length, 3, `${size[0]}x${size[1]}`);
    const [here, north, east] = drawn, house = pinLayout(flats, o).find((l) => l.ids.includes("kreuzberg"));
    assert.ok(Math.abs(here[0] - house.x) <= 0.51 && Math.abs(here[1] - house.y) <= 0.51, `${here} is the house at ${house.x} ${house.y}`);
    // The same projection, for a place inside the flats' own span (so it does not change the scale).
    const inner = flatAt([e + 1500, n]);
    assert.ok(Math.abs(east[0] - inner.x) <= 0.51 && Math.abs(east[1] - inner.y) <= 0.51, `east: ${east} and ${inner.x} ${inner.y}`);
    assert.ok(north[1] < here[1] && Math.abs(north[0] - here[0]) <= 1, "north is up");
    assert.ok(east[0] > here[0] && Math.abs(east[1] - here[1]) <= 1, "east is right");
  }
});

const moved = (l) => fromHouse(l) > 22;

test("a pin moved off its house has a lead line to it and a dot on the house", async () => {
  const { cityMap, pinLayout } = await map();
  const street = [1, 2, 3, 4, 5].map((i) => flat(`s${i}`, `Weserstraße ${i}`, i, [393900 + 12 * i, 5817300]));
  const round = (v) => Math.round(v * 10) / 10;
  for (const size of SIZES) {
    const layout = pinLayout(street, opts(size)), html = cityMap(street, opts(size));
    assert.ok(layout.filter(moved).length >= 4, "one house: the pins have to move");
    for (const l of layout.filter(moved)) {
      assert.ok(html.includes(`<path class="lead" d="M${round(l.x)} ${round(l.y)}L${round(l.pin.x + 22)} ${round(l.pin.y + 22)}"/>`), `${l.ids}: its line`);
      assert.ok(html.includes(`<circle class="house" cx="${round(l.x)}" cy="${round(l.y)}" r="3.5"/>`), `${l.ids}: its house`);
    }
  }
});

// BH-022
test("a focused pin shows a ring, and pins and labels stand where their style says", async () => {
  const ring = pieces().filter(([s]) => s.some((x) => x.includes(".pin:focus-visible"))).map(([, body]) => body).join(";");
  assert.match(ring, /(^|;)outline:[1-9]\d*px solid/);
  for (const selector of [".citymap .pin", ".citymap .lbl"]) assert.match(declared(selector), /(^|;)position:absolute/, selector);
});

test("the house dot of a moved pin lies under no other flat's label or pin", async () => {
  const { pinLayout } = await map();
  const street = [1, 2, 3, 4, 5].map((i) => flat(`s${i}`, `Weserstraße ${i}`, i, [393900 + 12 * i, 5817300]));
  const sets = { nine: NINE, checked: CHECKED, street: [...street, flat("m", "Marzahn", 6, MARZAHN.place)] };
  for (const [name, flats] of Object.entries(sets)) for (const size of [...SIZES, [375, 812, { x: 0, y: 0, w: 375, h: 420 }], [1440, 900, { x: 420, y: 0, w: 1020, h: 900 }]]) {
    const layout = pinLayout(flats, opts(size)), where = `${name} at ${size[0]}x${size[1]}`;
    clear(layout, size[2], where);
    for (const one of layout.filter(moved)) for (const two of layout) {
      const dot = { x: one.x - 3.5, y: one.y - 3.5, w: 7, h: 7 };
      if (one === two) continue; // its own pin may reach over it: that is where the flat is
      assert.ok(!covers(dot, two.label), `${where}: the house of ${one.ids} is under the label of ${two.ids}, ${boxes(two)}`);
      assert.ok(!covers(dot, two.pin), `${where}: the house of ${one.ids} is under the pin of ${two.ids}`);
    }
  }
});

/** Whether the straight line between two points runs through the box. */
const crosses = ([x1, y1], [x2, y2], b) => [...Array(201)].some((_, i) => {
  const x = x1 + (x2 - x1) * i / 200, y = y1 + (y2 - y1) * i / 200;
  return x > b.x + 0.5 && x < b.x + b.w - 0.5 && y > b.y + 0.5 && y < b.y + b.h - 0.5;
});

test("where there is room, no lead line runs through another flat's label or pin", async () => {
  const { pinLayout } = await map();
  for (const flats of [NINE, CHECKED]) for (const size of [SIZES[0], SIZES[5], [1440, 900, { x: 420, y: 0, w: 1020, h: 900 }]]) {
    const layout = pinLayout(flats, opts(size));
    for (const one of layout.filter(moved)) for (const two of layout) {
      if (one === two) continue;
      for (const b of [two.pin, two.label]) assert.ok(!crosses([one.x, one.y], [one.pin.x + 22, one.pin.y + 22], b), `${size[0]}x${size[1]}: the line of ${one.ids} runs through ${two.ids}`);
    }
  }
});

test("a name is broken only between words where there is room, so Chrome is told not to hyphenate it", async () => {
  const { cityMap } = await map();
  const names = ["Straße der Pariser Kommune 12", "Charlottenburger Chaussee 118", "Weserstraße 50"];
  for (const name of names) for (const size of [SIZES[0], SIZES[1], SIZES[5], SIZES[6]]) {
    const pin = pins(cityMap([flat("f", name, 1, [392400, 5819500])], opts(size)))[0];
    assert.match(spanOf(pin), /class="lbl whole"/, `${name} at ${size[0]}`);
    // No narrower than the longest word of it needs.
    assert.ok(style(spanOf(pin), "width") >= 12 + 7 * Math.max(...name.split(" ").map((w) => w.length)), name);
  }
  for (const p of pins(cityMap(CHECKED, opts(SIZES[0])))) assert.match(spanOf(p), /\bwhole\b/, p.name);
  assert.match(declared(".citymap .lbl.whole"), /(^|;)hyphens:manual/);
  // A word longer than any label is still hyphenated, not cut.
  const long = pins(cityMap([flat("f", "Donaudampfschifffahrtsgesellschaftsweg 1", 1, [392400, 5819500])], opts(SIZES[0])))[0];
  assert.doesNotMatch(spanOf(long), /\bwhole\b/);
});

test("the strip with the credit has the night colour behind it, so no dot runs through its letters", async () => {
  const night = /(^|;)background:(#[0-9a-f]+)/.exec(declared(".citymap"))[2];
  assert.ok(declared(".citymap .about").split(";").includes(`background:${night}`));
});

test("a rank is as large inside its pin as beside a name, and a count of flats stays small", async () => {
  const { cityMap } = await map();
  const all = [...ROOMS, ...LOW].flatMap((size) => [NINE, CHECKED].flatMap((flats) => pins(cityMap(flats, opts(size)))));
  const inPin = all.filter((p) => /\binpin\b/.test(spanOf(p)));
  assert.ok(inPin.some((p) => /^\d+$/.test(p.shown)), "some size writes a rank in a pin");
  assert.ok(inPin.some((p) => /flats/.test(p.shown)), "and some size a count");
  for (const p of inPin) assert.equal(/\brank\b/.test(spanOf(p)), /^\d+$/.test(p.shown), p.shown);
  assert.match(declared(".citymap .dot"), /font-size:17px/);
  assert.match(declared(".citymap .lbl.inpin.rank"), /font-size:17px/);
});
