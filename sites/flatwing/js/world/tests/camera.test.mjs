import test from "node:test";
import assert from "node:assert/strict";
import { HOMES } from "../houses.js";
import { TIMES, DAWN, RUSH, SWAP, GROWN, LAYER_VIEW, createCamera, eyeOf, flightHere, flightThere, heardFrom, shot, towards, turnTo } from "../camera.js";
import { PLACES } from "../../../../../prototype/places.js";
import { APPROVED, SCREEN, near, play, sameNumbers } from "./helpers.mjs";
import plans from "../../../../../prototype/plans.json" with { type: "json" };

const more = (id) => {
  const legs = PLACES[id].trip.legs, at = (stop) => stop.slice(2, 4);
  return { plan: plans.kreuz, side: "bottom", stop: at(legs[0][2][0]), end: at(legs.at(-1)[2].at(-1)), area: PLACES[id].area[1].split(";").map((p) => p.split(",").map(Number)) };
};
const phone = (view, id) => shot(view, HOMES[id], SCREEN.phone, more(id));
const gap = (a, b, key) => Math.abs(a[key] - b[key]);

for (const screen in APPROVED.shots) for (const id in HOMES) {
  test(`the camera ends where the approved prototype ends: ${id}, ${screen}`, () => {
    for (const [view, want] of Object.entries(APPROVED.shots[screen][id])) sameNumbers(shot(view, HOMES[id], SCREEN[screen], more(id)), want, view);
  });
}

test("a view whose data is not there yet shows the house", () => {
  for (const view of ["flat", "work", "area", "anything"]) assert.deepEqual(shot(view, HOMES.kreuzberg, SCREEN.phone), shot("house", HOMES.kreuzberg, SCREEN.phone));
});

test("the flat is seen from its street side, whichever edge of the drawing that is", () => {
  const yaw = (side) => shot("flat", HOMES.kreuzberg, SCREEN.phone, { plan: { w: 6, d: 11 }, side }).yaw;
  near(yaw("bottom") - yaw("right"), Math.PI / 2, "right");
  near(yaw("bottom") - yaw("left"), -Math.PI / 2, "left");
  near(yaw("bottom") - yaw("top"), Math.PI, "top");
});

test("the camera stands in the scene where the prototype puts it", () => {
  for (const want of APPROVED.eyes) {
    const got = eyeOf(phone(want.view, want.house), HOMES[want.house]), what = `${want.house} ${want.view}`;
    sameNumbers(got.position, want.position, what); sameNumbers(got.target, want.target, what); sameNumbers(got, { near: want.near, far: want.far }, what);
  }
});

test("every layer has its view", () => {
  assert.deepEqual(LAYER_VIEW, { night: "house", sun: "sun", rooms: "flat", work: "work", food: "near", kids: "near", green: "near", safety: "area", money: "stack", ghost: "stack" });
});

test("the timings are the approved ones", () => {
  assert.deepEqual(TIMES, { arriveHere: 5200, arriveThere: 7400, between: 3000, look: 1300, layer: 1500, city: 1500, close: 1000, settle: 900, land: 1800, plan: 1700, sheet: 550, sky: 1500 });
  assert.deepEqual([DAWN, RUSH, SWAP, GROWN], [{ after: 0.44, takes: 0.5 }, 3.2, 0.42, 900]);
});

test("a flight passes the same points as in the prototype", () => {
  for (const [name, f] of Object.entries(APPROVED.flights)) {
    const a = phone(f.view, f.from), b = phone("house", f.to);
    for (const [k, want] of f.steps) sameNumbers(f.from === f.to ? flightHere(k, a, b) : flightThere(k, a, b, towards(HOMES[f.from], HOMES[f.to]), f.night), want, `${name} at ${k}`);
  }
});

