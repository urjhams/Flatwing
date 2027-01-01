// A typed street that is nearly right: "Did you mean", street names while typing, a wrong postcode and the streets
// only the index can tell are streets. The register below is a stand-in: no network. The street index is the baked file.
//
//   js/ui/store.js    didYouMean(state, streets); addText(state, text, { streets }); found() with a moved postcode
//   js/ui/suggest.js  streetsFor(text, streets), createSuggest({ doc, load, win }), loadStreets(get)
//   js/ui/dom.js      fields and buttons, on the running page
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { findAddress } from "../js/berlin.js";
import { readList } from "../js/streets.js";
import { addText, createState, didYouMean, found, isQuestion, learned } from "../js/ui/store.js";
import { createSuggest, loadStreets, streetList, streetsFor } from "../js/ui/suggest.js";
import { startView } from "../js/ui/views/start.js";

const LIMIT = { timeout: 5000 };
const BAKED = JSON.parse(readFileSync(new URL("../data/baked/streets.json", import.meta.url), "utf8"));
const STREETS = readList(BAKED);
const house = (str_name, hnr, plz, ort_name) => ({ geometry: { type: "Point", coordinates: [393000, 5819000] }, properties: { adressid: `${str_name} ${hnr} ${plz}`, str_name, hnr, plz, ort_name, plr_nr: "02100101" } });
const HOUSES = [
  house("Karl-Marx-Allee", 90, "10243", "Friedrichshain"),
  house("Oranienstraße", 25, "10999", "Kreuzberg"),
  house("Leipziger Straße", 47, "10117", "Mitte"),
  house("Schloßstraße", 7, "13507", "Tegel"),
  house("Schloßstraße", 7, "14059", "Charlottenburg"),
  house("Platz 764", 1, "12527", "Grünau"),
];
const register = async (url) => {
  const filter = new URL(url).searchParams.get("cql_filter");
  const name = /str_name ILIKE '((?:[^']|'')*)'/.exec(filter)[1].toLowerCase();
  const hnr = +/hnr=(\d+)/.exec(filter)[1], plz = /plz='(\d+)'/.exec(filter)?.[1];
  const like = new RegExp(`^${name.split("%").join(".*")}$`);
  return { features: HOUSES.filter(({ properties: p }) => like.test(p.str_name.toLowerCase()) && p.hnr === hnr && (!plz || p.plz === plz)) };
};
/** Type a line with the index there, and let the register answer. */
async function typed(text, streets = STREETS) {
  const state = didYouMean(addText(createState(), text, { streets }), streets);
  const flat = state.flats.find((f) => f.id === "added-1");
  return flat ? didYouMean(found(state, flat.id, await findAddress(flat.query, register)), streets) : state;
}
const added = (state) => state.flats.find((f) => !f.sample);
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const labels = (state) => state.meant?.map((m) => m.label);

// BH-017
test("one close name is asked as a question, and nothing is opened before the tap", LIMIT, async () => {
  for (const [text, meant] of [
    ["karl marx alle 90", "Karl-Marx-Allee 90"],
    ["Karl-Marks-Allee 90", "Karl-Marx-Allee 90"],
    ["Karl-Marx-Alle 90", "Karl-Marx-Allee 90"],
  ]) {
    const state = await typed(text);
    assert.equal(state.notice, `I read: ${text}. Did you mean ${meant}?`, text);
    assert.deepEqual(labels(state), [meant], text);
    assert.equal(added(state), undefined, text);
    assert.equal(state.at, null, text);
    const html = startView(state);
    assert.match(html, /<button type="button" data-action="meant" data-id="0">Karl-Marx-Allee 90<\/button>/, text);
    assert.equal(added(await typed(state.meant[0].text)).address.label, "Karl-Marx-Allee 90, 10243 Friedrichshain");
  }
});

// BH-017
test("umlauts written out and a missing letter in str find the street", LIMIT, async () => {
  assert.deepEqual(labels(await typed("Koepenicker Str. 10")).slice(0, 1), ["Köpenicker Straße 10"]);
  assert.deepEqual(labels(await typed("Oranienstrase 25")).slice(0, 1), ["Oranienstraße 25"]);
});

// BH-017
test("several close names give at most three buttons, the closest first, with districts where a name is in more than one", LIMIT, () => {
  const small = readList({ districts: ["Mitte", "Tegel"], streets: ["Gartenstraße", "Gartenstraße", "Marienstraße", "Garbenstraße", "Gärtnerstraße", "Kartenstraße"].map((name, i) => [name, String(i), [i % 2], [10115]]) });
  const state = didYouMean(found(addText(createState(), "Gartenstrase 4", { streets: small }), "added-1", []), small);
  assert.equal(state.notice, "I read: Gartenstrase 4. Did you mean one of these?");
  assert.equal(state.meant.length, 3);
  assert.deepEqual(state.meant[0], { label: "Gartenstraße 4", where: "Mitte, Tegel", text: "Gartenstraße 4" });
  assert.equal(state.meant[1].where, "");
  assert.match(startView(state), /Gartenstraße 4<small>Mitte, Tegel<\/small>/);
});

