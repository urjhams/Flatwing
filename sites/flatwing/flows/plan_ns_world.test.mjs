// Parts N and S of the plan of 2026-12-25 (D-018 to D-021): the noise bars by side, the wall that is shown, the generated
// sound, what agents are told, the question about the night, and the hints from OpenStreetMap. No live service is asked.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { setTimeout as realTimeout } from "node:timers"; // the stage below puts its own clock in place of the global one
import { gzipSync } from "node:zlib";
import { ADDRESS_FACTS } from "../agents/address_facts.js";
import { connect } from "../agents/page_link.js";
import { registerActions } from "../agents/site-actions.js";
import { rank } from "../js/decide.js";
import { write_message } from "../js/message.js";
import { hintsNear, nightHints, streetIn, tramInFront } from "../js/night_hints.js";
import { createState } from "../js/ui/store.js";
import { heardFrom } from "../js/world/camera.js";
import { HOMES, houseFrom, sampleNoise } from "../js/world/houses.js";
import { showOf } from "../js/world/shows.js";
import { sideAt, wallNamed, wallsNamed, windAt } from "../js/world/sides.js";
import { T, createLayers, hex, houseIn, openWorld } from "../js/world/tests/stage.mjs";
import { bake, QUERIES, thin } from "../scripts/bake_night.mjs";
import { cityOf, readCase, registerOf } from "../tests/noise_sun.mjs";

/** No await waits for ever: 5 s of the real clock. */
const inTime = (promise) => { let timer; return Promise.race([promise, new Promise((_, no) => { timer = realTimeout(() => no(new Error("too late")), 5000); })]).finally(() => timer.close()); };
const LIMIT = { timeout: 20_000 };
const noiseOf = (name) => readCase(name).expected.noise;
const groundOf = (name) => registerOf(readCase(name)).house.value.ground;
const houseOf = (name) => houseFrom({ ...groundOf(name), id: name });

/* The bars by side */

const put = (house, noise, options) => { const h = { house, g: new T.Group(), layer: null }, layers = createLayers(options); layers.put(h, { noise }); return { h, layers, layer: h.layer, bars: h.layer.g.children[0] }; };
const colours = ({ bars }, count) => Array.from({ length: count }, (_, i) => { const c = new T.Color(); bars.getColorAt(i, c); return hex(c); });
const high = ({ bars }, i) => bars.instanceMatrix.array[i * 16 + 5], wide = ({ bars }, i) => bars.instanceMatrix.array[i * 16];

// D-019
test("the bars have the colour of their side, not of their loudness: a loud back is no street", () => {
  const { value } = noiseOf("rathenaustrasse_47");
  assert.ok(value.yard.db > value.street.db, "the back is louder here");
  const seen = put(houseOf("rathenaustrasse_47"), [[0, 0, 57, "yard"], [1, 0, 39, "street"], [2, 0, 57, "street"], [3, 0, 39, "yard"], [4, 0, 50, "end"]]), [yard, street, loud, low, end] = colours(seen, 5);
  assert.deepEqual([loud, low], [street, yard]);
  assert.equal(new Set([yard, street, end]).size, 3);
  seen.layer.tick(0, null); seen.layer.tick(9, "yard", false);
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => wide(seen, i) === 1), [true, false, false, true, false], "the bars of the wall that is named");
});

