// Fix round 2 of the product page: the sound cards, the shops, the plan's credit and place, the tiles' source lines.
import assert from "node:assert/strict";
import { bySide } from "../tests/noise_sun.mjs";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createStep, withPlan } from "../js/ui/plan.js";
import { createState, open, openPanel } from "../js/ui/store.js";
import { flatView } from "../js/ui/views/flat.js";

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const state = (panel, id = "kreuzberg") => openPanel(open(createState(), id), panel);
const panelOf = (s) => {
  const html = flatView(s);
  return html.slice(html.indexOf('class="pan"'), html.indexOf("What the city knows"));
};
const css = readFileSync(new URL("../styles/page.css", import.meta.url), "utf8");

// BH-005, BH-022
test("each wall card of the night noise has a button that offers to play its own figure", () => {
  const buttons = [...panelOf(state("night")).matchAll(/<button [^>]*>.*?<\/button>/g)].map((m) => m[0]).filter((b) => b.includes("listen"));
  assert.equal(buttons.length, 2);
  for (const [i, [id, db]] of [["yard", 39], ["street", 60]].entries()) {
    assert.ok(buttons[i].startsWith(`<button data-action="listen" data-id="${id}" data-db="${db}" aria-pressed="false" aria-label="Listen to the ${id} side, ${db} dB">`), buttons[i]);
    assert.match(buttons[i], /<svg[^>]*fill="currentColor"[^>]*><path d="M8 5\.5v13l11-6\.5z"/);
  }
});

// BH-003, BH-022
// changed by the plan of 2026-12-25, parts N and S (D-019): the two walls are street and yard, not the loudest and the quietest point
test("an added address says yard and street on its sound buttons, not quiet and loud", () => {
  const s = state("night");
  Object.assign(s.flats[0], { id: "added", sample: false, city: { noise: { value: bySide(41, 55), source: "Noise map", date: "2022" } } });
  s.at = "added";
  assert.match(panelOf(s), /data-id="yard" data-db="41"[^>]*aria-label="Listen to the yard side, 41 dB"/);
  assert.match(panelOf(s), /data-id="street" data-db="55"[^>]*aria-label="Listen to the street side, 55 dB"/);
});

// BH-005
test("the groceries panel lists the nearest shops, nearest first, with the source once", () => {
  const panel = panelOf(state("food"));
  const rows = [...panel.matchAll(/<div><i class="no"[^>]*>\d<\/i><span>(.*?)<\/span><b>(\d+) m<\/b><\/div>/g)].map((m) => [m[1], +m[2]]);
  // All four are worked out from sample_places.js, as the map works them out.
  assert.deepEqual(rows, [["Kraut &#38; Rüben, organic", 151], ["Eurogida", 193], ["EDEKA", 203], ["REWE", 236]]);
  assert.equal(panel.match(/OpenStreetMap/g).length, 1);
  assert.match(words(panel), /read 22 Dec 2026/);
});

// BH-003
test("an added address lists the shops its own data holds, nearest first", () => {
  const s = state("food");
  const value = [{ name: "Far Market", metres: 400 }, { name: "Near Market", metres: 90 }];
  Object.assign(s.flats[0], { id: "added", sample: false, city: { shops: { value, source: "Sample extract", date: "2026-11-30" } } });
  s.at = "added";
  assert.match(words(panelOf(s)).replace("Details and source ", ""), /1 Near Market 90 m 2 Far Market 400 m In a straight line\. A demo: Sample extract, 30 Nov 2026/);
});

// BH-006
test("with Rooms open there is one panel, above the city's facts, and the headline stays in the page", () => {
  const s = state("rooms");
  const html = withPlan(flatView(s), s);
  assert.equal(html.match(/class="pan"/g).length, 1);
  assert.ok(html.indexOf('id="planstep"') < html.indexOf("What the city knows"));
  // Lead's ruling of 28 December 20:52: the headline stays in the page, a plain summary too. A low screen hides that one from view (capsule.css).
  assert.match(html, /class="lead"/);
  const plain = { ...state("rooms"), at: "marzahn" };
  assert.match(withPlan(flatView(plain), plain), /class="lead"/);
  const shut = state(null);
  assert.match(withPlan(flatView(shut), shut), /class="lead"/);
});

const P2 = readFileSync(new URL("./../tests/fixtures/plans/p2.jpg", import.meta.url));
const until = async (done) => {
  for (let i = 0; i < 100 && !done(); i++) await new Promise((r) => setTimeout(r, 5));
};
async function mounted() {
  const listeners = {}, bottom = { innerHTML: "" };
  const step = createStep({
    load: async () => ({ mountPlanStep: () => ({ bottom, setSize() {} }) }),
    box: () => ({ addEventListener: (type, listener) => (listeners[type] = listener) }),
    onFlat: () => {},
  });
  await step.show({ replaceChildren() {} }, createState().flats[0]);
  return { listeners, bottom };
}

// BH-006
test("the sample plan P2 is shown with its author and licence, chosen or dropped", async () => {
  for (const [type, event] of [["change", (file) => ({ target: { files: [file] } })], ["drop", (file) => ({ target: {}, dataTransfer: { files: [file] } })]]) {
    const { listeners, bottom } = await mounted();
    listeners[type](event(new Blob([P2])));
    await until(() => bottom.innerHTML);
    assert.match(bottom.innerHTML, /class="src"/, type);
    assert.match(words(bottom.innerHTML), /Plattenbau P2.*Martin Püschel, Wikimedia Commons.*CC BY-SA 3\.0/, type);
    assert.match(bottom.innerHTML, /creativecommons\.org\/licenses\/by-sa\/3\.0/, type);
  }
});

// BH-006
test("another picture gets no credit, also when it has the same size", async () => {
  const { listeners, bottom } = await mounted();
  listeners.change({ target: { files: [new Blob([P2])] } });
  await until(() => bottom.innerHTML);
  listeners.change({ target: { files: [new Blob([new Uint8Array(P2.length)])] } });
  await until(() => !bottom.innerHTML);
  assert.equal(bottom.innerHTML, "");
  listeners.change({ target: {} }); // a field without a file says nothing about the picture
  assert.equal(bottom.innerHTML, "");
});

// BH-022
test("the groceries source and date stand in its panel, not on its tile", () => {
  assert.match(flatView(state("food")), /<small class="src"><span class="who" data-who="page">This page:<\/span> computed from OpenStreetMap, read 22 Dec 2026<\/small>/);
  assert.doesNotMatch(flatView(state(null)), /<small class="src">|aria-label="Groceries: [^"<]*OpenStreetMap/);
});
