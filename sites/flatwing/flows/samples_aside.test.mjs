// The three samples are listed only while the visitor has no flat of his own (D-014).
import test from "node:test";
import assert from "node:assert/strict";
import { askAll } from "../js/ask_all.js";
import { connect } from "../agents/page_link.js";
import { registerActions } from "../agents/site-actions.js";
import { addText, answer, createState, found, learned, listed, open, openQuestions, partnerSaid, ranking, removeFlat, startOver, undo, onAll } from "../js/ui/store.js";
import { flatView, tabs } from "../js/ui/views/flat.js";
import { listView } from "../js/ui/views/list.js";
import { allView } from "../js/ui/views/all.js";
import { createBridge } from "../js/ui/world_bridge.js";
import { test as waiting } from "../../../scripts/waiting.mjs";
import { atViewing, noMessage } from "./viewing.mjs";

/** The prepared message and its tool go (BH-274): what is asked of a message holds only while there is one. */
const MESSAGES = (() => { const names = new Set(); registerActions({ register: (a) => names.add(a.name) }); return names.has("write_message"); })();

const SAMPLES = ["kreuzberg", "karlshorst", "marzahn"];
const NAMES = /Kreuzberg|Karlshorst|Marzahn|WS-10\d/;
const HOUSE = { id: "h1", label: "Oranienstraße 25, 10999 Berlin", district: "Kreuzberg", at: [1, 1], lonLat: [13.4, 52.5], area: "01" };
const LISTING = "2-Zimmer-Wohnung\nLeipziger Straße 47, 10117 Berlin\nKaltmiete 900 €\nWohnfläche 60 m²";
const OWNERS = [{ domain: "lindenhof.example", name: "Lindenhof Homes", agent: true }];
// The samples' own listings name Lindenhof Homes (js/ui/samples.js), as dom.js hands them to askAll.
const listings = (flats) => Object.fromEntries(flats.map((f) => [f.id, f.text]));

// The smallest ground the 3D can build a house from.
const AT = [392000, 5820000];
const square = (x) => [[x - 8, -8], [x + 8, -8], [x + 8, 8], [x - 8, 8]].map(([e, n]) => [AT[0] + e, AT[1] + n]);
const GROUND = { centre: AT, outline: square(0), floors: 4, street: [0, -1], around: [{ outline: square(40), floors: 3 }] };
const BUILT = { house: { value: { floors: 4, outline: [GROUND.outline], around: GROUND.around, ground: GROUND }, source: "register", date: "2026-12-24" } };

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const ids = (state) => ranking(state).map((r) => r.id);
/** An address typed on the start screen, and the register has found the house. */
const address = (state = createState(), text = "Oranienstraße 25, 10999 Berlin") => {
  const asked = addText(state, text);
  return found(asked, asked.waiting, [HOUSE]);
};
const list = (state) => open(state, "list");
const note = (state) => words(/<div class="note">(.*?)<\/div>/s.exec(listView(state))?.[1] ?? "");
const tabNames = (state) => [...tabs(state).matchAll(/<i>([^<]*)<\/i><span>([^<]*)</g)].map((m) => `${m[1]} ${m[2]}`);

test("with no flat of his own the three samples are listed, as before", () => {
  const state = list(createState());
  assert.deepEqual(listed(state).map((f) => f.id), SAMPLES);
  assert.equal(ids(state).length, 3);
  assert.equal(tabNames(state).length, 3);
  assert.doesNotMatch(listView(state), /Show the samples|Hide the samples|first flat/);
});

test("an address that is still looked up leaves the samples, and so does one the register does not know", () => {
  const asked = addText(createState(), "Oranienstraße 25, 10999 Berlin");
  assert.equal(listed(asked).length, 4);
  const not = found(asked, asked.waiting, []);
  assert.deepEqual(listed(not).map((f) => f.id), SAMPLES);
});

test("a found address, a pasted listing and a map pin each take the samples out of the tabs, the ranking and All flats", () => {
  for (const state of [address(), addText(createState(), LISTING), found(addText(createState(), "https://maps.google.com/?q=52.5,13.4"), "added-1", [HOUSE])]) {
    assert.deepEqual(listed(state).map((f) => f.id), ["added-1"]);
    assert.deepEqual(ids(state), ["added-1"]);
    assert.equal(tabNames(state).length, 1);
    assert.match(tabNames(state)[0], /^1 /, "his flats are numbered from 1");
    assert.ok(openQuestions(state).every((q) => q.flat === "added-1"));
    const page = listView(list(state)).replace(/<p class="src setline">.*?<\/p>/s, "").replace(/<details class="samples">.*/s, "");
    assert.doesNotMatch(page, NAMES);
  }
});