// D-018
test("where the street in front is not calculated its bars are pale, all of one height, and carry no value", () => {
  for (const name of ["weserstrasse_50", "gersdorfstrasse_85", "roads_not_read"]) {
    const { value } = noiseOf(name), rows = [[0, 0, 38, "street"], [2, 0, 61, "street"], [4, 0, 33, "yard"]];
    const { what, marks } = showOf("night", houseOf(name), { noise: rows, walls: value });
    assert.deepEqual(what.noise.map((row) => row[2]), [null, null, null], name);
    assert.deepEqual(marks.map((m) => m.title), ["Street side", "Yard side"], name);
    assert.doesNotMatch(JSON.stringify(marks), /dB|quiet/i, `${name}: nor does the yard, whose figure is only traffic from further away`);
    const seen = put(houseOf(name), what.noise); seen.layer.tick(0, null); seen.layer.tick(9, null);
    assert.equal(high(seen, 0), high(seen, 1)); assert.ok(high(seen, 0) > 1);
    const [pale, , yard] = colours(seen, 3), [street] = colours(put(houseOf(name), [[0, 0, 38, "street"]]), 1);
    assert.ok(pale !== street && pale === yard, name);
  }
  const small = (name) => showOf("night", houseOf(name), { noise: [[0, 0, 38, "street"]], walls: noiseOf(name).value }).marks[0].small;
  assert.deepEqual(["weserstrasse_50", "roads_not_read"].map(small), ["NE, not calculated", "N, not checked"]);
});

// D-018
test("a wall is drawn with its value only when the page says that its street is calculated", () => {
  const house = houseOf("karl_marx_allee_90"), rows = [[0, 9, 62, "street"], [0, -9, 40, "yard"]], { value } = noiseOf("karl_marx_allee_90");
  const known = showOf("night", house, { noise: rows, walls: value });
  assert.deepEqual(known.what.noise, rows);
  assert.deepEqual(known.marks.map((m) => [m.title, m.small]), [["Street side", "N, 62 dB"], ["Yard side", "S, 40 dB"]]);
  assert.ok(known.marks[0].z > (62 - 26) / 2, "above the bars");
  assert.deepEqual(showOf("night", house, { noise: rows }).what.noise.map((row) => row[2]), [null, null], "not told is not known");
});

test("the walls of a sample have their sides too: where a loud wall is, there is the street", () => {
  for (const id of ["kreuzberg", "karlshorst"]) for (const [x, y, db] of sampleNoise(HOMES[id].hm)) assert.equal(sideAt(HOMES[id], [x, y]) === "street", db > 53, `${id} ${x} ${y}`);
  const sides = new Set(sampleNoise("marz").map(([x, y]) => sideAt(HOMES.marzahn, [x, y])));
  assert.ok(sides.has("street") && sides.has("yard"));
});

// D-019
test("a wall is named street, yard or by its compass word, and a word no wall looks to is no wall", () => {
  const house = houseFrom({ id: "h", centre: [0, 0], outline: [[-10, -6], [10, -6], [10, 6], [-10, 6]], floors: 5, street: [0, -1] });
  assert.deepEqual(["street", "yard", "S", "N", "E", "W", "NE", "up", null].map((name) => wallNamed(house, name)), ["street", "yard", "street", "yard", "E", "W", null, null, null]);
  assert.deepEqual(wallsNamed(house, "E").map((w) => w.mid), [[10, 0]]);
  assert.deepEqual(wallsNamed(house, "street").map((w) => [w.mid, w.high]), [[[0, -6], house.top]]);
  assert.equal(windAt(house, [10.5, 1]), "E");
  assert.deepEqual([sideAt(house, [0, -6.5]), sideAt(house, [0, 6.5]), sideAt(house, [10.5, 0])], ["street", "yard", "end"]);
});

const A = houseFrom({ id: "a", centre: [0, 0], outline: [[-10, -6], [10, -6], [10, 6], [-10, 6]], floors: 5, floor: 2, street: [0, -1], around: [{ outline: [[34, -6], [46, -6], [46, 6], [34, 6]], floors: 4 }] });
const NOISE = [[0, -6, 60, "street"], [0, 6, 40, "yard"], [10, 0, 50, "end"], [-10, 0, 50, "end"]], WALLS = { street: { db: 60, calculated: true, faces: "S" }, yard: { db: 40, calculated: false, faces: "N" } };
const openAt = async (more) => {
  const all = await openWorld([{ id: "a", name: "Flat A", house: A, places: { noise: NOISE, walls: WALLS } }], more), landed = all.world.flyTo("a");
  await all.page.play(5400); await landed; return all;
};
const layerIn = (scene) => houseIn(scene).more.find((o) => o.visible && o.children.length)?.children ?? [];

