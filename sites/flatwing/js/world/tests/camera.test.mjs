import test from "node:test";
import assert from "node:assert/strict";
import { HOMES } from "../houses.js";
import { TIMES, DOWN, DAWN, RUSH, GROWN, SWAP, LAYER_VIEW, createCamera, eyeOf, flightHere, flightThere, heardFrom, shot, towards, turnTo } from "../camera.js";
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

// changed by the order of 31 December 2026 (D-078, D-120): between two buildings about 2.2 s, the first flight about 3 s; all else as D-040.
// BH-002, BH-023, BH-095
test("a change of screen takes about 0.4 s, a long flight at most 0.8 s, between two buildings 2.2 s, the first flight about 3 s", () => {
  for (const key of ["arriveHere", "arriveThere"]) assert.ok(TIMES[key] >= 2700 && TIMES[key] <= 3300, `${key}, the first flight: ${TIMES[key]}`);
  assert.ok(TIMES.land >= 300 && TIMES.land <= 800, `land: ${TIMES.land}`);
  assert.equal(TIMES.between, 2200);
  for (const key of ["look", "layer", "city", "close", "settle", "plan", "sheet", "sky"]) assert.ok(TIMES[key] >= 300 && TIMES[key] <= 500, `${key}: ${TIMES[key]}`);
  assert.ok(DOWN >= 300 && DOWN <= 800, `down from the flat map: ${DOWN}`);
  assert.deepEqual([DAWN, RUSH, GROWN], [{ after: 0.44, takes: 0.5 }, 3.2, 900]);
});

