// Quân's order of 28 December 2026 on the flight between two buildings (D-058): one movement of about 1.2 s in three
// steps, never an empty frame. The fake stage (stage.mjs), with the page's still layers. The same promises with
// pictures of the real page: ../../../flows/flight_cases_test.mjs.
//
// What is on the screen is the canvas with the old pictures (stills) over it. "share" is how much of the screen the
// picture of one flat has; "in the canvas" is the building the 3D draws live.
import test from "node:test";
import assert from "node:assert/strict";
import { T, openPage, openWorld } from "./stage.mjs";
import { eyeOf, screenOf, shot, towards } from "../camera.js";
import { HOMES, houseFrom } from "../houses.js";
import { skyCss } from "../sky.js";

const square = (x, y, r) => [[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]];
/** An invented house, 5 floors high. ring: so many houses beside it that building it takes a while. */
const invent = (id, east, { floor = 2, ring = 0 } = {}) => houseFrom({ id, centre: [east, 0], outline: square(east, 0, 8), floors: 5, floor, street: [0, -1],
  around: [{ outline: square(east + 40, 0, 6), floors: 4 }, ...Array.from({ length: ring }, (_, i) => ({ outline: square(east - 200 + (i % 20) * 20, 40 + Math.floor(i / 20) * 20, 5), floors: 3 }))] });
const ADDED = invent("added", 3000), SAME = invent("same", 3000, { floor: 4 });
const HOUSE = { ...HOMES, added: ADDED, same: SAME };
const FLATS = [{ id: "kreuzberg", name: "Kreuzberg" }, { id: "marzahn", name: "Marzahn" }, { id: "karlshorst", name: "Karlshorst" }, { id: "added", name: "Added", house: ADDED }, { id: "same", name: "Same", house: SAME }];
const NAME = Object.fromEntries(FLATS.map((f) => [f.id, f.name]));
/** Sample to sample both ways, and sample to an added address. */
const PAIRS = [["kreuzberg", "marzahn"], ["marzahn", "karlshorst"], ["kreuzberg", "added"]];
const FRAME = 16;

/** The page's address carries this until the test is over. The world reads it when it is mounted. */
function address(t, search) { globalThis.location = { search }; t.after(() => { delete globalThis.location; }); }

/** The world as the page mounts it (cross: true), on a canvas that takes still layers. */
async function mount(t, { search = "", reduced = false } = {}) {
  address(t, search);
  const page = openPage({ reduced }), stills = [];
  let world = null;
  const inCanvas = () => FLATS.find((f) => world?.shows(f.id))?.id ?? null;
  page.canvas.after = (still) => stills.unshift(still);
  page.canvas.ownerDocument = { createElement: () => {
    const still = { style: {}, className: "", setAttribute() {}, remove() { stills.splice(stills.indexOf(still), 1); } };
    still.getContext = () => ({ drawImage: () => { still.of = inCanvas(); still.eye = page.last.lens.position.toArray(); } });
    return still;
  } };
  const all = await openWorld(FLATS, { page, cross: true });
  world = all.world;
  await page.play(3000);
  t.after(() => world.dispose());
  return { ...all, stills, inCanvas };
}
/** The same, with the visitor at this flat, by day, however long the first flight takes. */
async function at(t, id, more) {
  const stage = await mount(t, more);
  stage.world.flyTo(id);
  await stage.page.play(9000);
  assert.equal(stage.world.shows(id), true, "premise: at " + id);
  return stage;
}

