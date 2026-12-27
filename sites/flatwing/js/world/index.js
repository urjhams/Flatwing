// The 3D city of Flatwing. mountWorld() is the only thing the page needs: see README.md and docs/agent/CONTRACTS.md, "World".
// This file ties the pieces together: what is built when, what is drawn when, and which flat the picture belongs to.
import * as T from "three";
import { DOWN, GROWN, LAYER_VIEW, TIMES, above, createCamera, ease, eyeOf, goalClear, heardFrom, ringOf, ringOn, screenOf, shot, soft, turnTo } from "./camera.js";
import { HOMES, flatTurn, streetSide, widen as wider } from "./houses.js";
import { createSkyReport, skyAt, skyCss } from "./sky.js";
import { SUN_RUN, showOf, solar } from "./shows.js";
import { isMissingFloor } from "./fronts.js";
import { labelsOf } from "./labels.js";
import { REST, nextJob, runSteps } from "./steps.js";
import { createCity } from "./city.js";
import { createLight } from "./light.js";
import { createLayers } from "./layers.js";
import { createRooms } from "./flat.js";
import { wallNamed } from "./sides.js";

const START_BUDGET = 8, LATER_BUDGET = 4; // ms of building per frame: before the first picture, and beside a moving one
const FIRST_LIGHT = { after: 150, takes: 2200 }; // the first picture comes out of the haze
const RISE = { after: 1000, takes: 1500 }; // the walls of a flat that was just read
const SPREAD = { from: 110, to: 420, takes: 1600 }; // the houses further out grow in a ring that runs outward, metres and ms
const KEPT = 3; // added houses that stay on the graphics card, about 2 MB each (analysis-rendering, 24 December 2026)
const PACE = 100; // ms a frame: slower than this, a flight would stand in the haze for seconds
const VEIL = { day: 0.5, night: 0.45 }; // the thickest haze of a flight to a house that stands, never one plain colour; thinner at night, where there is little to see
const BEHIND = 9000; // the same behind the page's flat map, where asking the card too early would stop the page
const FADE = 400; // ms the picture stands where the flat map looks, while the page fades it in (#c in page.css, 350 ms)
const PATIENCE = 3000; // ms to wait for the graphics card before the first picture is drawn anyway

/**
 * flats: [{ id, name, house, places }]. house: see houses.js, not needed for the three samples. places: see shows.js.
 * onReady({ steps, frames, longest, slowest }): the first picture is there. slowest is the name of the longest step.
 * onFail(): the first house could not be built. No picture comes.
 * onSky({ night, themeColor }): for the page's colours and <meta name="theme-color">.
 * onLabels(list): the names in the picture with their place on the screen, after every picture. onHour(hour): the sun moves by itself.
 * Returns null when the browser has no WebGL, and says why in the console. It never throws.
 */
