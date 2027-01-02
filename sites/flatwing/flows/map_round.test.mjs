// The round after the builder tried a real address on his phone: the stops and lines near the house, Alexanderplatz is
// the city centre, and every listed shop, Kita and stop can be found on the map by its number.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { commute, nearbyUrl, parks, primarySchool, shops, stopsAround, stopsNear, toMetres } from "../js/berlin.js";
import { PLACES } from "../js/ui/sample_places.js";
import { addText, createState, open, openPanel } from "../js/ui/store.js";
import { cityPanel, tileWords } from "../js/ui/views/city.js";
import { day } from "../js/ui/views/html.js";
import { createBridge } from "../js/ui/world_bridge.js";
import { eyeOf, screenOf, shot } from "../js/world/camera.js";
import { HOMES } from "../js/world/houses.js";
import { showOf } from "../js/world/shows.js";
import { bake, toLonLat } from "../scripts/bake_stops.mjs";
import { SAMPLE_STOPS } from "../data/baked/sample_stops.js";
import { connect, page } from "../agents/page_link.js";
import { registerActions } from "../agents/site-actions.js";

/** Fails instead of waiting for ever. */
const inTime = (promise) => {
  let timer;
  return Promise.race([promise, new Promise((_, no) => (timer = setTimeout(() => no(new Error("still waiting after 3 s")), 3000)))]).finally(() => clearTimeout(timer));
};
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#(\d+);/g, (_, code) => String.fromCharCode(code)).replace(/\s+/g, " ").trim();

// ---- the service's answer, made by hand in the shape of a real one ----
const HOME = [13.4497, 52.5165], AT = toMetres(HOME[1], HOME[0]);
const lineOf = (name, product, id = `de-vbb-${name}`) => ({ type: "line", id, name, product });
const stopAt = (name, metres, ...lines) => ({ type: "stop", name, location: { latitude: HOME[1] + metres / 111_270, longitude: HOME[0] }, lines, distance: 1 });
const ANSWER = [
  stopAt("Sixth (Berlin)", 590, lineOf("240", "bus")),
  stopAt("Too far (Berlin)", 640, lineOf("240", "bus")),
  stopAt("S+U First Bhf (Berlin)", 100, lineOf("RE1", "regional"), lineOf("N5", "bus"), lineOf("122", "bus"), lineOf("M10", "tram"), lineOf("U8", "subway"), lineOf("S41", "suburban"), lineOf("U8", "bus", "de-vbb-u8-bus-u8-ev1"), lineOf("X33", "bus")),
  stopAt("Only a stand-in (Berlin)", 50, lineOf("21", "bus", "de-vbb-tram-21-bus-21-ev1")),
  stopAt("Third (Berlin) [Side street]", 300, lineOf("21", "tram")),
  stopAt("Second (Berlin)", 200, lineOf("M10", "tram")),
  stopAt("Fifth (Bln)", 500, lineOf("N40", "bus")),
  stopAt("Fourth (Berlin)", 400, lineOf("347", "bus")),
];

// BH-005
test("the stops near an address: at most five within 600 m, nearest first, each with the lines that stop there", async () => {
  const asked = [];
  const figure = await inTime(stopsNear(HOME, async (url) => (asked.push(new URL(url)), ANSWER)));
  assert.equal(asked.length, 1);
  assert.equal(asked[0].origin + asked[0].pathname, "https://v6.bvg.transport.rest/locations/nearby");
  const { latitude, longitude, distance, linesOfStops, poi } = Object.fromEntries(asked[0].searchParams);
  assert.deepEqual([latitude, longitude, distance, linesOfStops, poi], ["52.5165", "13.4497", "600", "true", "false"]);
  assert.deepEqual(figure.value.map((s) => [s.name, s.metres]), [["First", 100], ["Second", 200], ["Third, Side street", 300], ["Fourth", 400], ["Fifth", 500]]);
  // S-Bahn, U-Bahn, tram, bus, the others. A bus that stands in for the U8 is no line of its own.
  assert.deepEqual(figure.value[0].lines.map(([name]) => name), ["S41", "U8", "M10", "122", "N5", "X33", "RE1"]);
  assert.match(figure.source, /VBB timetable.*v6\.bvg\.transport\.rest/);
  assert.match(figure.date, /^\d{4}-\d\d-\d\d$/);
  assert.deepEqual(figure.places.map(([name, east, north]) => [name, Math.round(Math.hypot(east, north))]), figure.value.map((s) => [s.name, s.metres]), "the map has the same places at the same distance");
});