const opacity = ({ style }) => Number(style.opacity === undefined || style.opacity === "" ? 1 : style.opacity);
/** One frame of the screen. */
function see({ page, stills, inCanvas, heard }, t) {
  const { lens, scene, shadows } = page.last, eye = lens.position.clone(), dist = lens.far - 13000, id = inCanvas();
  const shares = {};
  let rest = 1;
  const take = (of, share) => { if (of && share > 0) shares[of] = (shares[of] ?? 0) + rest * share; rest *= 1 - share; };
  for (const still of [...stills].reverse()) take(still.of, opacity(still));
  take(id, opacity(page.canvas));
  // how much shows through the linear fog, 1 all, 0 one plain colour
  const k = Math.min(1, Math.max(0, (dist - scene.fog.near) / (scene.fog.far - scene.fog.near)));
  const spot = id && new T.Vector3(HOUSE[id].at[0], HOUSE[id].z, -HOUSE[id].at[1]).project(lens);
  return {
    t, id, shares, clear: 1 - k * k * (3 - 2 * k), eye: eye.toArray(), target: lens.getWorldDirection(new T.Vector3()).multiplyScalar(dist).add(eye).toArray(), dist,
    height: id ? eye.y - HOUSE[id].z : null, inPicture: !!spot && Math.abs(spot.x) <= 1 && Math.abs(spot.y) <= 1,
    sky: page.canvas.style.background, stills: stills.map((s) => s.style.background), eyes: stills.map((s) => s.eye), names: heard.labels.map((l) => l.title), shadows,
  };
}
/** Frames for this long, the first one the screen at the tap. */
async function watch(stage, ms, from = 0) {
  const seen = [see(stage, from)];
  for (let t = FRAME; t <= ms; t += FRAME) { await stage.page.frame(FRAME); seen.push(see(stage, from + t)); }
  return seen;
}
/** A tap, and every frame after it. landed: [answer, ms]. */
async function fly(stage, id, ms = 2400) {
  const landed = [], from = stage.page.now;
  stage.world.flyTo(id).then((yes) => landed.push(yes, stage.page.now - from));
  const seen = await watch(stage, ms);
  return { seen, landed };
}
const apart = (a, b) => Math.hypot(...a.map((n, i) => n - b[i]));
const between = (seen, from, to) => seen.filter((s) => s.t >= from && s.t <= to);
/** When the picture stopped moving: from here on the camera is where it is at the end. */
const stands = (seen) => seen.find((s, i) => seen.slice(i).every((later) => apart(later.eye, seen.at(-1).eye) < 0.05)).t;
/** Where the camera ends for the building view of this flat. */
const endOf = (id) => eyeOf(shot("house", HOUSE[id], screenOf({ width: 390, height: 844 })), HOUSE[id]).position;
/** No share of the screen changes faster from one frame to the next than in a dissolve of 0.15 s. */
function noJump(seen, what) {
  for (let i = 1; i < seen.length; i++) for (const id in { ...seen[i].shares, ...seen[i - 1].shares }) {
    const step = Math.abs((seen[i].shares[id] ?? 0) - (seen[i - 1].shares[id] ?? 0));
    assert.ok(step <= 0.12, `${what}: at ${seen[i].t} ms the picture of ${id} jumps by ${step.toFixed(2)}`);
  }
}
/** Never an empty frame: a whole picture, no haze, and the building in the canvas is in the picture. */
function neverEmpty(seen, what) {
  for (const s of seen) {
    const whole = Object.values(s.shares).reduce((a, b) => a + b, 0);
    assert.ok(whole > 0.99, `${what}: at ${s.t} ms only ${whole.toFixed(2)} of the screen is a picture`);
    assert.ok(s.clear >= 0.9, `${what}: at ${s.t} ms haze, ${Math.round(s.clear * 100)} % shows through`);
    assert.ok((s.shares[s.id] ?? 0) < 0.5 || s.inPicture, `${what}: at ${s.t} ms the building of ${s.id} is outside the picture`);
  }
}

/* ---------- the three steps ---------- */

