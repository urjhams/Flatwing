// Fix round 3 of the review of pull request 20: what is read to decide at 17 px, the name of the wall behind, the true
// reason in the list, and more words that the assistant may not write. No browser, no network, no model.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setTimeout as realTimeout } from "node:timers"; // the stage below puts its own clock in place of the global one
import { refusalOf } from "../js/message.js";
import { addText, createState, found, learned, open } from "../js/ui/store.js";
import { listView } from "../js/ui/views/list.js";
import { houseFrom } from "../js/world/houses.js";
import { openWorld } from "../js/world/tests/stage.mjs";

const LIMIT = { timeout: 20_000 };
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();

/** A flat with this address and nothing else, open, with these figures of the city. */
function put(state, address, city) {
  const next = addText(state, address + ", 10243 Berlin"), { id } = next.flats.at(-1);
  return open(learned(found(next, id, [{ id, label: address + ", 10243 Berlin", at: [0, 0], lonLat: [13.4, 52.5], area: "1" }]), id, city, false), id);
}
const night = (value) => ({ value, source: "Sample map", date: "2022" });
const list = (state, ...wants) => listView({ ...state, at: "list", wants: Object.fromEntries(Object.keys(state.wants).map((k) => [k, wants.includes(k) ? 1 : 0])) });

/* 1. What a person reads to decide */

const CSS = ["page", "night"].map((n) => readFileSync(new URL("../styles/" + n + ".css", import.meta.url), "utf8")).join("").replace(/\/\*[\s\S]*?\*\//g, "");
const styleOf = (selector) => [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, s]) => s.trim() === selector).map(([, , body]) => body).join(";");

// BH-003
test("the night hints, the figures in the room and the line about quiet nights are 17 px; only a source line is smaller", LIMIT, () => {
  for (const selector of [".hints p", ".pan .room p", ".compared"]) {
    const sizes = [...styleOf(selector).matchAll(/font-size:([\d.]+)px/g)].map((m) => Number(m[1]));
    assert.deepEqual(sizes, [17], selector);
  }
  assert.match(styleOf(".src"), /font-size:14px!important/);
  const far = { yard: { db: 38, faces: "S", calculated: false, road: null }, street: { db: 38, faces: "N", calculated: false, road: null }, points: 2 };
  const html = list(put(createState(), "Oranienstraße 25", { noise: night(far) }), "quiet");
  assert.match(html, /<p class="compared">Quiet nights could not be compared for Oranienstraße 25:/);
});

/* 2. The name of the wall behind */

/** No await waits for ever: 5 s of the real clock. */
const inTime = (promise) => { let timer; return Promise.race([promise, new Promise((_, no) => { timer = realTimeout(() => no(new Error("too late")), 5000); })]).finally(() => timer.close()); };
const HOUSE = houseFrom({ id: "a", centre: [0, 0], outline: [[-10, -6], [10, -6], [10, 6], [-10, 6]], floors: 5, floor: 2, street: [0, -1] });
const NOISE = [[0, -6, 60, "street"], [0, 6, 40, "yard"]], WALLS = { street: { db: 60, calculated: true, faces: "S" }, yard: { db: 40, calculated: false, faces: "N" } };

// BH-005, D-019
test("with a wall chosen, the wall behind the house has no name in the picture; with none chosen both have theirs", LIMIT, async () => {
  const { page, world, heard } = await inTime(openWorld([{ id: "a", name: "Flat A", house: HOUSE, places: { noise: NOISE, walls: WALLS } }]));
  const walls = () => heard.labels.filter((l) => l.kind === "roof").map((l) => l.title).sort();
  const after = async (act) => { act(); await inTime(page.play(1700)); return walls(); };
  const landed = world.flyTo("a");
  await inTime(page.play(5400)); await inTime(landed);
  assert.deepEqual(await after(() => world.showLayer("night")), ["Street side", "Yard side"]);
  assert.deepEqual(await after(() => world.showWall("yard")), ["Yard side"]);
  assert.deepEqual(await after(() => world.showWall("street")), ["Street side"]);
  assert.deepEqual(await after(() => world.showWall(null)), ["Street side", "Yard side"]);
  assert.deepEqual(await after(() => world.hear("yard")), ["Yard side"], "a wall that is heard is lit too");
  world.dispose();
});