// BH-002
test("the first flight is one movement: it starts where the picture is, never jumps, and ends at the house by day", async () => {
  const start = { ...phone("land", "kreuzberg"), haze: 0.5 }, camera = createCamera({ state: start }), end = phone("house", "kreuzberg");
  camera.tick(0);
  const landed = camera.fly({ from: HOMES.kreuzberg, to: HOMES.kreuzberg, target: end, ms: TIMES.arriveHere, dawn: true });
  const seen = play(camera, TIMES.arriveHere);
  sameNumbers(seen[0], start, "first picture");
  sameNumbers(seen.at(-1), end, "last picture");
  assert.equal(seen.at(-1).day, 1);
  assert.equal(await landed, true);
  assert.equal(camera.busy, false);
  for (let i = 1; i < seen.length; i++) for (const [key, most] of [["yaw", 0.03], ["pitch", 0.01], ["dist", 4], ["offx", 3], ["offy", 3], ["haze", 0.02], ["glass", 0.02], ["clear", 0.02], ["day", 0.03]]) {
    assert.ok(gap(seen[i], seen[i - 1], key) < most, `${key} jumps by ${gap(seen[i], seen[i - 1], key)} at ${seen[i].t} ms`);
  }
});

// BH-002
test("the night ends during the first flight and nowhere else", () => {
  const camera = createCamera({ state: phone("land", "kreuzberg") });
  camera.tick(0);
  camera.fly({ from: HOMES.kreuzberg, to: HOMES.marzahn, target: phone("house", "marzahn"), ms: TIMES.arriveThere, dawn: true });
  const seen = play(camera, TIMES.arriveThere), first = seen.find((s) => s.day > 0).t, full = seen.find((s) => s.day === 1).t;
  near(first, TIMES.arriveThere * 0.44, "dawn begins", 40);
  near(full, TIMES.arriveThere * 0.94, "day", 20);
  const again = createCamera({ state: { ...phone("house", "marzahn"), day: 0 } });
  again.tick(0);
  again.fly({ from: HOMES.marzahn, to: HOMES.karlshorst, target: phone("house", "karlshorst"), night: true });
  assert.ok(play(again, TIMES.between).every((s) => s.day === 0), "a later flight keeps the night");
});

// BH-002
test("a tap makes the flight faster, together with the turn to day", async () => {
  const camera = createCamera({ state: phone("land", "kreuzberg") });
  camera.faster(); // no flight yet: nothing happens
  camera.tick(0);
  let end = null;
  camera.fly({ from: HOMES.kreuzberg, to: HOMES.kreuzberg, target: phone("house", "kreuzberg"), ms: TIMES.arriveHere, dawn: true });
  play(camera, TIMES.arriveHere, { each(t, c) { if (t > 990 && t < 1010) c.faster(); if (end === null && !c.flying) end = { t, day: c.state.day }; } });
  near(end.t, 1000 + (TIMES.arriveHere - 1000) / RUSH, "arrival", 40);
  assert.equal(end.day, 1);
});

test("a flight between two flats takes 3 seconds, and the houses change only while the haze hides them", async () => {
  for (const [from, to] of [["kreuzberg", "marzahn"], ["marzahn", "karlshorst"], ["karlshorst", "kreuzberg"]]) {
    const start = phone("house", from), end = phone("house", to), camera = createCamera({ state: { ...start, day: 1 } }), swaps = [];
    camera.tick(0);
    const landed = camera.fly({ from: HOMES[from], to: HOMES[to], target: end, onHouse: (h) => swaps.push([h.id, camera.state.haze]) });
    let arrived = null;
    const seen = play(camera, TIMES.between, { each: (t, c) => { if (!c.flying) arrived ??= t; } });
    near(arrived, 3000, "arrival", 20);
    assert.equal(await landed, true);
    sameNumbers(seen[0], start, "start"); sameNumbers({ ...seen.at(-1), yaw: turnTo(end.yaw, seen.at(-1).yaw) }, end, "end");
    assert.equal(swaps.length, 1);
    assert.equal(swaps[0][0], to);
    assert.ok(swaps[0][1] > 0.99, `haze at the change: ${swaps[0][1]}`);
    for (let i = 1; i < seen.length; i++) for (const [key, most] of [["yaw", 0.05], ["pitch", 0.02], ["dist", 15], ["offy", 3], ["haze", 0.09]]) assert.ok(gap(seen[i], seen[i - 1], key) < most, `${from} to ${to}: ${key} jumps by ${gap(seen[i], seen[i - 1], key)}`);
  }
});