export function mountWorld(canvas, { flats = [], onReady = () => {}, onFail = () => {}, onSky, onLabels = null, onHour = () => {}, calm = matchMedia("(prefers-reduced-motion: reduce)").matches } = {}) {
  let renderer;
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch (error) {
    console.info(`No 3D city in this browser: ${error.message}`);
    return null;
  }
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
  let veil = 1; // the thickest haze the picture of this flight shows: 1 while its house is still built
  /** Ends a flight's move where the picture stands: what the veil held back is not shown by the next frame either. */
  const stopFlight = () => { if (camera.flying) camera.state.haze = Math.min(camera.state.haze, veil); camera.stop(); };
  let size = [1, 1], dirty = true, shadows = null, painted = null, trips = 0, dead = false, frame = 0, clock = 0, last = null;

  // ---------- the picture ----------
  const screen = () => screenOf({ width: size[0], height: size[1], sheet });
  const target = (id = chosen, name = view) => {
    const to = wall && id === chosen && open === "night" && name === "house" ? heardFrom(wall, homeOf(id)) : null; // the wall that is shown
    if (to) return { ...shot(name, { ...homeOf(id), yaw: to.yaw }, screen()), ...to };
    const plan = plans.get(id), pose = shot(name, homeOf(id), screen(), { plan: plan?.plan, side: plan?.side, ...(id === chosen && show?.more) });
    return name === "work" && id === chosen ? goalClear(pose, homeOf(id), screen(), show?.marks, ringOf(show)) : pose;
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
  function pose(s, h) { // everything for one picture except drawing it
    const now = skyAt(s.day), sunAt = h.layer?.sunAt ?? null;
    city.update(s, h, now); rooms.update(s, h);
    const span = light.update(s, h.spot.position, now, sunAt);
    aim(s, h.house);
    return [sunAt?.join(), h.house.id, s.wave, s.clear, s.flat, s.day, s.lift, span, span > 95 && h.far?.wave, h.solid.visible, h.flat?.g.id, h.flat?.g.visible, h.layer?.g.id].join();
  }
  function draw() {
    dirty = false;
    at.layer?.tick?.(clock / 1000, hearing ?? wall, !!hearing);
    const s = camera.state, key = pose(camera.flying && s.haze > veil ? { ...s, haze: veil } : s, at);
    if (key !== shadows || at.layer?.live?.(clock / 1000, hearing)) { shadows = key; renderer.shadowMap.needsUpdate = true; } // shadows only when something moved
    renderer.render(scene, lens);
    if (onLabels) onLabels(labels());
  }
  function labels() {
    if (camera.flying || at.house.id !== chosen) return [];
    const plan = plans.get(chosen);
    const ring = view === "work" && ringOf(show);
    // With one wall lit the camera has turned to it: a name over a wall behind the house would stand on the lit one.
    const marks = open === "night" && (hearing ?? wall) ? show?.marks.filter(facesUs) : show?.marks;
    return labelsOf({ state: camera.state, view, house: at.house, name: known.get(chosen)?.name, plan: plan?.plan, side: plan?.side, marks, sign: at.sign })
      .map((label) => { const v = label.at.flat ? at.spot.localToWorld(new T.Vector3(...label.at.flat)) : new T.Vector3(label.at.x, label.at.z, -label.at.y); return { ...label, ...onScreen(v), ...(ring && label.small.endsWith(" on foot") && { ring: ringOn(camera.state, at.house, screen(), ring) }) }; });
  }
  /** A wall's mark is on the camera's side of the middle of its house. North is -z in the picture. */
  function facesUs({ x, y }) {
    const [e, n] = at.house.at;
    return (x - e) * (lens.position.x - e) + (y - n) * (-lens.position.z - n) > 0;
  }
  function onScreen(v) { v.project(lens); return { left: ((v.x + 1) / 2) * size[0], top: ((1 - v.y) / 2) * size[1], front: v.z < 1 }; }

  function loop(time) {
    if (dead) return;
    frame = requestAnimationFrame(loop);
    const passed = last === null ? 0 : Math.max(0, time - last);
    if (at && !arriving) pace += (Math.min(1000, passed) - pace) * 0.2; // not while it builds behind the map
    clock += Math.min(250, passed); last = time; // a pause of the browser is no jump in a flight
    const job = nextJob([...jobs.values()].filter((j) => j.next), { target: chosen, busy: !!at && !arriving && camera.busy });
    if (job) { const work = job.next; job.next = null; work(); }
    if (dead) return;
    moveSun();
    if (at) spread(at);
    const moved = camera.tick(clock);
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
      budget: first || arriving ? START_BUDGET : LATER_BUDGET, frame: (f) => { job.next = f; },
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
    tidy(); addFar(job.id);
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
   * Flies to a flat. The first time out of the night, about 5 to 7 seconds, later about 3. True on arrival.
   * map: the page shows a flat map of this flat. Then nothing is drawn until the house is built, the picture begins where
   * the map looks (what map() gives: see above() in camera.js), onHouse() is called with it drawn, and the camera goes down.
   */
  function flyTo(flat, { map = null, onHouse = () => {} } = {}) {
    const id = learn(flat), trip = ++trips;
    arriving = false;
    if (!homeOf(id)) return Promise.resolve(false);
    away = true;
    chosen = id; // at once: a layer the page asks for right after this belongs to this flat
    return new Promise((done) => whenReady(() => { if (trip !== trips || broken || dead) done(false); else (map ? arrive(id, trip, map, onHouse) : fly(id, trip)).then(done); }));
  }
  async function arrive(id, trip, map, onHouse) {
    const before = at.house.id, job = ensure(id);
    for (const h of built.values()) layers.clear(h);
    stopFlight(); view = "house"; open = show = sunRun = wall = null; arriving = true;
    await job.done;
    // The old picture first fades out whole: the new house is not drawn into a half faded canvas.
    await Promise.all((canvas.getAnimations?.() ?? []).map((fading) => fading.finished?.catch(() => {})));
    if (trip !== trips || dead) return false;
    arriving = false; dirty = true;
    if (!place(id)) { chosen = before; view = "house"; open = show = null; camera.look(() => target(), TIMES.settle); return false; }
    if (asleep && !picked) dark = false; // the first flat brings the day
    const seen = map(), day = dark ? 0 : 1;
    camera.stop(); asleep = false;
    Object.assign(camera.state, target(id, "house"), seen && above(at.house, screen(), seen), { haze: 0, wave: GROWN, lift: 1, day });
    paintSky();
    const landing = down(id); // before the picture: no name stands in it while the camera moves
    draw(); onHouse();
    return landing;
  }
  /** From where the flat map looks down to the house: only when the map has faded out, so that the two never turn against each other. */
  function down(id) {
    const landing = camera.fly({ from: at.house, to: at.house, target: () => target(id, "house"), ms: DOWN, wait: FADE, held: () => Boolean(canvas.getAnimations?.().length) });
    if (view !== "house") camera.look(() => target()); // what was asked for meanwhile: after the landing
    return landing;
  }
  /** The picture was away and the flat map stood there. It comes back where the map looks: map() as in flyTo(). */
  function rejoin(map) {
    if (dead || calm || !at || at.house.id !== chosen || arriving || camera.flying) return false;
    const seen = map();
    if (!seen) return false;
    camera.stop();
    Object.assign(camera.state, target(chosen, "house"), above(at.house, screen(), seen), { haze: 0, wave: GROWN, lift: 1 });
    down(chosen); draw();
    return true;
  }
  async function fly(id, trip) {
    const first = asleep, from = at.house, to = homeOf(id), same = from.id === id, job = ensure(id);
    for (const h of built.values()) layers.clear(h);
    view = "house"; open = show = sunRun = wall = null; dirty = true;
    if (same && !first && !camera.flying) { camera.look(() => target(), TIMES.settle); return true; }
    if (calm && !job.over) { await job.done; if (trip !== trips || dead) return false; }
    const dawn = first && !picked;
    let missing = false;
    asleep = false;
    if (dawn) dark = false;
    stopFlight(); // a flight under way ends here, the next one begins with the haze that was seen
    veil = !same && job.over ? VEIL[camera.state.day < 0.5 ? "night" : "day"] : 1; // decided here, so that the haze does not step in the middle of the flight
    const landed = await camera.fly({
      from, to, target: () => target(id, "house"), ms: first ? (same ? TIMES.arriveHere : TIMES.arriveThere) : TIMES.between,
      dawn, night: !dawn && camera.state.day < 0.5, ready: () => job.over, onHouse: () => { missing = !place(id); if (missing) camera.stop(); },
    });
    if (missing && trip === trips) { chosen = from.id; asleep = first; view = "house"; open = show = null; camera.look(() => target(), TIMES.settle); return false; }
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
      if (name !== "night") wall = null;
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
      open = show = sunRun = wall = null; view = name === "flat" && !plans.has(chosen) ? "house" : name;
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
  let gap = 0;
  const HEAR = {
    pointerdown(e) { fingers.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); gap = 0; camera.hold(); camera.faster(); },
    pointermove(e) {
      const p = fingers.get(e.pointerId);
      if (!p) return;
      if (fingers.size === 1) camera.turnBy(e.clientX - p[0], e.clientY - p[1]);
      p[0] = e.clientX; p[1] = e.clientY;
      if (fingers.size !== 2) return;
      const [a, b] = [...fingers.values()], now = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (gap && now && view !== "land") camera.zoomBy(gap / now);
      gap = now;
    },
    pointerup(e) { fingers.delete(e.pointerId); gap = 0; },
    pointercancel(e) { fingers.delete(e.pointerId); gap = 0; },
    wheel(e) { e.preventDefault(); if (view !== "land") camera.zoomBy(Math.exp(e.deltaY * 0.0012)); },
    webglcontextrestored() { shadows = null; dirty = true; },
  };
  for (const [name, f] of Object.entries(HEAR)) canvas.addEventListener(name, f, name === "wheel" ? { passive: false } : undefined);
  addEventListener("resize", resize);

  canvas.style.touchAction = "none";
  resize(); paintSky();
  frame = requestAnimationFrame(loop);
  begin();

  return {
    flyTo, setNight, showLayer, setFlat, setFloorSign,
    /** Ends everything and gives the memory of the graphics card back. */
    dispose() {
      if (dead) return;
      dead = true; trips++;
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
    look, prepare, widen, rejoin, faster: () => camera.faster(),
    /** False when the picture stands still: it is there, no flight, view, haze, sun or bar is on its way. The start page still swings a little. */
    get busy() { return !dead && !broken && (!at || arriving || camera.busy || spreading(at) || !!sunRun || !!at.layer?.live?.(clock / 1000, null)); },
    /** True when a flight to this flat shows no long haze: its house stands, and this machine keeps up. */
    flies(flat) { return built.has(idOf(flat)) && pace < PACE; },
    /** True when the house of this flat can be seen: it is in the picture and the haze is open. */
    shows(flat) { return !!at && at.house.id === idOf(flat) && camera.state.haze < 0.5; },
    /** The height of the panel on a phone, in pixels: the picture moves into the free part. */
    setSheet(pixels) { sheet = pixels; if (at && view !== "land") camera.refit(target()); },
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
        trips++; arriving = away = picked = false; dark = true; camera.stop();
        for (const h of built.values()) layers.clear(h);
        chosen = start; asleep = true; view = "land"; open = show = sunRun = wall = null; place(start);
        Object.assign(camera.state, { lift: 1, wave: GROWN, haze: calm ? 0 : 0.9 });
        camera.setNight(true); camera.look(() => target(), TIMES.land); camera.sway(true);
      });
    },
  };
}