// BH-003
test("without an answer, or without a stop, the reason is said and no stop is made up", async () => {
  for (const [answer, reason] of [[() => { throw new Error("down"); }, /could not be read/], [() => ({ features: [] }), /could not be read/], [() => [], /no stop within 600 m/]]) {
    const figure = await inTime(stopsNear(HOME, async () => answer()));
    assert.equal(figure.value, null);
    assert.match(figure.reason, reason);
    assert.equal(figure.places, undefined);
  }
});

test("the question for the stops names the place and the distance", () => {
  const url = new URL(nearbyUrl([13.4, 52.5], 700));
  assert.deepEqual(["latitude", "longitude", "distance"].map((k) => url.searchParams.get(k)), ["52.5", "13.4", "700"]);
  assert.deepEqual(stopsAround([{ name: "No place", lines: [lineOf("1", "tram")] }], AT), []);
});

// ---- the panels ----
/** The panel of an added address with these figures. */
function panelOf(name, city, more = {}) {
  const state = open(addText(createState(), "Karl-Marx-Allee 90"), "added-1");
  return cityPanel({ ...state.flats.find((f) => f.id === "added-1"), address: "Karl-Marx-Allee 90", looking: false, asking: false, city, ...more }, name);
}
const sample = (id) => createState().flats.find((f) => f.id === id);
const figure = (value, places) => ({ value, source: "Sample timetable", date: "2026-12-25", ...(places && { places }) });
const STOPS = figure([{ name: "Near <one>", metres: 90, lines: [["U5", "subway"], ["M10", "tram"]] }, { name: "Next", metres: 200, lines: [["347", "bus"]] }], [["Near <one>", 90, 0], ["Next", 0, 200]]);
const TRIP = { ...figure({ minutes: 12, lines: ["U5"] }), places: { stops: STOPS, legs: [["U5", "#123456", [["Start", 4, 300, 0], ["Alexanderplatz", 12, -900, 700]]]] } };
const badges = (html) => [...html.matchAll(/class="ln" style="background:(#\w+)">([^<]+)</g)].map((m) => [m[2], m[1]]);

// BH-005
test("under the trip the panel lists the stops with number, distance, lines, source and date", () => {
  const html = panelOf("work", { commute: TRIP });
  const [trip, list] = html.split("<h4>Stops nearby</h4>");
  assert.match(words(trip), /Home U5 Alexanderplatz city centre 12 min/);
  assert.equal(words(`<b${list}`).replace(/^.*?(?=1 Near)/, ""), "1 Near <one> U5 M10 90 m 2 Next 347 200 m In a straight line. A demo: Sample timetable, 25 Dec 2026");
  assert.deepEqual(badges(list).map(([name]) => name), ["U5", "M10", "347"]);
  assert.equal(badges(list)[0][1], "#123456", "a line of the trip has one colour in the panel");
  assert.equal(badges(trip)[0][1], "#123456");
  assert.equal(new Set(badges(list).map(([, colour]) => colour)).size, 3, "each kind of line has its own colour");
});

test("the stops stand also without a trip, and while they are looked up the panel says so", () => {
  assert.match(words(panelOf("work", { commute: { value: null, source: "Timetable", reason: "the source could not be read", places: { stops: STOPS } } })), /No figure: the source could not be read.*Stops nearby 1 Near/);
  assert.match(words(panelOf("work", {}, { asking: true })), /Asking the VBB timetable, a public source, for the way to Alexanderplatz$/);
  const { stops, ...places } = TRIP.places;
  assert.match(words(panelOf("work", { commute: { ...TRIP, places } })), /12 min.*Stops nearby The stops near the house could not be read\./);
  const none = { value: null, source: "Timetable", reason: "no stop within 600 m in the timetable" };
  assert.match(words(panelOf("work", { commute: { ...TRIP, places: { ...places, stops: none } } })), /Stops nearby No figure: no stop within 600 m in the timetable\. A public source: Timetable/);
});