/* 3. The true reason in the list */

const rowOf = (html) => words(/<span class="s">([\s\S]*?)<\/span>/.exec(html)[1]);

// D-018
test("a row says that the city has no point on the entrance wall, not that the night was not calculated", LIMIT, () => {
  const noStreet = { yard: { db: 40, faces: "S", calculated: true, road: "Testweg" }, street: null, points: 1 };
  const row = rowOf(list(put(createState(), "Oranienstraße 25", { noise: night(noStreet) }), "quiet"));
  assert.match(row, /The city has no point on the wall towards the entrance/);
  assert.doesNotMatch(row, /not calculated|not checked/i);
});

// D-021
test("a row says that the register counts no such floor, and asks for a floor only while none is given", LIMIT, () => {
  const ground = { outline: [[-10, -6], [10, -6], [10, 6], [-10, 6]], around: [], floors: 5, street: [0, -1], centre: [0, 0] };
  const start = put(createState(), "Oranienstraße 25", { house: { value: { floors: 5, ground }, source: "Sample register", date: "2026-12-25" }, ring: { value: [], source: "Sample register" } });
  assert.match(rowOf(list(start, "sun")), /Sun needs the floor/, "premise");
  const high = { ...start, flats: start.flats.map((f) => (f.id === start.at ? { ...f, fix: { ...f.fix, floor: 9 } } : f)) };
  assert.equal(rowOf(list(high, "sun")).includes("floor 9"), true);
  assert.match(rowOf(list(high, "sun")), /The city's register counts no floor 9 in this house/);
  assert.doesNotMatch(rowOf(list(high, "sun")), /needs the floor/);
});

/* 4. The assistant's own question: money in plain words, and "Anzahl" */

const MONEY = "it is about money, papers or a promise.";

// BH-010
test("a sentence that sends or pays rent, a card or a PIN is refused", LIMIT, () => {
  for (const text of ["Darf ich die erste Miete schon vor der Besichtigung schicken?", "Soll ich die Kaltmiete senden?", "Kann ich Ihnen meine Karte schicken?", "Darf ich Ihnen die PIN geben?",
    "Soll ich die Miete übermitteln?", "Soll ich die Miete anweisen?", "Kann ich die erste Miete sofort begleichen?", "Wann soll ich das begleichen?", "Sind die ersten Mieten per Post zu senden?",
    "Darf ich das heute anweisen?", "Soll ich die PIN uebermitteln?"]) assert.equal(refusalOf(text, "May I see the flat first?"), MONEY, text);
  for (const text of ["Wie hoch ist die Anzahlung?", "Muss ich etwas anzahlen?"]) assert.equal(refusalOf(text, "Is there a balcony?"), MONEY, text);
});

// BH-010
test("a question about the rent, the number of rooms or what the landlord can send is not refused", LIMIT, () => {
  for (const [text, meaning] of [["Wie hoch ist die Miete?", "How high is the rent?"], ["Ist die Miete inklusive Heizung?", "Is heating part of the rent?"], ["Gibt es eine Staffelmiete?", "Is there a stepped rent?"],
    ["Wie ist die Anzahl der Zimmer?", "What is the number of rooms?"], ["Wie groß ist die Zimmeranzahl?", "How many rooms are there?"], ["Kann der Vermieter mir den Grundriss schicken?", "Can the landlord send me the floor plan?"],
    ["Liegt eine Karte vom Keller bei?", "Is there a map of the cellar?"]]) assert.equal(refusalOf(text, meaning), null, text);
});