// BH-026
waiting("BH-026: Ask all reaches no sample that left the list: no card, no flat number, and his own flat has the question to check at the viewing", async () => {
  const before = await askAll(createState().flats, "pets", { owners: OWNERS, listings: listings(createState().flats) });
  assert.deepEqual(before.cards[0]?.refs, ["WS-101", "WS-102"], "the demo asks the company about its two, the third gets a message");
  // His flat with a listing gets the message. One with only an address needs the listing first (D-015).
  for (const [mine, says] of [[addText(createState(), LISTING), /Leipziger Straße 47/], [address(), /Oranienstraße 25.*needs the listing/]]) {
    const state = list(mine);
    const after = await askAll(state.flats, "pets", { owners: OWNERS, listings: listings(state.flats) });
    assert.deepEqual(after.cards, []);
    const shown = allView(onAll(state, { id: 1, fact: "pets", fixed: true, cards: after.cards, notes: [], declined: [] }));
    assert.doesNotMatch(shown, NAMES);
    assert.match(words(shown), says);
    noMessage(shown);
    const own = state.flats.find((f) => f.id === "added-1");
    if (own.text) atViewing(flatView(open(state, "added-1")), /pets|cat|dog/i);
  }
});

test("an answer box opened on the samples is gone once they leave the list", () => {
  const asked = onAll(list(createState()), { id: 1, fact: "pets", fixed: true, cards: [{ domain: "lindenhof.example", name: "Lindenhof Homes", refs: ["WS-101"], sentence: "x" }], notes: [], declined: [] });
  const state = address(open(asked, null));
  assert.equal(state.all, null);
});

test("All flats says that the samples left, and one button shows them and hides them again", () => {
  let state = list(address());
  assert.match(words(listView(state)), /The three samples left your list when you added a flat of your own\. Show the samples/);
  state = open(state, "samples");
  assert.equal(state.at, "list");
  assert.equal(listed(state).length, 4);
  assert.equal(tabNames(state).length, 4);
  assert.equal((listView(state).match(/<button class="flat[ "]/g) ?? []).length, 4);
  assert.match(words(listView(state)), /The three samples are back in your list\. Hide the samples/);
  assert.deepEqual(state.flats.filter((f) => f.sample).map((f) => f.ref), ["WS-101", "WS-102", "WS-103"], "shown again, they can be asked about");
  state = open(state, "samples");
  assert.equal(listed(state).length, 1);
});

test("a second flat of his own takes shown samples out again", () => {
  const state = addText(open(list(address()), "samples"), LISTING);
  assert.deepEqual(listed(state).map((f) => f.id), ["added-1", "added-2"]);
});

test("opening a sample from the start while he has flats of his own shows the samples", () => {
  const state = open(open(address(), null), "marzahn");
  assert.equal(state.at, "marzahn");
  assert.equal(listed(state).length, 4);
  assert.match(tabNames(state).join(), /Marzahn/);
  assert.match(words(listView(list(state))), /Hide the samples/);
});

test("a flat found after the visitor went to a sample is listed beside the samples he is looking at", () => {
  const asked = addText(createState(), "Oranienstraße 25, 10999 Berlin");
  const state = found(open(asked, "kreuzberg"), "added-1", [HOUSE]);
  assert.equal(state.at, "kreuzberg");
  assert.equal(listed(state).length, 4);
});

test("his cheaper flat is called the cheapest without counting a sample that left", () => {
  const listing = (number, warm) => `Turmstraße ${number}\n10559 Berlin\nWarmmiete: ${warm} €\nWohnfläche: 50 m²`;
  const state = addText(addText(createState(), listing(21, 900)), listing(22, 1500));
  assert.match(words(flatView(open(state, "added-1"))), /The cheapest\./, "Marzahn at 700 € is not compared");
});

// BH-018
test("BH-018: Undo of the added flat, removing it and Start over each bring the samples back", () => {
  const added = addText(createState(), LISTING);
  for (const state of [undo(added), removeFlat(added, "added-1"), startOver(open(address(), "samples"))]) {
    assert.deepEqual(listed(state).map((f) => f.id), SAMPLES);
    assert.deepEqual(state.flats.map((f) => f.ref), ["WS-101", "WS-102", "WS-103"]);
  }
});

test("with one flat of his own the card says that it is the first flat and offers to add another", () => {
  const byAddress = list(address());
  assert.equal(note(byAddress), "Oranienstraße 25 is your first flat. Add the listing text to see rent and checks, or add a second flat and I will rank them.");
  // D-041: the offer to add another is the button of the row, not a second card.
  assert.match(listView(byAddress), /<nav class="tabs"(?:(?!<\/nav>)[^])*data-action="add-flat"/);
  assert.doesNotMatch(listView(byAddress), /class="addrow"/);
  assert.doesNotMatch(words(listView(byAddress)), /could change|in first place/);
  assert.match(note(list(addText(createState(), LISTING))), /is your first flat\. Add a second flat and I will rank them\.$/);
});