// BH-005, D-019
test("showWall turns the camera to a named wall and lights it, without a beat, until it is told null", LIMIT, async () => {
  const { page, world } = await inTime(openAt()), across = () => { const m = layerIn(page.scene)[0].instanceMatrix.array; return [0, 1, 2, 3].map((i) => Math.round(m[i * 16] * 100) / 100); };
  const yaw = () => { const { x, z } = page.lens.position; return Math.atan2(x - A.at[0], z + A.at[1]); };
  world.showLayer("night"); await page.play(1700); assert.equal(layerIn(page.scene).length, 1);
  assert.equal(world.showWall("E"), true); await page.play(1700);
  assert.deepEqual(across(), [0.55, 0.55, 1, 0.55]);
  const glow = layerIn(page.scene)[1], box = new T.Box3().setFromObject(glow);
  assert.ok(Math.abs(box.min.x - 10) < 0.5 && Math.abs(box.max.x - 10) < 0.5 && box.max.y > 10, "the light lies on the east wall, as high as the house");
  assert.ok(Math.abs(yaw() - Math.PI / 2) < 0.01, `from the east: ${yaw()}`);
  const drawn = page.pictures.length; await page.play(500); assert.equal(page.pictures.length, drawn, "the picture stands still"); assert.equal(world.busy, false);
  assert.equal(world.showWall("yard"), true); await page.play(1700); assert.deepEqual(across(), [0.55, 1, 0.55, 0.55]);
  assert.equal(world.showWall("S"), true); await page.play(1700); assert.deepEqual(across(), [1, 0.55, 0.55, 0.55], "the street side by its compass word");
  assert.equal(world.showWall("NE"), false); await page.play(100); assert.deepEqual(across(), [1, 0.55, 0.55, 0.55], "no such wall: nothing changes");
  assert.equal(world.showWall(null), false); await page.play(1700); assert.deepEqual(across(), [1, 1, 1, 1]); assert.equal(layerIn(page.scene).length, 1);
  world.showWall("yard"); await page.play(1700); world.showLayer(null); world.showLayer("night"); await page.play(1700); assert.deepEqual(across(), [1, 1, 1, 1], "leaving the panel ends it");
  world.dispose();
});

// BH-005
test("with reduced motion the bars stand at once and do not beat", LIMIT, async () => {
  const { page, world } = await inTime(openAt({ calm: true })), up = () => layerIn(page.scene)[0].instanceMatrix.array[5];
  world.showLayer("night"); await page.frame(); const full = up(); assert.equal(full, 17);
  world.showWall("street"); world.hear("street"); await page.play(200); assert.equal(up(), full);
  const drawn = page.pictures.length; await page.play(500); assert.equal(page.pictures.length, drawn);
  world.dispose();
});

test("the camera stands straight in front of a wall that is named by its compass word", () => {
  for (const [name, east, north] of [["E", 1, 0], ["W", -1, 0], ["N", 0, 1], ["SE", Math.SQRT1_2, -Math.SQRT1_2]]) {
    const { yaw } = heardFrom(name, A);
    assert.ok(Math.hypot(Math.sin(yaw) - east, -Math.cos(yaw) - north) < 1e-9, name);
  }
});

// D-021
test("the 3D says how high a house is as the sun does: 3.2 m plus 2.8 m for each floor", () => {
  const readme = readFileSync(new URL("../js/world/README.md", import.meta.url), "utf8");
  assert.doesNotMatch(readme, /times 3 m/);
  assert.match(readme, /3\.2 m plus 2\.8 m for each floor/);
  assert.equal(A.top, 17.2);
  assert.deepEqual(Object.values(HOMES).map((h) => h.top), [21, 20, 66], "the samples keep their drawn roofs");
});

/* The sound */