test("every change starts where the last one ended, also in the middle of one", () => {
  const camera = createCamera({ state: phone("house", "kreuzberg") });
  camera.tick(0);
  camera.look(phone("near", "kreuzberg"), TIMES.layer);
  const half = play(camera, 700).at(-1);
  camera.look(phone("area", "kreuzberg"), TIMES.layer);
  const next = play(camera, TIMES.layer, { from: half.t });
  sameNumbers(next[0], { yaw: half.yaw, pitch: half.pitch, dist: half.dist, lx: half.lx }, "second view starts");
  sameNumbers(next.at(-1), phone("area", "kreuzberg"), "second view ends");
});

test("a view asked for during a flight comes after the landing: it is not lost and nothing jumps", async () => {
  for (const asked of [500, 2500]) {
    const camera = createCamera({ state: { ...phone("house", "kreuzberg"), day: 1 } }), want = phone("near", "marzahn");
    camera.tick(0);
    const landed = camera.fly({ from: HOMES.kreuzberg, to: HOMES.marzahn, target: phone("house", "marzahn") });
    let done = false;
    const seen = play(camera, TIMES.between + TIMES.layer + 100, { each(t, c) { if (!done && t >= asked) { done = true; c.look(want, TIMES.layer); } } });
    assert.equal(await landed, true);
    sameNumbers({ ...seen.at(-1), yaw: turnTo(want.yaw, seen.at(-1).yaw) }, want, `asked at ${asked} ms`);
    for (let i = 1; i < seen.length; i++) assert.ok(gap(seen[i], seen[i - 1], "dist") < 40, `asked at ${asked}: the distance jumps by ${gap(seen[i], seen[i - 1], "dist")} m at ${seen[i].t} ms`);
  }
});

test("only the last view asked for counts, and a new flight forgets it", async () => {
  const camera = createCamera({ state: { ...phone("house", "kreuzberg"), day: 1 } });
  camera.tick(0);
  camera.fly({ from: HOMES.kreuzberg, to: HOMES.marzahn, target: phone("house", "marzahn") });
  camera.look(phone("near", "marzahn")); camera.look(() => phone("area", "marzahn"));
  play(camera, TIMES.between + TIMES.look + 100);
  near(camera.state.dist, phone("area", "marzahn").dist, "the last one, asked for at the landing");
  camera.fly({ from: HOMES.marzahn, to: HOMES.karlshorst, target: phone("house", "karlshorst") });
  camera.look(phone("near", "marzahn"));
  camera.fly({ from: HOMES.marzahn, to: HOMES.kreuzberg, target: phone("house", "kreuzberg") });
  play(camera, TIMES.between + TIMES.look, { from: 20000 });
  near(camera.state.dist, phone("house", "kreuzberg").dist, "the new flight's own end");
});

test("a house that is not built yet: the flight waits inside the haze, and goes on from there", async () => {
  const start = phone("house", "kreuzberg"), end = phone("house", "marzahn"), camera = createCamera({ state: { ...start, day: 1 } }), shown = [];
  let built = false;
  camera.tick(0);
  const landed = camera.fly({ from: HOMES.kreuzberg, to: HOMES.marzahn, target: end, ready: () => built, onHouse: (h) => shown.push(h.id) });
  const wait = play(camera, 4000);
  assert.deepEqual([shown, camera.flying], [[], true]);
  near(wait.at(-1).haze, 1, "haze while it waits", 0.01);
  built = true;
  const rest = play(camera, 3000, { from: 4020 });
  assert.equal(await landed, true);
  assert.deepEqual(shown, ["marzahn"]);
  assert.ok(gap(rest[0], wait.at(-1), "dist") < 15 && gap(rest[0], wait.at(-1), "haze") < 0.09, "no jump");
  near(rest.at(-1).dist, end.dist, "end");
});

