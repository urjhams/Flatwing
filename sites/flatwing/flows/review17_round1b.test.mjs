// Review round 1 on pull request 17: what the assistant is told about who can be asked, the message it asks the page to
// write, and three notes of the page. Nothing is sent and no model is called: the company is a stand-in.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerActions } from "../agents/site-actions.js";
import { connect } from "../agents/page_link.js";
import { addText, createState, setWeight, siteSaid } from "../js/ui/store.js";

const LIMIT = { timeout: 5_000 };
const DAY = "2026-12-22";
const OWNERS = JSON.parse(readFileSync(new URL("../data/owners.json", import.meta.url), "utf8"));

const actions = new Map();
registerActions({ register: (a) => actions.set(a.name, a) });
const run = (name, args = {}) => actions.get(name).execute(args);

/** A page in this state. The list of companies can be read, the city cannot. */
function pageIn(t, state) {
  const before = globalThis.fetch;
  globalThis.fetch = async (url) => (String(url).endsWith("data/owners.json") ? { ok: true, json: async () => OWNERS } : { ok: false, json: async () => ({}) });
  const holder = { state };
  connect({ get: () => holder.state, update: (next) => (holder.state = next) });
  t.after(() => {
    globalThis.fetch = before;
    connect(null);
  });
  return holder;
}

// ---- 1. who can be asked ----
test("get_comparison says in plain words whom each flat's question goes to", LIMIT, async (t) => {
  let state = addText(createState(), "Turmstraße 21, 10559 Berlin");
  state = { ...state, flats: state.flats.map((f) => ({ ...f, aside: undefined })) };
  pageIn(t, siteSaid(state, "karlshorst", "pets", { company: { name: "Lindenhof Homes", onList: true, knows: false, date: DAY } }));
  const { ranking } = await run("get_comparison");
  assert.deepEqual(Object.fromEntries(ranking.map((r) => [r.id, [r.company, r.ask]])), {
    kreuzberg: ["Lindenhof Homes", "its company can be asked after you agree"],
    marzahn: [undefined, "no company to ask: the visitor sends a German message, which website_write_message writes"],
    karlshorst: ["Lindenhof Homes", "nobody to ask: its company says it is not theirs"],
    "added-1": [undefined, "nobody to ask yet: only an address, the visitor adds the listing text"],
  });
});

test("an open question says who can answer it, never the page's name for that kind of owner", LIMIT, async (t) => {
  pageIn(t, createState());
  const { questions } = await run("get_comparison");
  assert.deepEqual(questions, [
    { flat: "marzahn", asks: ["really on offer?"], could_put_first: "kreuzberg" }, // the owner's to answer
    { flat: "marzahn", asks: ["heating"], who: "heat supplier", could_put_first: "kreuzberg" },
  ]);
});

test("figures from one source name it once, together", LIMIT, async (t) => {
  pageIn(t, setWeight(setWeight(setWeight(createState(), "late", 1), "breakins", 1), "bike", 1));
  const { sources } = await run("get_comparison");
  assert.equal(sources["street robbery, break-ins, bike theft"], "Police Berlin 2025, per 100,000 residents, 2025");
  assert.equal(new Set(Object.values(sources)).size, Object.values(sources).length);
});
