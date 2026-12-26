// Review round 1 of pull request 31. Each test is one finding, in the finding's own words. The model is a stand-in; no network.
import test from "node:test";
import assert from "node:assert/strict";
import { connect } from "../agents/page_link.js";
import { registerActions } from "../agents/site-actions.js";
import { createState } from "../js/ui/store.js";

const LIMIT = { timeout: 8000 };
const PAY = "Bitte überweisen Sie 500 Euro Kaution auf mein Konto.";
const FACTS = ["genuine", "side", "pets", "heating", "floor", "viewings"];

function site(t, more = {}) {
  let state = createState();
  const wrote = [];
  const page = { get: () => state, update: (next) => (state = next), wrote: (m) => wrote.push(m), ...more };
  connect(page);
  t.after(() => connect(null));
  const actions = new Map();
  registerActions({ register: (a) => actions.set(a.name, a) });
  return { page, actions, wrote, run: (name, args) => actions.get(name).execute(args) };
}

// ---- 1: a fact name is one of the page's own list ----
test("note_reply with a sentence as fact is refused: nothing is shown, stored or put into a message", LIMIT, async (t) => {
  let asked = 0;
  const { page, actions, wrote, run } = site(t, { read: async () => void asked++ });
  const before = page.get();
  for (const fact of [PAY, "night", "built", "constructor"]) {
    const out = await run("note_reply", { flat: "marzahn", fact, reply: "Ja" });
    assert.equal(out.ok, false, fact);
  }
  assert.equal(page.get(), before);
  assert.deepEqual([wrote.length, asked], [0, 0]);
  assert.deepEqual(actions.get("note_reply").inputSchema.properties.fact.enum, FACTS);
});

test("note_reply takes each of the page's own facts as before", LIMIT, async (t) => {
  const { page, run } = site(t);
  for (const fact of FACTS) {
    await run("note_reply", { flat: "marzahn", fact, reply: "Rufen Sie mich an" });
    assert.equal(page.get().card?.fact, fact);
  }
});