test("the side that is heard is the side that is seen: prototype/app.js, hear()", () => {
  for (const house of Object.values(HOMES)) {
    sameNumbers(heardFrom("street", house), { yaw: house.yaw, pitch: 0.6 }, "street");
    sameNumbers(heardFrom("yard", house), { yaw: house.yaw + Math.PI * 0.86, pitch: 0.86 }, "yard");
  }
});

test("it turns the shorter way round", () => {
  near(turnTo(3, -3), 2 * Math.PI - 3, "over the back");
  near(turnTo(0.2, -0.45), -0.45, "over the front");
});

test("a second flight takes over from the first", async () => {
  const camera = createCamera({ state: phone("house", "kreuzberg") });
  camera.tick(0);
  const first = camera.fly({ from: HOMES.kreuzberg, to: HOMES.marzahn, target: phone("house", "marzahn") });
  play(camera, 500);
  const now = { ...camera.state };
  const second = camera.fly({ from: HOMES.kreuzberg, to: HOMES.karlshorst, target: phone("house", "karlshorst") });
  assert.equal(await first, false);
  camera.tick(520);
  near(camera.state.dist, now.dist, "distance", 1);
  camera.stop();
  assert.equal(await second, false);
  assert.equal(camera.busy, false);
});

// BH-023
test("reduced motion: every change is there at once, without a flight", async () => {
  const camera = createCamera({ calm: true, state: phone("land", "kreuzberg") }), shown = [];
  camera.setNight(false);
  assert.equal(camera.state.day, 1);
  camera.setNight(true, 1500, 900);
  assert.equal(camera.state.day, 0);
  camera.look(phone("near", "kreuzberg"));
  sameNumbers(camera.state, phone("near", "kreuzberg"), "view");
  const landed = camera.fly({ from: HOMES.kreuzberg, to: HOMES.marzahn, target: phone("house", "marzahn"), ms: TIMES.arriveThere, dawn: true, onHouse: (h) => shown.push(h.id) });
  assert.deepEqual([shown, camera.flying, camera.busy, camera.state.day], [["marzahn"], false, false, 1]);
  sameNumbers(camera.state, phone("house", "marzahn"), "house");
  assert.equal(await landed, true);
  camera.sway(true);
  assert.equal(camera.tick(0), true, "one new picture");
  assert.equal(camera.tick(5000), false, "and then it stands still");
});

test("a picture is drawn only when something moved", () => {
  const camera = createCamera();
  assert.equal(camera.tick(0), true);
  assert.equal(camera.tick(16), false);
  camera.go({ dist: 200 }, 100);
  assert.equal(camera.tick(32), true);
  camera.tick(200);
  assert.equal(camera.tick(216), false);
});

test("the start page swings slowly, from where the camera stands", () => {
  const camera = createCamera({ state: phone("land", "kreuzberg") });
  camera.tick(0);
  camera.sway(true);
  const seen = play(camera, 60000), yaw = seen.map((s) => s.yaw);
  near(yaw[0], HOMES.kreuzberg.yaw, "start", 0.001);
  near(Math.max(...yaw), HOMES.kreuzberg.yaw + 0.22, "widest", 0.001);
  assert.ok(seen.every((s, i) => !i || gap(s, seen[i - 1], "yaw") < 0.001));
});

test("a drag turns the city, two fingers zoom it, both within limits, and the panel keeps the zoom", () => {
  const camera = createCamera({ state: phone("house", "kreuzberg") }), { yaw, dist } = camera.state;
  camera.turnBy(100, 0);
  near(camera.state.yaw, yaw - 0.55, "yaw");
  camera.turnBy(0, 9999); assert.equal(camera.state.pitch, 1.5);
  camera.turnBy(0, -9999); assert.equal(camera.state.pitch, 0.16);
  camera.hold();
  camera.zoomBy(0.5); near(camera.state.dist, dist * 0.5, "closer");
  camera.zoomBy(0.01); near(camera.state.dist, dist * 0.45, "closest");
  camera.tick(0);
  camera.refit(phone("house", "kreuzberg"));
  play(camera, TIMES.sheet);
  near(camera.state.dist, dist * 0.45, "after the panel moved");
});
