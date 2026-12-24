// Review findings on the page's actions: every property of show_on_map shows something, and address_facts stays small.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerActions } from "../agents/site-actions.js";
import { ADDRESS_FACTS } from "../agents/address_facts.js";
import { connect } from "../agents/page_link.js";
import { addText, createState, found } from "../js/ui/store.js";
import { withPlan } from "../js/ui/plan.js";
import { flatView } from "../js/ui/views/flat.js";
import { createBridge } from "../js/ui/world_bridge.js";
import { showOf } from "../js/world/shows.js";

const PROPERTIES = ["night", "sun", "rooms", "trip", "groceries", "kitas", "safety", "parks", "cost"]; // SPEC section 4
const actions = new Map();
registerActions({ register: (a) => actions.set(a.name, a) });
const soon = () => new Promise((done) => setImmediate(done));

async function page(state = createState()) {
  const layers = [];
  const world = new Proxy({}, { get: (_, name) => (name === "then" ? undefined : (...args) => { if (name === "showLayer") layers.push(args); return name === "flyTo" ? Promise.resolve(true) : true; }) });
  const bridge = createBridge({ canvas: { hidden: true }, meta: { content: "" }, load: async () => ({ mountWorld: (_, { onReady }) => { queueMicrotask(() => onReady({})); return world; } }) });
  await bridge.start(state);
  await soon();
  connect({ get: () => state, update: (next) => { state = next; bridge.update(state); } });
  return {
    layers,
    state: () => state,
    html: () => withPlan(flatView(state), state),
    show: async (flat, property) => actions.get("show_on_map").execute({ flat, property }),
  };
}

// BH-005
test("every property of show_on_map that answers ok shows something, on the page or in the 3D", async (t) => {
  t.after(() => connect(null));
  for (const property of PROPERTIES) {
    const p = await page();
    const out = await p.show("kreuzberg", property);
    assert.equal(out.ok, true, property);
    const [name, places] = p.layers.at(-1) ?? [];
    const inWorld = Boolean(name && showOf(name, { at: [0, 0], top: 20 }, places));
    const onPage = p.html().includes('class="pan"');
    assert.ok(inWorld || onPage, `${property}: nothing on the page and nothing in the 3D (panel ${p.state().panel})`);
    if (property === "parks" || property === "cost") assert.ok(inWorld, `${property} is drawn by the 3D`);
  }
});

// BH-005
test("parks and costs of a flat without a 3D house are refused, not claimed to be shown", async (t) => {
  t.after(() => connect(null));
  const house = { id: "a1", label: "Turmstraße 21, 10559 Mitte", at: [389000, 5820000], lonLat: [13.34, 52.52], area: "011001" };
  const p = await page(found(addText(createState(), "Turmstraße 21, 10559 Berlin"), "added-1", [house]));
  for (const property of ["parks", "cost"]) {
    const before = p.state();
    const out = await p.show("added-1", property);
    assert.equal(out.ok, false, property);
    assert.ok(out.reason.length > 10);
    assert.equal(p.state(), before, "a refusal changes nothing");
  }
  assert.equal((await p.show("added-1", "night")).ok, true);
});

// BH-020
test("address_facts is small enough for one model call: the latest year of the groups the page shows, and Berlin", async (t) => {
  const table = JSON.parse(readFileSync(new URL("../data/baked/crime.json", import.meta.url), "utf8"));
  const area = "011001";
  const before = globalThis.fetch;
  t.after(() => (globalThis.fetch = before));
  globalThis.fetch = async (url) => {
    const u = String(url);
    const body = u.endsWith("crime.json") ? table : u.includes("journeys") ? { journeys: [] }
      : { features: u.includes("adressen_berlin") ? [{ geometry: { type: "Point", coordinates: [389000, 5820000] }, properties: { adressid: "a1", str_name: "Turmstraße", hnr: 21, plz: "10559", ort_name: "Mitte", plr_nr: `${area}01` } }] : [] };
    return { ok: true, status: 200, json: async () => body };
  };
  const out = await ADDRESS_FACTS.execute({ address: "Turmstraße 21, 10559 Berlin" });
  const { safety } = out;
  assert.ok(JSON.stringify(safety).length < 2000, `safety has ${JSON.stringify(safety).length} characters`);
  assert.ok(JSON.stringify(out).length < 4000, `the whole answer has ${JSON.stringify(out).length} characters`);
  const robbery = table.groups.indexOf("Straßenraub, Handtaschen-raub");
  for (const [who, years] of [["area", table.areas[area].years], ["berlin", table.berlin]]) {
    const figure = safety[who];
    assert.ok(figure.source.length > 5 && figure.date, who);
    assert.equal(figure.value.year, 2025, who);
    assert.equal(figure.value.street_robbery, years[2025][robbery], who);
    assert.equal(figure.value.break_ins, years[2025][table.groups.indexOf("Wohnraumeinbruch")], who);
    assert.equal(figure.value.bike_theft, years[2025][table.groups.indexOf("Fahrraddiebstahl")], who);
    assert.deepEqual(figure.value.street_robbery_by_year, Object.fromEntries(Object.entries(years).map(([y, row]) => [y, row[robbery]])), who);
  }
  assert.equal(safety.area.value.name, table.areas[area].name);
  assert.match(safety.counted, /police area/);
});

// BH-020
test("address_facts keeps the reason when the police table has no figure", async (t) => {
  const before = globalThis.fetch;
  t.after(() => (globalThis.fetch = before));
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.endsWith("crime.json")) return { ok: false, status: 404, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => (u.includes("journeys") ? { journeys: [] } : { features: u.includes("adressen_berlin") ? [{ geometry: { type: "Point", coordinates: [389000, 5820000] }, properties: { adressid: "a2", str_name: "Turmstraße", hnr: 22, plz: "10559", ort_name: "Mitte", plr_nr: "01100101" } }] : [] }) };
  };
  const { safety } = await ADDRESS_FACTS.execute({ address: "Turmstraße 22, 10559 Berlin" });
  assert.equal(safety.area.value, null);
  assert.ok(safety.area.reason);
});
