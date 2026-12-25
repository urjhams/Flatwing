// Review round 3 on pull request 17: who an answer is from, the values a refusal names, two houses joined by "and", a
// sentence about an open flat, one question at a time, no red flat called first, and the start for a returning visitor.
// No browser, no network, no model: the company is a stand-in.
import test from "node:test";
import assert from "node:assert/strict";
import { registerActions } from "../agents/site-actions.js";
import { approve, connect } from "../agents/page_link.js";
import { createState } from "../js/ui/store.js";

const LIMIT = { timeout: 5_000 };
const DAY = "2026-12-22";

const actions = new Map();
registerActions({ register: (a) => actions.set(a.name, a) });
const run = (name, args = {}) => actions.get(name).execute(args);

// ---- 1. who an answer is from ----
// BH-010
test("after Send it only an answer from the company's own site is labelled with the company", LIMIT, async (t) => {
  t.after(() => connect(null));
  const answer = (flat, source, by) => ({ flat, value: "yes", source, by, date: DAY });
  const answers = [answer("kreuzberg", "site", "Lindenhof Homes"), answer("marzahn", "listing", "the listing"),
    answer("karlshorst", "open", "Berlin open data"), answer("kreuzberg", "message", "the owner, by message"), answer("marzahn", "card", "answer card")];
  const state = createState();
  connect({ get: () => state, update() {}, send: async () => ({ answers, messages: [], companies: [], notes: [], reached: [] }) });
  approve("ask_all", { fact: "pets" }, []);
  const out = await run("ask_all", { fact: "pets" });
  assert.deepEqual(out.answers.map((a) => a.company), ["Lindenhof Homes", undefined, undefined, undefined, undefined]);
  assert.deepEqual(out.answers.map((a) => Object.hasOwn(a, "company")), [true, false, false, false, false]);
});

// ---- 2. the values a refusal names ----
test("a refusal of set_demand and ask_owner gives the accepted value beside each label", LIMIT, async (t) => {
  t.after(() => connect(null));
  const state = createState();
  connect({ get: () => state, update() {} });
  const values = (reason) => [...reason.matchAll(/\(([a-z]+)\)/g)].map((m) => m[1]);
  for (const [name, args, key] of [["set_demand", { demand: "Quiet nights", weight: 1 }, "demand"], ["ask_owner", { flat: "marzahn", fact: "really on offer" }, "fact"], ["ask_all", { fact: "nothing" }, "fact"]]) {
    const { ok, reason } = await run(name, args);
    assert.equal(ok, false, name);
    assert.deepEqual(values(reason), actions.get(name === "set_demand" ? name : "ask_owner").inputSchema.properties[key].enum, name);
  }
  assert.match((await run("set_demand", { demand: "x", weight: 1 })).reason, /Quiet nights \(quiet\)/);
});
