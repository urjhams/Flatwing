// Review round 3 on pull request 17: who an answer is from, the values a refusal names, two houses joined by "and", a
// sentence about an open flat, one question at a time, no red flat called first, and the start for a returning visitor.
// No browser, no network, no model: the company is a stand-in.
import test from "node:test";
import assert from "node:assert/strict";
import { registerActions } from "../agents/site-actions.js";
import { approve, connect } from "../agents/page_link.js";
import { addText, createState, found, routeOf } from "../js/ui/store.js";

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

// ---- 3. two houses joined by "and" ----
// BH-003
test('two house numbers joined by "and" or "und" are read as a range: the first is looked up, and the page says so', LIMIT, () => {
  for (const [line, street, typed] of [["Turmstraße 21 and 23", "Turmstraße 21", "21 and 23"], ["Turmstraße 21 und 23", "Turmstraße 21", "21 und 23"],
    ["Oranienstraße 25 and 27, 10999 Berlin", "Oranienstraße 25", "25 and 27"], ["Karl-Marx-Allee 90 und 92", "Karl-Marx-Allee 90", "90 und 92"]]) {
    assert.equal(routeOf(createState(), line), "look", line);
    const state = addText(createState(), line);
    assert.equal(state.history.length, 1, line);
    const flat = state.flats.at(-1);
    assert.deepEqual([flat.name, flat.query.split(",")[0]], [street, street], line);
    const there = found(state, flat.id, [{ id: "a1", label: `${street}, 10999 Berlin`, district: "Mitte", at: [13.4, 52.5] }]);
    assert.match(there.notice, new RegExp(`You typed ${typed}, so I took ${typed.split(" ")[0]}\\.`), line);
  }
});

test('a sentence with "and", and numbers that are no neighbours, are no range', LIMIT, () => {
  for (const line of ["Compare Turmstraße 21 and 23", "Is Turmstraße 21 and 23 quiet", "I like Turmstraße 21 and 23", "Room 2 and 3",
    "Turmstraße 21 and a balcony", "Turmstraße 23 and 21", "Budget Turmstraße 5 und 7"]) {
    assert.equal(addText(createState(), line).history.length, 0, line);
  }
});
