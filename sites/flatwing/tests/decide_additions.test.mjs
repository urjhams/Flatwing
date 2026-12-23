// Slice CO-05: additions to the ranking engine (SPEC section 5). All figures in made-up flats are samples.
//
// The shape these tests ask for:
//   rank(flats, weights, limits)      limits = { rent: most the visitor pays, in euros a month }
//                                     each row also has missing: the facts a wanted demand needs that have no figure
//   questions(flats, weights, limits)
//   verdict(flats, weights, limits)   { done: false } or { done: true, flat, says: "Go and see it", check: [{ about, says }] }
//                                     about is the id of a still open question, or the name of a fact with no figure
import test from "node:test";
import assert from "node:assert/strict";
import * as decide from "../js/decide.js";
import { FLATS } from "../js/flats.js";

const { questions, rank, settle } = decide;
const verdict = (...args) => {
  assert.equal(typeof decide.verdict, "function", "decide.js has no verdict() yet");
  return decide.verdict(...args);
};
const row = (rows, id) => rows.find((r) => r.id === id);
const answers = (id, a, b) => ({ id, owner: "manager", options: [{ id: "a", says: "one way", sets: a }, { id: "b", says: "the other way", sets: b }] });
const gate = (id) => ({ id, owner: "manager", options: [{ id: "yes", says: "", sets: { [id]: true } }, { id: "no", says: id + " fails", sets: { [id]: false } }] });
const made = (id, facts, open = [], more = {}) => ({ id, ...more, facts: Object.fromEntries(Object.entries(facts).map(([k, value]) => [k, { value }])), open });
const EM_DASH = String.fromCharCode(8212);

test("a flat over the rent limit is ruled out and goes last, however well it scores", () => {
  const w = { commute: 2 };
  assert.equal(rank(FLATS, w)[0].id, "kreuzberg");
  const limited = rank(FLATS, w, { rent: 900 }); // Kreuzberg's sample rent is 1080
  assert.equal(row(limited, "kreuzberg").out, true);
  assert.equal(limited.at(-1).id, "kreuzberg");
  assert.deepEqual(limited.filter((r) => r.out).map((r) => r.id), ["kreuzberg"]);
});

test("a rent exactly at the limit is allowed, and a rent nobody knows rules nothing out", () => {
  const unknown = made("unknown", { commute_min: 20 });
  const rows = rank([...FLATS, unknown], { commute: 1 }, { rent: 1080 });
  assert.ok(rows.every((r) => !r.out));
  const tight = rank([...FLATS, unknown], { commute: 1 }, { rent: 100 });
  assert.deepEqual(tight.filter((r) => !r.out).map((r) => r.id), ["unknown"]);
});

test("nobody is asked about a flat over the rent limit", () => {
  const asked = questions(FLATS, { commute: 2 }, { rent: 900 });
  assert.ok(asked.length > 0);
  assert.ok(asked.every((q) => q.flat !== "kreuzberg"));
});

test("a fact with no figure is named, and only when a wanted demand needs it", () => {
  const flat = made("gap", { school_m: null, monthly_eur: 900 });
  const [wanted] = rank([flat], { child: 1, cost: 1 });
  assert.deepEqual([...(wanted.missing ?? [])].sort(), ["kitas_500m", "school_m"]);
  assert.deepEqual(rank([flat], { cost: 1 })[0].missing, []);
  // the figure is left out, not guessed: the score is the one of the cost alone
  assert.equal(wanted.mid, rank([flat], { cost: 1 })[0].mid);
});

test("a fact that an open question can still settle is not named as having no figure", () => {
  assert.deepEqual(rank(FLATS, { quiet: 1, sun: 1 }).map((r) => r.missing), [[], [], []]);
});

