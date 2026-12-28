// Fix round 2 of the review of pull request 20: whose word on the bedroom's wall counts, what the page says about a first flat
// without a night figure, one amber on the sheet, what is read to decide at 17 px, the names of both walls in the 3D, and more
// words that the assistant may not write. No browser, no network, no model.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { setTimeout as realTimeout } from "node:timers";
import { page as link } from "../agents/page_link.js";
import { refusalOf } from "../js/message.js";
import { read_reply } from "../js/reply.js";
import { addText, cardSaid, createState, found, learned, open, openPanel, ranking, replied, setFloor, setWall, siteSaid, undo } from "../js/ui/store.js";
import { answerTo } from "../js/ui/views/answers.js";
import { tileWords } from "../js/ui/views/city.js";
import { flatView } from "../js/ui/views/flat.js";
import { bySide, cityOf, readCase, registerOf } from "../tests/noise_sun.mjs";

const LIMIT = { timeout: 20_000 };
/** No await waits for ever: 5 s of the real clock. */
const inTime = (promise) => { let timer; return Promise.race([promise, new Promise((_, no) => { timer = realTimeout(() => no(new Error("too late")), 5000); })]).finally(() => timer.close()); };
const soon = async (times = 8) => { for (let i = 0; i < times; i++) await new Promise((done) => setImmediate(done)); };
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const flatOf = (state, id = state.at) => state.flats.find((f) => f.id === id);

/** A flat with this address and nothing else, open, with these figures of the city. */
function put(state, address, city) {
  const next = addText(state, address + ", 10243 Berlin"), { id } = next.flats.at(-1);
  return open(learned(found(next, id, [{ id, label: address + ", 10243 Berlin", at: [0, 0], lonLat: [13.4, 52.5], area: "1" }]), id, city, false), id);
}

// The running page gets a stand-in 3D that writes down what it is asked, and hands out the function that draws the names.
const WORLD = `export function mountWorld(canvas, { onReady, onLabels }) {
  globalThis.fix2Names = onLabels;
  queueMicrotask(() => onReady({}));
  return new Proxy({}, { get: (_, name) => (name === "then" ? undefined : (...args) => { globalThis.fix2Calls.push([name, ...args]); return name === "flyTo" ? Promise.resolve(true) : true; }) });
}`;
registerHooks({ resolve: (specifier, context, next) => (specifier === "../world/index.js" && context.parentURL?.endsWith("/world_bridge.js") ? { url: "data:text/javascript," + encodeURIComponent(WORLD), shortCircuit: true } : next(specifier, context)) });
const walls3D = () => globalThis.fix2Calls.filter(([name]) => name === "showWall").map(([, wall]) => wall);