// BH-005
test("each sample lists its baked stops, and the map has the same ones", () => {
  assert.match(SAMPLE_STOPS.date, /^\d{4}-\d\d-\d\d$/);
  for (const id of Object.keys(HOMES)) {
    const { value, places } = SAMPLE_STOPS.stops[id], text = words(cityPanel(sample(id), "work"));
    assert.ok(value.length > 0 && value.length <= 5, id);
    value.forEach((s, i) => assert.ok(text.includes(`${i + 1} ${s.name} ${s.lines.map(([l]) => l).join(" ")} ${s.metres} m`), `${id}: ${s.name} in ${text}`));
    assert.ok(text.replaceAll(" ,", ",").includes(`${SAMPLE_STOPS.source.replace(/ read through [^\s,]+/, "")}, ${day(SAMPLE_STOPS.date)}`), "source and date");
    assert.deepEqual(places.map(([name, x, y]) => [name, Math.round(Math.hypot(x, y))]), value.map((s) => [s.name, s.metres]), id);
  }
});

test("the bake asks once for each sample and measures from the stop where its trip begins", async () => {
  const asked = [];
  const out = await inTime(bake(async (url, { headers }) => {
    asked.push(headers["User-Agent"]);
    const id = Object.keys(HOMES)[asked.length - 1], [name, , east, north] = PLACES[id].trip.legs[0][2][0];
    const [longitude, latitude] = toLonLat([HOMES[id].km[0] * 1000 + 6 + east, HOMES[id].km[1] * 1000 - 4 + north]); // the house is a few metres off
    return { ok: true, json: async () => [{ name: `S+U ${name} (Berlin)`, location: { latitude, longitude }, lines: [lineOf("U1", "subway")] }] };
  }, "2026-12-25"));
  assert.equal(asked.length, 3);
  assert.ok(asked.every((agent) => /^flatwing-bake/.test(agent) && !agent.includes("@")));
  assert.equal(out.date, "2026-12-25");
  for (const id of Object.keys(HOMES)) {
    const [name, , east, north] = PLACES[id].trip.legs[0][2][0];
    assert.deepEqual(out.stops[id].places, [[name, east, north]]);
  }
  await assert.rejects(inTime(bake(async () => ({ ok: false, status: 503 }), "2026-12-25")), /503/);
  await assert.rejects(inTime(bake(async () => ({ ok: true, json: async () => [] }), "2026-12-25")), /not among the stops/);
});

test("longitude and latitude are found back from the city's metres", () => {
  const [lon, lat] = toLonLat(AT);
  assert.ok(Math.abs(lon - HOME[0]) < 1e-7 && Math.abs(lat - HOME[1]) < 1e-7, `${lon} ${lat}`);
});

// ---- Alexanderplatz is the city centre ----
test("the panel, the end of the trip and the agents' comparison say that Alexanderplatz is the city centre", async () => {
  const state = openPanel(open(createState(), "kreuzberg"), "work");
  const html = cityPanel(state.flats.find((f) => f.id === "kreuzberg"), "work");
  assert.match(html, /<header>.*<b>To Alexanderplatz, the city centre<\/b>.*<\/header>/);
  assert.match(html, /<b>Alexanderplatz<\/b><small>city centre<\/small>13 min/);
  assert.equal(words(html).match(/city centre/g).length, 2, "the title and the end of the trip");
  const actions = {}, before = page;
  registerActions({ register: (action) => (actions[action.name] = action) });
  connect({ get: () => state });
  try {
    assert.match(JSON.stringify(await inTime(actions.get_comparison.execute({}))), /"commute":"13 min to Alexanderplatz, the city centre"/);
  } finally {
    connect(before);
  }
});