const RATE = 16_000;
const rms = (list) => Math.sqrt(list.reduce((sum, v) => sum + v * v, 0) / list.length);
/** How loud each second is. */
const seconds = (data) => Array.from({ length: Math.floor(data.length / RATE) }, (_, i) => rms(data.subarray(i * RATE, (i + 1) * RATE)));
function seeded(t) { let s = 1; t.mock.method(Math, "random", () => { s = (s * 16807) % 2147483647; return s / 2147483647; }); }
const sound = (tag) => inTime(import(`../js/ui/sound.js?${tag}`));

// N5
test("the yard has no passing cars: a low steady rumble, on average as loud as the street at the same figure", async (t) => {
  seeded(t);
  const { waveOf } = await sound("wave"), yard = waveOf("yard", RATE), street = waveOf("street", RATE), spread = (list) => Math.max(...list) / Math.min(...list);
  assert.ok(spread(seconds(yard)) < 1.6, `yard ${spread(seconds(yard))}`);
  assert.ok(spread(seconds(street)) > 2.5, `street ${spread(seconds(street))}`);
  assert.ok(Math.abs(20 * Math.log10(rms(yard) / rms(street))) < 1.5, "so that the difference in loudness is only the city's");
  const largest = yard.reduce((most, v, i) => (i ? Math.max(most, Math.abs(v - yard[i - 1])) : 0), 0);
  assert.ok(Math.abs(yard[0] - yard.at(-1)) <= largest, "no gap where it begins again");
});

/** A browser that plays: levels() are the levels above 0 that are set now. */
function audio(t) {
  const played = [], node = (more = {}) => ({ connect: (next) => next, start() {}, ...more });
  class AudioContext {
    sampleRate = 100; currentTime = 0; destination = {};
    createBuffer(_, length) { const data = [new Float32Array(length), new Float32Array(length)]; return { getChannelData: (i) => data[i] }; }
    createBufferSource() { return node(); }
    createBiquadFilter() { return node({ frequency: {} }); }
    createGain() { const one = { level: 0 }; played.push(one); return node({ gain: { value: 0, setTargetAtTime: (level) => { one.level = level; } } }); }
    resume() {}
  }
  const before = Object.getOwnPropertyDescriptor(globalThis, "AudioContext");
  Object.defineProperty(globalThis, "AudioContext", { value: AudioContext, configurable: true, writable: true });
  t.after(() => (before ? Object.defineProperty(globalThis, "AudioContext", before) : delete globalThis.AudioContext));
  return { levels: () => played.map((one) => one.level).filter((level) => level > 0) };
}
const KNOWN = { street: { db: 62, calculated: true }, yard: { db: 40, calculated: false } };

// N3, D-020
test("closed is quieter than tilted, and tilted than outside, by the published steps", async (t) => {
  const heard = audio(t), { hearWall, stopSound, WINDOW_CHOICES } = await sound("steps");
  assert.deepEqual(WINDOW_CHOICES.map(([id]) => id), ["outside", "tilted", "closed"]);
  for (const side of ["street", "yard"]) {
    const [outside, tilted, closed] = WINDOW_CHOICES.map(([id]) => { assert.deepEqual(hearWall(side, KNOWN, id), { ok: true }); const now = heard.levels(); assert.equal(now.length, 1, "one wall at a time"); return 20 * Math.log10(now[0]); });
    assert.deepEqual([outside - tilted, outside - closed].map((d) => Math.round(d * 1000) / 1000), [16, 28], side);
  }
  stopSound(); assert.deepEqual(heard.levels(), []);
});

