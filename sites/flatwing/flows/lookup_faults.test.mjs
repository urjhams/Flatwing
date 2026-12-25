// Faults in how a typed address is read: the district, streets that were refused, extra words and ranges.
// The register below is a stand-in with recorded answers: no network.
import test from "node:test";
import assert from "node:assert/strict";
import { findAddress } from "../js/berlin.js";
import { addText, choose, createState, found } from "../js/ui/store.js";
import { typedForm } from "../js/read_input.js";
import { startView } from "../js/ui/views/start.js";

const LIMIT = { timeout: 5000 };
const house = (str_name, hnr, plz, ort_name, bez_name) => ({ geometry: { type: "Point", coordinates: [393000, 5819000] }, properties: { adressid: `${str_name} ${hnr} ${plz}`, str_name, hnr, plz, ort_name, bez_name, plr_nr: "02100101" } });
const HOUSES = [
  house("Karl-Marx-Allee", 90, "10243", "Friedrichshain", "Friedrichshain-Kreuzberg"),
  house("Oranienstraße", 25, "10999", "Kreuzberg", "Friedrichshain-Kreuzberg"),
  house("Oranienstraße", 12, "10999", "Kreuzberg", "Friedrichshain-Kreuzberg"),
  house("Berliner Straße", 10, "13127", "Französisch Buchholz", "Pankow"),
  house("Berliner Straße", 10, "14169", "Zehlendorf", "Steglitz-Zehlendorf"),
  house("Berliner Straße", 10, "13507", "Tegel", "Reinickendorf"),
  house("Berliner Straße", 10, "13467", "Hermsdorf", "Reinickendorf"),
  house("Berliner Straße", 10, "13187", "Pankow", "Pankow"),
];
const register = async (url) => {
  const filter = new URL(url).searchParams.get("cql_filter");
  const name = /str_name ILIKE '((?:[^']|'')*)'/.exec(filter)[1].replaceAll("''", "'").toLowerCase();
  const hnr = +/hnr=(\d+)/.exec(filter)[1], plz = /plz='(\d+)'/.exec(filter)?.[1];
  return { features: HOUSES.filter(({ properties: p }) => p.str_name.toLowerCase() === name && p.hnr === hnr && (!plz || p.plz === plz)) };
};
/** Type a line on a new page and let the register answer. */
async function typed(text) {
  const state = addText(createState(), text);
  const flat = state.flats.find((f) => f.id === "added-1");
  return flat ? found(state, flat.id, await findAddress(flat.query, register)) : state;
}
const added = (state) => state.flats.find((f) => !f.sample);
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();

// BH-017
test("a district that does not fit the one house asks, and names the house with postcode and district", LIMIT, async () => {
  for (const text of ["Karl-Marx-Allee 90, Neukölln", "Karl-Marx-Allee 90 Neukölln", "Karl-Marx-Allee 90, Berlin-Neukölln", "Karl-Marx-Allee 90, 10243 Neukölln", "90 Karl-Marx-Allee, Neukölln"]) {
    const state = await typed(text);
    assert.equal(added(state), undefined, text);
    assert.equal(state.at, null, text);
    assert.equal(state.notice, "I found Karl-Marx-Allee 90 in 10243 Friedrichshain, not in Neukölln. Take it, or type the address again.", text);
    assert.match(words(startView(state)), /Take Karl-Marx-Allee 90, 10243 Friedrichshain/, text);
  }
});

// BH-017
test("taking the named house opens it, and a typed floor stays with it", LIMIT, async () => {
  for (const [text, floor] of [["Oranienstraße 25, Spandau", undefined], ["Oranienstraße 25, 2. OG, Spandau", 2], ["Oranienstraße 25, EG, Spandau", 0]]) {
    const asked = await typed(text);
    const state = await typed(asked.retry);
    assert.equal(added(state).address.label, "Oranienstraße 25, 10999 Kreuzberg", text);
    assert.equal(added(state).fix?.floor, floor, text);
    assert.equal(state.at, "added-1", text);
  }
});

// BH-017
test("a district that fits narrows several houses to the one in it", LIMIT, async () => {
  const state = await typed("Berliner Straße 10, Pankow");
  assert.equal(added(state).address.label, "Berliner Straße 10, 13187 Pankow");
  assert.equal(state.choices, null);
});