test("a listing with only a postcode is ranked on what is known and names the rest", () => {
  const pin = made("postcode", { monthly_eur: 800 }, [gate("genuine")], { place: { plz: "10318" }, rent: 600 });
  const r = row(rank([...FLATS, pin], { cost: 1, quiet: 1, commute: 1 }), "postcode");
  assert.equal(r.out, false);
  assert.ok(Number.isFinite(r.low) && Number.isFinite(r.high));
  assert.equal(r.low, r.high);
  assert.deepEqual([...(r.missing ?? [])].sort(), ["commute_min", "night_db"]);
});

test("6 flats with 4 open facts each are ranked in under 50 ms", () => {
  const flats = Array.from({ length: 6 }, (_, i) => made("f" + i, { commute_min: 15 + i }, [
    answers("side", { night_db: 39, sun_h: 1 }, { night_db: 60, sun_h: 7 }),
    answers("rent", { monthly_eur: 650 }, { monthly_eur: 1600 }),
    answers("shop", { supermarket_m: 150 }, { supermarket_m: 900 }),
    answers("kitas", { kitas_500m: 8 }, { kitas_500m: 0 }),
  ]));
  const w = { quiet: 2, sun: 1, cost: 2, groceries: 1, child: 1, commute: 1 };
  // one warm-up, then the best of five runs, so that a busy machine does not decide the result
  rank(flats, w);
  const times = Array.from({ length: 5 }, () => {
    const start = performance.now();
    assert.equal(rank(flats, w).length, 6);
    return performance.now() - start;
  });
  assert.ok(Math.min(...times) < 50, "best run took " + Math.min(...times) + " ms");
});

// BH-025
test("while an open question can change the first place, there is no win", () => {
  assert.ok(questions(FLATS, { quiet: 2, late: 2, commute: 1 }).length > 0);
  assert.equal(verdict(FLATS, { quiet: 2, late: 2, commute: 1 }).done, false);
});

// BH-025
test("when the last answer arrives the result says Go and see it, for the first flat", () => {
  const w = { quiet: 2, late: 2, commute: 1 };
  let flats = FLATS;
  let steps = 0;
  for (let q = questions(flats, w)[0]; q; q = questions(flats, w)[0]) {
    assert.equal(verdict(flats, w).done, false);
    const flat = flats.find((f) => f.id === q.flat);
    flats = settle(flats, q.flat, Object.fromEntries(q.asks.map((id) => [id, flat.open.find((o) => o.id === id).options[0].id])));
    assert.ok(++steps <= 6);
  }
  const end = verdict(flats, w);
  assert.deepEqual([end.done, end.flat, end.says], [true, rank(flats, w)[0].id, "Go and see it"]);
});

// BH-025
test("the win says what to check there: what is still open and what has no figure, on that flat only", () => {
  const first = made("first", { monthly_eur: 700 }, [answers("side", { night_db: 39 }, { night_db: 60 })]);
  const second = made("second", { monthly_eur: 1500, night_db: 50 }, [answers("balcony", { sun_h: 1 }, { sun_h: 5 })]);
  const end = verdict([first, second], { cost: 5, quiet: 1, commute: 1 });
  assert.deepEqual([end.done, end.flat], [true, "first"]);
  assert.deepEqual(end.check.map((c) => c.about).sort(), ["commute_min", "side"]);
  for (const c of end.check) {
    assert.ok(typeof c.says === "string" && c.says.trim().length > 0);
    assert.ok(!c.says.includes(EM_DASH), "no em dash in text a person reads");
  }
});

// BH-025
test("the win respects the rent limit, and there is none when every flat is ruled out", () => {
  const dear = made("dear", { commute_min: 10 }, [], { rent: 1500 });
  const cheap = made("cheap", { commute_min: 40 }, [], { rent: 600 });
  assert.equal(verdict([dear, cheap], { commute: 1 }).flat, "dear");
  assert.equal(verdict([dear, cheap], { commute: 1 }, { rent: 1000 }).flat, "cheap");
  assert.equal(verdict([dear, cheap], { commute: 1 }, { rent: 100 }).done, false);
});