// ---- one distance, and a number at every pin ----
// BH-005
test("the list and the map say the same metres, also where rounding the two on their own would differ", async () => {
  // The address does not lie on a whole metre. Each of these is a place where the two used to be one apart.
  const at = [389000.37, 5820000.21], rows = [];
  for (let east = 389080; east < 389480; east++) rows.push([`Shop ${east}`, "supermarket", east, 5820093]);
  for (let i = 0; i < rows.length; i += 4) {
    const found = await inTime(shops(at, async () => ({ date: "2026-12-24", shops: rows.slice(i, i + 4) })));
    const { marks } = showOf("food", { at: [0, 0], top: 20 }, { shops: found.places });
    assert.deepEqual(marks.map((m) => [m.title, m.small]), found.value.map((s) => [s.name, `${s.metres} m`]));
  }
});

test("the park and the school have one distance too", async () => {
  const at = [389000.37, 5820000.21], point = (x) => [x, 5820093];
  for (let x = 389080; x < 389200; x++) {
    const box = [[x, 5820093], [x + 100, 5820093], [x + 100, 5820200], [x, 5820200], [x, 5820093]];
    const park = await inTime(parks(at, async () => ({ features: [{ properties: { namenr: "Park", katasterfl: 9000 }, geometry: { type: "Polygon", coordinates: [box] } }] })));
    assert.equal(showOf("green", { at: [0, 0] }, { parks: park.places }).marks[0].small, `${park.value[0].metres} m`);
    const school = await inTime(primarySchool(at, async (url) => ({ features: [url.includes("schulen_esb") ? { properties: { esb: "0201" } } : { properties: { schulname: "School" }, geometry: { type: "Point", coordinates: point(x) } }] })));
    assert.equal(showOf("kids", { at: [0, 0] }, { school: school.places }).marks[0].small, `your school, ${school.value.metres} m`);
  }
});

const HOUSE = { at: [0, 0], top: 20 };
const numbersOf = (what) => what.pins.filter((p) => p[5]).sort((a, b) => a[5] - b[5]);
/** The rows of a panel as [number, name]. */
const listed = (html) => [...html.matchAll(/<div><i class="no"[^>]*>(\d)<\/i><span>([^<]*)</g)].map((m) => [Number(m[1]), words(m[2])]);

// BH-005
test("each pin carries the number of its row, for the shops, the Kitas with the school, and the stops", () => {
  for (const id of Object.keys(HOMES)) {
    const places = { ...PLACES[id], stops: SAMPLE_STOPS.stops[id].places, numbered: true };
    const all = { food: places.shops, kids: [places.school, ...places.kitas], work: places.stops };
    for (const [name, list] of Object.entries(all)) {
      const rows = listed(cityPanel(sample(id), name)), pins = numbersOf(showOf(name, HOMES[id], places).what);
      assert.ok(rows.length > 1, `${id} ${name}`);
      assert.deepEqual(pins.map((p) => [p[5], list.find(([, x, y]) => x === p[0] && y === p[1])?.[0]]), rows, `${id} ${name}`);
    }
  }
});

test("where the panel has no numbered rows the pins have no number", () => {
  assert.equal(numbersOf(showOf("kids", HOUSE, { school: ["School", 100, 0], numbered: true }).what).length, 0);
  assert.equal(numbersOf(showOf("kids", HOUSE, { kitas: [["Kita", 100, 0, 30]], numbered: true }).what).length, 1);
  assert.equal(numbersOf(showOf("food", HOUSE, { shops: [["Shop", 100, 0]] }).what).length, 0);
});

test("two numbered pins at one place stand one above the other, and the name rises with its pin", () => {
  const { what, marks } = showOf("food", HOUSE, { shops: [["One", 100, 0], ["Two", 101, 0], ["Three", 0, 300]], numbered: true });
  const [one, two, three] = what.pins;
  assert.ok(two[4] > one[4] + 20, "the second head is clear of the first");
  assert.equal(three[4], one[4]);
  assert.ok(Math.abs((marks[1].z - marks[0].z) - (two[4] - one[4])) < 1e-9);
});