// BH-017
test("a district that fits none of several houses, or none typed, leaves the whole choice", LIMIT, async () => {
  for (const text of ["Berliner Straße 10, Neukölln", "Berliner Straße 10"]) assert.equal((await typed(text)).choices.matches.length, 5, text);
});

test("the district is read after the house number only, and Mitte as a flat's place is none", LIMIT, () => {
  for (const [text, district] of [
    ["Karl-Marx-Allee 90, Neukoelln", "Neukölln"],
    ["Alt-Moabit 5", undefined],
    ["Spandauer Damm 5", undefined],
    ["Oranienstraße 25, 2. OG Mitte", undefined],
    ["Oranienstraße 25, Mitte links", undefined],
  ]) assert.equal(typedForm(text).district, district, text);
});

test("the same address with another district is not the flat that is already waited for", LIMIT, () => {
  const state = addText(createState(), "Karl-Marx-Allee 90, Neukölln");
  const next = addText(state, "Karl-Marx-Allee 90, Friedrichshain");
  assert.equal(next.waiting, "added-2");
});

// BH-003
test("a street with zimmer in its name can be typed", LIMIT, () => {
  for (const text of ["Zimmerstraße 17", "Zimmermannstraße 5", "Zimmererweg 7", "Zimmerstr. 80", "Zimmerstraße 80, 10117 Berlin"]) {
    assert.equal(addText(createState(), text).flats.find((f) => !f.sample)?.query.startsWith("Zimmer"), true, text);
  }
});

// BH-003
test("a pasted listing keeps its address in Zimmerstraße, and a line about rooms is still none", LIMIT, () => {
  const state = addText(createState(), "Schöne Wohnung\nZimmerstraße 80, 10117 Berlin\n2 Zimmer in Haus 3\nKaltmiete: 700 €");
  assert.equal(added(state).query, "Zimmerstraße 80, 10117");
  assert.equal(added(addText(createState(), "Zimmer im Haus 3\nKaltmiete: 700 €")).query, undefined);
});

// BH-003
test("numbered streets, French names and other names of the register are asked of it", LIMIT, () => {
  for (const [text, query] of [
    ["Straße 160 4", "Straße 160 4"],
    ["Straße 160 4, 13158 Berlin", "Straße 160 4, 13158"],
    ["Fußweg 552 5", "Fußweg 552 5"],
    ["Jagen 37 1", "Jagen 37 1"],
    ["Rue du Commandant Jean Tulasne 11", "Rue du Commandant Jean Tulasne 11"],
    ["Zu den sieben Raben 4", "Zu den sieben Raben 4"],
    ["Neben dem Dorfteich 2", "Neben dem Dorfteich 2"],
    ["Platz des Volksaufstandes von 1953 1", "Platz des Volksaufstandes von 1953 1"],
  ]) {
    const flat = added(addText(createState(), text));
    assert.equal(flat?.query, query, text);
    assert.equal(flat.name, query.split(",")[0], text);
  }
});

// BH-017
test("street and number are read out of a line with a house part, a floor, Nr. or Berlin around them", LIMIT, async () => {
  for (const [text, floor] of [
    ["Oranienstraße 25 Hinterhaus", undefined],
    ["Oranienstraße 25 VH", undefined],
    ["Oranienstraße 25, Seitenflügel links, 3. OG", 3],
    ["Oranienstraße Nr. 25", undefined],
    ["Oranienstraße 25 Berlin Kreuzberg 2nd floor", 2],
    ["Oranienstraße 25, Berlin, 4th floor", 4],
    ["Oranienstraße 25 Hinterhaus, 10999 Berlin", undefined],
    ["Oranienstraße25", undefined],
  ]) {
    const state = await typed(text);
    assert.equal(added(state)?.address?.label, "Oranienstraße 25, 10999 Kreuzberg", text);
    assert.equal(added(state).fix?.floor, floor, text);
    assert.equal(added(state).name, "Oranienstraße 25", text);
  }
  assert.equal(added(await typed("Karl-Marx-Allee90")).address.label, "Karl-Marx-Allee 90, 10243 Friedrichshain");
});

