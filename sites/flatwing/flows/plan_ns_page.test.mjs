// Parts N and S of the plan of 2026-12-25 on the page (D-018 to D-021): the night noise by wall, the figure in the room, the
// visitor's own wall and floor, the sun on three days, and what is said where the city calculated no street. The city's
// answers are recorded (tests/noise_sun.mjs); nothing here asks the live service.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { setTimeout as realTimeout } from "node:timers";
import { page as link } from "../agents/page_link.js";
import { answer, createState, floorOf, found, learned, open, openPanel, picksWall, ranking, setFloor, setWall, siteSaid, undo } from "../js/ui/store.js";
import { isKnown, noiseFor, sidesOf, standsFree, wallNames } from "../js/ui/noise.js";
import { sunOf } from "../js/sun.js";
import { createBridge } from "../js/ui/world_bridge.js";
import { tileWords } from "../js/ui/views/city.js";
import { flatView } from "../js/ui/views/flat.js";
import { fitView } from "../js/ui/views/fit.js";
import { listView } from "../js/ui/views/list.js";
import { ownerView } from "../js/ui/views/owner.js";
import { bySide, cityOf, readCase, registerOf } from "../tests/noise_sun.mjs";
import { addText, seeing } from "./see_flat.mjs";

const LIMIT = { timeout: 20_000 };
/** No await waits for ever: 5 s of the real clock. */
const inTime = (promise) => { let timer; return Promise.race([promise, new Promise((_, no) => { timer = realTimeout(() => no(new Error("too late")), 5000); })]).finally(() => timer.close()); };
const soon = async (times = 3) => { for (let i = 0; i < times; i++) await new Promise((done) => setImmediate(done)); };
async function until(condition, what) {
  for (const end = Date.now() + 5000; !condition(); await soon(1)) assert.ok(Date.now() < end, what);
}

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const ONLY = (key) => ({ quiet: 0, sun: 0, commute: 0, cost: 0, bike: 0, late: 0, [key]: 1 });