for (const [from, to] of PAIRS) {
  const way = from + " to " + to;

  // BH-094
  test(way + ": step 1, leave: the camera pulls away from the old building, towards the new one", async (t) => {
    const stage = await at(t, from), { seen } = await fly(stage, to, 260);
    const [east, north] = towards(HOUSE[from], HOUSE[to]), ahead = (s) => (s.target[0] - seen[0].target[0]) * east - (s.target[2] - seen[0].target[2]) * north;
    for (const s of seen) assert.deepEqual([s.id, s.shares[from]], [from, 1], "at " + s.t + " ms the old building is still the picture");
    assert.ok(apart(seen[0].eye, between(seen, 80, 120)[0].eye) > 0.5, "it moves at once");
    assert.ok(ahead(seen.at(-1)) > 10, "towards the new one: " + ahead(seen.at(-1)).toFixed(1) + " m");
    assert.ok(seen.every((s, i) => !i || ahead(s) >= ahead(seen[i - 1]) - 0.5), "and never back");
    assert.ok(seen.at(-1).dist > seen[0].dist + 10, "away from the old one: " + (seen.at(-1).dist - seen[0].dist).toFixed(1) + " m further");
  });

  // BH-094
  test(way + ": step 2, change: the old picture dissolves into the new one, whose camera is high above and coming down", async (t) => {
    const stage = await at(t, from), { seen } = await fly(stage, to);
    noJump(seen, way);
    const mixed = seen.filter((s) => s.shares[from] > 0.01 && s.shares[to] > 0.01);
    assert.ok(mixed.length >= 6, "a dissolve, not a cut: " + mixed.length + " frames with both");
    assert.ok(mixed[0].t >= 200 && mixed.at(-1).t <= 750, `from ${mixed[0].t} to ${mixed.at(-1).t} ms, wanted about 300 to 600`);
    const next = seen.filter((s) => s.id === to);
    assert.ok(next[0].t >= 200 && next[0].t <= 450, "the new building takes the canvas at " + next[0].t + " ms");
    assert.ok(apart(next[0].eye, next[1].eye) > 0.3, "the new camera moves from the first moment");
    assert.ok(next[0].height > next.at(-1).height + 20, `high above: ${next[0].height.toFixed(0)} m, it ends at ${next.at(-1).height.toFixed(0)} m`);
    assert.ok(next.every((s, i) => !i || s.height <= next[i - 1].height + 0.5), "and coming down, never up again");
  });

  // BH-094
  test(way + ": step 3, land: it comes down to the building by 1.2 s, slows down softly, and the name appears at the end", async (t) => {
    const stage = await at(t, from), { seen, landed } = await fly(stage, to);
    assert.equal(landed[0], true);
    assert.ok(landed[1] >= 1050 && landed[1] <= 1400, "landed after " + landed[1] + " ms");
    assert.ok(stands(seen) >= 900 && stands(seen) <= 1350, "stands after " + stands(seen) + " ms");
    assert.ok(apart(seen.at(-1).eye, endOf(to)) < 0.1, "at the building view of " + to);
    const steps = seen.map((s, i) => (i && s.id === seen[i - 1].id ? apart(s.eye, seen[i - 1].eye) : 0)), land = between(seen, 500, stands(seen)).map((s) => steps[seen.indexOf(s)]);
    assert.ok(Math.max(...land.slice(-6)) < 0.3 * Math.max(...land), `soft: the last steps are ${Math.max(...land.slice(-6)).toFixed(1)} m, the fastest ${Math.max(...land).toFixed(1)} m`);
    for (const s of between(seen, 0, 850)) assert.ok(!s.names.includes(NAME[to]), "the name waits, " + s.t + " ms");
    for (const s of seen) if (s.id === to) assert.ok(!s.names.includes(NAME[from]), "no old name on the new building, " + s.t + " ms");
    assert.ok(seen.at(-1).names.includes(NAME[to]), "and then it is there");
  });

  // BH-094
  test(way + ": no frame is empty and none is haze, and the picture moves until it lands", async (t) => {
    const stage = await at(t, from), { seen } = await fly(stage, to);
    neverEmpty(seen, way);
    for (let ms = 0; ms <= 800; ms += 100) {
      const span = between(seen, ms, ms + 120);
      assert.ok(span.some((s) => apart(s.eye, span[0].eye) > 0.3), "it stands still from " + ms + " ms");
    }
  });
}

test("as today, the shadow map is drawn in at most 3 pictures of the way to another building", async (t) => {
  const stage = await at(t, "kreuzberg");
  for (const id of ["marzahn", "added", "kreuzberg"]) {
    let drawn = 0;
    const count = stage.page.pictures.length;
    stage.world.flyTo(id);
    await stage.page.play(2400, FRAME);
    for (const p of stage.page.pictures.slice(count)) if (p.shadows) drawn++;
    assert.ok(drawn <= 3, id + ": drawn in " + drawn + " pictures");
  }
});