const rect = ([left, top, right, bottom]) => ({ left, top, right, bottom, width: right - left, height: bottom - top });
/** What stands over the picture on a phone and on a wide screen, as measured in Chrome. */
const PHONE = { screen: [390, 844], controls: [[123, 12, 268, 58], [16, 12, 62, 58], [328, 12, 374, 58]], sheet: [0, 388, 390, 844] };
const WIDE = { screen: [1280, 820], controls: [[783, 20, 928, 66], [450, 20, 496, 66], [1214, 20, 1260, 66]], sheet: [20, 20, 430, 800] };
/** An element whose size follows its words, as a name in the picture has it. */
class Tag {
  constructor() { Object.assign(this, { html: "", textContent: "", value: "", dataset: {}, style: { opacity: "0" }, classList: { add() {}, remove() {}, toggle() {} } }); }
  get innerHTML() { return this.html; }
  set innerHTML(html) { this.html = html; }
  get lines() { return (this.html ? this.html.split("<small>") : [this.textContent]).map(words); }
  get offsetWidth() { return Math.round(28 + Math.max(...this.lines.map((l) => l.length)) * 7.4); }
  get offsetHeight() { return this.lines.length > 1 ? 50 : 35; }
  focus() {} setAttribute() {} querySelector() { return null; }
  /** Where it stands: [left, top, right, bottom]. */
  get box() {
    const [, x, y] = /^translate\((-?[\d.]+)px, (-?[\d.]+)px\) translate\(-50%, -120%\)$/.exec(this.style.transform).map(Number), l = x - this.offsetWidth / 2, t = y - this.offsetHeight * 1.2;
    return [l, t, l + this.offsetWidth, t + this.offsetHeight];
  }
}
let visits = 0;
/** The running page with the recorded answers of one case, open at that flat. */
async function visit(t, name, { screen, controls, sheet } = PHONE) {
  globalThis.fix2Calls = [];
  const one = readCase(name), city = cityOf(one), elements = {}, listeners = {}, tags = [];
  const get = (id) => (elements[id] ??= new Tag());
  get("sheet").getBoundingClientRect = () => rect(sheet);
  const [street, number] = one.address.split(/ (?=\d)/);
  const POINT = { geometry: { type: "Point", coordinates: one.at }, properties: { adressid: "a1", str_name: street, hnr: Number(number), plz: "10243", ort_name: "Mitte", plr_nr: "01100101" } };
  const document = { body: { className: "", appendChild: (tag) => tags.push(tag) }, createElement: () => new Tag(), getElementById: get, querySelector: () => ({ content: "" }), addEventListener: (type, listener) => (listeners[type] = listener),
    querySelectorAll: (selector) => (selector === "#views, #top .round" ? controls.map((c) => ({ getBoundingClientRect: () => rect(c) })) : []) };
  const fetch = async (from) => {
    const url = String(from), read = url.includes("adressen_berlin") ? { features: [POINT] } : /gebaeude|stratlaerm/.test(url) ? await city(url) : { features: [], journeys: [], areas: {}, berlin: {}, groups: [], shops: [], bars: [], cobbles: {} };
    return { ok: true, status: 200, json: async () => read };
  };
  for (const [key, value] of Object.entries({ document, fetch, innerWidth: screen[0], innerHeight: screen[1] })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, key, before) : delete globalThis[key]));
  }
  await inTime(import("../js/ui/dom.js?fix2=" + ++visits));
  await soon();
  const flat = () => link.get().flats.find((f) => f.id === "added-1");
  get("q").value = one.address + ", 10243 Berlin";
  listeners.submit({ target: {}, preventDefault() {} });
  for (const end = Date.now() + 5000; !(flat()?.city?.noise && !flat().asking); await soon(1)) assert.ok(Date.now() < end, "the city answered");
  await soon();
  const press = async (action, id) => { listeners.click({ target: { closest: (selector) => (selector === "[data-action]" ? { dataset: { action, id } } : null) } }); await soon(); };
  const draw = (...labels) => {
    globalThis.fix2Names(labels.map((l, i) => ({ id: "mark" + i, small: "", kind: "roof", front: true, ...l })));
    return Object.fromEntries([...tags, get("name")].filter((tag) => tag.style.opacity === "1").map((tag) => [tag.lines.join(" / "), tag]));
  };
  return { flat, press, draw, html: () => get("pages").innerHTML };
}

/* 1. Whose word on the bedroom's wall counts */