// BH-005
test("the stops have pins and names beside the trip, and the stop where it begins is named once", () => {
  const trip = { legs: [["U5", "#0a4c9e", [["Start", 4, 300, 0], ["Way", 8, -100, 300], ["Alexanderplatz", 11, -900, 700]]]] };
  const { what, marks, more } = showOf("work", HOUSE, { trip, stops: [["Bus stop", 0, 100], ["Start", 305, 0]], numbered: true });
  assert.deepEqual(what.pins.map(([x, y, , , , number]) => [x, y, number]), [[0, 100, 1], [305, 0, 2]]);
  assert.deepEqual(marks.map((m) => [m.title, m.small]), [["Alexanderplatz", "11 min"], ["Start", "4 min on foot"], ["Bus stop", "100 m"], ["Way", ""]]);
  assert.deepEqual(more.end, [-900, 700]);
  assert.ok(marks[1].z > 34, "the name of the first stop stands above its pin");
  const alone = showOf("work", HOUSE, { stops: [["Bus stop", 0, 100]], numbered: true });
  assert.deepEqual([alone.what.pins.length, alone.marks[0].title, alone.more.end], [1, "Bus stop", [0, 100]]);
});

test("the page tells the 3D the stops, for a sample and for an added address, and that its rows have numbers", async () => {
  const shown = [];
  const world = new Proxy({}, { get: (_, name) => (name === "then" ? undefined : name === "showLayer" ? (...args) => shown.push(args) : name === "flyTo" ? async () => true : () => true) });
  const mountWorld = (_, options) => (queueMicrotask(() => options.onReady({})), world);
  const bridge = createBridge({ canvas: { hidden: true }, meta: { content: "" }, load: async () => ({ mountWorld }) });
  await inTime(bridge.start(createState()));
  await inTime(new Promise((done) => setTimeout(done, 5)));
  bridge.update(openPanel(open(createState(), "marzahn"), "work"));
  assert.deepEqual(shown.at(-1)[1].stops, SAMPLE_STOPS.stops.marzahn.places);
  assert.equal(shown.at(-1)[1].numbered, true);

  const outline = [[0, 0], [10, 0], [10, 8], [0, 8]], house = figure({ ground: { centre: [0, 0], outline, floors: 4, around: [] } });
  const state = openPanel(open(addText(createState(), "Karl-Marx-Allee 90"), "added-1"), "work");
  const withStops = (city) => ({ ...state, flats: state.flats.map((f) => (f.id === "added-1" ? { ...f, address: "Karl-Marx-Allee 90", looking: false, city } : f)) });
  bridge.update(withStops({ house, commute: TRIP }));
  assert.deepEqual(shown.at(-1)[1].stops, STOPS.places);
});

// The camera of a phone: the trip's view, and where a place lands on the screen (setViewOffset moves it by offx, offy).
const PHONE = screenOf({ width: 390, height: 844, sheet: 456 });
function onScreen(view, more, [x, y, z = 0]) {
  const s = shot(view, HOUSE_3D, PHONE, more), eye = eyeOf(s, HOUSE_3D), minus = (a, b) => a.map((v, i) => v - b[i]);
  const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0), unit = (a) => a.map((v) => v / Math.hypot(...a)), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const ahead = unit(minus(eye.target, eye.position)), right = unit(cross(ahead, [0, 1, 0])), up = cross(right, ahead), to = minus([x, z, -y], eye.position);
  const scale = 422 / Math.tan(Math.PI / 12) / dot(to, ahead);
  return [195 + dot(to, right) * scale - s.offx, 422 - dot(to, up) * scale - s.offy];
}
const HOUSE_3D = { id: "a", hm: null, at: [0, 0], z: 0, top: 20, yaw: 0, outline: [[-9, -9], [9, -9], [9, 9], [-9, 9]] };