// BH-094
for (const [from, to] of PAIRS) test(from + " to " + to + ": the camera never jumps, also not where one house takes the other's place", async (t) => {
  const stage = await at(t, from), { seen } = await fly(stage, to);
  const look = ({ eye, target }) => { const d = target.map((n, i) => n - eye[i]), dist = Math.hypot(...d); return { dist, yaw: Math.atan2(d[0], -d[2]), pitch: Math.asin(-d[1] / dist) }; };
  for (let i = 1; i < seen.length; i++) {
    const before = seen[i - 1], now = seen[i], a = look(before), b = look(now), turn = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
    // about twice what the smooth flight takes in its fastest frame
    const steps = { "turn, rad": [Math.abs(turn), 0.07], "tilt, rad": [Math.abs(b.pitch - a.pitch), 0.05], "distance, share": [Math.abs(b.dist - a.dist) / a.dist, 0.15] };
    // what it looks at belongs to a house: across the swap it is another one
    if (now.id === before.id) steps["look-at point, share of the distance"] = [apart(now.target, before.target) / a.dist, 0.02];
    for (const [name, [step, most]] of Object.entries(steps)) assert.ok(step <= most, `at ${now.t} ms a jump: ${name} ${step.toFixed(3)} in one frame`);
  }
});

// BH-094
for (const [from, to] of PAIRS) test(from + " to " + to + ": the old picture that dissolves is the one on the screen, not the one from before the flight", async (t) => {
  const stage = await at(t, from), { seen } = await fly(stage, to);
  const swap = seen.findIndex((s) => s.id === to), shown = seen[swap - 1];
  assert.ok(apart(seen[0].eye, shown.eye) > 10, "premise: the camera has left");
  const off = apart(seen[swap].eyes[0], shown.eye), step = apart(shown.eye, seen[swap - 2].eye);
  assert.ok(off <= 2 * step + 0.5, `the still is taken ${off.toFixed(1)} m from the last picture, a frame takes ${step.toFixed(1)} m`);
});

/* ---------- the length, from the page's address ---------- */

// BH-095
for (const [search, ms] of [["", 1200], ["?flight=1.2", 1200], ["?flight=0.8", 800], ["?flight=1.6", 1600], ["?ratio=flight&flight=1.6", 1600],
  ["?flight=2", 1200], ["?flight=0.4", 1200], ["?flight=800", 1200], ["?flight=abc", 1200], ["?flight=", 1200], ["?flights=0.8", 1200]]) {
  test(`with the address "${search}" the flight to another building takes about ${ms / 1000} s, in one movement and never empty`, async (t) => {
    const stage = await at(t, "kreuzberg", { search }), { seen, landed } = await fly(stage, "marzahn", 2600);
    assert.equal(landed[0], true);
    assert.ok(Math.abs(landed[1] - ms) <= 150, "landed after " + landed[1] + " ms");
    assert.ok(stands(seen) >= ms - 300 && stands(seen) <= ms + 150, "stands after " + stands(seen) + " ms");
    assert.ok(seen.filter((s) => s.shares.kreuzberg > 0.01 && s.shares.marzahn > 0.01).length >= 4, "with its dissolve");
    neverEmpty(seen, search);
  });
}

// BH-095
test("the address is read once, at the start: a change of it later does nothing", async (t) => {
  const stage = await at(t, "kreuzberg", { search: "?flight=1.6" });
  globalThis.location.search = "?flight=0.8";
  const { landed } = await fly(stage, "marzahn", 2600);
  assert.ok(Math.abs(landed[1] - 1600) <= 150, "landed after " + landed[1] + " ms");
});

/* ---------- the open question stays: night ---------- */

for (const [from, to] of PAIRS) {
  // BH-094
  test(from + " to " + to + " with Night noise open: a flight at night, without one frame of daylight", async (t) => {
    const stage = await at(t, from), night = skyCss(0);
    stage.world.setNight(true); stage.world.showLayer("night");
    await stage.page.play(2000);
    assert.equal(stage.page.canvas.style.background, night, "premise: night");
    const told = stage.heard.sky.length, landed = stage.world.flyTo(to);
    stage.world.showLayer("night"); // the page: the open question stays
    const seen = await watch(stage, 2000);
    assert.equal(await landed, true);
    assert.ok(apart(seen[0].eye, between(seen, 180, 220)[0].eye) > 1 && between(seen, 0, 200).every((s) => s.id === from), "it is a flight, from the old building");
    for (const s of seen) assert.deepEqual([s.sky, ...s.stills], Array(1 + s.stills.length).fill(night), "day at " + s.t + " ms");
    assert.ok(stage.heard.sky.slice(told).every((sky) => sky.night), "and the page hears of no day");
  });
}