// D-018
test("a street that is not calculated has no sound, and the refusal says why", async (t) => {
  const heard = audio(t), { hearWall } = await sound("refuse");
  hearWall("yard", KNOWN);
  assert.deepEqual(hearWall("street", noiseOf("weserstrasse_50").value), { ok: false, reason: "The city did not calculate the street in front of this house, so there is no sound for this side." });
  assert.deepEqual(heard.levels(), [], "and what was heard before ends");
  assert.match(hearWall("street", noiseOf("roads_not_read").value).reason, /could not be checked/);
  assert.equal(hearWall("street", { quiet: 40, loud: 60 }).ok, false, "not told is not known");
  assert.match(hearWall("yard", { street: KNOWN.street, yard: null }).reason, /no figure/);
  assert.match(hearWall("yard", KNOWN, "ajar").reason, /outside, tilted, closed/);
  assert.equal(hearWall("yard", noiseOf("weserstrasse_50").value).ok, true, "the yard keeps its rumble");
  globalThis.AudioContext = undefined;
  assert.match((await sound("silent")).hearWall("yard", KNOWN).reason, /browser/);
});

/* What agents are told */

async function act(name, args, state) {
  const actions = new Map();
  registerActions({ register: (a) => actions.set(a.name, a) });
  connect({ get: () => state, update: () => {} });
  try { return await inTime(actions.get(name).execute(args)); } finally { connect(null); }
}
const NEXT = "ask the owner about the bedroom side and the night noise, or visit on a Friday after 22:00";
const added = (name, facts = {}) => ({ id: "added-1", name: "Sample 1", city: { noise: noiseOf(name) }, facts, open: [] });
const rowOf = async (flat) => { const s = createState(), out = await act("get_comparison", {}, { ...s, flats: [...s.flats, flat] }); return { out, row: out.ranking.find((r) => r.id === "added-1") }; };

// BH-020, D-018
test("get_comparison: a street that is not calculated is said in plain words, meets no quiet nights and has a next step", LIMIT, async () => {
  for (const name of ["weserstrasse_50", "gersdorfstrasse_85"]) {
    const { row } = await rowOf(added(name, { night_db: { value: 33 } })); // also when the page still holds a figure
    assert.match(row.figures.night_noise, /^street side not calculated by the city: the figure is only traffic from further away/, name);
    assert.equal(row.next_step, NEXT);
    assert.equal(row.figures.room_estimate, undefined);
    assert.doesNotMatch(JSON.stringify(row), /quiet|bedroom 33/i, "neither met nor failed");
  }
  const { row } = await rowOf(added("roads_not_read"));
  assert.match(row.figures.night_noise, /^it could not be checked whether the city calculated the street side: /);
  assert.equal(row.next_step, NEXT);
});

// BH-020, D-020
test("get_comparison: a calculated figure is outside the wall, by side, and the room is an estimate", LIMIT, async () => {
  const { out, row } = await rowOf(added("karl_marx_allee_90"));
  assert.equal(out.night_noise, "outside the wall, traffic only, the average from 22:00 to 6:00");
  assert.match(row.figures.night_noise, /^62 dB street side \(N\), 40 dB yard side \(S\)/);
  assert.match(row.figures.room_estimate, /^street side 34 dB window closed, 46 dB tilted, 52 dB open; yard side under 25 dB window closed, under 25 dB tilted, 30 dB open$/);
  assert.match(out.sources.room_estimate, /^This page: computed from Berlin noise map and Locher et al\. 2018, old windows let in more$/);
  assert.equal(row.next_step, undefined);
  const known = (await rowOf(added("karl_marx_allee_90", { night_db: { value: 40 } }))).row;
  assert.match(known.figures.room_estimate, /^bedroom under 25 dB window closed/);
  assert.ok(known.meets.includes("Quiet nights"));
});