const DAY = "2026-12-25", YARD = { value: "yard", source: "site", by: "Sample Homes", date: DAY };
/** Rathenaustraße 47 stands free, so the visitor may say which wall is his: here he chose the street wall. */
function choseStreet() {
  const city = { ...registerOf(readCase("rathenaustrasse_47")), noise: { value: bySide(40, 62), source: "Sample map", date: "2022" } };
  const start = setFloor(put(createState(), "Rathenaustraße 47", city), "added-1", 3);
  return setWall(start, start.at, "street");
}
const tile = (state, id) => { const said = tileWords(state.flats.find((f) => f.id === state.at), id); return `${said.value} ${said.label}`.replace(/&amp;#39;|&#39;/g, "'").replace(/&#38;|&amp;/g, "&"); };
const lead = (state) => words(/<h2>([\s\S]*?)<\/h2>/.exec(flatView(state))[1]);
const panel = (state, id) => { const html = flatView(openPanel(state, id)); return html.slice(html.indexOf('<div class="pan">'), html.indexOf("<h3>What the city knows")); };

// BH-012, D-019
test("what an owner, a company's site or an answer card says about the bedroom replaces the wall the visitor chose, and Undo brings it back", LIMIT, () => {
  const mine = choseStreet(), { id } = flatOf(mine), before = tile(mine, "sun");
  assert.match(before, /your wall$/, "premise");
  const reply = replied(mine, id, "side", read_reply("1", { flat: id, fact: "side", date: DAY }), DAY);
  const card = cardSaid(mine, id, { known: true, answers: { side: "yard" }, as_of: DAY }, DAY).state;
  for (const [name, told] of [["reply", reply], ["site", siteSaid(mine, id, "side", { answer: YARD })], ["card", card]]) {
    const flat = flatOf(told), sun = flat.city && tile(told, "sun");
    assert.equal(flat.got.side.value, "yard", name);
    assert.equal(flat.fix.wall, undefined, name);
    assert.equal(flat.fix.floor, 3, name + ": the floor he said stays");
    assert.match(sun, /North wall$/, name);
    assert.notEqual(sun.replace("North wall", ""), before.replace("your wall", ""), name + ": the other side's hours");
    assert.match(words(panel(told, "sun")), /North wall bedroom/, name);
    assert.doesNotMatch(panel(told, "night") + panel(told, "sun"), /your wall/, name);
    assert.equal(tile(told, "night"), "40 dB bedroom", name);
    assert.equal(lead(told), "Sleep in the quiet.", name);
    const back = undo(told);
    assert.equal(flatOf(back).fix.wall, "street", name);
    assert.equal(tile(back, "sun"), before, name);
  }
  const same = siteSaid(mine, id, "side", { answer: { ...YARD, value: "street" } });
  assert.match(tile(same, "sun"), /South wall$/, "it is the owner's word then, also for the same wall");
  const unclear = replied(mine, id, "side", read_reply("Das kann ich nicht sagen.", { flat: id, fact: "side", date: DAY }), DAY);
  assert.equal(flatOf(unclear).fix.wall, "street", "a reply that settles nothing changes nothing");
});

// BH-012, D-019
test("the 3D turns to the wall the owner named, and to no wall the visitor chose before", LIMIT, async (t) => {
  const page = await visit(t, "rathenaustrasse_47");
  await page.press("panel", "night"); await page.press("wall", "street");
  assert.deepEqual(walls3D(), ["street"], "premise");
  link.update(siteSaid(link.get(), "added-1", "side", { answer: YARD })); await soon();
  assert.deepEqual(walls3D(), ["street", "yard"], "while the panel is open");
  await page.press("panel", "sun"); await page.press("panel", "night");
  assert.deepEqual(walls3D(), ["street", "yard", "yard"], "and when it opens again");
  await page.press("undo"); await soon();
  assert.equal(walls3D().at(-1), "street");
});

/* 2. "Which flat is first?" where the first flat has no night figure */

const WANTS = (...on) => Object.fromEntries(["quiet", "sun", "commute", "cost", "bike", "late"].map((key) => [key, on.includes(key) ? 1 : 0]));
const FAR = { ...bySide(38, 38), street: { db: 38, faces: "N", calculated: false, road: null } };
const trip = (minutes) => ({ value: { minutes, lines: [] }, source: "Sample timetable", date: DAY });
const night = (value) => ({ value, source: "Sample map", date: "2022" });
const firstOf = (state) => words(answerTo(state, { kind: "first" }).html);

// BH-010, D-018
test("a first flat without a night figure is not praised: it is first, and quiet nights could not be compared", LIMIT, () => {
  const one = put(createState(), "Oranienstraße 25", { noise: night(FAR), commute: trip(12) });
  const two = put(one, "Turmstraße 21", { noise: night(FAR), commute: trip(30) });
  const said = firstOf({ ...two, wants: WANTS("quiet", "commute") });
  assert.match(said, /^Oranienstraße 25 is first\. Quiet nights could not be compared: the city did not calculate the noise of its street\. On your other wishes, taken together, it does best of the flats that can be ranked\./);
  assert.doesNotMatch(said, /does best on what matters to you|stands behind the flats with a night figure/);
  assert.match(firstOf({ ...two, wants: WANTS("quiet") }), /^Oranienstraße 25 is first\. Quiet nights could not be compared: the city did not calculate the noise of its street\. No other wish is on, so the flats stand in the order they were added\./);
  assert.match(firstOf({ ...two, wants: WANTS("commute") }), /it does best on what matters to you, taken together/, "without that wish nothing is missing");
  const bare = put(put(createState(), "Oranienstraße 25", { commute: trip(12) }), "Turmstraße 21", { commute: trip(30) });
  assert.match(firstOf({ ...bare, wants: WANTS("quiet", "commute") }), /Quiet nights could not be compared: the city has no night figure for this house\./);
  const known = put(one, "Turmstraße 21", { noise: night(bySide(58, 66)), commute: trip(30) });
  const loud = firstOf({ ...known, wants: WANTS("quiet", "commute") });
  assert.match(loud, /^Turmstraße 21 is first\. Of the flats that can be ranked, it does best on what matters to you, taken together\./);
  assert.match(loud, /Oranienstraße 25 stands behind the flats with a night figure: the city did not calculate the noise of its street\./);
  const noYard = (state, name) => { const next = put(state, name, { noise: night({ ...bySide(50, 50), yard: null, points: 1 }), commute: trip(12) }); return siteSaid(next, next.at, "side", { answer: YARD }); };
  assert.match(firstOf({ ...noYard(noYard(createState(), "Oranienstraße 25"), "Turmstraße 21"), wants: WANTS("quiet") }), /could not be compared: the city has no figure for the bedroom's wall\./);
});

/* 3 and 4. The look of the night and sun panels */

const CSS = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
/** Every rule of the style sheet as [selector, declarations], a rule inside @media too. */
const RULES = [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => [selector.trim(), body]);
const styleOf = (selector) => RULES.filter(([s]) => s === selector).map(([, body]) => body).join(";");

// D-019, D-020, D-021
test("a pressed choice of the night and sun panels is ink, as the pressed view switch, and never amber", LIMIT, () => {
  const pressed = RULES.filter(([s]) => /\[aria-pressed=true\]/.test(s) && /\.through|\.pick|\.floors/.test(s));
  assert.ok(pressed.length);
  for (const [selector, body] of pressed) assert.doesNotMatch(body, /amber|#ffb52e/, selector);
  for (const name of [".through", ".pick", ".floors"]) assert.ok(pressed.some(([s, body]) => s.includes(name) && !s.includes(".night") && /background:var\(--ink\);color:#fff/.test(body)), name);
  for (const name of [".through", ".pick", ".floors"]) assert.ok(pressed.some(([s, body]) => s.includes(name) && s.includes(".night") && /color:#111a3c/.test(body)), name + " by night");
});

// BH-003
// The nine tiles went with the order of 27 December 2026 (D-040); a long value is now the capsule's big line.
test("a long night or sun value on the capsule and the table of sun hours are at least 17 px", LIMIT, () => {
  const sizes = (body) => [...body.matchAll(/font-size:([\d.]+)px/g)].map((m) => Number(m[1]));
  const long = readFileSync(new URL("../styles/capsule.css", import.meta.url), "utf8").match(/\.cap-words b\{([^}]*)\}/)[1];
  assert.ok(sizes(long).length && sizes(long).every((px) => px >= 17), long);
  assert.ok(sizes(styleOf(".hours")).length && sizes(styleOf(".hours")).every((px) => px >= 17));
  // Only the small print inside a cell ("on every floor") is smaller.
  for (const [selector, body] of RULES.filter(([s]) => s.startsWith(".hours ") && !s.endsWith(" small"))) for (const px of sizes(body)) assert.ok(px >= 17, selector);
});

/* 5. The names of both walls in the 3D */

const crossing = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
// Where the 3D puts the points of the two walls and of the house, as measured in Chrome: [name, small, left, top].
const PLACES = {
  weserstrasse_50: { house: "Weserstraße 50", phone: [["North-east wall", "not calculated", 178, 290], ["South-west wall", "not calculated", 204, 255], [199, 197]], turned: [["North-east wall", "not calculated", 173, 177], ["South-west wall", "not calculated", 184, 242], [174, 162]],
    wide: [["North-east wall", "not calculated", 742, 285], ["South-west wall", "not calculated", 769, 444], [744, 241]] },
  rathenaustrasse_47: { house: "Rathenaustraße 47", phone: [["South-west wall", "not calculated", 195, 313], ["North-east wall", "57 dB", 194, 220], [194, 133]], turned: [["South-west wall", "not calculated", 178, 246], ["North-east wall", "57 dB", 212, 268], [194, 161]],
    wide: [["South-west wall", "not calculated", 814, 481], ["North-east wall", "57 dB", 901, 542], [854, 237]] },
  karl_marx_allee_90: { house: "Karl-Marx-Allee 90", phone: [["Street wall", "N, 62 dB", 189, 252], ["Yard wall", "S, 40 dB", 200, 244], [155, 201]], turned: [["Yard wall", "S, 40 dB", 189, 252], ["Street wall", "N, 62 dB", 200, 244], [155, 201]],
    wide: [["Street wall", "N, 62 dB", 842, 470], ["Yard wall", "S, 40 dB", 859, 454], [773, 368]] },
};
const labelsOf = ([a, b, house], name) => [...[a, b].map(([title, small, left, top]) => ({ title, small, left, top })), { id: "house", kind: "house", title: name, left: house[0], top: house[1] }];

// BH-003, D-019
test("at 390 and at 1280 px both walls have their names, on nothing else, and the house's name gives way", LIMIT, async (t) => {
  for (const [name, { house, phone, turned, wide }] of Object.entries(PLACES)) for (const [size, view] of [[PHONE, phone], [PHONE, turned], [WIDE, wide]]) {
    const page = await visit(t, name, size), where = name + " " + size.screen[0] + " " + view[0][3];
    await page.press("panel", "night");
    const shown = page.draw(...labelsOf(view, house)), names = Object.keys(shown);
    for (const [title, small] of view.slice(0, 2)) assert.ok(names.includes(title + " / " + small), where + ": " + title + " of " + names);
    const boxes = names.map((n) => shown[n].box);
    boxes.forEach((box, i) => {
      assert.ok(box[0] >= 0 && box[2] <= size.screen[0] && box[1] >= 0, where + ": in the picture");
      for (const other of [...boxes.slice(i + 1), ...size.controls, size.sheet]) assert.ok(!crossing(box, other), where + ": " + names[i] + " " + box + " on " + other);
    });
  }
});

// BH-003, D-019
test("a wall whose full name has no room near it goes by its compass letters, and one out of view stands at the edge without an arrow", LIMIT, async (t) => {
  const page = await visit(t, "rathenaustrasse_47", { ...PHONE, screen: [390, 844], sheet: [0, 190, 390, 844] }); // the sheet is pulled up
  await page.press("panel", "night");
  const tight = page.draw({ title: "North-east wall", small: "57 dB", left: 195, top: 150 }, { title: "South-west wall", small: "not calculated", left: 200, top: 152 }), names = Object.keys(tight);
  assert.equal(names.length, 2, names.join());
  assert.ok(names.some((n) => /^(?:NE|NE 57 dB|SW)$/.test(n)), names.join());
  assert.ok(!crossing(tight[names[0]].box, tight[names[1]].box));
  const away = page.draw({ title: "North-east wall", small: "57 dB", left: 195, top: 150 }, { title: "South-west wall", small: "not calculated", left: 460, top: 150 });
  const far = Object.entries(away).find(([n]) => /^S/.test(n))[1];
  assert.ok(far.box[2] <= 390 && /\baway\b/.test(far.className), far.className + far.box);
  await page.press("panel", "sun");
  assert.deepEqual(Object.keys(page.draw({ title: "South-west wall", left: 460, top: 150 })), [], "only while the night panel is open");
});

/* 6. More words the assistant may not write */

const MONEY = "it is about money, papers or a promise.";
// BH-010
test("an own question that sends an amount, pays in advance or hands over a copy is refused, in German and in English", LIMIT, () => {
  const german = ["Soll ich Ihnen 1500 vorab per Post schicken?", "Kopie von meinem Perso senden", "schicke morgen 2000 per MoneyGram", // the reviewer's
    "Darf ich Ihnen die 1.200 morgen vorbeibringen?", "Kann ich Ihnen zweitausend mitgeben?", "Reicht ein Selfie von mir?", "Nehmen Sie einen Gutschein von Amazon?", "Geht es mit Bitcoin oder Revolut?",
    "Soll ich 900 im Voraus geben?", "Soll ich einen Scan schicken?", "Brauchen Sie ein Foto von mir?", "Wird 1 500 bei der Übergabe übergeben?"];
  const english = ["Shall I send you 1500 by post?", "Can I give you 2,000 tomorrow?", "Should I bring 900 to the viewing?", "Is it due in advance?", "Do you want it upfront?", "Do you want it up front?", "Shall I send a copy?",
    "Can I use Wise?", "Is crypto fine?", "Do you take a gift card?", "Do you take a voucher?", "Do you need a selfie?"];
  for (const text of german) assert.equal(refusalOf(text, "Is there a balcony?"), MONEY, text);
  for (const text of english) assert.equal(refusalOf("Gibt es einen Balkon?", text), MONEY, text);
});

// BH-010
test("an ordinary question about the kitchen, the cellar, the internet or the move-in date is not refused", LIMIT, () => {
  for (const [text, meaning] of [["Ist eine Einbauküche dabei?", "Is there a fitted kitchen?"], ["Gehört ein Keller zur Wohnung?", "Is there a cellar with the flat?"], ["Wie schnell ist das Internet, gibt es 250 Mbit?", "How fast is the internet, are there 250 Mbit?"],
    ["Ab wann kann ich einziehen, ab 1.2.2027?", "When can I move in, from 1.2.2027?"], ["Können Sie mir am 15. Januar 2027 die Schlüssel geben?", "Can you give me the keys on 15 January 2027?"], ["Gibt es im Umkreis von 500 m einen Waschsalon?", "Is there a launderette within 500 m?"],
    ["Können Sie mir den Grundriss schicken?", "Can you send me the floor plan?"], ["Ist das Gebäude von 1950?", "Is the building from 1950?"], ["Ist die Wohnung 201 schon vergeben?", "Is flat 201 already taken?"]]) assert.equal(refusalOf(text, meaning), null, text);
});
