// First fix round of the review of pull request 24: the moon over the flat map, the noise bars behind the house, the warning beside
// a company's "not ours", the reason in a ruled-out row, and what an answer says of a night figure that is not there.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { setTimeout as realTimeout } from "node:timers";
import { connect, page as running } from "../agents/page_link.js";
import { directory } from "../js/directory.js";
import { AssistantMount } from "../js/ui/assistant.js";
import { partners } from "../js/ui/partners.js";
import { addText, checkFlat, createState, openAsk, openFit, siteSaid } from "../js/ui/store.js";
import { createTour } from "../js/ui/tour.js";
import { answerTo } from "../js/ui/views/answers.js";
import { cityPanel } from "../js/ui/views/city.js";
import { fitView } from "../js/ui/views/fit.js";
import { ladderView } from "../js/ui/views/ladder.js";
import { createBridge } from "../js/ui/world_bridge.js";
import { houseFrom } from "../js/world/houses.js";
import { T, createCity, createLayers, houseIn, mountWorld, openPage, openWorld } from "../js/world/tests/stage.mjs";

const LIMIT = { timeout: 20_000 };
const CSS = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8"), INDEX = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const RECORD = JSON.parse(readFileSync(new URL("../data/baked/tour.json", import.meta.url), "utf8"));
const real = { setTimeout, clearTimeout, performance: Object.getOwnPropertyDescriptor(globalThis, "performance") };
/** What the stage put in place of the browser goes again. */
const unstage = () => { Object.assign(globalThis, { setTimeout: real.setTimeout, clearTimeout: real.clearTimeout }); Object.defineProperty(globalThis, "performance", real.performance); };
const soon = async (times = 20) => { for (let i = 0; i < times; i++) await new Promise((done) => setImmediate(done)); };
/** No await waits for ever: 5 s of the real clock. */
const inTime = (promise) => { let timer; return Promise.race([promise, new Promise((_, no) => { timer = realTimeout(() => no(new Error("too late")), 5000); })]).finally(() => timer.close()); };
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/\s+/g, " ").trim();

/* 1. The moon over the flat map */
const NIGHT = "#050a1f", DAY = "#b4d0ec", PAGE = "#e9edf3"; // the 3D's two skies, and the page's own colour by day

/** The bridge with the first flat open and its flat map on the screen. world: a 3D that is still being made, or none. */
async function overTheMap({ world }) {
  const asked = [], canvas = { hidden: true }, meta = { content: "" }, state = createState();
  const mountWorld = (_, { onReady, onSky }) => {
    const sky = (night) => onSky({ night, themeColor: night ? NIGHT : DAY });
    sky(true);
    queueMicrotask(() => onReady({}));
    const known = { flies: () => false, flyTo: () => new Promise(() => {}), setNight: (night) => { asked.push(night); sky(night); } };
    return new Proxy({}, { get: (_, name) => known[name] ?? (() => true) });
  };
  const bridge = createBridge({ canvas, meta, load: async () => ({ mountWorld: world ? mountWorld : () => null }) });
  await inTime(bridge.start(state));
  await soon();
  meta.content = PAGE; // what a redraw writes
  bridge.update({ ...state, at: "marzahn" });
  assert.deepEqual([canvas.hidden, bridge.night], [true, false], "premise: the map stands, by day");
  return { bridge, meta, asked };
}

// BH-005, BH-024
for (const world of [true, false]) test(`the first press of the moon over the flat map is night, the next one day, ${world ? "while the 3D is made" : "and where there is no 3D"}`, LIMIT, async () => {
  const { bridge, meta, asked } = await overTheMap({ world });
  for (const night of [true, false, true]) {
    assert.equal(bridge.toggleNight(), night);
    assert.equal(bridge.night, night, "the map has the same sky");
    assert.equal(meta.content, night ? NIGHT : PAGE, "and so have the browser's bars");
  }
  assert.deepEqual(asked, world ? [true, false, true] : [], "the 3D is told");
});