// BH-005
test("on a phone the head of every listed pin is on the picture, wherever the places lie", () => {
  const trip = PLACES.kreuzberg.trip;
  for (let turn = 0; turn < 6.28; turn += 0.35) {
    const at = (angle, far) => [Math.cos(turn + angle) * far, Math.sin(turn + angle) * far];
    const around = [["A", ...at(0, 110)], ["B", ...at(2, 300)], ["C", ...at(4, 480)], ["D", ...at(5, 600)]];
    const all = [["food", "near", { shops: around }], ["kids", "near", { kitas: around.slice(0, 3).map((p) => [...p, 9]), school: around[3] }], ["work", "work", { stops: around, trip }], ["work", "work", { stops: around }]];
    for (const [name, view, places] of all) {
      const { what, more } = showOf(name, HOUSE_3D, { ...places, numbered: true });
      for (const [x, y, , , tall] of [...numbersOf(what), [0, 0, , , 10]]) {
        const [left, top] = onScreen(view, more, [x, y, tall]);
        assert.ok(left > 5 && left < 385 && top > 5 && top < 388, `${name}, turned by ${turn.toFixed(2)}: ${Math.round(x)},${Math.round(y)} is drawn at ${Math.round(left)},${Math.round(top)}`);
      }
    }
  }
});

// BH-005
test("the stops come with the trip of an address, also when no trip is found, and a fault leaves the trip alone", async () => {
  const start = "2027-01-12T08:30:00+01:00", end = "2027-01-12T08:41:00+01:00";
  const halt = (name, latitude, plannedArrival, plannedDeparture) => ({ stop: { name, location: { latitude, longitude: 13.43 } }, plannedArrival, plannedDeparture });
  const journeys = [{ legs: [{ line: { name: "U5", product: "subway" }, plannedDeparture: start, plannedArrival: end, stopovers: [halt("First", 52.517, null, start), halt("Alexanderplatz", 52.521, end, null)] }] }];
  const ask = (nearby, trips = journeys) => inTime(commute(HOME, "900100003", start, async (url) => (url.includes("/locations/nearby") ? nearby : { journeys: trips })));
  const both = await ask(ANSWER);
  assert.equal(both.value.minutes, 11);
  assert.deepEqual([both.places.legs.length, both.places.stops.value[0].name], [1, "First"]);
  assert.equal((await ask(ANSWER, [])).places.stops.value.length, 5);
  assert.match((await ask([])).places.stops.reason, /no stop within 600 m/);
  assert.deepEqual(Object.keys((await ask({ error: "down" })).places), ["legs"]);
});

// The running page with a stand-in 3D, which keeps what the page gave it, so that a test can send the names.
registerHooks({
  resolve: (specifier, context, next) => (specifier === "../world/index.js" && context.parentURL.endsWith("/world_bridge.js")
    ? { url: `data:text/javascript,${encodeURIComponent('export function mountWorld(canvas, options) { globalThis.mapRoundWorld = options; queueMicrotask(() => options.onReady({})); return new Proxy({}, { get: (_, name) => (name === "then" ? undefined : () => true) }); }')}`, shortCircuit: true }
    : next(specifier, context)),
});
const SIZE = [160, 48];
const rounds = async () => { for (let i = 0; i < 30; i++) await new Promise((done) => setImmediate(done)); };
// What the city's register answers for a typed address: the house and its five floors.
const REGISTER = (url) => (url.includes("adressen_berlin") ? [{ geometry: { type: "Point", coordinates: [389000, 5820000] }, properties: { adressid: "a1", str_name: "Karl-Marx-Allee", hnr: 90, plz: "10243", ort_name: "Friedrichshain", plr_nr: "02100101" } }]
  : url.includes("alkis_gebaeude") ? [{ geometry: { type: "Polygon", coordinates: [[[388995, 5819995], [389005, 5819995], [389005, 5820005], [388995, 5820005], [388995, 5819995]]] }, properties: { aog: 5 } }] : []);