test("the typed district, postcode and floor stay with the name that is meant", LIMIT, async () => {
  assert.equal((await typed("Oranienstrase 25, 2. OG, 10999")).meant[0].text, "Oranienstraße 25, 2. OG, 10999");
  assert.equal((await typed("Oranienstrase 25, Kreuzberg")).meant[0].text, "Oranienstraße 25, Kreuzberg");
});

test("no close name, a question, a name or a budget: today's answer stays", LIMIT, async () => {
  const none = await typed("Xylophonquatschweg 3");
  assert.equal(none.meant, null);
  assert.match(none.notice, /does not know this address\. Check the street and the number\.$/);
  for (const text of ["Can I have 2", "Herrn Marx 90", "Budget 900", "Oranienstraße 9999"]) assert.equal((await typed(text)).meant, null, text);
  // Without the index the page says what it always said, and can offer the name once the index is there.
  const before = addText(createState(), "karl marx alle 90");
  assert.match(before.notice, /^I can't find an address/);
  assert.equal(didYouMean(before, null), before);
  assert.deepEqual(labels(didYouMean(before, STREETS)), ["Karl-Marx-Allee 90"]);
});

test("the buttons stay while the city's figures arrive, and go with the next action", LIMIT, async () => {
  const state = await typed("karl marx alle 90");
  assert.deepEqual(labels(learned(state, "marzahn", {}, false)), ["Karl-Marx-Allee 90"]);
  assert.equal(addText(state, "Turmstr. 21").meant, null);
});

test("with a key, a misspelled address is not sent to the assistant as a question", LIMIT, () => {
  assert.equal(isQuestion(createState(), "karl marx alle 90", STREETS), false);
  assert.equal(isQuestion(createState(), "is it quiet?", STREETS), true);
});

// BH-003
test("a street the index holds is a street, a line it does not hold is still refused", LIMIT, async () => {
  for (const text of ["Platz 764 1", "Platz des 9. November 1989 4", "Plaza San Rafael del Sur 2"]) {
    assert.equal(added(addText(createState(), text)), undefined, `${text} without the index`);
    assert.ok(added(addText(createState(), text, { streets: STREETS }))?.query, text);
  }
  for (const text of ["Herrn Müller 4", "Budget 900", "Warmmiete 700 €"]) assert.equal(added(addText(createState(), text, { streets: STREETS }))?.query, undefined, text);
});

// BH-017
test("a wrong postcode opens the house and names the right one", LIMIT, async () => {
  const state = await typed("Oranienstraße 25, 10997");
  assert.equal(state.notice, "I read: Oranienstraße 25, 10997. The register has it under 10999.");
  assert.equal(added(state).address.label, "Oranienstraße 25, 10999 Kreuzberg");
  assert.equal("asked" in added(state).address, false);
  assert.equal(state.at, "added-1");
  const several = await typed("Schloßstraße 7, 10115");
  assert.equal(several.notice, "I read: Schloßstraße 7, 10115. The register does not have it under 10115, so choose the house.");
  assert.equal(several.choices.matches.length, 2);
  assert.equal((await typed("Oranienstraße 25, 10999")).notice, null);
});

test("a wrong postcode and a district that does not fit: nothing is guessed", LIMIT, async () => {
  const state = await typed("Oranienstraße 25, 10997 Spandau");
  assert.equal(added(state), undefined);
  assert.match(state.notice, /does not know this address with the postcode 10997/);
});

test("the list has at most five names, each once with its districts, and none for a question, a link or a listing", () => {
  assert.deepEqual(streetsFor("Oranienstr", STREETS)[0], { name: "Oranienstraße", where: "Kreuzberg" });
  const castle = streetsFor("Schloßstr", STREETS);
  assert.ok(castle.length <= 5);
  assert.equal(castle.filter((s) => s.name === "Schloßstraße").length, 1);
  assert.match(castle[0].where, / and \d+ more$/);
  for (const text of ["Or", "Can I bring my cat", "is Oranienstraße", "is it quiet?", "https://example.com/flat", "Oranienstraße 25", "Schöne Wohnung: 2 Zimmer", "x".repeat(80)]) assert.deepEqual(streetsFor(text, STREETS), [], text);
  assert.deepEqual(streetsFor("Oranienstr", null), []);
  // Questions that resemble a street's name: only the filter for questions keeps them out.
  for (const text of ["Is Isar", "Wer"]) assert.deepEqual(streetsFor(text, STREETS), [], text);
});

/** A document, a field and its form, only as far as the list needs them. */
function stage({ room = 800, top = 200 } = {}) {
  const element = () => {
    const attributes = {};
    return { attributes, children: [], style: {}, hidden: false, innerHTML: "", textContent: "", setAttribute: (n, v) => (attributes[n] = v), removeAttribute: (n) => delete attributes[n], append(...made) { this.children.push(...made); } };
  };
  const body = element();
  const doc = { body, createElement: element };
  const form = { getBoundingClientRect: () => ({ left: 20, width: 350, top, bottom: top + 60 }) };
  const field = { ...element(), value: "", closest: () => form, focus() { this.focused = true; }, setSelectionRange(a) { this.cursor = a; }, isConnected: true };
  const win = { innerHeight: room };
  const parts = () => {
    const [box, said] = body.children;
    const [list, note] = box.children;
    return { box, list, note, said };
  };
  const press = (key, target = field) => {
    const event = { key, target, prevented: false, preventDefault() { this.prevented = true; } };
    return { taken: suggest.key(event), event };
  };
  const suggest = createSuggest({ doc, load: () => loadStreets(async () => BAKED), win });
  const type = (value) => {
    field.value = value;
    suggest.input(field);
  };
  return { suggest, field, parts, press, type, body };
}

test("the field is a combobox: arrows move, Enter chooses and writes the street, Escape closes", LIMIT, async () => {
  const { suggest, field, parts, press, type } = stage();
  await suggest.focus(field);
  assert.equal(field.attributes.role, "combobox");
  assert.equal(field.attributes["aria-controls"], "street-list");
  assert.equal(field.attributes["aria-expanded"], "false");
  type("Oranienstr");
  const { box, list, note, said } = parts();
  assert.equal(box.hidden, false);
  assert.equal(field.attributes["aria-expanded"], "true");
  assert.match(list.innerHTML, /role="option" aria-selected="false" data-action="pick-street" data-id="0"><b>Oranienstraße<\/b><small>Kreuzberg<\/small>/);
  assert.match(said.textContent, /^\d streets?\. Use the arrow keys\.$/);
  assert.equal(box.style.top, "268px");
  assert.equal(press("Enter").taken, false, "with no row chosen Enter sends the box");
  press("ArrowDown");
  assert.equal(field.attributes["aria-activedescendant"], "street-0");
  press("ArrowUp");
  assert.match(field.attributes["aria-activedescendant"], /^street-\d$/);
  press("ArrowDown");
  const { taken, event } = press("Enter");
  assert.equal(taken && event.prevented, true);
  assert.equal(field.value, "Oranienstraße ");
  assert.equal(field.cursor, field.value.length);
  assert.equal(note.textContent, "Add the house number.");
  assert.equal(field.attributes["aria-expanded"], "false");
  suggest.input(field);
  assert.equal(box.hidden, false, "the hint stays until something else is typed");
  type("Oranienstraße 2");
  assert.equal(box.hidden, true);
  type("Oranienstr");
  press("Escape");
  assert.equal(box.hidden, true);
  assert.equal(field.attributes["aria-activedescendant"], undefined);
  type("Oranienstr");
  suggest.pick(0);
  press("Escape");
  assert.equal(box.hidden, true, "Escape closes the hint too");
});

test("the list closes on blur and redraw, keeps the field's focus on a press, and goes above a keyboard", LIMIT, async () => {
  const { suggest, field, parts, type } = stage({ room: 500, top: 400 });
  await suggest.focus(field);
  type("Oranienstr");
  const { box } = parts();
  assert.equal(box.style.top, "auto");
  assert.equal(box.style.bottom, "108px");
  suggest.place();
  let prevented = false;
  suggest.hold({ target: { closest: () => box }, preventDefault: () => (prevented = true) });
  assert.equal(prevented, true);
  suggest.blur(field);
  assert.equal(box.hidden, true);
  type("Oranienstr");
  suggest.redrawn();
  assert.equal(box.hidden, false);
  field.isConnected = false;
  suggest.redrawn();
  assert.equal(box.hidden, true);
  type("Leipziger");
  assert.equal(box.hidden, true, "a field that is gone has no list");
  suggest.close();
});

test("the index is fetched once and kept; a failed fetch is asked again", LIMIT, async () => {
  const fresh = await import("../js/ui/suggest.js?fresh");
  let asked = 0;
  assert.equal(await fresh.loadStreets(async () => { asked++; throw new Error("offline"); }), null);
  assert.equal(fresh.streetList(), null);
  const get = async (url) => { asked++; assert.match(String(url), /data\/baked\/streets\.json$/); return BAKED; };
  const [a, b] = await Promise.all([fresh.loadStreets(get), fresh.loadStreets(get)]);
  assert.equal(asked, 2);
  assert.equal(a, b);
  assert.equal(fresh.streetList(), a);
  assert.ok(streetList() === null || streetList().length > 10000);
});

/** The running page over the register above, with a document that is only a stand-in. */
let visits = 0;
async function visit(t) {
  const element = () => ({ innerHTML: "", textContent: "", value: "", hidden: false, style: {}, children: [], dataset: {}, classList: { add() {}, remove() {} }, focus() {}, setAttribute() {}, removeAttribute() {}, append(...made) { this.children.push(...made); } });
  const elements = { land: element(), pages: element(), isle: element(), q: { ...element(), id: "q" }, go: element(), meant: element() };
  const listeners = {};
  const meta = { content: "" };
  const body = { ...element(), className: "night land" };
  const document = { body, createElement: element, getElementById: (id) => elements[id], querySelector: () => meta, addEventListener: (type, listener) => (listeners[type] = listener) };
  const fetched = [];
  const fetch = async (url) => {
    fetched.push(String(url));
    return { ok: true, status: 200, json: async () => (String(url).includes("streets.json") ? BAKED : register(url)) };
  };
  for (const [name, value] of Object.entries({ document, navigator: {}, fetch })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import(`../js/ui/dom.js?forgiving=${++visits}`);
  const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((done) => setImmediate(done)); };
  const prevented = { preventDefault() {} };
  return {
    ...elements, body, fetched, listeners,
    async add(text) { elements.q.value = text; await listeners.submit(prevented); await settle(); },
    async press(dataset) { listeners.click({ target: { closest: () => ({ dataset }) } }); await settle(); },
    async focus() { listeners.focusin({ target: elements.q }); await settle(); },
    type(value) { elements.q.value = value; listeners.input({ target: elements.q }); },
    key(key) { listeners.keydown({ key, target: elements.q, preventDefault() {} }); },
  };
}

// The page's own copy of the index is shared by every visit of this file: this one comes first.
test("on the running page the index is not fetched until it is needed, then the tap looks the meant address up", LIMIT, async (t) => {
  const page = await visit(t);
  assert.deepEqual(page.fetched, []);
  await page.add("Karl-Marks-Allee 90");
  assert.equal(page.fetched.filter((u) => u.includes("streets.json")).length, streetList() ? 0 : 1);
  assert.match(words(page.land.innerHTML), /I read: Karl-Marks-Allee 90\. Did you mean Karl-Marx-Allee 90\?/);
  assert.equal(page.pages.innerHTML, "");
  await page.press({ action: "meant", id: "0" });
  assert.match(words(page.pages.innerHTML), /Karl-Marx-Allee 90, 10243 Friedrichshain/);
  assert.equal(page.meant.innerHTML, "");
});

test("on the running page the start box lists streets, and Enter or a tap writes one without sending", LIMIT, async (t) => {
  const page = await visit(t);
  await page.focus();
  page.type("Oranienstr");
  const box = page.body.children[0];
  assert.match(box.children[0].innerHTML, /Oranienstraße/);
  page.key("ArrowDown");
  page.key("Enter");
  assert.equal(page.q.value, "Oranienstraße ");
  assert.equal(page.go.textContent, "Search");
  page.type("Leipziger");
  await page.press({ action: "pick-street", id: "0" });
  assert.match(page.q.value, /^Leipziger .* $/);
  page.type("Oranienstr");
  page.listeners.focusout({ target: page.q });
  assert.equal(box.hidden, true);
  page.listeners.mousedown({ target: { closest: () => null }, preventDefault: () => assert.fail("only the list holds the focus") });
  page.listeners.scroll({ target: {} });
  assert.equal(page.fetched.filter((u) => u.includes("adressen")).length, 0, "no keystroke leaves the device");
});

// A field that another part of the page adds says data-suggest="street".
test("on a screen with a flat open, the box at the bottom gets no list, a street field does, and buttons stand by the box", LIMIT, async (t) => {
  const page = await visit(t);
  await page.press({ action: "open", id: "marzahn" });
  await page.focus();
  page.type("Oranienstr");
  assert.equal(page.body.children.length, 0);
  const field = { dataset: { suggest: "street" }, value: "Oranienstr", setAttribute() {}, removeAttribute() {}, closest: () => null };
  page.listeners.focusin({ target: field });
  for (let i = 0; i < 20; i++) await new Promise((done) => setImmediate(done));
  assert.match(page.body.children[0].children[0].innerHTML, /Oranienstraße/);
  await page.add("karl marx alle 90");
  assert.match(page.meant.innerHTML, /data-action="meant" data-id="0">Karl-Marx-Allee 90/);
});