// changed by the order of 28 December 2026 (D-058): the prototype's haze flight to another house is gone.
test("a flight inside one house passes the same points as in the prototype", () => {
  const inside = Object.entries(APPROVED.flights).filter(([, f]) => f.from === f.to);
  assert.ok(inside.length, "premise: the prototype has such a flight");
  for (const [name, f] of inside) {
    const a = phone(f.view, f.from), b = phone("house", f.to);
    for (const [k, want] of f.steps) sameNumbers(flightHere(k, a, b), want, `${name} at ${k}`);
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
  const faster = 5200 / TIMES.arriveHere; // the same movement in less time: each frame goes that much further
  for (let i = 1; i < seen.length; i++) for (const [key, most] of [["yaw", 0.03], ["pitch", 0.01], ["dist", 4], ["offx", 3], ["offy", 3], ["haze", 0.02], ["glass", 0.02], ["clear", 0.02], ["day", 0.03]]) {
    assert.ok(gap(seen[i], seen[i - 1], key) < most * faster, `${key} jumps by ${gap(seen[i], seen[i - 1], key)} at ${seen[i].t} ms`);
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
  let tapped = null;
  play(camera, TIMES.arriveHere, { each(t, c) { if (tapped === null && t >= TIMES.arriveHere / 5) { tapped = t; c.faster(); } if (end === null && !c.flying) end = { t, day: c.state.day }; } });
  near(end.t, tapped + (TIMES.arriveHere - tapped) / RUSH, "arrival", 40);
  assert.equal(end.day, 1);
});

// changed by the orders of 31 December 2026 (D-078, D-120): the old flight's path, about 2.2 s, the house changes inside the haze.
// BH-094, BH-095
test("a flight between two buildings takes 2.2 s, the next house comes under way, inside a haze that closes and opens in about 0.45 s and hides it for 0.4 s at most, also at 1.8 and 2.6 s", async () => {
  for (const [from, to] of [["kreuzberg", "marzahn"], ["marzahn", "karlshorst"], ["karlshorst", "kreuzberg"]]) for (const ms of [undefined, 1800, 2600]) {
    const start = phone("house", from), end = phone("house", to), camera = createCamera({ state: { ...start, day: 1 } }), swaps = [], takes = ms ?? 2200, what = `${from} to ${to} in ${takes}`;
    camera.tick(0);
    let now = 0, arrived = null;
    const landed = camera.fly({ from: HOMES[from], to: HOMES[to], target: end, ...(ms && { ms }), onHouse: (h) => swaps.push([h.id, now]) });
    const seen = play(camera, takes, { each: (t, c) => { now = t; if (!c.flying) arrived ??= t; } });
    near(arrived, takes, "arrival", 20);
    assert.equal(await landed, true);
    sameNumbers(seen[0], start, "start"); sameNumbers({ ...seen.at(-1), yaw: turnTo(end.yaw, seen.at(-1).yaw) }, end, "end");
    assert.deepEqual(swaps.map(([id]) => id), [to]);
    assert.ok(swaps[0][1] >= takes * 0.27 && swaps[0][1] <= takes * 0.6, `${what}: the change at ${swaps[0][1]} ms`);
    const hidden = seen.reduce((sum, s, i) => sum + (i && s.haze >= 0.5 ? s.t - seen[i - 1].t : 0), 0);
    assert.ok(hidden <= 400, `${what}: the haze hides the house for ${hidden} ms`);
    // the haze of the first picture with the new house
    const full = seen.findIndex((s) => s.t >= swaps[0][1]);
    assert.ok(seen[full].haze >= 0.99, `${what}: the house changes at haze ${seen[full].haze}`);
    /** When the haze crosses this value, between two frames. */
    const crosses = (value, up) => { for (let i = 1; i < seen.length; i++) { const [a, b] = [seen[i - 1], seen[i]]; if (up ? a.haze < value && b.haze >= value : a.haze > value && b.haze <= value) return a.t + (b.t - a.t) * (value - a.haze) / (b.haze - a.haze); } return NaN; };
    const closes = crosses(0.95, true) - crosses(0.05, true), opens = crosses(0.05, false) - crosses(0.95, false);
    assert.ok(closes >= 350 && closes <= 550, `${what}: the haze closes in ${Math.round(closes)} ms`);
    assert.ok(opens >= 350 && opens <= 550, `${what}: the haze opens in ${Math.round(opens)} ms`);
    // no step: a smootherstep over 0.45 s is at its steepest 1.875 / 450 a millisecond
    for (let i = 1; i < seen.length; i++) assert.ok(Math.abs(seen[i].haze - seen[i - 1].haze) <= (1.875 * (seen[i].t - seen[i - 1].t)) / 450 + 0.008, `${what}: the haze steps at ${seen[i].t} ms`);
  }
});

// BH-094
test("the path between two buildings: leave 250 m towards the next one, rise to 430 m at pitch 0.42, arrive from 310 m away", () => {
  for (const [from, to] of [["kreuzberg", "marzahn"], ["marzahn", "karlshorst"], ["karlshorst", "kreuzberg"]]) {
    const a = { ...phone("house", from), haze: 0 }, b = { ...phone("house", to), haze: 0 }, [east, north] = towards(HOMES[from], HOMES[to]);
    const at = (k) => flightThere(k, a, b, [east, north]), top = Math.max(430, a.dist * 1.05), what = from + " to " + to;
    const left = at(SWAP - 1e-6), comes = at(SWAP);
    assert.ok(left.haze >= 0.99 && comes.haze >= 0.99, `${what}: full haze where the house changes, ${left.haze} and ${comes.haze}`);
    assert.deepEqual([at(0).haze, at(1).haze], [0, 0], what + ": clear at both ends");
    near(left.lx, a.lx + east * 250, what + ": leave, east", 3); near(left.lz, a.lz - north * 250, what + ": leave, south", 3);
    near(comes.lx, b.lx - east * 310, what + ": arrive, east", 3); near(comes.lz, b.lz + north * 310, what + ": arrive, south", 3);
    for (const s of [left, comes]) { assert.ok(s.dist >= top - 3, `${what}: ${s.dist} m at the highest point, at least ${top}`); near(s.pitch, 0.42, what + ": pitch", 0.01); }
    const down = Array.from({ length: 101 }, (_, i) => at(SWAP + ((1 - SWAP) * i) / 100));
    assert.ok(down.every((s, i) => !i || s.dist <= down[i - 1].dist + 1e-6), what + ": only down in the arrive part");
    sameNumbers({ ...at(1), yaw: turnTo(b.yaw, at(1).yaw) }, { yaw: b.yaw, dist: b.dist, pitch: b.pitch, lx: b.lx, lz: b.lz }, what + ": ends at the house");
    for (let i = 0; i < 10; i++) assert.equal(flightThere((SWAP * i) / 10, { ...a, glass: 1 }, { ...b, glass: 1 }, [east, north], true).glass, 1, what + ": by night the glass stays on the way out");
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
  for (const asked of [TIMES.between / 6, (TIMES.between * 5) / 6]) {
    const camera = createCamera({ state: { ...phone("house", "kreuzberg"), day: 1 } }), want = phone("near", "marzahn");
    camera.tick(0);
    const landed = camera.fly({ from: HOMES.kreuzberg, to: HOMES.marzahn, target: phone("house", "marzahn") });
    let done = false;
    const seen = play(camera, TIMES.between + TIMES.layer + 100, { each(t, c) { if (!done && t >= asked) { done = true; c.look(want, TIMES.layer); } } });
    assert.equal(await landed, true);
    sameNumbers({ ...seen.at(-1), yaw: turnTo(want.yaw, seen.at(-1).yaw) }, want, `asked at ${asked} ms`);
    for (let i = 1; i < seen.length; i++) assert.ok(gap(seen[i], seen[i - 1], "dist") < 100, `asked at ${asked}: the distance jumps by ${gap(seen[i], seen[i - 1], "dist")} m at ${seen[i].t} ms`);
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

// changed by the orders of 28 and 31 December 2026 (D-058, D-078, D-120): it does not wait inside a haze, the old picture moves on.
// BH-097
test("a house that is not built yet: no haze, the camera moves on very slowly, and goes on when it stands", async () => {
  const start = phone("house", "kreuzberg"), end = phone("house", "marzahn"), camera = createCamera({ state: { ...start, day: 1 } }), shown = [];
  let built = false;
  camera.tick(0);
  const landed = camera.fly({ from: HOMES.kreuzberg, to: HOMES.marzahn, target: end, ready: () => built, onHouse: (h) => shown.push(h.id) });
  const wait = play(camera, 4000);
  assert.deepEqual([shown, camera.flying], [[], true]);
  assert.ok(wait.every((s) => s.haze < 0.05), "haze while it waits");
  const moved = (a, b) => ["dist", "lx", "lz", "yaw", "pitch"].reduce((sum, key) => sum + gap(a, b, key), 0);
  const at = (ms) => wait.find((s) => s.t >= ms);
  for (let ms = 500; ms < 3800; ms += 200) assert.ok(moved(at(ms), at(ms + 200)) > 0.001, `frozen at ${ms} ms`);
  assert.ok(moved(at(2000), at(3000)) < moved(at(300), at(900)) / 3, "very slowly");
  built = true;
  let changed = null; // the haze of the first picture with the new house
  play(camera, 2200, { from: 4020, each: (t, c) => { if (shown.length) changed ??= c.state.haze; } });
  assert.equal(await landed, true);
  assert.deepEqual(shown, ["marzahn"]);
  assert.ok(changed >= 0.99, "the house changes at haze " + changed);
  near(camera.state.dist, end.dist, "end");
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
  play(camera, TIMES.between / 2); // changed by the order of 27 December 2026, D-040: a flight is shorter than 0.8 s
  const now = { ...camera.state };
  const second = camera.fly({ from: HOMES.kreuzberg, to: HOMES.karlshorst, target: phone("house", "karlshorst") });
  assert.equal(await first, false);
  camera.tick(TIMES.between / 2 + 20);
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