// BH-020, D-018, D-020
test("address_facts names the figure as outside the wall, and an unknown street with its next step", LIMIT, async (t) => {
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });
  const ask = async (name) => {
    const one = readCase(name), house = { properties: { adressid: "a", str_name: "Sample", hnr: 1, plz: "10115", ort_name: "Mitte", plr_nr: "01100101" }, geometry: { type: "Point", coordinates: one.at } };
    globalThis.fetch = async (url) => ({ ok: true, json: async () => (String(url).includes("adressen_berlin") ? { features: [house] } : String(url).includes("gdi.berlin.de") ? cityOf(one)(String(url)) : {}) });
    return (await inTime(ADDRESS_FACTS.execute({ address: "Sample 1, 10115" }))).noise;
  };
  const known = await ask("karl_marx_allee_90"), unknown = await ask("weserstrasse_50"), none = await ask("no_points");
  assert.deepEqual([known.means, known.next_step], ["outside the wall, traffic only, the average from 22:00 to 6:00", undefined]);
  assert.match(unknown.means, /^street side not calculated by the city: the figure is only traffic from further away/);
  assert.equal(unknown.next_step, NEXT);
  assert.deepEqual([none.means, none.next_step], [undefined, undefined], "no figure, nothing to explain");
});

// D-018
test("the guide has one short sentence about a street that is not calculated", () => {
  const said = "If a street is not calculated, say so and offer the next step; never call it quiet.";
  for (const file of ["flatwing.hocon", "flatwing.network.json"]) assert.ok(readFileSync(new URL(`../${file}`, import.meta.url), "utf8").includes(said), file);
});

// BH-010, D-020
test("the message can ask about the night noise and the bedroom side, in German with its meaning, without a figure", async () => {
  const { german, meaning } = write_message({ ref: "WS-103" }, "night");
  assert.match(german, /nachts/); assert.match(german, /Schlafzimmer zum Hof oder zur Straße/); assert.match(german, /WS-103/);
  assert.match(meaning, /at night/); assert.match(meaning, /bedroom/);
  assert.doesNotMatch(`${german} ${meaning}`.replaceAll("WS-103", ""), /dB|Dezibel|decibel|\d\d/);
  const wrote = [], actions = new Map(), state = createState();
  registerActions({ register: (a) => actions.set(a.name, a) });
  connect({ get: () => state, update: () => {}, wrote: (list) => wrote.push(...list) });
  try { assert.match((await inTime(actions.get("write_message").execute({ flat: "marzahn", question: "night" }))).german, /nachts/); } finally { connect(null); }
  assert.equal(wrote[0].written, false, "one of the fixed questions, not the assistant's own words");
  assert.match(JSON.stringify(actions.get("write_message").inputSchema), /night/);
});

/* Hints from OpenStreetMap */

const BAKED = { date: "2026-12-25", bars: [["bar", 10, 0], ["pub", 0, 90], ["pub", 0, -99], ["nightclub", 50, 50], ["bar", 101, 0]], cobbles: { "Weserstraße": [[-50, 20, 100, 0]], "Fuldastraße": [[0, 5, 0, 9]], "Sonnenallee": [[0, 70, 90, 0]] } };
const texts = (place, baked = BAKED) => hintsNear({ at: [0, 0], ...place }, baked).map((h) => h.text);

// N4
test("the hints count bars, pubs and clubs within 100 m, and know the house's own street", () => {
  assert.deepEqual(texts({ street: "Weserstraße", tram: true }), ["3 bars or pubs within 100 m", "1 club within 100 m", "cobblestones on this street", "tram tracks in front"]);
  assert.deepEqual(texts({ street: "Weserstr." }, { ...BAKED, bars: [["pub", 5, 5]] }), ["1 bar or pub within 100 m", "cobblestones on this street"]);
  assert.deepEqual(texts({ street: "Sonnenallee", tram: null }, { ...BAKED, bars: [] }), [], "70 m away is not at the house");
  assert.deepEqual(texts({}, { ...BAKED, bars: [] }), [], "without a street name nothing is said about cobblestones");
  for (const hint of hintsNear({ at: [0, 0], street: "Weserstraße", tram: true }, BAKED)) {
    assert.equal(hint.why, "a reason to ask or to visit at night");
    assert.doesNotMatch(`${hint.text} ${hint.why}`, /dB|quiet|loud/i);
  }
});

