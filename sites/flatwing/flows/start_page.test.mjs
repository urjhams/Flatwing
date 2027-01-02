// The rows of the start page on the running page (dom.js on a stand-in document): "Send it", a file's row and its
// floor plan, and what ends a running read. No file is read and no site is asked: both are stand-ins.
import { seams } from "./bh_26_seams.mjs";
import { registerHooks } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";
import { LISTING, visit } from "./bh_26_page.mjs";

const { createState } = await import("../js/ui/store.js");
const { fileRow, putInBox, search } = await import("../js/ui/rows.js");

const ADDRESS = "Karl-Marx-Allee 90, 10243 Berlin";
const READ = { facts: { address: ADDRESS, rent: 700, size: 64.5, rooms: 2 }, unsure: {}, streets: [], why: null };

// The plan step's module is not in the source tree: the deploy copies it.
registerHooks({
  resolve: (specifier, context, next) => (specifier.endsWith("/plan-reader/ui/plan_step.js")
    ? { url: `data:text/javascript,${encodeURIComponent("export const mountPlanStep = (...a) => globalThis.__planStep(...a);")}`, shortCircuit: true }
    : next(specifier, context)),
});
const globals = (t, values) => {
  for (const [name, value] of Object.entries(values)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
};
const drop = (page, ...names) => page.fire("drop", { target: page.byId("land"), dataTransfer: { types: ["Files"], files: names.map((name) => ({ name })) }, preventDefault() {} });

test("Send it on an owner's card sends the flat number to that site and opens WS-101 (BH-268, BH-014)", async (t) => {
  const asked = [];
  const page = await visit(t, { lanes: { askPeer: async (line, name, args) => (asked.push([line.domain, name, args]), { units: [{ ref: "WS-101", known: true, as_of: "2026-12-31" }] }) } });
  page.byId("q").value = "https://lindenhof-2zx.pages.dev/?flat=WS-101";
  await page.search();
  assert.match(page.shown(), /Ask Lindenhof Homes\?/);
  assert.deepEqual(asked, [], "nothing is sent before the visitor agrees");
  await page.press("row-send", "row-1");
  assert.equal(asked.length, 1);
  assert.deepEqual(asked[0].slice(1), ["check_unit", { refs: ["WS-101"] }]);
  assert.match(asked[0][0], /lindenhof/);
  await page.press("see-flat", "kreuzberg"); // BH-280: the flat's page opens on "See this flat"
  assert.match(page.byId("pages").innerHTML, /data-id="kreuzberg" aria-current="true"/, "the sample WS-101 is open");
  assert.doesNotMatch(page.byId("land").innerHTML, /Ask Lindenhof Homes/);
});

test("Search on a file's row makes a flat with the file's facts (BH-267, BH-271)", async () => {
  const flown = await search(fileRow(createState(), "expose.pdf", { ...READ, plan: null }));
  const flat = flown.flats.find((f) => f.id === flown.flying);
  assert.equal(flat.sample, undefined);
  assert.match(flat.text, /Karl-Marx-Allee 90/);
  assert.deepEqual([flat.rent, flat.size], [700, 64.5]);
  assert.deepEqual(flown.rows, []);
});

test("a dropped file's floor plan reaches the Rooms step of its flat (BH-256)", async (t) => {
  const plan = { data: new Uint8ClampedArray(16), width: 2, height: 2 };
  const loaded = [];
  seams(t, { readFlatFile: async () => ({ ...READ, plan }) });
  globals(t, {
    __planStep: () => ({ setSize() {}, load: async (blob, how) => loaded.push([blob, how]) }),
    ImageData: class { constructor(data) { this.data = data; } },
    OffscreenCanvas: class {
      getContext() { return { putImageData: (image) => (this.data = image.data) }; }
      async convertToBlob() { return { blobOf: this.data }; }
    },
  });
  const page = await visit(t);
  page.byId("pages").querySelector = (s) => (s === "#planstep" ? { replaceChildren() {} } : null);
  await drop(page, "expose.pdf");
  await page.search();
  await page.press("see-flat", "added-1"); // BH-280
  await page.press("panel", "rooms");
  assert.deepEqual(loaded, [[{ blobOf: plan.data }, { kind: "scan" }]]);
});

test("Stop, removing the row and Start over each end the running read (BH-252)", async (t) => {
  const signals = [];
  seams(t, { readFlatFile: (real, file, { signal }) => (signals.push(signal), new Promise(() => {})) });
  const page = await visit(t);
  await drop(page, "a.pdf", "b.pdf", "c.pdf");
  const ended = () => signals.map((s) => s.aborted);
  assert.deepEqual(ended(), [false, false, false]);
  await page.press("stop", "row-1");
  assert.deepEqual(ended(), [true, false, false]);
  await page.press("remove-row", "row-2");
  assert.deepEqual(ended(), [true, true, false]);
  await page.press("restart");
  assert.deepEqual(ended(), [true, true, true]);
});

const NO_ADDRESS = { rent: 700, size: 64.5, rooms: 2 };

test("a typed address joins the one file row that lacks its address (BH-254)", async () => {
  const state = putInBox(fileRow(createState(), "expose.pdf", { ...READ, facts: NO_ADDRESS }), ADDRESS);
  assert.deepEqual(state.rows.map((r) => [r.label, r.opens]), [["expose.pdf", true]]);
  const flown = await search(state);
  const flat = flown.flats.find((f) => f.id === flown.flying);
  assert.match(flat.text, /Karl-Marx-Allee 90/);
  assert.deepEqual([flat.rent, flat.size], [700, 64.5]);
  assert.deepEqual(flown.rows, []);
});

test("with no file row that lacks an address, the typed address is its own row (BH-270)", () => {
  const state = putInBox(fileRow(createState(), "expose.pdf", READ), "Karl-Marx-Allee 92, 10243 Berlin");
  assert.deepEqual(state.rows.map((r) => r.label), ["expose.pdf", "Karl-Marx-Allee 92, 10243 Berlin"]);
});

test("with two file rows that lack an address, the typed address is its own row (BH-270)", () => {
  const add = (state, name) => fileRow(state, name, { ...READ, facts: NO_ADDRESS });
  const state = putInBox(add(add(createState(), "a.pdf"), "b.pdf"), ADDRESS);
  assert.deepEqual(state.rows.map((r) => [r.label, r.opens]), [["a.pdf", false], ["b.pdf", false], [ADDRESS, true]]);
});