test("two flats, or one sample left, keep the question card", () => {
  assert.match(note(list(addText(address(), LISTING))), /could change which flat is in first place/);
  const one = list(removeFlat(removeFlat(createState(), "karlshorst"), "marzahn"));
  assert.doesNotMatch(note(one), /first flat/);
});

// BH-314: registering belongs to one flat. All flats keeps the first flat card and has no "Moving in?" step.
test("under the first flat card All flats has no registration step, also once a group was chosen (BH-314)", () => {
  const registered = { ...address(), after: { group: "eu", activity: "student" } };
  const state = list(registered);
  assert.match(note(state), /first flat/);
  assert.doesNotMatch(listView(state), /Moving in\?|id="group"|data-action="register"/);
});

function actions(state) {
  const running = { state, get: () => running.state, update: (next) => (running.state = next) };
  connect(running);
  const made = new Map();
  registerActions({ register: (a) => made.set(a.name, a) });
  return (name, args) => made.get(name).execute(args);
}

test("an agent reads and asks all of the listed flats only", async (t) => {
  t.after(() => connect(null));
  const run = actions(address());
  const read = await run("get_comparison");
  assert.deepEqual(read.ranking.map((r) => r.id), ["added-1"]);
  assert.ok(read.questions.every((q) => q.flat === "added-1"));
  const bare = await run("ask_all", { fact: "pets" });
  assert.deepEqual(bare.messages ?? [], [], "D-015: only an address, so no message");
  assert.match(bare.sent, /^Nothing was sent\. Oranienstraße 25 has only an address/);
  const listed = await actions(addText(createState(), LISTING))("ask_all", { fact: "pets" });
  if (MESSAGES) assert.deepEqual(listed.messages.map((m) => m.flat), ["added-1"]);
});

test("an agent that names a sample reaches it with its number, and showing it brings the samples back", async (t) => {
  t.after(() => connect(null));
  const run = actions(address());
  const reached = await run("ask_owner", { flat: "kreuzberg", fact: "pets" });
  assert.equal(reached.ok, true);
  if (MESSAGES) assert.match(JSON.stringify(reached), /WS-101/); // its number stands in the message
  assert.equal((await run("show_on_map", { flat: "kreuzberg", property: "night" })).ok, true);
  assert.equal((await run("get_comparison")).ranking.length, 4);
});

test("when nothing is open about his one flat, the card sends him to see it, without talk of first place", () => {
  const state = list(answer(addText(createState(), LISTING), "added-1", { genuine: "yes" }, "test"));
  assert.match(note(state), /^Go and see it: Leipziger Straße 47/);
  assert.doesNotMatch(note(state), /first place/);
});

waiting("BH-025 the note of the win names the list Check at the viewing", () => {
  const state = list(answer(addText(createState(), LISTING), "added-1", { genuine: "yes" }, "test"));
  assert.match(note(state), /^Go and see it: Leipziger Straße 47.*Check at the viewing/);
});

async function world(state) {
  const calls = [], labels = [];
  let options;
  const stand = new Proxy({}, { get: (_, name) => (name === "then" ? undefined : (...args) => (calls.push([name, ...args]), name === "flyTo" ? Promise.resolve(true) : true)) });
  const canvas = { hidden: true };
  const bridge = createBridge({ canvas, meta: {}, onLabels: (l) => labels.push(l), load: async () => ({ mountWorld: (_, o) => ((options = o), queueMicrotask(o.onReady), stand) }) });
  await bridge.start(state);
  await new Promise((done) => setImmediate(done));
  return { bridge, canvas, calls, labels, name: (list) => options.onLabels(list) };
}

test("the City view of All flats marks no house of a sample that left the list", async () => {
  const { bridge, canvas, labels, name } = await world(createState());
  const sample = open(createState(), "kreuzberg");
  bridge.update(sample);
  bridge.update(list(sample));
  assert.equal(canvas.hidden, false, "with the samples listed, the city marks one");
  const mine = list(address(sample));
  bridge.update(mine);
  assert.equal(canvas.hidden, true, "his flat has no house in 3D, and the sample's is not marked for it");
  name([{ id: "house", title: "Kreuzberg" }]);
  assert.deepEqual(labels.at(-1), []);
  bridge.update(open(mine, "samples"));
  assert.equal(canvas.hidden, false);
});

test("the City view goes to his own house when the samples are hidden after a look at one", async () => {
  const { bridge, canvas, calls } = await world(createState());
  const mine = learned(address(), "added-1", BUILT, false);
  bridge.update(mine);
  const sample = open(mine, "kreuzberg");
  bridge.update(sample);
  bridge.update(list(sample));
  calls.length = 0;
  bridge.update(open(list(sample), "samples"));
  assert.equal(calls.find(([name]) => name === "flyTo")?.[1].id, "added-1");
  assert.equal(canvas.hidden, false);
});