test("the street of an address is what stands before its house number", () => {
  assert.deepEqual(["Karl-Marx-Allee 90, 10243 Friedrichshain", "Straße des 17. Juni 135, 10623", "Leipziger Straße 47", "Rathausstraße 30 A, 10178 Mitte", "Straße 52 7, 13125", "Alexanderplatz"].map(streetIn),
    ["Karl-Marx-Allee", "Straße des 17. Juni", "Leipziger Straße", "Rathausstraße", "Straße 52", "Alexanderplatz"]);
});

/** Tracks this many metres before the street wall's address point (behind it, when less than 0), along the street. */
function along(name, metres, gruppe_txt = "Tram") {
  const { centre: [x, y], street: [e, n] } = groundOf(name), at = [x + e * metres, y + n * metres];
  return { properties: { name: "M10", gruppe_txt }, geometry: { type: "MultiLineString", coordinates: [[[at[0] - n * 80, at[1] + e * 80], [at[0] + n * 80, at[1] - e * 80]]] } };
}
// N4
test("tram tracks count only in front of the street side, and nobody knows when they cannot be read", async () => {
  const ground = groundOf("karl_marx_allee_90"), asked = [], ask = (...features) => inTime(tramInFront(ground, async (url) => { asked.push(decodeURIComponent(url)); return { features }; }));
  assert.equal(await ask(along("karl_marx_allee_90", 30)), true);
  assert.equal(await ask(along("karl_marx_allee_90", -40)), false, "behind the house");
  assert.equal(await ask(along("karl_marx_allee_90", 30, "U-Bahn")), false, "an elevated train is no tram");
  assert.equal(await ask(), false);
  assert.match(asked[0], /^https:\/\/gdi\.berlin\.de\/.*de_strassen_oberirdischeubahn2022/);
  assert.equal(await inTime(tramInFront(ground, async () => { throw new Error("down"); })), null);
  assert.equal(await inTime(tramInFront(null, async () => ({ features: [] }))), null);
});

// N4, BH-004
test("a missing file leaves the tram, a missing tram leaves the file, and nothing is thrown", async () => {
  const ground = groundOf("karl_marx_allee_90"), place = { at: ground.centre, label: "Karl-Marx-Allee 90, 10243 Friedrichshain", ground };
  const baked = { date: "2026-12-25", bars: [["bar", ...ground.centre]], cobbles: {} }, down = async () => { throw new Error("down"); }, tram = async () => ({ features: [along("karl_marx_allee_90", 30)] });
  const all = await inTime(nightHints(place, { load: async () => baked, get: tram }));
  assert.deepEqual(all.hints.map((h) => h.text), ["1 bar or pub within 100 m", "tram tracks in front"]);
  assert.match(all.hints[0].source, /OpenStreetMap contributors/); assert.equal(all.hints[0].date, "2026-12-25");
  assert.match(all.hints[1].source, /City of Berlin/); assert.equal(all.hints[1].date, "2022");
  assert.equal(all.reason, undefined);
  const noFile = await inTime(nightHints(place, { load: down, get: tram }));
  assert.deepEqual([noFile.hints.map((h) => h.text), noFile.reason], [["tram tracks in front"], "The list of bars and cobblestones could not be read."]);
  const nothing = await inTime(nightHints(place, { load: async () => ({}), get: down }));
  assert.deepEqual([nothing.hints, nothing.reason], [[], "The list of bars and cobblestones could not be read. The tram tracks could not be read."]);
});

// N4
test("the file is read once, only when the hints are asked for, and again after it failed", async () => {
  const asked = [], place = { at: [0, 0], label: "Weserstraße 50" }; let up = false;
  const get = async (url) => { asked.push(String(url)); if (!up) throw new Error("down"); return BAKED; };
  assert.equal((await inTime(nightHints(place, { get }))).hints.length, 0);
  up = true;
  for (const _ of [1, 2]) assert.equal((await inTime(nightHints(place, { get }))).hints.length, 3);
  assert.equal(asked.length, 2); assert.match(asked[0], /\/data\/baked\/night\.json$/);
});