// BH-094, BH-096
for (const [step, after] of [["leave", 150], ["change", 450], ["land", 900]]) for (const last of ["karlshorst", "kreuzberg", "added"]) {
  test(`a second tap by night, during step "${step}" on ${last}: not one frame of daylight`, async (t) => {
    const stage = await at(t, "kreuzberg"), night = skyCss(0);
    stage.world.setNight(true); stage.world.showLayer("night");
    await stage.page.play(2000);
    const told = stage.heard.sky.length;
    stage.world.flyTo("marzahn"); stage.world.showLayer("night"); // the page: the open question stays
    const seen = await watch(stage, after), landed = stage.world.flyTo(last);
    stage.world.showLayer("night");
    seen.push(...await watch(stage, 2000, after));
    assert.equal(await landed, true);
    for (const s of seen) assert.deepEqual([s.sky, ...s.stills], Array(1 + s.stills.length).fill(night), "day at " + s.t + " ms");
    assert.ok(stage.heard.sky.slice(told).every((sky) => sky.night), "and the page hears of no day");
  });
}

test("as today, by day the sky stays day on the way to another building", async (t) => {
  const stage = await at(t, "kreuzberg"), day = stage.page.canvas.style.background, { seen } = await fly(stage, "marzahn");
  for (const s of seen) assert.deepEqual([s.sky, ...s.stills], Array(1 + s.stills.length).fill(day), "at " + s.t + " ms");
});

/* ---------- the last tap wins ---------- */

// BH-096
for (const [step, after] of [["leave", 150], ["change", 450], ["land", 900]]) for (const last of ["karlshorst", "kreuzberg", "added"]) {
  test(`a tap during step "${step}" on ${last} starts from what is on the screen, and only that flight runs`, async (t) => {
    const stage = await at(t, "kreuzberg");
    let first = null;
    stage.world.flyTo("marzahn").then((yes) => { first = yes; });
    const before = await watch(stage, after), { seen, landed } = await fly(stage, last);
    noJump([...before.slice(-2), ...seen], step);
    const then = before.at(-1), now = seen[1];
    if (now.id === then.id) assert.ok(apart(now.eye, then.eye) <= 2 * apart(then.eye, before.at(-2).eye) + 15, `the camera jumps ${apart(now.eye, then.eye).toFixed(0)} m at the tap`);
    else assert.ok((now.shares[then.id] ?? 0) > 0.5, "the new picture comes over what was there, it does not cut");
    neverEmpty(seen, step);
    assert.deepEqual([first, landed[0]], [false, true]);
    assert.ok(landed[1] <= 1400, "nothing queues: there " + landed[1] + " ms after the last tap");
    assert.equal(stage.inCanvas(), last);
    assert.ok(apart(seen.at(-1).eye, endOf(last)) < 0.1, "and stands at it");
    if (step === "leave") assert.ok(seen.every((s) => s.id !== "marzahn" && !s.shares.marzahn), "the flat tapped past is never shown");
  });
}

// BH-096
test("three taps in a row: the last one wins after the time of one flight", async (t) => {
  const stage = await at(t, "kreuzberg");
  for (const id of ["marzahn", "karlshorst"]) { stage.world.flyTo(id); await watch(stage, 96); }
  const { seen, landed } = await fly(stage, "added");
  assert.equal(landed[0], true);
  assert.ok(landed[1] >= 900 && landed[1] <= 1400, "one flight: " + landed[1] + " ms");
  assert.ok(seen.every((s) => !s.shares.marzahn && !s.shares.karlshorst), "the flats tapped past are never shown");
  neverEmpty(seen, "three taps");
});

/* ---------- the building that is not ready ---------- */

/** A flat the world has not heard of, among so many houses that it takes well over a second to build. */
async function slowBuilding(t, more) {
  const stage = await at(t, "kreuzberg", more), house = invent("late", -3000, { ring: 16 });
  const flat = { id: "late", name: "Late", house };
  HOUSE.late = house; FLATS.push(flat); NAME.late = "Late";
  t.after(() => { delete HOUSE.late; FLATS.pop(); delete NAME.late; });
  stage.page.cost = 5; // ms for each look at the clock: one step of building in a frame
  return { ...stage, flat };
}