/** The figures of a recorded case, as the page gets them. */
const cityFor = async (name) => { const one = readCase(name); return { ...registerOf(one), noise: await inTime(noiseFor({ at: one.at, label: `${one.address}, 10000 Sample` }, cityOf(one))) }; };
/** A flat with this address and nothing else, open, with these figures. */
function put(state, address, city) {
  const next = addText(state, `${address}, 10243 Berlin`), { id } = next.flats.at(-1);
  return open(learned(found(next, id, [{ id, label: `${address}, 10243 Berlin`, at: [0, 0], lonLat: [13.4, 52.5], area: "1" }]), id, city, false), id);
}
const at = async (name) => put(createState(), readCase(name).address, await cityFor(name));
const flatOf = (state, id = state.at) => state.flats.find((f) => f.id === id);
const panelHtml = (state, id) => { const html = flatView(openPanel(state, id)); return html.slice(html.indexOf('<div class="pan">'), html.indexOf("<h3>What the city knows")); };
const panel = (state, id) => words(panelHtml(state, id));
const tile = (state, id) => { const said = tileWords(state.flats.find((f) => f.id === state.at), id); return `${said.value} ${said.label}`.replace(/&amp;#39;|&#39;/g, "'").replace(/&#38;|&amp;/g, "&"); };
const lead = (state) => words(/<h2>([\s\S]*?)<\/h2>/.exec(flatView(state))[1]);
const rowOf = (state, id) => words(new RegExp(`<button class="flat[^"]*" data-action="open" data-id="${id}">([\\s\\S]*?)</button>`).exec(listView({ ...state, at: "list" }))[1]);
const listens = (html) => [...html.matchAll(/data-action="listen" data-id="(\w+)"/g)].map((m) => m[1]);

/* N1: the street is not calculated */

// BH-003, D-018
test("Weserstraße 50: nothing calls it quiet, no side has a sound, and the far traffic is named as such", LIMIT, async () => {
  const state = await at("weserstrasse_50"), said = panel(state, "night");
  assert.equal(tile(state, "night"), "not calculated North-east wall");
  assert.match(said, /The city did not calculate this street\. The figure is only traffic from further away\./);
  assert.match(said, /North-east wall towards the entrance not calculated 38 dB from further away/);
  assert.match(said, /South-west wall not calculated 33 dB from further away/);
  assert.match(said, /Ask the owner about the bedroom side and the night noise, or visit on a Friday after 22:00\./);
  assert.deepEqual(listens(panelHtml(state, "night")), []);
  assert.doesNotMatch(said, /outside the wall|In the room|Listen from/);
  const only = { ...state, wants: ONLY("quiet") };
  assert.match(rowOf(only, state.at), /Night noise not calculated/);
  for (const side of [undefined, "yard", "street"]) {
    const now = side ? setWall(only, state.at, side) : only;
    for (const text of [tile(now, "night"), panel(now, "night"), lead(now), rowOf(now, state.at)]) assert.doesNotMatch(text, /quiet|computed|\p{Pd}(?<!-)/iu, side);
    assert.equal(flatOf(now).facts.night_db, undefined);
  }
  assert.match(words(listView({ ...only, at: "list" })), /Quiet nights could not be compared for Weserstraße 50: the city has no figure there that counts\./);
  assert.doesNotMatch(words(listView({ ...only, wants: ONLY("sun"), at: "list" })), /could not be compared/);
});

// BH-003, D-018
test("where the street is in the city's map but not in front of the house, the page does not say that the city left it out", LIMIT, async () => {
  for (const name of ["gersdorfstrasse_85", "leipziger_strasse_47"]) {
    const said = panel(await at(name), "night");
    assert.match(said, /No calculated road runs in front of this wall\. The figure is only traffic from further away\./, name);
    assert.doesNotMatch(said, /did not calculate this street/, name);
  }
  assert.equal((await cityFor("gersdorfstrasse_85")).noise.mapped, true);
  assert.equal((await cityFor("weserstrasse_50")).noise.mapped, undefined);
});

// BH-004, D-018
test("when the road data could not be read, no side is judged and the page says so", LIMIT, async () => {
  const state = await at("roads_not_read"), said = panel(state, "night");
  assert.equal(tile(state, "night"), "not checked North wall");
  assert.match(said, /The road data could not be read just now, so this side is not judged\./);
  assert.doesNotMatch(said, /did not calculate|quiet/i);
  assert.deepEqual(listens(panelHtml(state, "night")), []);
  assert.match(rowOf({ ...state, wants: ONLY("quiet") }, state.at), /Night noise not checked/);
});

// BH-024
test("a house without points has no figure and no wall to choose; the house next door is named", LIMIT, async () => {
  const state = await at("no_points");
  assert.equal(tile(state, "night"), "no figure at night");
  assert.match(panel(state, "night"), /No figure: the city calculated no night noise/);
  assert.doesNotMatch(panelHtml(state, "night"), /data-action="(?:wall|listen|through)"/);
  assert.match(panel(await at("no_points_next_door"), "night"), /house next door, 9 m from the address.*59 dB outside the wall/);
});

/* D-018 in the ranking */

// BH-010, D-018
test("with only Quiet nights on, a flat without a calculated street stands below a louder flat that has a figure", LIMIT, async () => {
  let state = put(createState(), "Weserstraße 50", await cityFor("weserstrasse_50"));
  const unknown = state.at;
  state = { ...put(state, "Turmstraße 21", { noise: { value: bySide(58, 66), source: "Sample map", date: "2022" } }), wants: ONLY("quiet") };
  assert.deepEqual(ranking(state).map((r) => [r.id, r.noNight]), [[state.at, false], [unknown, true]]);
  assert.ok(flatOf(state, unknown).open.some((q) => q.id === "side"), "the bedroom is still asked");
  assert.equal(ranking({ ...state, wants: ONLY("sun") })[0].noNight, false, "without that wish nothing holds it back");
});

/* N2, N3: the walls and the room */

// BH-003, D-020
test("Karl-Marx-Allee 90: the figure outside, what it is, and the estimate for the room with its source", LIMIT, async () => {
  const state = await at("karl_marx_allee_90"), said = panel(state, "night");
  assert.equal(tile(state, "night"), "40 or 62 dB at night");
  assert.match(said, /Yard wall 40 dB outside the wall .*Street wall 62 dB outside the wall Traffic only, the average from 22:00 to 6:00\./);
  assert.match(said, /Street wall\. In the room about 34 dB with the window closed, 46 dB tilted, 52 dB open\./);
  assert.match(said, /Yard wall\. In the room under 25 dB with the window closed, under 25 dB tilted, about 30 dB open\./);
  assert.match(said, /An estimate: old windows let in more\. A public source: what a window keeps out, Locher et al\. 2018/);
  assert.match(panelHtml(state, "night"), /href="https:\/\/pmc\.ncbi\.nlm\.nih\.gov\/articles\/PMC5800248"/);
  assert.match(said, /Listen from Outside Window tilted Window closed/);
  assert.match(said, /How loud it really sounds depends on the volume of your device\./); // BH-367: in the fold
  assert.deepEqual(listens(panelHtml(state, "night")), ["yard", "street"]);
  assert.doesNotMatch(panelHtml(state, "night"), /data-action="wall"/, "street and yard are clear here");
  const loud = put(createState(), "Turmstraße 21", { noise: { value: bySide(40, 57), source: "Sample map", date: "2022" } });
  assert.match(panel(loud, "night"), /In the room about 29 dB with the window closed, 41 dB tilted, 47 dB open\./);
});

// BH-003, D-019
test("Rathenaustraße 47: the walls go by compass word, the visitor picks his, and Undo or a second press takes it back", LIMIT, async () => {
  const state = await at("rathenaustrasse_47"), said = panel(state, "night");
  assert.match(said, /North-east wall 57 dB outside the wall .*South-west wall towards the entrance not calculated 39 dB from further away/);
  assert.deepEqual(listens(panelHtml(state, "night")), ["yard"], "the back has a calculated road, the entrance side has none");
  assert.match(panelHtml(state, "night"), /aria-label="Listen to the north-east wall, 57 dB"/);
  assert.match(said, /Which wall is your bedroom on\? North-east wall South-west wall/);
  assert.equal(tile(state, "night"), "not calculated South-west wall");

  const mine = setWall(state, state.at, "yard");
  assert.equal(flatOf(mine).fix.wall, "yard");
  assert.match(panel(mine, "night"), /North-east wall your wall 57 dB/);
  assert.match(panelHtml(mine, "night"), /data-action="wall" data-id="yard" aria-pressed="true"/);
  assert.equal(panelHtml(mine, "night").match(/class="wall on/g).length, 1);
  assert.equal(lead(mine), "The bedroom is on the north-east wall.");
  assert.match(tile(mine, "sun"), /your wall$/);
  assert.equal(flatOf(undo(mine)).got?.side, undefined);
  const back = flatOf(setWall(mine, state.at, "yard"));
  assert.deepEqual([back.fix.wall, back.got.side, back.open.filter((q) => q.id === "side").length], [undefined, undefined, 1]);
  assert.equal(setWall(state, state.at, "roof"), state);
});

// BH-012, D-019
test("the visitor's wall counts for the noise and the sun with their sources, and never replaces what the owner said", LIMIT, async () => {
  const city = { ...registerOf(readCase("rathenaustrasse_47")), noise: { value: bySide(40, 62), source: "Sample map", date: "2022" } };
  let state = setFloor(put(createState(), "Rathenaustraße 47", city), "added-1", 3);
  assert.ok(wallNames(flatOf(state)).compass, "the house stands free");
  state = setWall(state, "added-1", "street");
  const { night_db, sun_h } = flatOf(state).facts;
  assert.deepEqual(night_db, { value: 62, source: "Sample map", date: "2022", by: "you" });
  assert.equal(sun_h.value, sunOf(flatOf(state), 3).value.street);
  assert.match(sun_h.source, /Our own calculation/);
  assert.equal(lead(state), "The bedroom is on the south wall, and it is loud there.");
  const other = flatOf(setWall(state, "added-1", "yard"));
  assert.deepEqual([other.facts.night_db.value, other.closed.side.id, other.open.some((q) => q.id === "side")], [40, "side", false]);

  const told = siteSaid(state, "added-1", "side", { answer: { value: "yard", source: "site", by: "Sample Homes", date: "2026-12-25" } });
  assert.equal(flatOf(told).got.side.value, "yard", "the owner answers later");
  assert.equal(picksWall(flatOf(told)), false);
  assert.equal(setWall(told, "added-1", "street"), told);
  assert.doesNotMatch(panelHtml(told, "night"), /data-action="wall"/);
});

// D-019
test("two walls with the same figure mark one bedroom, on the cards and on the owner's button", () => {
  const same = put(createState(), "Turmstraße 21", { noise: { value: bySide(50, 50), source: "Sample map", date: "2022" } });
  const told = siteSaid(same, same.at, "side", { answer: { value: "street", source: "site", by: "Sample Homes", date: "2026-12-25" } });
  // BH-367: the bedroom's card stands first, the other wall's is in the fold.
  assert.match(panel(told, "night"), /Yard wall 50 dB outside the wall/);
  assert.match(panel(told, "night"), /Street wall bedroom 50 dB/);
  assert.match(lead(told), /bedroom gets the street/);
  const plain = createState(), sample = { ...plain.flats[0], got: {}, info: { ...plain.flats[0].info, night: [50, 50] } };
  sample.open = [{ id: "side", owner: "manager", options: ["yard", "street"].map((id) => ({ id, says: "", sets: { night_db: 50 } })) }];
  const answered = answer({ ...plain, flats: [sample] }, sample.id, { side: "street" }, "test").flats[0];
  assert.match(words(ownerView(answered)), /Street side test/);
});

test("which wall has a figure of its own, and which house stands free", () => {
  const { street, yard } = bySide(40, 60), far = { ...street, calculated: false, road: null };
  assert.deepEqual(["street", "yard"].map((s) => isKnown({ street, yard }, s)), [true, true]);
  assert.deepEqual(["street", "yard"].map((s) => isKnown({ street: far, yard }, s)), [false, false]);
  assert.deepEqual(["street", "yard"].map((s) => isKnown({ street: far, yard: { ...yard, calculated: true } }, s)), [false, true]);
  assert.equal(isKnown({ street: null, yard }, "yard"), false);
  assert.equal(sidesOf({ quiet: 1, loud: 2 }, true).street.db, 2);
  assert.deepEqual(sidesOf({ quiet: 1, loud: 2 }), { street: null, yard: null }, "an added flat's old figure is never taken as calculated");
  const free = (name) => standsFree(registerOf(readCase(name)).house.value.ground);
  assert.deepEqual(["rathenaustrasse_47", "karl_marx_allee_90"].map(free), [true, false]);
});

/* S: the floor and the sun */

const TALL = "nuernberger_strasse_38";
const sunny = () => put(createState(), "Nürnberger Straße 38", registerOf(readCase(TALL)));

// BH-003, D-021
test("without a floor the sun is a range on three days, and the flat is asked for its floor", () => {
  const state = sunny(), said = panel(state, "sun"), { dates } = sunOf(flatOf(state)).value;
  assert.equal(tile(state, "sun"), `${dates.march.street.low} to ${dates.march.street.high} h street side`);
  assert.match(said, /Which floor\? Ground floor \(Erdgeschoss\) is 0, 1\. OG is 1\. 0 1 2 3 4 5 6 7 8 9 10 11 /);
  assert.match(said, /Street wall Yard wall 21 March 0 to 3\.8 h 2 to 7\.7 h 21 June 0\.5 to 6\.8 h 4\.7 to 9\.8 h 21 December 0 to 0\.8 h 0 to 5\.8 h/);
  assert.match(said, /From the lowest to the highest floor, until you say which one is yours\./);
  assert.match(said, /Trees, balconies and roof shapes are not counted\./);
  assert.doesNotMatch(panelHtml(state, "sun"), /data-action="floor"[^>]*aria-pressed="true"/);
  assert.match(rowOf({ ...state, wants: ONLY("sun") }, state.at), /Sun needs the floor/);
  assert.deepEqual(flatOf(state).open.find((q) => q.id === "side").options.map((o) => o.sets), [{}, {}], "no sun counts yet");
});

// BH-003, D-021
test("an address-only flat keeps its floor, 0 is a floor, and the figures and the ranking follow", () => {
  const start = sunny(), ground = setFloor(start, start.at, 0), sixth = setFloor(ground, start.at, 6);
  assert.deepEqual([start, ground, sixth].map((s) => floorOf(flatOf(s))), [null, 0, 6]);
  assert.match(panelHtml(ground, "sun"), /data-action="floor" data-id="0" aria-pressed="true"/);
  assert.match(panel(ground, "sun"), /For the ground floor\. A range means that the walls of one side differ\./);
  assert.match(panel(sixth, "sun"), /For floor 6 \(6\. OG\)\./);
  assert.match(words(flatView(ground)), /ground floor/);
  assert.notEqual(panel(ground, "sun"), panel(sixth, "sun"));
  assert.doesNotMatch(rowOf({ ...ground, wants: ONLY("sun") }, start.at), /needs the floor/);
  const yard = setWall(ground, start.at, "yard");
  assert.equal(flatOf(yard).facts.sun_h.value, sunOf(flatOf(yard), 0).value.yard);
  const higher = setFloor(yard, start.at, 6);
  assert.equal(flatOf(higher).facts.sun_h.value, sunOf(flatOf(higher), 6).value.yard);
  assert.ok(flatOf(higher).facts.sun_h.value > flatOf(yard).facts.sun_h.value);
  assert.equal(flatOf(undo(higher)).fix.floor, 0);
  for (const wrong of [-1, 1.5, NaN, 0]) assert.equal(setFloor(ground, start.at, wrong), ground, String(wrong));
  // A floor the house does not have gives the range, and nothing for the ranking.
  const over = setFloor(yard, start.at, 40);
  assert.match(panel(over, "sun"), /The city's register counts no floor 40 in this house, so this is the range/);
  assert.equal(flatOf(over).facts.sun_h, undefined);
});

// BH-003, D-021
test("a listing's floor is taken, and a press corrects it", () => {
  const text = "Schöne Wohnung\nNürnberger Straße 38\n10243 Berlin\n3. Etage\nKaltmiete: 900 €\n60 m²";
  const added = addText(createState(), text), { id } = added.flats.at(-1);
  const state = learned(found(added, id, [{ id, label: "Nürnberger Straße 38, 10243 Berlin", at: [0, 0] }]), id, registerOf(readCase(TALL)), false);
  assert.match(panelHtml(state, "sun"), /data-action="floor" data-id="3" aria-pressed="true"/);
  const now = setFloor(state, id, 5);
  assert.equal(floorOf(flatOf(now)), 5);
  assert.match(panel(now, "sun"), /For floor 5/);
  assert.match(words(fitView(openPanel(now, "offer"))), /Floor You corrected this\..*Ground floor \(Erdgeschoss\) is 0, 1\. OG is 1\./);
});

// BH-003, D-021
test("a sample keeps its March figures, says what is not worked out, and names what is not counted", () => {
  const state = open(createState(), "kreuzberg"), said = panel(state, "sun");
  assert.match(said, /21 March 6\.8 h 0\.4 h/);
  assert.match(said, /For the middle floor\. June and December are not worked out for the samples\. Trees, balconies and roof shapes are not counted\./);
  assert.doesNotMatch(said, /21 June|21 December|Which floor/);
  assert.equal(setFloor(state, "kreuzberg", 2), state);
});

/* The 3D and the running page */

// D-019
test("the bridge gives the 3D the walls beside the points, and passes a wall to turn to", LIMIT, async () => {
  const calls = [], mountWorld = (_, { onReady }) => { queueMicrotask(() => onReady({})); return new Proxy({}, { get: (_, name) => (...args) => { calls.push([name, ...args]); return name === "flyTo" ? Promise.resolve(true) : name === "showWall" ? args[0] === "yard" : true; } }); };
  const bridge = createBridge({ canvas: { hidden: true }, meta: {}, load: async () => ({ mountWorld }) });
  assert.equal(bridge.showWall("yard"), false, "before there is a world");
  await inTime(bridge.start(createState())); await soon();
  const state = openPanel(await at("rathenaustrasse_47"), "night");
  bridge.update(state); await soon();
  const [, name, places] = calls.filter(([n]) => n === "showLayer").at(-1);
  assert.equal(name, "night");
  assert.deepEqual([places.walls, places.noise.length], [flatOf(state).city.noise.value, 16]);
  assert.deepEqual([bridge.showWall("yard"), bridge.showWall("NE")], [true, false]);
});

// The running page gets a stand-in 3D that writes down what it is asked.
const WORLD = `export function mountWorld(canvas, { onReady }) {
  queueMicrotask(() => onReady({}));
  return new Proxy({}, { get: (_, name) => (name === "then" ? undefined : (...args) => { globalThis.nsCalls.push([name, ...args]); return name === "flyTo" ? Promise.resolve(true) : true; }) });
}`;
registerHooks({ resolve: (specifier, context, next) => (specifier === "../world/index.js" && context.parentURL?.endsWith("/world_bridge.js") ? { url: `data:text/javascript,${encodeURIComponent(WORLD)}`, shortCircuit: true } : next(specifier, context)) });
const asked3D = (name) => globalThis.nsCalls.filter(([n]) => n === name).map(([, ...args]) => args[0]);

let visits = 0;
/** The running page with the recorded answers of one case. */
async function visit(t, name, { hints = true, sounds = [] } = {}) {
  globalThis.nsCalls = [];
  const one = readCase(name), city = cityOf(one), asked = [], elements = {}, listeners = {};
  const element = () => ({ innerHTML: "", textContent: "", value: "", dataset: {}, style: {}, classList: { add() {}, remove() {}, toggle() {} }, focus() {}, setAttribute() {}, querySelector: () => null });
  const get = (id) => (elements[id] ??= element());
  const document = { body: { className: "" }, getElementById: get, querySelector: () => ({ content: "" }), addEventListener: (type, listener) => (listeners[type] = listener) };
  const [street, number] = one.address.split(/ (?=\d)/);
  const POINT = { geometry: { type: "Point", coordinates: one.at }, properties: { adressid: "a1", str_name: street, hnr: Number(number), plz: "10243", ort_name: "Mitte", plr_nr: "01100101" } };
  const baked = { date: "2026-12-25", bars: [["bar", one.at[0] + 20, one.at[1]], ["pub", one.at[0], one.at[1] + 30]], cobbles: {} };
  const fetch = async (from) => {
    const url = String(from);
    asked.push(url);
    if (url.endsWith("night.json")) return hints ? { ok: true, status: 200, json: async () => baked } : { ok: false, status: 503 };
    const read = url.includes("adressen_berlin") ? { features: [POINT] } : /gebaeude|stratlaerm/.test(url) ? await city(url) : { features: [], journeys: [], areas: {}, berlin: {}, groups: [], shops: [] };
    return { ok: true, status: 200, json: async () => read };
  };
  const node = () => ({ connect: (to) => to, start() {}, frequency: {}, gain: { value: 0, setTargetAtTime: (value) => sounds.push(value) } });
  class AudioContext { sampleRate = 40; currentTime = 0; resume() {} createBuffer() { return { getChannelData: () => ({ set() {} }) }; } createBufferSource = node; createBiquadFilter = node; createGain = node; }
  for (const [key, value] of Object.entries({ document, fetch, AudioContext })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, key, before) : delete globalThis[key]));
  }
  await inTime(import(`../js/ui/dom.js?ns=${++visits}`));
  await soon();
  const flat = () => link.get().flats.find((f) => f.id === "added-1");
  get("q").value = `${one.address}, 10243 Berlin`;
  await seeing(async () => { listeners.submit({ target: {}, preventDefault() {} }); await soon(); });
  await until(() => flat()?.city?.noise && !flat().asking, "the city answered");
  await soon();
  const press = async (action, id) => { listeners.click({ target: { closest: (selector) => (selector === "[data-action]" ? { dataset: { action, id } } : null) } }); await soon(); };
  return { asked, flat, press, html: () => get("pages").innerHTML, isle: () => get("isle").textContent };
}

// N4
test("the running page asks for the night hints once, when the panel opens, and says them without a dB", LIMIT, async (t) => {
  const page = await visit(t, "weserstrasse_50"), files = () => page.asked.filter((url) => url.endsWith("night.json")).length;
  await until(() => files() === 1, "26 December, task C: a tile without a figure asks for them by itself");
  const before = ranking(link.get()).map((r) => [r.id, r.mid]);
  await page.press("panel", "night");
  await until(() => page.flat().city.hints, "the hints arrived");
  await page.press("panel", "sun"); await page.press("panel", "night");
  assert.equal(files(), 1);
  const said = words(page.html().slice(page.html().indexOf("<h4>Worth a look at night"), page.html().indexOf("<h3>What the city knows")));
  assert.match(said, /^Worth a look at night 2 bars or pubs within 100 m , a reason to ask or to visit at night\. This page: computed from © OpenStreetMap contributors \(ODbL\), 25 Dec 2026/);
  assert.doesNotMatch(said, /\bdB\b|quiet/);
  assert.deepEqual(ranking(link.get()).map((r) => [r.id, r.mid]), before);
});

// N4, BH-024
test("hints that cannot be read leave the panel as it is", LIMIT, async (t) => {
  const page = await visit(t, "karl_marx_allee_90", { hints: false });
  await page.press("panel", "night"); await soon(8);
  assert.match(words(page.html()), /62 dB outside the wall/);
  assert.doesNotMatch(page.html(), /Worth a look at night/);
});

// N3, N5
test("in the running page a wall is heard from outside, or more softly with the window tilted or closed", LIMIT, async (t) => {
  const sounds = [], page = await visit(t, "karl_marx_allee_90", { sounds });
  await page.press("panel", "night"); await page.press("listen", "street");
  const outside = sounds.at(-1);
  await page.press("through", "tilted"); const tilted = sounds.at(-1);
  await page.press("through", "closed"); const closed = sounds.at(-1);
  assert.ok(outside > tilted && tilted > closed && closed > 0, [outside, tilted, closed].join());
  await page.press("listen", "street");
  assert.equal(sounds.at(-1), 0, "a second press ends it");
});

// D-018
test("in the running page a street without a calculated road makes no sound and says why; wall and floor are kept", LIMIT, async (t) => {
  const sounds = [], page = await visit(t, "rathenaustrasse_47", { sounds });
  await page.press("panel", "night"); await page.press("listen", "street");
  assert.ok(sounds.every((level) => level === 0));
  assert.match(page.isle(), /did not calculate the street in front of this house/);
  await page.press("wall", "yard");
  assert.equal(page.flat().fix.wall, "yard");
  assert.deepEqual(asked3D("showWall"), ["yard"], "the 3D turns to it");
  await page.press("panel", "sun"); await page.press("panel", "night");
  assert.deepEqual(asked3D("showWall"), ["yard", "yard"], "and again when the panel opens again");
  await page.press("wall", "yard");
  assert.equal(asked3D("showWall").at(-1), null, "taken back, the whole house is shown");
  await page.press("wall", "yard"); await page.press("panel", "sun"); await page.press("floor", "0");
  assert.equal(page.flat().fix.floor, 0);
  assert.match(page.html(), /data-action="floor" data-id="0" aria-pressed="true"/);
});

// BH-022, D-018
test("a flat without a night figure that comes first is announced without praise while quiet nights matter", LIMIT, async (t) => {
  const page = await visit(t, "weserstrasse_50"), { noise } = await cityFor("weserstrasse_50");
  const way = (minutes) => ({ noise, commute: { value: { minutes, lines: [] }, source: "Sample timetable", date: "2026-12-25" } });
  let state = put(put({ ...createState(), wants: { ...ONLY("quiet"), commute: 1 } }, "Weserstraße 50", way(20)), "Turmstraße 21", way(30));
  const second = state.at;
  link.update(state); await soon();
  link.update(learned(state, second, way(12), false)); await soon();
  assert.equal(page.isle(), "Turmstraße 21 is now first. Quiet nights could not be compared.");
  state = { ...state, wants: ONLY("commute") };
  link.update(state); await soon();
  link.update(learned(state, second, way(12), false)); await soon();
  assert.equal(page.isle(), "Turmstraße 21 is now your first choice");
});