// N4
test("no hint changes the ranking", () => {
  const one = (id, value) => ({ id, facts: { night_db: { value } }, open: [] }), hints = hintsNear({ at: [0, 0], street: "Weserstraße", tram: true }, BAKED);
  assert.equal(hints.length, 4);
  const order = (more) => rank([{ ...one("a", 40), ...more }, one("b", 55)], { quiet: 1 }).map((r) => [r.id, r.mid ?? r.score]);
  assert.deepEqual(order({ hints, city: { hints } }), order({}));
});

// N4
test("the bake asks at most three queries, one after the other, and keeps only kinds, places and street names", async () => {
  assert.ok(QUERIES.length <= 3);
  const asked = [], waited = [];
  const answers = [
    { elements: [{ type: "node", lat: 52.52, lon: 13.4, tags: { amenity: "pub", name: "Secret" } }, { type: "way", center: { lat: 52.5, lon: 13.4 }, tags: { amenity: "nightclub" } }, { type: "way", tags: { amenity: "bar" } }] },
    { elements: [{ type: "way", tags: { name: "Weserstraße", surface: "sett" }, geometry: [{ lat: 52.5, lon: 13.4 }, { lat: 52.5, lon: 13.401 }, { lat: 52.5, lon: 13.402 }] }, { type: "way", tags: { surface: "sett" }, geometry: [{ lat: 52.5, lon: 13.4 }, { lat: 52.5, lon: 13.5 }] }] },
  ];
  const out = await inTime(bake(async (url, options) => { asked.push([url, options]); return { ok: true, json: async () => answers[asked.length - 1] }; }, "2026-12-25", async (ms) => waited.push(ms)));
  assert.equal(asked.length, 2); assert.equal(waited.length, 1); assert.ok(waited[0] >= 10_000);
  for (const [url, { headers }] of asked) { assert.equal(url, "https://overpass-api.de/api/interpreter"); assert.doesNotMatch(headers["User-Agent"], /flatwing/i); }
  assert.deepEqual(out.bars.map(([kind]) => kind).sort(), ["nightclub", "pub"]);
  assert.deepEqual(Object.keys(out.cobbles), ["Weserstraße"]);
  assert.equal(out.cobbles["Weserstraße"][0].length, 4, "a straight line needs its two ends");
  assert.match(out.credit, /OpenStreetMap contributors/); assert.match(out.licence, /ODbL/); assert.equal(out.date, "2026-12-25");
  assert.doesNotMatch(JSON.stringify(out), /Secret/);
  await assert.rejects(inTime(bake(async () => ({ ok: false, status: 429 }), "2026-12-25", async () => {})), /429/);
});

test("a line keeps its bends and loses the points between", () => {
  assert.deepEqual(thin([[0, 0], [10, 0.5], [20, 0], [20, 30]]), [[0, 0], [20, 0], [20, 30]]);
  assert.deepEqual(thin([[0, 0], [5, 5]]), [[0, 0], [5, 5]]);
});

// N4
test("the baked file has its date and licence, is small, and is read by the hints", () => {
  const url = new URL("../data/baked/night.json", import.meta.url);
  assert.ok(existsSync(url));
  const baked = JSON.parse(readFileSync(url, "utf8"));
  assert.match(baked.date, /^20\d\d-\d\d-\d\d$/); assert.match(baked.credit, /OpenStreetMap contributors/); assert.match(baked.licence, /ODbL/);
  assert.ok(gzipSync(readFileSync(url)).length < 250_000);
  assert.ok(baked.bars.length > 500 && Object.keys(baked.cobbles).length > 500);
  const [kind, east, north] = baked.bars[0];
  assert.ok(hintsNear({ at: [east, north] }, baked).some((h) => (kind === "nightclub" ? /club/ : /bars? or pub/).test(h.text)));
  assert.match(readFileSync(new URL("../data/baked/README.md", import.meta.url), "utf8"), /night\.json[^]*bake_night\.mjs/);
});
