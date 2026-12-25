// Who said a figure, where this page works it out itself (the hours of sun, a distance or a count from the city's places,
// the rent in euros from the official table, the night in the room), and which wall the tiles name. js/who_said.js,
// js/ui/views/city.js, scripts/check_night.mjs. The city, the network and the page are stand-ins.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { registerActions } from "../agents/site-actions.js";
import * as berlin from "../js/berlin.js";
import { SOURCES } from "../js/flats.js";
import { sunOf } from "../js/sun.js";
import { noiseFor } from "../js/ui/noise.js";
import { createState, onAll, open } from "../js/ui/store.js";
import { allView } from "../js/ui/views/all.js";
import { cityPanel, cityView } from "../js/ui/views/city.js";
import { rentCard, rentPanel } from "../js/ui/views/rent.js";
import { kindOf, saidLine } from "../js/who_said.js";
import { broken, cardsOf, collect, wrongNames } from "../scripts/check_night.mjs";
import { cityOf, readCase, registerOf } from "../tests/noise_sun.mjs";

const LIMIT = { timeout: 8_000 }, DAY = "2026-12-25";
/** No await waits for ever: 5 s of the real clock. */
const inTime = (promise) => { let timer; return Promise.race([promise, new Promise((_, no) => { timer = setTimeout(() => no(new Error("too late")), 5000); })]).finally(() => clearTimeout(timer)); };
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/\s+/g, " ").trim();
/** Each source line of a piece of the page, as one line of text. */
const linesIn = (html) => [...html.matchAll(/<span class="who" data-who="[^"]*">([^<]*)<\/span>([^<]*)/g)].map(([, who, says]) => words(who + says));
const MORE = JSON.parse(readFileSync(new URL("../tests/fixtures/noise_sun/check_night.json", import.meta.url), "utf8"));
const CASES = [...new Set([...readdirSync(new URL("../tests/fixtures/noise_sun/", import.meta.url)).map((f) => f.replace(".json", "")), ...Object.keys(MORE)])].filter((name) => name !== "check_night");

/** The flat of a recorded case, as the page keeps it. */
async function flatOf(name) {
  const one = MORE[name]?.address ? MORE[name] : { ...readCase(name), ...(MORE[name] && { answers: { ...readCase(name).answers, ...MORE[name].answers } }) };
  const noise = await inTime(noiseFor({ at: one.at, label: one.address }, cityOf(one)));
  return { id: "added-1", name: "Sample 1", facts: {}, open: [], address: { id: "a1", label: one.address, at: one.at }, city: { noise, house: registerOf(one).house, ring: { value: [] } } };
}
/** The network of a case for the whole page: the register, the houses, the points and the roads as recorded, all else empty. */
function networkOf(one) {
  const city = cityOf(one), [, street, number, letter] = /^(.*) (\d+) ?([A-Z]?)$/.exec(one.address);
  const house = { geometry: { type: "Point", coordinates: one.at }, properties: { adressid: "a1", str_name: street, hnr: Number(number), hnr_zusatz: letter, plz: "10243", ort_name: "Mitte", plr_nr: "01100101" } };
  return async (from) => {
    const url = String(from);
    const read = url.endsWith("night.json") ? { date: DAY, bars: [], cobbles: {} } : url.startsWith("file:") ? JSON.parse(readFileSync(new URL(url), "utf8"))
      : url.includes("adressen_berlin") ? { features: [house] } : /gebaeude|stratlaerm/.test(url) ? await city(url) : { features: [], journeys: [] };
    return { ok: true, status: 200, json: async () => read };
  };
}
/** The words of one tile of a flat. */
const tile = (flat, id) => words(new RegExp('<button class="tile[^"]*" data-action="panel" data-id="' + id + '"[^>]*>([\\s\\S]*?)</button>').exec(cityView(flat, null, null, null))[1]);
const sample = (id) => open(createState(), id).flats.find((f) => f.id === id);

const MODEL = "This page: our own calculation from the city of Berlin's building model, ";
const ADDED_SUN = MODEL + "clear sky, 21 March, 21 June and 21 December, ";

// BH-005
test("the sun is this page's own figure, from the city's building model: added address, sample, panel and agents", LIMIT, async () => {
  const flat = await flatOf("karl_marx_allee_90");
  assert.equal(saidLine(sunOf(flat)), ADDED_SUN + flat.city.house.date);
  assert.deepEqual(linesIn(cityPanel(flat, "sun")), [ADDED_SUN + flat.city.house.date]);
  assert.equal(saidLine({ ...SOURCES.sun }), MODEL + "middle floor, clear sky, 21 March, date not known");
  for (const id of ["kreuzberg", "karlshorst", "marzahn"]) assert.deepEqual(linesIn(cityPanel(sample(id), "sun")), [MODEL + "middle floor, clear sky, 21 March, read 2026-12-22"], id);
  // An answer kept from before the words changed is still this page's.
  assert.equal(kindOf({ source: "Our own calculation from the register's outlines and floors, clear sky, 21 March", value: {} }), "page");
  const actions = new Map();
  registerActions({ register: (a) => actions.set(a.name, a) });
  const { connect } = await import("../agents/page_link.js"), gave = [];
  connect({ get: createState, update() {}, figures: (rows) => gave.push(...rows) }); // the figures an answer repeats; "gave" is the rent guard's since the merge
  try {
    const { sources } = await inTime(actions.get("get_comparison").execute({}));
    assert.equal(sources.sun, MODEL + "middle floor, clear sky, 21 March, date not known");
    assert.match(sources.room_estimate, /^This page: computed from Berlin noise map and Locher et al\. 2018, old windows let in more$/);
    assert.ok(gave.filter((one) => one.name === "sun").every((one) => kindOf(one.from) === "page"));
  } finally {
    connect(null);
  }
});

/** The city's and OpenStreetMap's places, as sources with a value: what the page measures and counts from them. */
async function computed() {
  const down = async () => { throw new Error("down"); }, at = [394150, 5819680];
  const figures = await inTime(Promise.all([berlin.kitas(at, down), berlin.primarySchool(at, down), berlin.parks(at, down), berlin.shops(at, down)]));
  return [...figures, SOURCES.kitas_500m, SOURCES.school_m, SOURCES.supermarket_m].map(({ source, date }) => ({ source, date, value: 7 }));
}
/** What the city published itself. */
async function published() {
  const down = async () => { throw new Error("down"); }, at = [394150, 5819680];
  const figures = await inTime(Promise.all([berlin.nightNoise(at, down), berlin.rentArea(at, down), berlin.buildingPassport(at, down).then((p) => p.heat)]));
  return [...figures, SOURCES.night, SOURCES.street_robbery, SOURCES.heat, SOURCES.age, SOURCES.protect, SOURCES.parking, SOURCES.summer];
}

test("a count or a distance this page works out names this page and whose data; what the city published stays the city's", LIMIT, async () => {
  for (const figure of await computed()) assert.match(saidLine(figure), /^This page: computed from .*(?:Berlin|OpenStreetMap)/, figure.source);
  for (const figure of await published()) {
    assert.match(saidLine(figure), /^The city of Berlin: /, figure.source);
    assert.doesNotMatch(saidLine(figure), /our own calculation/, figure.source);
  }
  assert.equal(saidLine({ source: "Berlin school catchment 2026/27", date: "2026/27", value: {} }), "This page: computed from Berlin school catchment 2026/27");
  // Nothing was worked out where there is no figure.
  assert.equal(saidLine({ source: "Berlin Kita register", value: null, reason: "the source could not be read" }), "The city of Berlin: Berlin Kita register, the source could not be read");
});

test("on the samples' panels no line of the city's says our own calculation, and each line of the page's own figures says from whose data", LIMIT, () => {
  const all = [];
  for (const id of ["kreuzberg", "karlshorst", "marzahn"]) for (const panel of ["night", "sun", "work", "food", "kids", "safety", "green", "money"]) all.push(...linesIn(cityPanel(sample(id), panel)));
  for (const line of all) {
    if (line.startsWith("The city of Berlin:")) assert.doesNotMatch(line, /our own calculation/);
    if (/our own calculation|computed from/.test(line)) assert.match(line, /^This page: (?:our own calculation|computed) from .*(?:Berlin|OpenStreetMap|timetable)/);
  }
  const kids = words(cityPanel(sample("marzahn"), "kids"));
  assert.match(kids, /Primary school of this address\. This page: computed from Berlin school catchment 2026\/27 /);
  assert.match(kids, /This page: computed from Berlin Kita register, /);
  assert.match(words(cityPanel(sample("marzahn"), "food")), /This page: computed from OpenStreetMap, /);
  assert.match(words(cityPanel(sample("marzahn"), "work")), /This page: computed from VBB timetable/);
});

test("the rent in euros is this page's calculation from the official table, and the night in the room is too", LIMIT, () => {
  const state = open(createState(), "marzahn"), flat = sample("marzahn");
  for (const html of [rentPanel({ ...state, panel: "rent" }, flat), rentCard(flat)]) assert.match(words(html), /This page: our own calculation from the official table, Berliner Mietspiegel 2026, data of /);
  assert.match(words(cityPanel(flat, "night")), /This page: our own calculation from the city of Berlin's night figure\. An estimate: old windows let in more\./);
});

// BH-005, D-018, D-019
test("every recorded address: tile, panel, map caption and 3D use the same wall names", LIMIT, async () => {
  for (const name of CASES) {
    const flat = await flatOf(name), cards = cardsOf(cityPanel(flat, "night"));
    assert.deepEqual(wrongNames(cards, [["tile", tile(flat, "night")], ["sun tile", tile(flat, "sun")]]), [], name);
  }
});

test("where the street in front is not calculated the night tile names the wall as the panel does", LIMIT, async () => {
  assert.equal(tile(await flatOf("weserstrasse_50"), "night"), "not calculated North-east wall");
  assert.equal(tile(await flatOf("roads_not_read"), "night"), "not checked North wall");
  assert.equal(tile(await flatOf("karl_marx_allee_90"), "night"), "40 or 62 dB at night");
  assert.match(tile(await flatOf("weserstrasse_50"), "sun"), /North-east wall$/);
});

// A wall's compass name is longer than a tile is wide on a phone: its label takes two lines and is never cut.
test("a tile that names a wall by compass lets the name take two lines", LIMIT, async () => {
  const flat = await flatOf("weserstrasse_50"), html = cityView(flat, null, null, null);
  for (const id of ["night", "sun"]) assert.match(html, new RegExp('<button class="tile[^"]* named[^"]*" data-action="panel" data-id="' + id + '"'), id);
  assert.doesNotMatch(cityView(sample("marzahn"), null, null, null), /class="tile[^"]* named/);
  const css = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8");
  assert.match(css, /\.tile\.named\[data-action=panel\] em\{[^}]*white-space:normal/);
});

test("the check of addresses fails a tile that names a wall otherwise, by itself and in its run over an address", LIMIT, async () => {
  const cards = cardsOf(cityPanel(await flatOf("weserstrasse_50"), "night"));
  const wrong = (tiles) => wrongNames(cards, tiles).map(([where]) => where);
  assert.deepEqual(wrong([["tile", "not calculated street side"]]), ["tile", "tile"]);
  assert.deepEqual(wrong([["tile", "not calculated North wall"]]), ["tile", "tile"]);
  assert.deepEqual(wrong([["sun tile", "3 h yard side"]]), ["sun tile"]);
  assert.deepEqual(wrong([["tile", "not calculated North-east wall"], ["sun tile", "3 h South-west wall"]]), []);
  const one = { ...readCase("weserstrasse_50"), ...MORE.weserstrasse_50, answers: { ...readCase("weserstrasse_50").answers, ...MORE.weserstrasse_50?.answers } };
  const seen = await inTime(collect(one.address + ", 10243 Berlin", { fetch: networkOf(one), limit: 4000 }));
  assert.deepEqual(broken(seen), []);
  seen.flat.tile = "not calculated street side";
  assert.deepEqual(broken(seen).map(([where]) => where), ["tile", "tile"]);
});
