import test from "node:test";
import assert from "node:assert/strict";
import { REST, nextJob, runSteps } from "../steps.js";

/** A clock that moves only when a step works, and a list of frames that run only when the test says so. */
function fake() {
  const clock = { time: 0, frames: [], ran: [], frame: 0 };
  clock.step = (name, ms) => () => { clock.time += ms; clock.ran.push([name, clock.frame]); };
  clock.options = { now: () => clock.time, frame: (f) => clock.frames.push(f) };
  clock.next = () => { const f = clock.frames.shift(); if (!f) return false; clock.frame++; clock.time += 100; f(); return true; };
  clock.all = () => { while (clock.next()); };
  clock.perFrame = () => clock.ran.reduce((all, [name, frame]) => { (all[frame - 1] ??= []).push(name); return all; }, []);
  return clock;
}

// BH-001
test("nothing is built in the frame that asks for it", () => {
  const c = fake();
  runSteps([c.step("a", 1)], c.options);
  assert.deepEqual(c.ran, []);
  c.next();
  assert.deepEqual(c.ran, [["a", 1]]);
});

test("once 8 ms are used, the next step waits for the next frame", async () => {
  const c = fake(), work = runSteps([["a", 3], ["b", 3], ["c", 3], ["d", 8], ["e", 1], ["f", 20], ["g", 1]].map((s) => c.step(...s)), c.options);
  c.all();
  assert.deepEqual(c.perFrame(), [["a", "b", "c"], ["d"], ["e", "f"], ["g"]]);
  assert.deepEqual(await work.done, { finished: true, steps: 7, frames: 4, longest: 20 });
});

test("a frame never starts a step after its budget, for any mix of steps", () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let round = 0; round < 200; round++) {
    const c = fake(), times = Array.from({ length: 30 }, () => Math.ceil(random() * 12));
    runSteps(times.map((ms, i) => c.step(i, ms)), c.options);
    c.all();
    assert.deepEqual(c.ran.map((r) => r[0]), times.map((_, i) => i), "all of them, in order");
    for (const frame of c.perFrame()) assert.ok(frame.slice(0, -1).reduce((sum, i) => sum + times[i], 0) < 8);
  }
});

test("another budget, and steps that are found late", async () => {
  const c = fake(), work = runSteps((function* () { for (let i = 0; i < 4; i++) yield c.step(i, 2); })(), { ...c.options, budget: 4 });
  c.all();
  assert.deepEqual(c.perFrame(), [[0, 1], [2, 3]]);
  assert.equal((await work.done).steps, 4);
});

test("stop ends the work before the next step", async () => {
  const c = fake(), work = runSteps([c.step("a", 9), c.step("b", 1)], c.options);
  c.next();
  work.stop();
  c.all();
  assert.deepEqual(c.ran, [["a", 1]]);
  assert.equal((await work.done).finished, false);
  let own;
  const inside = fake();
  own = runSteps([() => own.stop(), inside.step("late", 1)], inside.options);
  inside.all();
  assert.deepEqual([inside.ran, (await own.done).finished], [[], false]);
});

test("a step that fails ends the work and says why", async () => {
  const c = fake(), work = runSteps([() => { throw new Error("no roof"); }, c.step("b", 1)], c.options), failed = assert.rejects(work.done, /no roof/);
  c.all();
  await failed;
  assert.deepEqual(c.ran, []);
});

test("a step that gives the graphics card work ends its frame, however short it looks on the clock", async () => {
  const c = fake(), draw = (name) => () => { c.step(name, 1)(); return REST; };
  const work = runSteps([c.step("a", 1), draw("b"), draw("c"), c.step("d", 1), c.step("e", 1)], c.options);
  c.all();
  assert.deepEqual(c.perFrame(), [["a", "b"], ["c"], ["d", "e"]]);
  assert.deepEqual(await work.done, { finished: true, steps: 5, frames: 3, longest: 1 });
});

test("every step is reported with its time, so the longest one has a name", () => {
  const c = fake(), seen = [], steps = [["a", 3], ["b", 9], ["c", 2]].map(([what, ms]) => Object.assign(c.step(what, ms), { what }));
  runSteps(steps, { ...c.options, each: (step, ms) => seen.push([step.what, ms]) });
  c.all();
  assert.deepEqual(seen, [["a", 3], ["b", 9], ["c", 2]]);
});

// BH-002
test("while the camera moves only the flat it flies to is built, and work that belongs to no flat", () => {
  const [karlshorst, marzahn, looks] = [{ id: "karlshorst" }, { id: "marzahn" }, { id: null }], both = [karlshorst, marzahn];
  assert.equal(nextJob(both, { target: "marzahn", busy: true }), marzahn);
  assert.equal(nextJob(both, { target: "marzahn", busy: false }), marzahn, "the visitor's flat comes first");
  assert.equal(nextJob(both, { target: "kreuzberg", busy: true }), undefined, "the others wait");
  assert.equal(nextJob(both, { target: "kreuzberg", busy: false }), karlshorst, "one after the other");
  assert.equal(nextJob([karlshorst, looks], { target: "kreuzberg", busy: true }), looks);
  assert.equal(nextJob([], { target: "kreuzberg", busy: false }), undefined);
});

test("an empty list is done", async () => {
  const c = fake(), work = runSteps([], c.options);
  c.all();
  assert.deepEqual(await work.done, { finished: true, steps: 0, frames: 1, longest: 0 });
});

// BH-001
test("without a clock and a list of frames from the caller it works in the browser's own frames", async (t) => {
  const waiting = [], ran = [], before = globalThis.requestAnimationFrame;
  t.after(() => { globalThis.requestAnimationFrame = before; });
  globalThis.requestAnimationFrame = (f) => waiting.push(f);
  const work = runSteps([() => { ran.push("a"); return REST; }, () => { ran.push("b"); }]);
  assert.deepEqual([ran, waiting.length], [[], 1]);
  waiting.shift()(); assert.deepEqual([ran, waiting.length], [["a"], 1]);
  waiting.shift()(); assert.deepEqual([ran, (await work.done).frames], [["a", "b"], 2]);
});