// BH-005
test("a night that is asked for while the 3D still loads is told to it with the first flight, and a day too", LIMIT, async () => {
  for (const presses of [1, 2]) {
    const calls = [], canvas = { hidden: true }, state = { ...createState(), at: "marzahn" };
    let loaded, ready;
    const mountWorld = (_, { onReady, onSky }) => {
      ready = onReady;
      onSky({ night: true, themeColor: NIGHT });
      const known = { flies: () => false, flyTo: () => { calls.push("flight"); return new Promise(() => {}); }, setNight: (night) => calls.push(night) };
      return new Proxy({}, { get: (_, name) => known[name] ?? (() => true) });
    };
    const bridge = createBridge({ canvas, meta: {}, load: () => new Promise((done) => { loaded = () => done({ mountWorld }); }) });
    const started = bridge.start({ ...state, at: null });
    bridge.update(state);
    for (let i = 0; i < presses; i++) bridge.toggleNight();
    const night = presses === 1;
    loaded();
    await inTime(started);
    ready();
    assert.equal(bridge.night, night, "the map keeps it");
    assert.deepEqual(calls, ["flight", night]);
  }
});

const block = (x, y) => [[x - 6, y - 6], [x + 6, y - 6], [x + 6, y + 6], [x - 6, y + 6]];
const HOUSE = (id = "added-1") => ({ id, name: "A", house: houseFrom({ centre: [0, 0], outline: block(0, 0), floors: 5, around: [{ outline: block(30, 0), floors: 4 }], id, later: true }) });
// BH-005
for (const [name, options] of [["behind the flat map", { map: () => null }], ["in the haze", undefined]]) test(`a night that is asked for before the first house stands is there when it does, ${name}`, LIMIT, async (t) => {
  t.after(unstage);
  const { page, world, heard } = await openWorld([{ id: "kreuzberg", name: "K" }]);
  const landed = world.flyTo(HOUSE(), options);
  world.setNight(true);
  await page.play(12_000);
  assert.equal(await inTime(landed), true);
  assert.equal(heard.sky.at(-1).night, true, "the first flat does not take the night away again");
  world.home();
  await page.play(3000);
  const next = world.flyTo(HOUSE(), options);
  await page.play(12_000);
  assert.equal(await inTime(next), true);
  assert.equal(heard.sky.at(-1).night, false, "after the start page the first flat brings the day, as before");
  world.dispose();
});