for (const night of [false, true]) {
  // BH-097
  test("a building that is still being built, by " + (night ? "night" : "day") + ": step 1 finishes, the old picture moves on very slowly, and step 2 starts when it stands", async (t) => {
    const stage = await slowBuilding(t), landed = [];
    if (night) { stage.world.setNight(true); await stage.page.play(2000); }
    const tap = stage.page.now, seen = [see(stage, 0)];
    stage.world.flyTo(stage.flat).then((yes) => landed.push(yes, stage.page.now - tap));
    for (let i = 0; i < 600 && !(landed.length && i > 100); i++) { await stage.page.frame(FRAME); seen.push(see(stage, stage.page.now - tap)); }
    const stood = seen.find((s) => s.id === "late");
    assert.ok(stood && stood.t > 800, "premise: it takes a while to build, " + stood?.t + " ms");
    const waiting = seen.filter((s) => s.t < stood.t);
    neverEmpty(seen, "waiting");
    noJump(seen, "waiting");
    for (const s of waiting) assert.deepEqual([s.id, s.shares.kreuzberg], ["kreuzberg", 1], "the old picture stays, " + s.t + " ms");
    for (let ms = 0; ms + 250 < stood.t; ms += 100) {
      const span = between(waiting, ms, ms + 250);
      assert.ok(span.some((s) => apart(s.eye, span[0].eye) > 0.02), "a frozen picture from " + ms + " ms");
    }
    const speed = (a, b) => { const span = between(waiting, a, b); return apart(span[0].eye, span.at(-1).eye) / (span.at(-1).t - span[0].t); };
    assert.ok(speed(500, stood.t) < speed(0, 300) / 3, "very slowly once step 1 is over");
    // and by the eye: in a second less than 3 % of the way to what it looks at
    const most = 0.03 * waiting.at(-1).dist, second = speed(500, stood.t) * 1000;
    assert.ok(second < most, `very slowly: ${second.toFixed(1)} m a second, at most ${most.toFixed(1)}`);
    assert.ok(seen.filter((s) => s.shares.kreuzberg > 0.01 && s.shares.late > 0.01).length >= 3, "then the dissolve");
    const next = seen.filter((s) => s.id === "late");
    assert.ok(next[0].height > next.at(-1).height + 20 && apart(next[0].eye, next[1].eye) > 0.3, "from high above, coming down");
    assert.equal(landed[0], true);
    assert.ok(landed[1] - stood.t >= 600 && landed[1] - stood.t <= 1200, "steps 2 and 3 take their own time: " + Math.round(landed[1] - stood.t) + " ms after it stood");
    for (const s of seen) if (s.t < landed[1] - 350) assert.ok(!s.names.includes("Late"), "the name at the end, not at " + Math.round(s.t) + " ms");
  });
}

// BH-096, BH-097
test("a tap while a building is waited for: the last tap wins, from what is on the screen", async (t) => {
  const stage = await slowBuilding(t);
  let first = null;
  stage.world.flyTo(stage.flat).then((yes) => { first = yes; });
  const before = await watch(stage, 600), { seen, landed } = await fly(stage, "marzahn");
  assert.ok(apart(seen[1].eye, before.at(-1).eye) < 15, "from where the camera is");
  assert.deepEqual([first, landed[0]], [false, true]);
  assert.ok(seen.every((s) => !s.shares.late), "the building tapped past does not come");
  neverEmpty(seen, "tap while waiting");
  noJump(seen, "tap while waiting");
});

/* ---------- a slow device: the cross-fade ---------- */

const SLOW = 150; // ms a frame: what the give-up list calls slow is more than 100, for 10 frames
/** The old picture stays as a still over the new one, which stands at its end from its first frame. */
function crossFaded(seen, from, to, what) {
  const next = seen.filter((s) => s.id === to);
  assert.ok(next.length && next.every((s) => apart(s.eye, endOf(to)) < 0.1), what + ": the camera of the new picture stands at its end, a cross-fade");
  assert.ok(seen.some((s) => s.shares[from] > 0.05 && s.shares[from] < 0.95), what + ": the old picture fades");
}
function flew(seen, to, what) {
  const next = seen.filter((s) => s.id === to);
  assert.ok(next[0].height > next.at(-1).height + 20, what + ": a flight");
  assert.equal(seen[5].id !== to && apart(seen[0].eye, seen[5].eye) > 0.5, true, what + ": it leaves first");
}

