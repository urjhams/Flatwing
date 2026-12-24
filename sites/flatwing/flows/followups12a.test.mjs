// Follow-up fixes after the last review round of pull request 12. No network and no browser.
import test from "node:test";
import assert from "node:assert/strict";
import * as kept from "../js/world/kept.js";
import { startView } from "../js/ui/views/start.js";
import { elsewhere, lookupAddress } from "../js/berlin.js";
import { addText, createState, dropWaiting, failed, found, open, undo } from "../js/ui/store.js";

const LIMIT = { timeout: 5000 };
const listing = (...lines) => ["Schöne Wohnung", ...lines, "Kaltmiete: 700 €", "Wohnfläche: 60 m²", "Zimmer: 2"].join("\n");

// BH-017, BH-040 (D-009: any Berlin flat works)
test("a city name or a five-digit number outside an address never refuses a listing", LIMIT, () => {
  for (const line of [
    "Ausflüge ins Grüne, Potsdam", "Nur 2, 10000 Schritte zum See", "S-Bahn nach Potsdam", "Blick bis Potsdam", "Mit der Bahn schnell in Leipzig, Dresden",
    "Zur Arbeit pendeln Sie nach, München", "Nur 3, 15000 Bücher in der Bücherei", "Schon 2, 20000 Gäste",
  ]) {
    assert.equal(elsewhere(line), null, line);
    const state = addText(createState(), listing(line));
    assert.ok(state.flats[3], line);
    assert.doesNotMatch(state.notice ?? "", /Berlin only/, line);
  }
});

// BH-017
test("a text that names Berlin or one of its districts is never refused", LIMIT, () => {
  for (const named of ["Berlin", "Wohnen in Neukölln", "Nahe Prenzlauer Berg"]) {
    const state = addText(createState(), listing(named, "Büro: Hauptstr. 3, 80331 München"));
    assert.ok(state.flats[3], named);
    assert.doesNotMatch(state.notice ?? "", /Berlin only/, named);
  }
});

// BH-017
test("a line that reads as an address outside Berlin is still refused, typed or in a listing", LIMIT, async () => {
  for (const address of ["Musterstraße 5, 14467 Potsdam", "Hauptstr. 3, 80331 München", "Zeil 5, 60313 Frankfurt", "Hauptstraße, 80331 München", "Anschrift: 80331 München", "D-80331 München", "Am Markt 2, München", "Hauptstr 3, München"]) {
    for (const text of [address, listing(address)]) {
      const state = addText(createState(), text);
      assert.match(state.notice ?? "", /Berlin only/, text);
      assert.equal(state.flats.length, 3, text);
    }
    assert.match((await lookupAddress(address, async () => ({ features: [] }))).reason, /Berlin only/, address);
  }
});

const ADDRESS = "Karl-Marx-Allee 90";
const AT = { id: "k90", label: "Karl-Marx-Allee 90, 10243 Friedrichshain", district: "Friedrichshain", area: "021001", at: [393000, 5819000], lonLat: [13.44, 52.52] };
const added = (state) => state.flats.filter((f) => !f.sample);
/** Go, leave the start screen, come back, Go again. */
const twice = () => {
  const first = addText(createState(), ADDRESS);
  const back = open(open(open(first, "marzahn"), "list"), null);
  return { first, second: addText(dropWaiting(back), ADDRESS) };
};

// BH-004 (D-012)
test("Go again for an address that is still looked up waits for the same flat: one flat", LIMIT, () => {
  const { first, second } = twice();
  assert.equal(added(second).length, 1);
  assert.equal(second.waiting, first.waiting);
  const state = found(second, second.waiting, [AT]);
  assert.equal(added(state).length, 1);
  assert.equal(state.at, first.waiting, "and it opens");
  assert.equal(added(undo(state)).length, 0);
});

// BH-004 (D-012), BH-016
test("a failed look-up of an address the visitor left, or waits for again, leaves no flat", LIMIT, () => {
  const { first, second } = twice();
  const left = open(addText(createState(), ADDRESS), "marzahn");
  for (const state of [failed(second, first.waiting), failed(left, first.waiting)]) {
    assert.equal(added(state).length, 0);
    assert.equal(state.history.length, 0);
  }
  const there = failed(open(first, first.waiting), first.waiting);
  assert.equal(added(there)[0]?.offline, true, "the flat that is open stays and says why");
});

// BH-004 (D-012), BH-017
test("Go again for an address with two matches opens the question which one is meant", LIMIT, () => {
  const first = addText(createState(), ADDRESS);
  const two = found(open(first, "marzahn"), first.waiting, [AT, { ...AT, id: "k90b" }]);
  const again = addText(open(two, null), ADDRESS);
  assert.equal(added(again).length, 1);
  assert.equal(again.at, first.waiting);
  assert.equal(again.choices?.matches.length, 2);
});

/** The browser's cache, in memory. */
function storage() {
  const entries = new Map(), cache = { match: async (key) => entries.get(key)?.clone(), put: async (key, reply) => void entries.set(key, reply), keys: async () => [...entries.keys()], delete: async (key) => entries.delete(key) };
  return { entries, has: async () => true, open: async () => cache, delete: async () => (entries.clear(), true) };
}
const DAY = 86_400_000, HOUSES = { centre: [1, 2], date: "2026-12-24", rows: [] };

// No behavior in BEHAVIORS.md fits: what the browser keeps of a visit.
test("houses older than 30 days are deleted when the cache is read or asked whether it holds any", LIMIT, async () => {
  const uses = { read: (store, now) => kept.read("near", "9-9", { store, now }), holds: (store, now) => kept.holds({ store, now }) };
  for (const [name, use] of Object.entries(uses)) {
    const store = storage(), now = 100 * DAY;
    await kept.write("near", "1-2", HOUSES, { store, now: now - 31 * DAY });
    await kept.write("near", "3-4", HOUSES, { store, now: now - 31 * DAY });
    await kept.write("far", "5-6", HOUSES, { store, now: now - 31 * DAY });
    await kept.write("near", "7-8", HOUSES, { store, now: now - 31 * DAY });
    assert.equal(store.entries.size, 4, "writes of the same day keep each other");
    await use(store, now - 2 * DAY);
    assert.equal(store.entries.size, 4, `${name}: 29 days old is kept`);
    await use(store, now);
    assert.equal(store.entries.size, 0, name);
  }
  assert.equal(await kept.holds({ store: storage() }), false);
});

// No behavior in BEHAVIORS.md fits: what the browser keeps of a visit.
test("the start screen says under the address box how long looked-up houses are kept", LIMIT, () => {
  const html = startView(createState());
  const said = /Looked-up houses are kept in this browser for 30 days\./;
  assert.match(html.replace(/<[^>]*>/g, " "), said);
  assert.doesNotMatch(html, /Start over/, "a fresh start has no such button, so no sentence names it");
  assert.ok(html.indexOf('id="q"') < html.search(said) && html.search(said) < html.indexOf('id="key-line"'));
});