/** The page on a phone, at a panel of a sample or of a typed address. Gives draw(labels): the corner of each name that is shown, by its title. */
async function phone(t, panel, address = null) {
  const made = {}, listeners = {}, tags = [];
  const element = (id) => ({ id, dataset: {}, style: { setProperty() {} }, textContent: "", innerHTML: "", value: "", offsetWidth: SIZE[0], offsetHeight: SIZE[1], classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, append() {}, setAttribute() {}, getAttribute: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], focus() {}, closest: () => null });
  const byId = (id) => (made[id] ||= element(id)), body = Object.assign(element("body"), { className: "night land", appendChild: (tag) => tags.push(tag) });
  byId("sheet").getBoundingClientRect = () => ({ left: 0, top: 388, right: 390, bottom: 844, width: 390, height: 456 });
  const document = { baseURI: new URL("../", import.meta.url).href, body, head: element("head"), activeElement: body, getElementById: byId, querySelector: (s) => (/^#[\w-]+$/.test(s) ? byId(s.slice(1)) : element(s)), querySelectorAll: () => [], createElement: element, addEventListener: (type, listener) => (listeners[type] ??= []).push(listener) };
  const store = () => ({ getItem: () => null, setItem() {}, removeItem() {} });
  const globals = { innerWidth: 390, innerHeight: 844, document, location: { hostname: "flatwing.example", origin: "https://flatwing.example", href: "https://flatwing.example/", pathname: "/", search: "", hash: "" }, sessionStorage: store(), localStorage: store(), fetch: async (url) => ({ ok: true, status: 200, json: async () => ({ features: REGISTER(String(url)) }) }), addEventListener() {} };
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import(`../js/ui/dom.js?map_round=${panel}${address ? "-typed" : ""}`);
  await rounds();
  if (address) {
    byId("q").value = address;
    for (const listener of listeners.submit) listener({ preventDefault() {} });
    await rounds();
  }
  for (const [action, id] of [...(address ? [] : [["open", "marzahn"]]), ["panel", panel]]) {
    const button = { dataset: { action, id }, closest: (s) => (s === "[data-action]" ? button : null) };
    for (const listener of listeners.click) listener({ target: button });
    await rounds();
  }
  return (labels) => {
    globalThis.mapRoundWorld.onLabels(labels.map((l, i) => ({ id: `mark${i}`, small: "", kind: "roof", front: true, ...l })));
    return Object.fromEntries(tags.filter((tag) => tag.style.opacity === "1").map((tag) => {
      const [, x, y] = /^translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(tag.style.transform);
      return [tag.innerHTML, [x - SIZE[0] / 2, y - SIZE[1] * 1.2]];
    }));
  };
}

// BH-005
test("no name covers the numbered head of another pin, and its own head is no obstacle", { timeout: 5000 }, async (t) => {
  const draw = await phone(t, "food");
  // The second name would lie over the first head, the third is clear of both.
  const shown = draw([{ title: "One", left: 100, top: 200 }, { title: "Two", left: 150, top: 250 }, { title: "Three", left: 290, top: 330 }]);
  assert.deepEqual(Object.keys(shown), ["One", "Three"]);
  assert.deepEqual(Object.keys(draw([{ title: "One", left: 100, top: 200 }, { title: "Two", left: 150, top: 340 }])), ["One", "Two"]);
});

// BH-005
test("at a typed address the name of the goal moves aside for the head of a stop, and is shown in any case", { timeout: 5000 }, async (t) => {
  const draw = await phone(t, "work", "Karl-Marx-Allee 90, 10243 Berlin");
  const goal = { title: "Goal", left: 240, top: -200, edge: true, first: true };
  const { Goal: [left], Stop } = draw([goal, { title: "Stop", left: 270, top: 90 }]);
  assert.ok(left + SIZE[0] <= 270 - 14, `the name ends at ${left + SIZE[0]}, the head begins at 256`);
  assert.ok(Stop === undefined || Stop[0] >= left + SIZE[0], "and no name covers the goal's");
  assert.ok(draw([goal, ...[60, 160, 260, 350].map((x) => ({ title: `Stop ${x}`, left: x, top: 90 }))]).Goal, "no room on either side: it stays");
});

test("the numbers are at least 14 px", () => {
  const css = ["page", "near"].map((n) => readFileSync(new URL("../styles/" + n + ".css", import.meta.url), "utf8")).join("");
  assert.match(css, /\/\* stops and pins \*\/[^/]*\.near \.no\{[^}]*font-size:14px/);
  assert.match(tileWords(sample("kreuzberg"), "work").label, /U8 to Alex/);
});