// BH-098
test("on a slow device the cross-fade is used, it stays until the next flat, and the one after that flies again", async (t) => {
  const stage = await at(t, "kreuzberg");
  for (let i = 0; i < 20; i++) await stage.page.frame(SLOW);
  await stage.page.play(3000); // fast again: the choice stays for this flat
  crossFaded((await fly(stage, "marzahn")).seen, "kreuzberg", "marzahn", "slow");
  flew((await fly(stage, "karlshorst")).seen, "karlshorst", "the next flat starts with everything again");
});

// BH-098
test("one stall is not a slow device: after a few slow frames it is still a flight", async (t) => {
  const stage = await at(t, "kreuzberg");
  for (let i = 0; i < 5; i++) await stage.page.frame(SLOW);
  await stage.page.play(3000);
  flew((await fly(stage, "marzahn")).seen, "marzahn", "after a stall");
});

// BH-098
for (const ms of [120, 150, 200]) test(`slow only while the flight is drawn (${ms} ms a frame): the next switch cross-fades, the one after flies again`, async (t) => {
  const stage = await at(t, "kreuzberg");
  let landed = false;
  stage.world.flyTo("marzahn").then(() => { landed = true; });
  for (let i = 0; i < 100 && !landed; i++) await stage.page.frame(ms);
  await stage.page.play(3000, FRAME); // at rest the frames are fast again
  crossFaded((await fly(stage, "karlshorst")).seen, "marzahn", "karlshorst", "after a slow flight");
  await stage.page.play(3000);
  flew((await fly(stage, "kreuzberg")).seen, "kreuzberg", "after the cross-fade");
});

/* ---------- what stays as it is ---------- */

// BH-023
test("as today, with less motion the picture switches at once, with no flight, whatever the address says", async (t) => {
  for (const search of ["", "?flight=1.6"]) {
    const stage = await at(t, "kreuzberg", { reduced: true, search });
    for (const id of ["marzahn", "added", "kreuzberg"]) {
      const { seen, landed } = await fly(stage, id, 400);
      assert.equal(landed[0], true);
      for (const s of seen.slice(3)) {
        assert.deepEqual([s.id, s.shares[id], s.stills.length], [id, 1, 0], id + " at " + s.t + " ms");
        assert.ok(apart(s.eye, endOf(id)) < 0.1, "nothing moves");
      }
    }
  }
});

// BH-002
test("as today, two flats in one building: a short flight inside the scene, no still, 0.4 to 0.8 s also with a longer flight in the address", async (t) => {
  for (const search of ["", "?flight=1.6"]) {
    const stage = await at(t, "added", { search });
    for (const id of ["same", "added"]) {
      const { seen, landed } = await fly(stage, id, 1600);
      assert.equal(landed[0], true);
      assert.ok(stands(seen) <= 850, id + ": stands after " + stands(seen) + " ms");
      assert.ok(seen.every((s) => !s.stills.length && s.clear > 0.9), "no still and no haze");
      noJump(seen.map((s) => ({ ...s, shares: {} })), id);
    }
  }
});

// BH-002
test("as today, the first flight from the start page stays: at most 0.8 s, whatever the address says", async (t) => {
  for (const id of ["kreuzberg", "marzahn"]) {
    const stage = await mount(t, { search: "?flight=1.6" }), { seen, landed } = await fly(stage, id, 1600);
    assert.equal(landed[0], true);
    assert.ok(landed[1] <= 850, id + ": landed after " + landed[1] + " ms");
    // to another building it is the cross-fade of this branch: the camera stands at its end
    if (id === "marzahn") assert.ok(seen.filter((s) => s.id === id).every((s) => apart(s.eye, endOf(id)) < 0.1), "as before");
  }
});

// BH-023
test("as today, the flight down from the city map stays 0.8 s, whatever the address says", async (t) => {
  const stage = await mount(t, { search: "?flight=1.6" });
  let told = false, landed = null;
  stage.world.flyTo("marzahn", { map: () => ({ at: [0, 0], scale: 2, x: 195, y: 250 }), onHouse: () => { told = true; } }).then((yes) => { landed = yes; });
  await stage.page.until(() => told, 600, 20);
  await stage.page.play(1250, 20); // 0.4 s the page's map fades out, then down
  assert.equal(landed, true);
});