/* The running page */
registerHooks({
  resolve: (specifier, context, next) => (specifier === "../world/index.js" && context.parentURL.includes("/world_bridge.js") ? { url: "data:text/javascript,export const mountWorld = (...all) => globalThis.fix24World(...all);", shortCircuit: true } : next(specifier, context)),
});
let visits = 0;
/** The real page on a stand-in document. Only its own files can be read. mount: its 3D, or none. */
async function visit(t, { mount = () => null } = {}) {
  const made = {}, listeners = {}, meta = { content: "" };
  const classes = () => { const all = new Set(); return { all, add: (c) => all.add(c), remove: (c) => all.delete(c), toggle: (c, on) => (on ? all.add(c) : all.delete(c)) }; };
  const element = () => ({ innerHTML: "", textContent: "", value: "", style: {}, dataset: {}, classList: classes(), focus() {}, setAttribute() {}, addEventListener() {}, append() {}, querySelector: () => null });
  const get = (id) => (made[id] ??= element());
  get("c").hidden = true;
  const document = { body: { className: "", appendChild() {} }, head: element(), activeElement: null, getElementById: get, querySelector: (selector) => (selector.includes("theme-color") ? meta : null), createElement: element, addEventListener: (type, listener) => (listeners[type] = listener) };
  const fetch = async (url) => {
    if (!String(url).startsWith("file:")) throw new Error("no network in this test");
    const body = JSON.parse(readFileSync(new URL(url), "utf8"));
    return { ok: true, status: 200, json: async () => body };
  };
  directory.lines = null;
  AssistantMount.keyed = false;
  for (const [name, value] of Object.entries({ document, fetch, fix24World: mount })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import("../js/ui/dom.js?fix24=" + ++visits);
  t.after(() => connect(null));
  await soon();
  return {
    get, meta, state: () => running.get(), night: () => get("sky").classList.all.has("night"), html: () => get("pages").innerHTML, shown: () => words(get("pages").innerHTML),
    async press(action, id) { listeners.click({ target: { closest: (selector) => (selector === "[data-action]" ? { dataset: { action, id } } : null) } }); await soon(); },
  };
}

// changed by the order of 27 December 2026, D-040: the button opens no panel.
// BH-005, BH-024, BH-082
test("on the page the light button stands over the flat map, turns it to night and back to day, and opens no question", LIMIT, async (t) => {
  assert.doesNotMatch(INDEX + CSS, /#c\[hidden\]~#top \[data-action="?sky"?\]\{display:none\}/, "it can be pressed there");
  const page = await visit(t);
  await page.press("open", "marzahn");
  assert.deepEqual([page.get("c").hidden, page.night(), page.meta.content], [true, false, PAGE], "premise");
  await page.press("sky");
  assert.doesNotMatch(page.html(), /data-action="listen"/);
  assert.deepEqual([page.night(), page.meta.content], [true, NIGHT]);
  await page.press("sky");
  assert.deepEqual([page.night(), page.meta.content], [false, PAGE]);
});

/* 2. The noise bars keep their colour behind the house */

// BH-005, D-023
test("a bar has its side's own colour in every light, and is drawn after the glass and the glow of its house", LIMIT, async (t) => {
  t.after(unstage);
  const { page, world } = await openWorld([{ id: "kreuzberg", name: "K" }]), house = houseIn(page.scene), h = { house: HOUSE().house, g: new T.Group(), layer: null };
  createLayers({ calm: true }).put(h, { noise: [[0, -7, 60, "street"], [0, 7, 40, "yard"], [7, 0, 50, "end"], [-7, 0, null, "end"]] });
  const [bars] = h.layer.g.children, { material } = bars, c = new T.Color();
  assert.deepEqual([0, 1, 2, 3].map((i) => (bars.getColorAt(i, c), "#" + c.getHexString())), ["#ee5a2a", "#3d7bff", "#ffb52e", "#e3e7ee"]);
  assert.equal(material.isMeshBasicMaterial, true, "the blue moon would make a pale bar blue, and the lamp every bar amber");
  assert.deepEqual([material.transparent, material.opacity, material.fog], [true, 1, false], "with the see-through parts, and solid");
  for (const name of ["glass", "lines", "glow", "band"]) assert.ok(bars.renderOrder > house[name].renderOrder, "after the " + name);
  h.layer.tick(1, "yard");
  assert.ok(bars.renderOrder > h.layer.glow.renderOrder, "after the light on a chosen wall");
  assert.deepEqual([material.depthTest, material.depthWrite, bars.castShadow], [true, true, true], "another house in front still hides it, and it stands on the ground");
  const shade = bars.geometry.getAttribute("color"), light = Array.from({ length: shade.count }, (_, i) => shade.getX(i));
  assert.ok(material.vertexColors && Math.max(...light) === 1 && Math.min(...light) >= 0.7 && Math.min(...light) < 0.95, "round, and never far from its colour");
  world.dispose();
});

/* 3. The company answers "Not on offer" in the tour's own scene */
const FAKE = "karlshorst", WARNING = "Don't pay and don't send your ID";
const NOT_OURS = { onList: true, knows: false, name: "Lindenhof Homes" };
const CONSENT = { domain: "lindenhof.example", sentence: "Is flat WS-102 yours?" }, OWNER = { name: "Lindenhof Homes", domain: "lindenhof.example" };
const asked = (fact = "genuine", company = NOT_OURS) => {
  const from = openAsk({ ...createState(), at: FAKE }, { fact, consent: CONSENT, owner: OWNER });
  return company ? siteSaid(from, FAKE, fact, { company }) : from;
};
const flatOf = (state, id = FAKE) => state.flats.find((f) => f.id === id);
const answerOf = (state) => ladderView(state, flatOf(state));
const stopOf = (html) => /<\/header>\s*(<p class="stop">[^]*?<\/p>)/.exec(html)?.[1];

// BH-042
test("the answer that a company does not know the flat stands under the warning of its listing check, in the same words", () => {
  const state = asked(), html = answerOf(state);
  assert.match(words(stopOf(html) ?? ""), new RegExp("^" + WARNING), "first in the panel");
  assert.equal(stopOf(html), stopOf(fitView(openFit(state))), "one wording for both");
  assert.equal(stopOf(answerOf(asked("pets"))), undefined, "only where the panel asks whether the flat is on offer");
  assert.equal(stopOf(answerOf(asked("genuine", null))), undefined, "nobody has said it yet");
  const taken = siteSaid(asked("genuine", null), FAKE, "genuine", { answer: { value: "no", source: "site", by: OWNER.name, date: "2026-12-25" } });
  assert.equal(stopOf(answerOf(taken)), undefined, "a flat that is let is no fraud");
});

// BH-042
test("the red floor stays in the picture while the panel shows that answer, and only then", LIMIT, async () => {
  const signs = [], layers = [], canvas = { hidden: true };
  const known = { flyTo: () => Promise.resolve(true), setFloorSign: (id, floor) => signs.push([id, floor?.colour ?? null]), showLayer: (name) => { layers.push(name); return true; } };
  const mountWorld = (_, { onReady }) => { queueMicrotask(() => onReady({})); return new Proxy({}, { get: (_, name) => known[name] ?? (() => true) }); };
  const bridge = createBridge({ canvas, meta: {}, load: async () => ({ mountWorld }) });
  await inTime(bridge.start(createState()));
  await soon();
  const shown = (state) => { bridge.update(state); return [signs.at(-1), layers.at(-1)]; };
  const red = [FAKE, checkFlat(flatOf(asked())).floor.colour];
  assert.deepEqual(red, [FAKE, "red"], "premise");
  assert.deepEqual(shown(asked()), [red, "ghost"]);
  assert.deepEqual(shown(asked("pets")), [[FAKE, null], "ask"], "another question of the same flat");
  assert.deepEqual(shown(asked()), [red, "ghost"]);
  assert.deepEqual(shown({ ...asked(), panel: null }), [[FAKE, null], null], "the panel is closed");
  // A floor alone is a reason to ask: whatever the company says but "not ours", nothing is red.
  const alone = addText(createState(), "Wohnung\nKaltmiete: 900 €\nWohnfläche: 60 m²\nEtage: 5. OG");
  const id = alone.flats.at(-1).id, high = { ...alone, at: id, flats: alone.flats.map((f) => (f.id === id ? { ...f, city: { house: { value: { floors: 3 }, source: "x", date: "2026-12-25" } } } : f)) };
  assert.equal(checkFlat(flatOf(high, id)).floor.colour, "amber", "premise");
  assert.equal(stopOf(ladderView(openAsk(high, { fact: "genuine", owner: OWNER }), flatOf(high, id))), undefined);
});

// BH-042
test("on the page the company's no does not send the visitor to the panel he is in, and from another question it still does", LIMIT, async (t) => {
  const own = partners.ask;
  t.after(() => { partners.ask = own; });
  const page = await visit(t);
  partners.ask = async ({ refs }) => refs.map((ref) => ({ ref, known: false, as_of: "2026-12-25" }));
  await page.press("open", FAKE);
  await page.press("ask", "genuine");
  await page.press("send");
  assert.match(page.shown(), /Lindenhof Homes does not know flat WS-102\./);
  assert.ok(page.shown().includes(WARNING));
  assert.doesNotMatch(page.shown(), /shows why this matters/);
  await page.press("undo");
  await page.press("ask", "pets");
  await page.press("send");
  assert.match(page.shown(), /does not know flat WS-102\. "Really on offer\?" shows why this matters\./);
});

/* 4. The reason in a ruled-out row */

/** What the rules of page.css give an element of a flat's row. matches: whether one selector means it. The later rule of the same weight wins. */
function styleOf(matches) {
  const found = {}, weight = (s) => (s.match(/[.:][\w-]+/g) ?? []).filter((c) => c !== ":is").length * 100 + (s.match(/(?:^|[ >])[a-z]/g) ?? []).length;
  for (const [, selectors, body] of CSS.replace(/\/\*[^]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) for (const selector of selectors.split(/,(?![^(]*\))/).map((s) => s.trim()).filter(matches)) {
    for (const [key, value] of body.split(";").map((d) => d.split(/:(.*)/)).filter(([, v]) => v)) if (!(found[key]?.weight > weight(selector))) found[key] = { value, weight: weight(selector) };
  }
  return (key) => found[key]?.value;
}
const rgba = (colour) => (colour[0] === "#" ? [...(colour.length === 4 ? [...colour.slice(1)].map((c) => c + c) : colour.slice(1).match(/../g)).map((c) => parseInt(c, 16)), 1] : colour.match(/[\d.]+/g).map(Number));
const over = ([r, g, b, a = 1], under) => [r, g, b].map((c, i) => c * a + under[i] * (1 - a));
const light = (rgb) => rgb.map((c) => c / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [low, high] = [light(a), light(b)].sort((x, y) => x - y); return (high + 0.05) / (low + 0.05); };

// BH-022
test("in a ruled-out row only the place and the rent step back, and every word of it has 4.5 to 1 over the day and over the night", () => {
  const token = Object.fromEntries([...CSS.slice(CSS.indexOf(":root{"), CSS.indexOf("}")).matchAll(/(--[\w]+):([^;]+)/g)].map(([, k, v]) => [k, v]));
  const value = (v) => rgba(v.replace(/var\((--\w+)\)/, (_, name) => token[name]));
  const OUT = String.raw`^\.flat(?:\.out)?(?::first-child)?`, says = (part) => styleOf((s) => new RegExp(OUT + part + "$").test(s));
  const row = styleOf((s) => [".flat", ".out", ".flat.out"].includes(s));
  assert.equal(row("opacity"), undefined, "the row itself is not dimmed");
  const NO = String.raw` (?:\.no|:is\(\.no,\.p\))`, P = String.raw` (?:\.p|:is\(\.no,\.p\))`;
  const reason = says(String.raw` span\.s`), number = says(NO), rent = says(P), month = says(String.raw` \.p small`), name = says(" b");
  assert.deepEqual([reason("font-size"), reason("color"), reason("opacity")], ["17px", "var(--ink)", undefined], "the reason stands in full ink");
  assert.equal(name("color") ?? "var(--ink)", "var(--ink)");
  assert.ok(Number(number("opacity")) < 1 && number("opacity") === rent("opacity"), "the place and the rent step back");
  for (const [sky, behind] of [["day", "#c2c6cc"], ["night", "#050a1f"]]) {
    const ground = over(value(row("background")), over(value(token["--sheet"]), rgba(behind)));
    const at = (style, under = ground) => contrast(over([...value(style("color") ?? "var(--ink)").slice(0, 3), Number(style("opacity") ?? 1)], under), under);
    const dim = (style) => ({ color: style("color"), opacity: rent("opacity") });
    const disc = over([...value(number("background")).slice(0, 3), value(number("background"))[3] * number("opacity")], ground);
    const ratios = { name: at(name), reason: at(reason), rent: at(rent), month: at((key) => dim(month)[key]), number: at(number, disc) };
    for (const [part, ratio] of Object.entries(ratios)) assert.ok(ratio >= 4.5, `${part} by ${sky}: ${ratio.toFixed(2)}`);
  }
});

/* 5. A night figure that is not there */

// BH-004, BH-013, D-018
test("why quiet nights are not compared: still asked, no answer and no figure each have their own words, as in the night panel", () => {
  const start = createState(), figure = (reason) => ({ value: null, source: "Berlin noise map 2022", reason });
  /** Two flats of his own that differ in nothing the ranking knows. */
  const state = (changes) => ({ ...start, at: "list", wants: { quiet: 1 }, flats: ["a", "b"].map((id) => ({ id, name: "Flat " + id, facts: {}, open: [], address: { id, label: "Oranienstraße 25", at: [0, 0] }, city: {}, ...changes })) });
  const cases = {
    "the page is still asking the city of Berlin for the night noise": { asking: true },
    "the city of Berlin did not answer": { city: { noise: figure("the source could not be read") } },
    "the city has no night figure for this house": { city: { noise: figure("no point within 30 m") } },
  };
  for (const [why, changes] of Object.entries(cases)) {
    const first = words(answerTo(state(changes), { kind: "first" }).html), most = words(answerTo(state(changes), { kind: "most", wish: "quiet" }).html);
    assert.ok(first.includes("Quiet nights could not be compared: " + why + "."), first);
    assert.ok(most.includes("Flat a is not compared: " + why + "."), most);
    for (const other of Object.keys(cases)) if (other !== why) assert.ok(!(first + most).includes(other), other);
  }
  const panel = (changes) => words(cityPanel(state(changes).flats[0], "night"));
  assert.match(panel({ asking: true }), /Asking the city of Berlin for the night noise/);
  assert.match(panel(cases["the city of Berlin did not answer"]), /The city of Berlin did not answer\./);
});

// BH-024
test("the houses of the flat map fade out before its four edges, and its own house and its walls never do", () => {
  const css = CSS.replace(/\s+/g, ""), mask = /#skyfiguresvg\{([^}]*mask-image[^}]*)\}/.exec(css)?.[1] ?? "";
  const fades = [...mask.matchAll(/linear-gradient\((?:90deg,)?transparent,#000(\d+)%,#000(\d+)%,transparent\)/g)].map(([, from, to]) => [+from, 100 - to]);
  assert.equal(fades.length, 2, "across and down");
  assert.match(mask, /mask-composite:intersect/, "both at once, so that a corner fades too");
  // The open house reaches at most 1 / 1.8 of the way from the middle to the edge (mapOf), which is 22 % from it.
  for (const [from, to] of fades) assert.ok(from === to && from >= 5 && from <= 20, String([from, to]));
});

// ---- the tour, loaded slowly ----
/** The player on a page of plain functions, whose recorded answers come when free() is called. */
function slowTour() {
  let state = { ...createState(), at: null }, free;
  const swapped = [], said = [], real = async () => "real", outside = { ask: real }, held = new Promise((done) => { free = () => done([structuredClone(RECORD), []]); });
  const element = () => ({ style: { setProperty() {} }, setAttribute() {}, addEventListener() {}, append() {}, focus() {}, contains: () => false });
  const doc = { body: { prepend() {} }, activeElement: null, createElement: element, addEventListener() {}, querySelector: () => null };
  const tour = createTour({
    doc, get: () => state, outside: { partners: outside }, busy: () => false, arriving: () => false, say: (text) => said.push(text), reveal() {}, box: element, tap() {}, type() {}, load: () => held,
    swap: (next) => { swapped.push(next); const was = { state }; state = next.state; return was; },
  });
  return { tour, free, swapped, said, asks: () => outside.ask === real, get: () => state, open: (id) => { state = { ...state, at: id }; } };
}

test("a visitor who opens a sample while the tour is still loading stays there: the tour does not start", LIMIT, async (t) => {
  const page = slowTour();
  t.after(() => page.tour.stop());
  const played = page.tour.play();
  page.open("marzahn");
  const his = page.get();
  page.free();
  await inTime(played);
  assert.deepEqual([page.tour.playing, page.swapped.length, page.said.length], [false, 0, 0]);
  assert.ok(page.asks(), "the page still asks the real sites");
  assert.equal(page.get(), his);
  const stayed = slowTour();
  t.after(() => stayed.tour.stop());
  const other = stayed.tour.play();
  stayed.free();
  await inTime(other);
  assert.equal(stayed.tour.playing, true, "a visitor who waits on the start screen sees it");
});
