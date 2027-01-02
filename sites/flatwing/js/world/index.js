// The 3D city of Flatwing. mountWorld() is the only thing the page needs: see README.md and docs/agent/CONTRACTS.md, "World".
// This file ties the pieces together: what is built when, what is drawn when, and which flat the picture belongs to.
import * as T from "three";
import { DOWN, GROWN, HAZE, HOLD_SHEET, LAYER_VIEW, TIMES, above, createCamera, ease, eyeOf, goalClear, heardFrom, moved, ringOf, ringOn, screenOf, shot, soft, standsAt, stateAt, turnTo } from "./camera.js";
import { HOMES, flatTurn, streetSide, widen as wider } from "./houses.js";
import { createSkyReport, skyAt, skyCss } from "./sky.js";
import { SUN_RUN, showOf, solar } from "./shows.js";
import { isMissingFloor } from "./fronts.js";
import { cityAt, labelsOf } from "./labels.js";
import { REST, nextJob, runSteps } from "./steps.js";
import { createCity } from "./city.js";
import { createLight } from "./light.js";
import { createLayers } from "./layers.js";
import { createRooms } from "./flat.js";
import { wallNamed } from "./sides.js";

const START_BUDGET = 8, LATER_BUDGET = 4; // ms of building per frame: before the first picture, and beside a moving one
const FIRST_LIGHT = { after: 150, takes: 2200 }; // the first picture comes out of the haze
const RISE = { after: 200, takes: 500 }; // the walls of a flat that was just read
const SPREAD = { from: 110, to: 420, takes: 1600 }; // the houses further out grow in a ring that runs outward, metres and ms
const GROW = 1200; // ms in which the trees of a sample grow when they come while somebody looks
const KEPT = 3; // added houses that stay on the graphics card, about 2 MB each (analysis-rendering, 24 December 2026)
const PACE = 100; // ms a frame: slower than this is a slow machine
const SLOW_FRAMES = 10; // that many in a row: one stall (a tab that comes back) is not a slow machine
const FLIGHT_RATIO = 1.5;
const CROSS = 400; // ms the old picture takes to go: it fades as a still layer over the new one
const HOP = { least: 400, most: 800 }; // ms of a flight between two flats whose houses share the built scene
const BEHIND = 9000; // the same behind the page's flat map, where asking the card too early would stop the page
const FADE = 400; // ms the picture stands where the flat map looks, while the page fades it in (#c in page.css, 350 ms)
const PATIENCE = 3000; // ms to wait for the graphics card before the first picture is drawn anyway

/**
 * flats: [{ id, name, house, places }]. house: see houses.js, not needed for the three samples. places: see shows.js.
 * onReady({ steps, frames, longest, slowest }): the first picture is there. slowest is the name of the longest step.
 * onFail(): the first house could not be built. No picture comes.
 * onSky({ night, themeColor }): for the page's colours and <meta name="theme-color">.
 * onLabels(list): the names in the picture with their place on the screen, after every picture. onHour(hour): the sun moves by itself.
 * cross: the page's way from one flat to another. A house of the same scene is flown to in 0.4 to 0.8 s, any other one
 * in 2.2 s (?flight= in the address: 1.8, 2.2 or 2.6), and the house changes inside the haze. The first flight, out of
 * the start page, takes 3 s. On a slow machine the camera stands at its end: a still of the old picture fades out to
 * the haze, then the new one fades in. On the way home the new picture is there under a still that fades.
 * Returns null when the browser has no WebGL, and says why in the console. It never throws.
 */