test("a word that is left out of the house is said where the house is shown, and other words still are not guessed", LIMIT, async () => {
  assert.equal((await typed("Oranienstraße 25 Hinterhaus")).notice, "Oranienstraße 25, 10999 Kreuzberg: I left out \"Hinterhaus\", the city's register knows the house only.");
  assert.equal((await typed("Oranienstraße 25 VH, 2. OG")).notice, "Oranienstraße 25, 10999 Kreuzberg: I left out \"VH\", the city's register knows the house only.");
  assert.equal((await typed("Oranienstraße 25, 4th floor")).notice, null);
  assert.match((await typed("Oranienstraße 25 Hinterhaus near the park")).notice, /^I read: Oranienstraße 25\. I can't use/);
});

test("a house in another district is still asked about when a house part stands with it", LIMIT, async () => {
  assert.match((await typed("Oranienstraße 25 Hinterhaus, Spandau")).notice, /not in Spandau/);
});

// BH-017
test("a number over 999 is an address the register does not know, not a text without an address", LIMIT, () => {
  for (const text of ["Oranienstraße 9999", "Oranienstraße 1995"]) {
    assert.equal(addText(createState(), text).notice, `I read: ${text}. The city's register does not know this address. Check the street and the number.`, text);
  }
  assert.match(addText(createState(), "Baujahr 1995").notice, /^I can't find an address/);
});

// BH-017
test("of a range of numbers the first is taken, and the house's line says so", LIMIT, async () => {
  for (const [text, range] of [["Oranienstraße 12-14", "12-14"], ["Oranienstraße 12 – 14", "12 – 14"], ["12/14 Oranienstraße", "12/14"]]) {
    const state = await typed(text);
    assert.equal(added(state).address.label, "Oranienstraße 12, 10999 Kreuzberg", text);
    assert.equal(state.notice, `Oranienstraße 12, 10999 Kreuzberg: You typed ${range}, so I took 12.`, text);
  }
  assert.equal((await typed("Oranienstraße 12-14 Hinterhaus")).notice, "Oranienstraße 12, 10999 Kreuzberg: You typed 12-14, so I took 12. I left out \"Hinterhaus\", the city's register knows the house only.");
  assert.equal((await typed("Oranienstraße 12")).notice, null);
  assert.equal(addText(createState(), "Unter den Linden 12-14").flats.at(-1).query, "Unter den Linden 12");
});

test("with several houses the range is said above the choice, and stays when one is chosen", LIMIT, async () => {
  const asked = await typed("Berliner Straße 10-12");
  assert.equal(asked.notice, "You typed 10-12, so I took 10.");
  assert.equal(choose(asked, asked.choices.matches[0].id).notice, "You typed 10-12, so I took 10.");
});

/** The running page over the register above, with a document that is only a stand-in. */
let visits = 0;
async function visit(t) {
  const element = () => ({ innerHTML: "", textContent: "", value: "", classList: { add() {}, remove() {} }, focus() {} });
  const elements = { land: element(), pages: element(), isle: element(), q: element(), go: element() };
  const listeners = {};
  const meta = { content: "" };
  const document = { body: { className: "night land" }, getElementById: (id) => elements[id], querySelector: () => meta, addEventListener: (type, listener) => (listeners[type] = listener) };
  const fetch = async (url) => ({ ok: true, status: 200, json: async () => register(url) });
  for (const [name, value] of Object.entries({ document, navigator: {}, fetch })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import(`../js/ui/dom.js?lookup=${++visits}`);
  const settle = async () => { for (let i = 0; i < 5; i++) await new Promise((done) => setImmediate(done)); };
  return {
    ...elements,
    async add(text) { elements.q.value = text; await listeners.submit({ preventDefault() {} }); await settle(); },
    async press(dataset) { listeners.click({ target: { closest: () => ({ dataset }) } }); await settle(); },
  };
}

// BH-017
test("on the running page, one press takes the house the page named", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add("Karl-Marx-Allee 90, Neukölln");
  assert.equal(page.pages.innerHTML, "", "nothing is opened before the press");
  assert.match(words(page.land.innerHTML), /not in Neukölln\..*Take Karl-Marx-Allee 90, 10243 Friedrichshain/);
  await page.press({ action: "retry" });
  assert.match(page.pages.innerHTML, /data-id="added-2" aria-current="true"/);
  assert.match(words(page.pages.innerHTML), /Karl-Marx-Allee 90, 10243 Friedrichshain/);
});

// BH-017
test("trying without the postcode keeps the typed district, so the other house is still asked about", LIMIT, async () => {
  const missed = await typed("Karl-Marx-Allee 90, 10245 Neukölln");
  assert.equal(missed.retry, "Karl-Marx-Allee 90, Neukölln");
  assert.match((await typed(missed.retry)).notice, /not in Neukölln/);
});