export function mountWorld(canvas, { flats = [], onReady = () => {}, onFail = () => {}, onSky, onLabels = null, onHour = () => {}, calm = matchMedia("(prefers-reduced-motion: reduce)").matches, cross: crossing = false } = {}) {
  let renderer;
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch (error) {
    console.info(`No 3D city in this browser: ${error.message}`);
    return null;
  }
  // What a machine whose frames stay above PACE gives up, one after the other, until the next flat. Never the building,
  // the flat or an answer. "ground": the streets and trees of a sample. "ratio": flights at 1.5,
  // only with ?ratio=flight in the address: changing the canvas's size twice about doubles a flight's worst frame.
  const address = new URLSearchParams(globalThis.location?.search), giveUp = ["ground", ...(address.get("ratio") === "flight" ? ["ratio"] : [])];
  const between = ["1.8", "2.6"].includes(address.get("flight")) ? address.get("flight") * 1000 : TIMES.between;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.debug.checkShaderErrors = false; renderer.toneMapping = T.NoToneMapping; renderer.setClearColor(0, 0);

  const scene = new T.Scene(), lens = new T.PerspectiveCamera(30, 1, 1, 2600);
  const light = createLight(scene), city = createCity(scene), rooms = createRooms(), layers = createLayers({ calm });
  const camera = createCamera({ calm, state: { haze: calm ? 0 : 1 } }), report = createSkyReport(onSky);

  const known = new Map(flats.map((flat) => [flat.id, flat])), homeOf = (id) => known.get(id)?.house ?? HOMES[id] ?? null;
  const plans = new Map(), signs = new Map(), built = new Map();
  const start = flats.find((flat) => homeOf(flat.id))?.id ?? "kreuzberg";
  let chosen = start, at = null; // the flat the page is at, and the house in the picture (another one until the flight is half way)
  let asleep = true; // the night of the start page: the next flight is the first one, and ends it
  let view = "land", open = null, show = null, hearing = null, wall = null, hour = 12, sunRun = null, sheet = 0;
  let away = false, picked = false; // a flat was asked for since the start page; night or day was chosen after that: the first flight leaves it as it is
  let arriving = false, dark = true, pace = 0; // the next house is made behind the page's flat map; the night was asked for; ms a frame, lately
  let cross = null; // the flat that takes over in the next frame in which its house stands: { id, trip, job, hop, done }
  let stills = []; // old pictures that fade out over the canvas, the newest right above it: { el, from, k, free, ms }
  let opening = false; // a new picture waits in the haze until the old one has faded out
  let under = false; // the canvas fades in below the newest still: the page had faded it half into its flat map
  let arrived = false; // a flight from another building brought the camera to this one, and nothing else was asked for since
  let piece = null; // the piece of sample furniture that was tapped, its name and size in the picture
  let claims = null; // the claims of a listing at their places: { id, stops, on, said }, on once the camera goes from one to the next
  let slow = 0, lagging = false, given = new Set(), was = {}; // slow frames in a row; were there SLOW_FRAMES for this flat; what was given up for it; the state of the last picture
  let ticks = 0, dragged = false; // frames so far; the last flight between two buildings was drawn too slowly: the next switch cross-fades
  let size = [1, 1], dirty = true, shadows = null, painted = null, trips = 0, dead = false, frame = 0, clock = 0, last = null;

  // ---------- the picture ----------
  const screen = () => screenOf({ width: size[0], height: size[1], sheet });
  const target = (id = chosen, name = view) => {
    const to = wall && id === chosen && open === "night" && name === "house" ? heardFrom(wall, homeOf(id)) : null; // the wall that is shown
    if (to) return { ...shot(name, { ...homeOf(id), yaw: to.yaw }, screen()), ...to };
    const plan = plans.get(id), pose = shot(name, homeOf(id), screen(), { plan: plan?.plan, side: plan?.side, stack: built.get(id)?.sign?.top, ...(id === chosen && show?.more) });
    if (name === "work" && id === chosen) return goalClear(pose, homeOf(id), screen(), show?.marks, ringOf(show));
    // Missing floors: on a phone the picture moves until both floor names fit, the listing's above the city's.
    const sign = built.get(id)?.sign, below = screen().wide ? 0 : sheet;
    if (!sign || !["city", "stack"].includes(name)) return pose;
    const [city] = labelsOf({ state: pose, view: name, house: homeOf(id), sign, high: size[1] });
    return moved(pose, homeOf(id), screen(), [city.at.x, city.at.y, city.at.z], cityAt(size[1], below));
  };

  function paintSky() { // the sky is the page behind the see-through canvas
    const { day } = camera.state;
    if (day === painted) return;
    painted = day; canvas.style.background = skyCss(day); report(day);
  }
  function aim(s, house) {
    const eye = eyeOf(s, house);
    lens.position.set(...eye.position); lens.lookAt(...eye.target); lens.near = eye.near; lens.far = eye.far;
    lens.setViewOffset(size[0], size[1], s.offx, s.offy, size[0], size[1]); // also puts near and far to work
    lens.updateMatrixWorld();
  }
  function pose(s, h, turning = false) { // everything for one picture except drawing it. turning: the camera goes into or out of the flat
    const now = skyAt(s.day), sunAt = h.layer?.sunAt ?? null;
    city.update(s, h, now, given.has("ground")); rooms.update(s, h);
    const span = light.update(s, h.spot.position, now, sunAt);
    aim(s, h.house);
    // key: all that a shadow depends on. cast: of that, what a flight does not change bit by bit: what throws a shadow
    // (walls and furniture from 0.6 into the flat on, see flat.js), how far the shadows reach, where the sun stands.
    // Into or out of the flat the day is left out: by night the flat brings it, and it would draw the map in every frame.
    // stood: while the next house is still being built, the houses in front of the old one stand again. Their shadows are
    // drawn once there, while the camera is fast: left to a later draw (the next house's shaders make one) they snap in
    // during the wait. Not for a house that stands: that drawing would land in the frame in which the two change.
    const stood = camera.flying && !built.has(chosen) && s.clear < 0.05;
    const cast = [sunAt?.join(), h.house.id, s.wave, turning || s.day, s.lift, span, s.flat > 0.6, h.flat?.g.id, h.flat?.g.visible, h.layer?.g.id, stood].join();
    return { cast, key: [cast, s.clear, s.flat, h.solid.visible, span > 95 && h.far?.wave].join() };
  }
  function draw() {
    dirty = false;
    at.layer?.tick?.(clock / 1000, hearing ?? wall, !!hearing);
    const s = camera.state, flying = camera.flying || (camera.busy && ["flat", "dist", "clear"].some((k) => s[k] !== was[k]));
    const turning = camera.busy && s.flat !== was.flat;
    was = { ...s };
    const full = Math.min(devicePixelRatio || 1, 2), ratio = flying && given.has("ratio") ? Math.min(full, FLIGHT_RATIO) : full;
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
    // While the old picture of a slow machine still fades out, the new house is not seen, whatever is tapped (D-120).
    const now = pose(opening ? { ...s, haze: 1 } : s, at, turning);
    // Shadows only when something moved, and while the camera is on its way only when what throws them changes: the
    // map is drawn at the start and at the end of a flight, not in each of its frames.
    const moved = camera.busy ? now.cast !== shadows?.cast : now.key !== shadows?.key;
    if (moved || at.layer?.live?.(clock / 1000, hearing)) { shadows = now; renderer.shadowMap.needsUpdate = true; }
    renderer.render(scene, lens);
    if (onLabels) onLabels(labels());
  }
  function labels() {
    if (camera.flying || at.house.id !== chosen || veiled() || opening) return []; // a new name never stands on the old house
    const plan = plans.get(chosen);
    const ring = view === "work" && ringOf(show);
    // With one wall lit the camera has turned to it: a name over a wall behind the house would stand on the lit one.
    const marks = open === "night" && (hearing ?? wall) ? show?.marks.filter(facesUs) : show?.marks;
    const said = claims?.on ? claims.stops.labels().map(({ quote, result = "", at: [x, y, z] }, i) => ({ id: `claim${i}`, title: quote, small: result, kind: "claim", at: { x, y, z }, first: false })) : [];
    const inFlat = plan && rooms.furnished(at) && camera.state.flat > 0.92 && camera.state.lift > 0.85, { w, d } = plan?.plan ?? {};
    const sample = !inFlat ? [] : [
      ...(piece?.flat === at.flat ? [{ id: "piece", title: piece.name, small: piece.size, kind: "room", at: { flat: piece.at }, first: true }] : []),
      { id: "sample", title: "Sample furniture", small: "", ...(["left", "right"].includes(plan.side) ? { kind: "room", at: { flat: [-w / 3, 0, -d / 2 - 0.8] } } : { kind: "right", at: { flat: [w / 2, 0, 1 - d / 2] } }), first: true },
    ];
    return [...sample, ...labelsOf({ state: camera.state, view, house: at.house, name: known.get(chosen)?.name, plan: plan?.plan, side: plan?.side, marks, sign: at.sign, arrived, high: size[1], sheet: screen().wide ? 0 : sheet }), ...said]
      .map((label) => { const v = label.at.flat ? at.spot.localToWorld(new T.Vector3(...label.at.flat)) : new T.Vector3(label.at.x, label.at.z, -label.at.y); return { ...label, ...onScreen(v), ...(ring && label.small.endsWith(" on foot") && { ring: ringOn(camera.state, at.house, screen(), ring) }) }; });
  }
  /** A wall's mark is on the camera's side of the middle of its house. North is -z in the picture. */
  function facesUs({ x, y }) {
    const [e, n] = at.house.at;
    return (x - e) * (lens.position.x - e) + (y - n) * (-lens.position.z - n) > 0;
  }
  function onScreen(v) { v.project(lens); return { left: ((v.x + 1) / 2) * size[0], top: ((1 - v.y) / 2) * size[1], front: v.z < 1 }; }

  // ---------- from one picture to the next without a flight ----------
  /** Keeps what is on the screen as a still layer above the canvas. */
  function freeze(opacity = 1, ms = CROSS) {
    if (!at || canvas.hidden || !canvas.after) return;
    draw(); // the canvas can only be read right after it was drawn
    const still = canvas.ownerDocument.createElement("canvas");
    still.width = canvas.width; still.height = canvas.height; still.className = "still"; still.setAttribute("aria-hidden", "true");
    still.style.background = canvas.style.background; // the sky is behind the drawing, not in it
    still.getContext("2d").drawImage(canvas, 0, 0);
    still.style.opacity = opacity;
    for (const older of stills) { older.from *= 1 - older.k; older.k = 0; } // they go on from where they are
    under = opacity < 1;
    canvas.style.opacity = under ? 0 : "";
    canvas.after(still);
    stills.push({ el: still, from: opacity, k: 0, free: false, ms });
  }
  /** Is the old picture still more than half of what is seen? */
  function veiled() { return stills.some(({ from, k }) => from * (1 - k) > 0.5); }
  /** The stills fade while no house is waited for. */
  function fadeStills(passed) {
    const was = veiled();
    for (const still of stills) {
      if (cross && !still.free && !opening) continue;
      still.k = Math.min(1, still.k + Math.min(100, passed) / still.ms);
      still.el.style.opacity = still.from * (1 - still.k);
      if (under && still === stills.at(-1)) canvas.style.opacity = still.k;
      if (still.k === 1) still.el.remove();
    }
    stills = stills.filter((still) => still.k < 1);
    if (was && !veiled()) dirty = true; // the names come now
    if (under && !stills.length) { under = false; canvas.style.opacity = ""; }
  }
  /** The stills go: with the canvas, which the page fades into its flat map (now: false), or at once. */
  function uncross(now = false) {
    for (const still of stills) still.free = true;
    if (now) { for (const still of stills) still.el.remove(); stills = []; }
    under = false; canvas.style.opacity = "";
  }
  /** The house that was waited for stands: it takes over, with the camera already at its end, or a short flight away. */
  function crossOver() {
    const { id, trip, job, hop, done } = cross;
    if (!job.over) return;
    cross = null;
    if (trip !== trips) return done(false);
    const from = at, up = camera.state.up ?? 0;
    camera.stop();
    if (!place(id)) { chosen = from.house.id; view = "house"; open = show = null; camera.look(() => target(), TIMES.settle); return done(false); }
    const to = () => ({ ...target(id), haze: 0, up: 0 });
    Object.assign(camera.state, { wave: GROWN, lift: 1 });
    if (hop) { // one scene: the camera flies, also over the height of a storey
      const end = to(), s = camera.state;
      s.up = up + from.house.z - at.house.z;
      const far = Math.min(1, Math.max(Math.abs(turnTo(s.yaw, end.yaw) - s.yaw) / Math.PI, Math.abs(Math.log(end.dist / s.dist)), Math.abs(s.up) / 30));
      camera.setNight(dark);
      camera.look(to, HOP.least + (HOP.most - HOP.least) * far);
    } else { // a slow machine: the camera stands at its end, in the haze, until the old picture has faded out to it
      Object.assign(camera.state, to(), { day: dark ? 0 : 1, haze: 1 });
      opening = true;
    }
    paintSky(); draw(); done(true);
  }

  function loop(time) {
    if (dead) return;
    frame = requestAnimationFrame(loop);
    const passed = last === null ? 0 : Math.max(0, time - last);
    if (at && !arriving) { // not while it builds behind the map
      pace += (Math.min(1000, passed) - pace) * 0.2;
      slow = pace > PACE ? slow + 1 : 0;
      const next = giveUp[given.size];
      lagging ||= slow >= SLOW_FRAMES;
      if (slow >= SLOW_FRAMES && next) { given.add(next); slow = 0; }
    }
    ticks++; clock += Math.min(250, passed); last = time; // a pause of the browser is no jump in a flight
    fadeStills(passed);
    if (opening && !stills.length && !cross) { // never two houses: only now the newest one comes out of the haze
      camera.state.haze = 1; camera.go({ haze: 0 }, HAZE, soft); // also after a tap or a question chip meanwhile
      opening = false; dirty = true;
    }
    if (cross) crossOver();
    const job = nextJob([...jobs.values()].filter((j) => j.next), { target: chosen, busy: !!at && !arriving && camera.busy });
    if (job) { const work = job.next; job.next = null; work(); }
    if (dead) return;
    moveSun();
    if (at) spread(at);
    if (growing(at)) grow(at);
    const moved = camera.tick(clock);
    if (claims && at) followClaims();
    paintSky();
    // Behind the flat map nothing is drawn. While the page still fades the old picture out, a glimpse must not blank it.
    if (at && (!arriving || canvas.hidden === false) && (moved || dirty || at.layer?.live?.(clock / 1000, hearing))) draw();
  }

  // ---------- building, in small steps before the picture of each frame ----------
  // A job is a house, or the looks of the layers (id null). next: its work for the coming frame. One job works per frame.
  const jobs = new Map(), working = new Set(), programs = new Set(), casts = new Set(), waiting = [], total = { steps: 0, frames: 0, longest: 0, slowest: "" };
  let samples = null, broken = false;

  const named = (what, f) => Object.assign(f, { what });
  async function run(job, steps) {
    const first = !at, work = runSteps(steps, {
      budget: first || arriving || cross ? START_BUDGET : LATER_BUDGET, frame: (f) => { job.next = f; },
      each(step, ms) { if (first && ms > total.longest) { total.longest = ms; total.slowest = step.what ?? "building houses"; } },
    });
    working.add(work);
    const got = await work.done;
    working.delete(work);
    if (first) { total.steps += got.steps; total.frames += got.frames; }
    return got.finished && !dead;
  }
  /** Asks for a house. done: true when it stands. */
  function ensure(id) {
    let job = jobs.get(id);
    if (!job) {
      job = { id, over: false, next: null }; jobs.set(id, job);
      job.done = build(job).catch((error) => console.error(`The 3D city could not build ${id}`, error)).then(() => { job.over = true; return built.has(id); });
    }
    return job;
  }
  async function build(job) {
    const h = city.begin(homeOf(job.id)), first = !at, rest = target(job.id, "house");
    if (!(await run(job, city.steps(h, eyeOf(rest, h.house).position)))) return;
    furnish(h);
    if (!(await warm(job, h, looks(h), first))) return;
    built.set(job.id, h);
    fit(job.id); furnish(h); dress(h);
    tidy(); addFar(job.id); addGround(job.id);
  }
  /** The streets and trees of a sample, once its house stands. They hold nothing up, and nobody is told when they do not come. */
  async function addGround(id) {
    await new Promise(whenReady); // never before the first picture
    const h = built.get(id), key = `${id} ground`;
    if (dead || !h?.house.hm) return;
    const job = { id, next: null };
    try {
      const { GROUND } = await import("./ground_data.js");
      if (dead) return;
      jobs.set(key, job);
      if (!(await run(job, city.planted(h, GROUND[id]))) || !(await warm(job, h, [h.ground]))) return;
      if (calm || h !== at) h.ground.userData.grown = 1; else h.ground.userData.start = clock;
      dirty = true;
    } catch (error) {
      console.error(`The 3D city has no streets and trees for ${id}`, error);
    } finally {
      jobs.delete(key);
    }
  }
  const growing = (h) => h?.ground?.userData.start !== undefined && h.ground.userData.grown < 1;
  function grow({ ground }) {
    ground.userData.grown = soft(Math.min(1, (clock - ground.userData.start) / GROW)); dirty = true;
  }
  const farJob = (id) => `${id} far`;
  /** The houses further out, for a house that stands: built and warmed up like the others, then they grow. */
  async function addFar(id) {
    const h = built.get(id), key = farJob(id);
    if (dead || !h || h.far || !h.house.far?.length || jobs.has(key)) return;
    const job = { id, next: null }; jobs.set(key, job);
    try {
      if ((await run(job, city.further(h))) && h.far && (await warm(job, h, [h.far.walls, h.far.windows]))) {
        h.far.g.visible = true; dirty = true; shadows = null;
        if (calm || h !== at) h.far.wave = GROWN; else h.far.start = clock;
      }
    } catch (error) {
      console.error(`The 3D city could not build the houses further out of ${id}`, error);
    }
    jobs.delete(key); tidy();
  }
  const spreading = (h) => h?.far?.start !== undefined && h.far.wave < GROWN;
  function spread(h) {
    if (!spreading(h)) return;
    const k = Math.min(1, (clock - h.far.start) / SPREAD.takes);
    h.far.wave = k === 1 ? GROWN : SPREAD.from + (SPREAD.to - SPREAD.from) * soft(k); dirty = true;
  }
  /** A flat whose floor was corrected: its house stands, only the storey moves. */
  function fit(id) {
    const h = built.get(id), house = homeOf(id);
    if (h && h.house !== house) { city.storey(h, house); dirty = true; shadows = null; }
  }
  /** Only the last added houses stay: the older ones give their memory back, and are built again if somebody returns. */
  function tidy() {
    if (dead) return;
    const old = [...built].filter(([id, h]) => !h.house.hm && id !== start), spare = old.filter(([id, h]) => h !== at && id !== chosen && !jobs.has(farJob(id))).slice(0, Math.max(0, old.length - KEPT));
    if (!spare.length) return;
    if (programs.size) { Promise.all(programs).then(tidy); return; } // three.js still asks about shaders it is making
    for (const [id, h] of spare) { layers.clear(h); rooms.remove(h); rooms.sign(h, null); city.free(h); built.delete(id); jobs.delete(id); }
  }
  const leaves = (h) => { const list = []; h.g.traverse((o) => { if (o.isMesh || o.isLine || o.isSprite) list.push(o); }); return list; };
  const looks = (h) => [...new Map(leaves(h).map((o) => [`${o.geometry.id} ${o.material.id}`, o])).values()];
  const nameOf = (h, o) => Object.keys(h).find((key) => h[key] === o) ?? `${o.type} ${o.material.type}`;
  /** Only this house is there while f works: three.js makes other shaders when it counts two lamps. */
  function alone(h, f) {
    const other = at && at !== h ? at.g : null, far = h.far?.g, seen = far?.visible;
    if (other) other.visible = false;
    if (far) far.visible = true;
    h.g.visible = true; f(); h.g.visible = at === h;
    if (far) far.visible = seen;
    if (other) other.visible = true;
  }
  /**
   * Gets these parts of a house ready for the graphics card, before a picture needs them: it makes their shaders on its
   * own time, then each part is drawn once. first: also everything that is there only once.
   */
  async function warm(job, h, parts, first = false) {
    const made = [], compile = (o) => named(`shader of ${nameOf(h, o)}`, () => alone(h, () => {
      const program = renderer.compileAsync(o, lens, scene).finally(() => programs.delete(program));
      programs.add(program); made.push(program);
    }));
    if (!(await run(job, [...(first ? city.common : []), ...parts].map(compile)))) return false;
    await Promise.race([Promise.all(made), new Promise((yes) => setTimeout(yes, arriving ? BEHIND : PATIENCE))]);
    return !dead && run(job, glimpses(h, parts, first));
  }
  /**
   * One at a time and one per frame, so that no frame has to send the whole city to the graphics card. The shaders of
   * the shadows cannot be made ahead like the others: three.js makes them when it draws the shadow, so each kind of
   * shadow has a step of its own.
   */
  function* glimpses(h, parts, first) {
    const step = (what, which, shadow) => named(what, () => { glimpse(h, which(), shadow); return REST; });
    for (const o of parts) yield step(`picture of ${nameOf(h, o)}`, () => [o]);
    if (first) yield step("empty shadow map", () => [], true);
    for (const o of parts) {
      const kind = [o.customDepthMaterial?.id, o.isInstancedMesh, !!o.instanceColor, o.material.side].join();
      if (!o.castShadow || casts.has(kind)) continue;
      casts.add(kind);
      yield step(`shadow of ${nameOf(h, o)}`, () => [o], true);
    }
    if (first) yield step("whole picture", () => leaves(h), true);
  }
  /** Draws these parts of a house into one pixel. The picture of the same frame has to be drawn after it. */
  function glimpse(h, parts, shadow = false) {
    const all = leaves(h);
    alone(h, () => {
      pose({ ...camera.state, ...target(h.house.id, "house"), haze: 0, wave: GROWN }, h);
      if (samples) samples.visible = true;
      for (const o of all) o.visible = parts.includes(o);
      if (shadow) { renderer.shadowMap.needsUpdate = true; shadows = null; } // else the shadows of the picture stay as they are
      renderer.setScissorTest(true); renderer.setScissor(0, 0, 1, 1); renderer.render(scene, lens); renderer.setScissorTest(false);
      for (const o of all) o.visible = true;
      if (samples) samples.visible = false;
    });
    dirty = true;
  }
  /** Every look of the layers, hidden in the house of the first picture. So the first tap on a button finds its shaders. */
  async function warmLayers(h) {
    const job = { id: null, next: null }; jobs.set(null, job);
    samples = layers.samples(); samples.visible = false; h.g.add(samples);
    if (!(await warm(job, h, [...samples.children]))) return; // dispose() takes them away with the house
    h.g.remove(samples);
    for (const o of samples.children) if (o.isInstancedMesh) o.dispose();
    samples = null;
  }
  /** The flat and the sign of a house. */
  function furnish(h) {
    const plan = plans.get(h.house.id);
    if (plan && h.plan !== plan) rooms.put(h, plan.plan, plan.side, plan.things);
    if (!plan) rooms.remove(h);
    h.plan = plan ?? null;
    const facts = signs.get(h.house.id) ?? null, sign = JSON.stringify(facts);
    if (h.facts !== sign) { rooms.sign(h, facts); h.facts = sign; } // the same sign stays: a new one would need new shaders
    dirty = true;
  }
  /** The layer that is open belongs to the house of the chosen flat. */
  function dress(h) {
    if (h.house.id === chosen && show) { layers.put(h, show.what); if (h.layer.sunAt) h.layer.sunAt = solar(hour); } else layers.clear(h);
    dirty = true; shadows = null;
  }
  function place(id) {
    if (!built.has(id)) return false;
    if (at && at.house.id !== id) { given = new Set(); slow = 0; lagging = false; } // the next flat starts with everything again
    at = built.get(id);
    built.delete(id); built.set(id, at); // the last one seen is the last one in the list
    for (const h of built.values()) h.g.visible = h === at;
    dirty = true; shadows = null; tidy();
    return true;
  }

  async function begin() {
    if (!(await ensure(start).done)) { // the page keeps its still picture
      broken = true; for (const f of waiting.splice(0)) f();
      if (!dead) onFail();
      return;
    }
    place(start);
    camera.go({ haze: 0 }, FIRST_LIGHT.takes, soft, FIRST_LIGHT.after);
    camera.sway(true);
    draw(); onReady(total);
    for (const f of waiting.splice(0)) f();
    await warmLayers(at);
    if (dead) return;
    for (const id of known.keys()) prepare(id);
  }
  const whenReady = (f) => { if (at || broken) f(); else waiting.push(f); };

  // ---------- what the page asks for ----------
  const idOf = (flat) => (typeof flat === "string" ? flat : flat?.id);
  const learn = (flat) => { if (flat && typeof flat === "object") known.set(flat.id, { ...known.get(flat.id), ...flat }); fit(idOf(flat)); return idOf(flat); };

  /**
   * Builds the house of a flat before somebody flies to it, while the camera stands (nextJob). Added houses only as many
   * as stay on the graphics card: more would be built again and again.
   */
  function prepare(flat) {
    const id = learn(flat), house = homeOf(id);
    const added = () => [...jobs].filter(([key, job]) => key && key === job.id && key !== start && !homeOf(key).hm).length;
    if (at && !dead && house && (house.hm || jobs.has(id) || added() < KEPT)) ensure(id);
  }

  /**
   * Flies to a flat, the first time out of the night. TIMES in camera.js says how long. True on arrival.
   * map: the page shows a flat map of this flat. Then nothing is drawn until the house is built, the picture begins where
   * the map looks (what map() gives: see above() in camera.js), onHouse() is called with it drawn, and the camera goes down.
   * under: how much of the old picture is still seen, when the page was fading it into its flat map (mountWorld's cross).
   */
  function flyTo(flat, { map = null, onHouse = () => {}, under: seen = 1 } = {}) {
    const id = learn(flat), trip = ++trips;
    arriving = false;
    if (!homeOf(id)) return Promise.resolve(false);
    if (claims?.on || claims?.id !== id) leaveClaims();
    away = true;
    chosen = id; // at once: a layer the page asks for right after this belongs to this flat
    return new Promise((done) => whenReady(() => { if (trip !== trips || broken || dead) done(false); else (map ? arrive(id, trip, map, onHouse) : fly(id, trip, seen)).then(done); }));
  }
  async function arrive(id, trip, map, onHouse) {
    const before = at.house.id, job = ensure(id);
    cross?.done(false); cross = null; uncross(true); opening = false;
    for (const h of built.values()) layers.clear(h);
    camera.stop(); view = "house"; open = show = sunRun = wall = null; arriving = true; arrived = false;
    await job.done;
    // The old picture first fades out whole: the new house is not drawn into a half faded canvas.
    await Promise.all((canvas.getAnimations?.() ?? []).map((fading) => fading.finished?.catch(() => {})));
    if (trip !== trips || dead) return false;
    arriving = false; dirty = true;
    if (!place(id)) { chosen = before; view = "house"; open = show = null; camera.look(() => target(), TIMES.settle); return false; }
    const first = asleep;
    if (first && !picked) dark = false; // the first flat brings the day
    const seen = map(), day = dark ? 0 : 1;
    camera.stop(); asleep = false;
    Object.assign(camera.state, target(id, "house"), seen && above(at.house, screen(), seen), { haze: 0, wave: GROWN, lift: 1, day, up: 0 });
    paintSky();
    const landing = down(id, first ? TIMES.arriveThere : DOWN); // before the picture: no name stands in it while the camera moves
    draw(); onHouse();
    return landing;
  }
  /** From where the flat map looks down to the house, out of the start page as long as a first flight: only when the map has faded out, so that the two never turn against each other. */
  function down(id, ms = DOWN) {
    const landing = camera.fly({ from: at.house, to: at.house, target: () => target(id, "house"), ms, wait: FADE, held: () => Boolean(canvas.getAnimations?.().length) });
    if (view !== "house") camera.look(() => target()); // what was asked for meanwhile: after the landing
    return landing;
  }
  /** The picture was away and the flat map stood there. It comes back where the map looks: map() as in flyTo(). */
  function rejoin(map) {
    if (dead || calm || !at || at.house.id !== chosen || arriving || camera.flying) return false;
    const seen = map();
    if (!seen) return false;
    camera.stop();
    Object.assign(camera.state, target(chosen, "house"), above(at.house, screen(), seen), { haze: 0, wave: GROWN, lift: 1, up: 0 });
    down(chosen); draw();
    return true;
  }
  async function fly(id, trip, seen = 1) {
    const soft = crossing && !calm;
    const first = asleep, from = at.house, to = homeOf(id), same = from.id === id, job = ensure(id);
    const waited = cross; // a house was waited for: its still is what is on the screen
    cross = null; waited?.done(false);
    // One scene: the houses of one place. Flats of one house are flown between, also one whose house is still to be built:
    // until it stands the old one stays in the canvas, and no still is needed. To any other building it is the long
    // flight below. Cross-faded are: a slow machine, and a picture the page had half faded into its flat map.
    const hop = soft && !same && !opening && seen === 1 && String(from.km) === String(to.km);
    const fades = soft && !same && !hop && (seen < 1 || lagging || dragged || opening);
    if (fades) dragged = false;
    if (fades && !opening && !(waited && !waited.hop && stills.length)) freeze(seen); // else its still is what is seen already
    const long = !same && !hop && !fades && !first; // the flight to another building leaves with what was open
    for (const h of built.values()) if (!long || h !== at) layers.clear(h);
    view = "house"; open = show = sunRun = wall = null; dirty = true;
    arrived = long;
    if (same && !first && !camera.flying) { camera.look(() => target(), TIMES.settle); return true; }
    if (fades || hop) { // in the next frame: by then the page has said which layer it wants to see there
      if (first && !picked) dark = false; // the first flat brings the day
      asleep = false; camera.stop();
      return new Promise((done) => { cross = { id, trip, job, hop, done }; });
    }
    if (calm && !job.over) { await job.done; if (trip !== trips || dead) return false; }
    const dawn = first && !picked;
    let missing = false;
    asleep = false;
    if (dawn) dark = false;
    const took = clock, drawn = ticks;
    const landed = await camera.fly({
      from, to, target: () => target(id, view === "flat" ? "house" : view), ms: first ? (same ? TIMES.arriveHere : TIMES.arriveThere) : between,
      dawn, ready: () => job.over, hold: screen().wide || !sheet ? undefined : HOLD_SHEET,
      onHouse: () => {
        if (!calm && built.has(id)) layers.clear(at); // under the full haze: nothing of the old house stays
        missing = !place(id); if (missing) camera.stop();
      },
    });
    if (missing && trip === trips) { chosen = from.id; asleep = first; view = "house"; open = show = null; camera.look(() => target(), TIMES.settle); return false; }
    // A slow machine draws a flight in so few frames that lagging never counts enough of them: its mean frame tells.
    if (long && landed) dragged = (clock - took) / (ticks - drawn) > PACE;
    if (calm && landed && view !== "house") camera.look(() => target());
    return landed;
  }

  /**
   * The houses further out around an added address came later: [{ outline, floors, holes }] in the city's grid (ringOf in
   * near.js). They grow while the visitor looks, and the camera does not move. False when they are there already.
   */
  function widen(flat, around) {
    const id = idOf(flat);
    if (dead || !wider(homeOf(id), around)) return false;
    addFar(id); // or build() does it, when the house stands
    return true;
  }

  function setNight(night) { picked = away; dark = !!night; camera.setNight(!!night); if (calm) paintSky(); }

  /**
   * night, sun, rooms, work, food, kids, green, safety, money, ghost, or null for the house alone. places: data that came
   * later, see shows.js. False when there is nothing to show yet: then the picture is the house.
   */
  function showLayer(name = null, places = null) {
    if (places) known.set(chosen, { ...known.get(chosen), id: chosen, places: { ...known.get(chosen)?.places, ...places } });
    const house = homeOf(chosen), got = name ? showOf(name, house, known.get(chosen)?.places) : null;
    const there = () => !!got || (name === "rooms" && plans.has(chosen)) || (name === "ghost" && isMissingFloor(signs.get(chosen)));
    whenReady(() => {
      if (dead || broken) return;
      if (name) leaveClaims();
      if (name !== "night") wall = null;
      if (name !== open && !camera.flying) arrived = false; // another question, asked at rest
      open = name; show = got; view = there() ? LAYER_VIEW[name] : "house"; sunRun = null;
      camera.sway(false);
      if (built.has(chosen)) dress(built.get(chosen));
      if (name === "sun" && !calm) sunRun = { start: null };
      camera.look(() => target(), name ? TIMES.layer : TIMES.close);
    });
    return there();
  }
  /** "house", "flat" or "city", without a layer. */
  function look(name) {
    whenReady(() => {
      if (dead || broken) return;
      leaveClaims(); arrived = false; open = show = sunRun = wall = null; view = name === "flat" && !plans.has(chosen) ? "house" : name;
      if (view === "house" && built.get(chosen)?.sign) view = "stack"; // the camera holds the missing floors
      camera.sway(false);
      if (built.has(chosen)) dress(built.get(chosen));
      camera.look(() => target(), TIMES.look);
    });
  }

  /**
   * plan: what the plan reader returns, with street ("left", "right", "top" or "bottom") and things (furniture) if known.
   * The same rooms with another street turn the flat in place. Null takes the flat out.
   */
  function setFlat(flat, plan) {
    const id = learn(flat), before = plans.get(id), h = built.get(id), here = id === chosen && at === h && !camera.flying;
    if (!plan) {
      plans.delete(id); if (h) furnish(h);
      if (here && view === "flat") look("house");
      return;
    }
    const again = before?.plan.rooms === plan.rooms && before.things === plan.things, side = plan.street ?? (again ? before.side : streetSide(plan));
    if (again) {
      const old = before.side; before.side = side;
      if (!h || old === side) return;
      rooms.turn(h, side); dirty = true; shadows = null;
      if (here && view === "flat") { // the camera turns with the flat, so the drawing stays where it is on the screen
        camera.state.yaw += turnTo(0, flatTurn(h.house, side) - flatTurn(h.house, old));
        camera.look(() => target(), TIMES.sheet);
      }
      return;
    }
    plans.set(id, { plan, side, things: plan.things });
    if (h) { furnish(h); shadows = null; }
    whenReady(() => { // the page waits for this plan: go in, and the walls rise
      if (dead || broken || id !== chosen || open !== "rooms" || !plans.has(id)) return;
      view = "flat";
      if (camera.flying) camera.look(() => target(), TIMES.plan); // after the landing, and the walls stand already
      else if (at.house.id === id) { camera.state.lift = 0; camera.look(() => target(), TIMES.plan); camera.go({ lift: 1 }, RISE.takes, ease, RISE.after); }
    }); // otherwise fly() waits for the house, and goes in by itself
  }

  /** The floor the city does not know floats above the house. facts: { listed, register, colour }, null takes it away. */
  function setFloorSign(flat, facts) {
    const id = learn(flat);
    signs.set(id, facts);
    if (built.has(id)) furnish(built.get(id));
    return isMissingFloor(facts);
  }

  // ---------- the claims of the listing, each at its place on the building ----------
  /**
   * stops: createClaimStops() of claim_stops.js. Once the camera has landed at this flat it goes from claim to claim,
   * and onLabels also gets each claim: kind "claim", title its words, small its result. A tap stops the camera. Null
   * ends it and shows the house; another flat, view or question ends it too.
   */
  function showClaims(flat, stops) {
    if (stops) { leaveClaims(); claims = { id: idOf(flat), stops, on: false, said: "" }; return; }
    const on = claims?.on;
    leaveClaims();
    if (on) camera.look(() => target(), TIMES.look);
  }
  function leaveClaims() {
    if (claims?.on) { camera.go({ up: 0 }, TIMES.look, soft); dirty = true; }
    claims = null;
  }
  function followClaims() {
    const { stops } = claims;
    if (!claims.on) {
      if (chosen !== claims.id || at.house.id !== chosen || arriving || cross || opening || camera.busy) return;
      claims.on = true; stops.start(standsAt(camera.state, at.house), { calm });
    }
    stops.tick(clock);
    if (!stops.stopped) Object.assign(camera.state, stateAt(stops.camera(), camera.state, at.house));
    const said = JSON.stringify([stops.labels(), stops.camera()]);
    if (said !== claims.said) { claims.said = said; dirty = true; }
  }
  /** A tap: a flight goes faster, the way from claim to claim ends. */
  function tapped() { if (claims?.on) claims.stops.tap(); camera.faster(); }

  // ---------- the hour of the sun ----------
  function putHour(value) { hour = value; if (at?.layer?.sunAt) at.layer.sunAt = solar(hour); dirty = true; }
  function moveSun() {
    if (!sunRun || !at || camera.flying) return;
    sunRun.start ??= clock + SUN_RUN.after;
    const k = Math.min(1, (clock - sunRun.start) / SUN_RUN.ms);
    if (k < 0) return;
    if (k === 1) sunRun = null;
    putHour(SUN_RUN.from + (SUN_RUN.to - SUN_RUN.from) * soft(k));
    onHour(hour);
  }

  // ---------- the size of the window, the finger ----------
  function resize() {
    size = [innerWidth, innerHeight];
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(size[0], size[1], false);
    lens.aspect = size[0] / size[1]; dirty = true;
    if (view === "land") { const to = target(start); if (at) camera.refit(to, 1); else Object.assign(camera.state, to, { haze: camera.state.haze }); }
    else camera.refit(target(), 200);
  }
  const fingers = new Map();
  let gap = 0, still = false, pressed = [0, 0]; // still: one finger went down and has not moved: a tap
  /** A tap in the flat names the piece of furniture under it, a tap beside one takes the name away. */
  function touch(x, y) {
    if (!at || view !== "flat" || camera.flying) return;
    const ray = new T.Raycaster(); ray.setFromCamera(new T.Vector2((x / size[0]) * 2 - 1, 1 - (y / size[1]) * 2), lens);
    const found = rooms.furnished(at) ? rooms.pieceAt(at, ray) : null;
    piece = found && { ...found, flat: at.flat }; dirty = true;
  }
  const HEAR = {
    pointerdown(e) { fingers.set(e.pointerId, [e.clientX, e.clientY]); still = fingers.size === 1; pressed = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); gap = 0; camera.hold(); tapped(); },
    pointermove(e) {
      const p = fingers.get(e.pointerId);
      if (!p) return;
      if (Math.hypot(e.clientX - pressed[0], e.clientY - pressed[1]) > 8) still = false;
      if (fingers.size === 1) camera.turnBy(e.clientX - p[0], e.clientY - p[1]);
      p[0] = e.clientX; p[1] = e.clientY;
      if (fingers.size !== 2) return;
      const [a, b] = [...fingers.values()], now = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (gap && now && view !== "land") camera.zoomBy(gap / now);
      gap = now;
    },
    pointerup(e) { fingers.delete(e.pointerId); gap = 0; if (still) touch(...pressed); },
    pointercancel(e) { fingers.delete(e.pointerId); gap = 0; still = false; },
    wheel(e) { e.preventDefault(); if (claims?.on) claims.stops.tap(); if (view !== "land") camera.zoomBy(Math.exp(e.deltaY * 0.0012)); },
    webglcontextrestored() { shadows = null; dirty = true; },
  };
  for (const [name, f] of Object.entries(HEAR)) canvas.addEventListener(name, f, name === "wheel" ? { passive: false } : undefined);
  addEventListener("resize", resize);

  canvas.style.touchAction = "none";
  resize(); paintSky();
  frame = requestAnimationFrame(loop);
  begin();

  return {
    flyTo, setNight, showLayer, setFlat, setFloorSign, uncross,
    /** Ends everything and gives the memory of the graphics card back. */
    dispose() {
      if (dead) return;
      dead = true; trips++; uncross(true);
      cancelAnimationFrame(frame); for (const work of working) work.stop(); camera.stop();
      for (const f of waiting.splice(0)) f();
      for (const [name, f] of Object.entries(HEAR)) canvas.removeEventListener(name, f);
      removeEventListener("resize", resize);
      const free = () => {
        for (const h of built.values()) { layers.clear(h); rooms.remove(h); rooms.sign(h, null); }
        for (const part of [layers, rooms, city, light, renderer]) part.dispose();
      };
      if (programs.size) Promise.all(programs).then(free); else free(); // three.js still asks about shaders it is making
    },
    // Not in the contract yet, see README.md
    look, prepare, widen, rejoin, showClaims, faster: tapped,
    /** False when the picture stands still: it is there, no flight, view, haze, sun or bar is on its way. The start page still swings a little. */
    get busy() { return !dead && !broken && (!at || arriving || !!cross || stills.length > 0 || camera.busy || !!(claims?.on && claims.stops.moving) || spreading(at) || growing(at) || !!sunRun || !!at.layer?.live?.(clock / 1000, null)); },
    /** True when a flight to this flat has nothing to wait for: its house stands, and this machine keeps up. */
    flies(flat) { return built.has(idOf(flat)) && pace < PACE; },
    /** True when the house of this flat can be seen: it is in the picture and the haze is open. */
    shows(flat) { return !!at && !opening && at.house.id === idOf(flat) && camera.state.haze < 0.5; },
    /** The height of the panel on a phone, in pixels: the picture moves into the free part. */
    setSheet(pixels) { sheet = pixels; if (at && view !== "land") camera.refit(target()); },
    /** The switch "Furniture": shows or hides the sample furniture, in every flat. */
    setFurniture(on) { rooms.furnish(!!on); piece = null; dirty = true; shadows = null; },
    /** True when this flat has sample furniture: without it the page shows no switch. */
    hasFurniture: (flat) => !!plans.get(idOf(flat))?.things?.length,
    /** The hour in the layer "sun", 6.6 to 17.8. */
    setHour(value) { sunRun = null; putHour(value); },
    /** "street" or "yard" lets the noise bars of that side beat, null none. With the layer "night" open the camera goes to that side. */
    hear(side) {
      hearing = side; dirty = true; shadows = null;
      whenReady(() => {
        if (dead || broken || !side || open !== "night" || camera.flying) return;
        const to = heardFrom(side, homeOf(chosen));
        camera.go({ ...to, yaw: turnTo(camera.state.yaw, to.yaw) }, TIMES.layer, soft);
      });
    },
    /**
     * Shows one wall while the layer "night" is open: the camera turns to it, it is lit, and its bars stand out. name:
     * "street", "yard" or a compass word ("N", "NE", ...). True when the house has such a wall. Null shows the whole house
     * again. It lasts until another flat, button or view, and makes no sound: that is hear().
     */
    showWall(name) {
      const found = name && homeOf(chosen) ? wallNamed(homeOf(chosen), name) : null;
      if (name && !found) return false;
      whenReady(() => {
        if (dead || broken) return;
        wall = found; dirty = true; shadows = null;
        if (open === "night") camera.look(() => target(), TIMES.layer);
      });
      return !!found;
    },
    /** Back to the start page: night, above the first flat. */
    home() {
      whenReady(() => {
        if (dead || broken) return;
        leaveClaims();
        const fades = crossing && !calm && !!canvas.after;
        if (fades && !(cross && !cross.hop && stills.length)) freeze();
        cross?.done(false); cross = null; opening = false;
        trips++; arriving = away = picked = arrived = false; dark = true; camera.stop();
        for (const h of built.values()) layers.clear(h);
        chosen = start; asleep = true; view = "land"; open = show = sunRun = wall = null; place(start);
        Object.assign(camera.state, { lift: 1, wave: GROWN, haze: calm ? 0 : 0.9, up: 0 }, fades && { ...target(), haze: 0, day: 0 });
        camera.setNight(true); camera.look(() => target(), TIMES.land); camera.sway(true);
        if (fades) paintSky();
      });
    },
  };
}
