// Where the camera stands for every view, and how it gets there. No three.js in here: the state is plain numbers.
// Every number comes from prototype/app.js (PORT, shot, go, fly, look) and prototype/world.js (draw).
//
// State: yaw, pitch, dist   where the camera stands around the flat (radians, metres)
//        lx, lz             what it looks at, metres east and south of the flat
//        offx, offy         the picture moved on the screen, in pixels, to make room for the panel
//        haze               1 hides the city      glass  1 shows the house as glass
//        clear              1 sinks the houses in front      flat  1 is inside the flat
//        lift               height of the walls of the flat, 0 to 1      wave  how far the city has grown, metres
//        day                0 night, 1 day (see sky.js)
import { facing, isTall, flatTurn } from "./houses.js";
import { roofsOf } from "./fronts.js";

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mix = (a, b, k) => a + (b - a) * k;
export const ease = (k) => 1 - Math.pow(1 - k, 3);
export const inout = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const gently = (k) => k * k * (3 - 2 * k); // the lowest peak speed of the smooth ones
export const soft = (k) => k * k * k * (k * (k * 6 - 15) + 10);
/** The same direction as `to`, reached from `from` by the shorter way round. */
export const turnTo = (from, to) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Milliseconds. */
// D-040: a change of screen takes about 0.4 s, a long camera flight up to 0.8 s.
export const TIMES = {
  arriveHere: 3000, // first flight, to the house the start page shows
  arriveThere: 3000, // first flight, to another house
  between: 2200, // from one building to another (D-078), also 1800 or 2600 with ?flight= in the page's address
  look: 400, layer: 400, city: 400, close: 400, settle: 400, land: 800, plan: 400, sheet: 400,
  sky: 400,
};
/** From the page's flat map down to the house. */
export const DOWN = 800;
/** In the first flight the night ends after this share of the time, and takes this share. */
export const DAWN = { after: 0.44, takes: 0.5 };
/** How much faster everything moves after a tap. */
export const RUSH = 3.2;
/** At this share of a flight between two houses the next house takes the place, inside a full haze. */
export const SWAP = 0.42;
/** Milliseconds the haze takes to close before that, and to open after it. The haze is 0.5 or more for the last 0.29 of each. */
export const HAZE = 500;
const NEAR = 150; // m: see fly()
const FULL = 20; // ms the haze stays full before and after SWAP: the pictures on both sides of the change are in it
const RECOVER = 200; // ms the clock of a slowed flight takes back to full speed, once the next house stands
const HOLD = 0.65; // share of the leave a flight goes while the next house is not ready
const DRIFT = 0.028; // share of its distance the camera covers in a second while the next house is being built
// on a phone with the sheet up less of the picture is free: held earlier, so that the old house stays above the sheet
export const HOLD_SHEET = 0.38;
export const GROWN = 900;
const HELD = 5000; // ms: see fly()

/** Which view shows which layer best. */
export const LAYER_VIEW = {
  night: "house", sun: "sun", rooms: "flat", work: "work", food: "near", kids: "near", green: "near",
  safety: "area", money: "stack", ghost: "stack",
};

/** Pixels an added house leaves free: at the top for the round buttons (to 66, on a phone to 58) and the name below them, and at the bottom. */
const CONTROLS = { wide: 116, phone: 108, foot: 20 };

/**
 * The part of the page that is free for the picture. `sheet` is the height of a sheet below it, in pixels.
 * whole: how high the free part is for an added house, which stays clear of the controls, and where its middle is.
 */
export function screenOf({ width, height, sheet = 0 }) {
  const wide = width > height, covered = wide ? 0 : Math.min(sheet, height * 0.6);
  // the panel at the left of a wide screen, with its margin: where it ends, and what it takes of the width (styles/sheet.css)
  const end = Math.min(410, width / 2) + (height < 600 ? 8 : 20), taken = wide ? end + 40 : 0;
  const top = Math.min(wide ? CONTROLS.wide : CONTROLS.phone, (height - covered) * 0.4); // on a very low screen the house needs the room more
  return {
    width, height, wide, end, taken,
    whole: { up: (height - covered - top - CONTROLS.foot) / height, offy: (covered + CONTROLS.foot - top) / 2 },
    free: [(width - taken) / height, (height - covered - (wide ? 40 : 90)) / height],
    offx: wide ? -end / 2 : 0, offy: wide ? 0 : covered / 2 - 26,
  };
}

const EDGE = 0.86; // this much of the free part of the screen an added house may fill
export const LENS = 0.536; // twice the tangent of half the camera's 30 degrees: metres seen per metre away

/**
 * An added house can be long, an L or a tower with the flat at its foot. How far away the camera has to stand to see all of
 * it in the free part of the screen, at least `least` metres, and how far the picture has to move so that it is in the middle.
 */
function wholeHouse(house, { yaw, pitch }, screen, least) {
  const [across] = screen.free, { up, offy } = screen.whole, east = [Math.cos(yaw), Math.sin(yaw)], ahead = [Math.sin(yaw), -Math.cos(yaw)], corners = [];
  for (const [e, n] of house.outline) for (const high of [0, house.top]) {
    const x = e - house.at[0], y = n - house.at[1], level = x * ahead[0] + y * ahead[1], z = high - house.z; // from the flat, which the camera looks at
    corners.push([x * east[0] + y * east[1], z * Math.cos(pitch) - level * Math.sin(pitch), level * Math.cos(pitch) + z * Math.sin(pitch)]);
  }
  /** What the house covers from this far away, in heights of the screen: [left, right, bottom, top] from the flat. */
  const seen = (dist) => corners.reduce(([l, r, b, t], [right, above, near]) => {
    const k = LENS * Math.max(1, dist - near), h = right / k, v = above / k;
    return [Math.min(l, h), Math.max(r, h), Math.min(b, v), Math.max(t, v)];
  }, [0, 0, 0, 0]);
  const fits = (dist) => { const [l, r, b, t] = seen(dist); return r - l <= across * EDGE && t - b <= up * EDGE; };
  let near = least, far = least;
  if (!fits(least)) {
    while (!fits(far) && far < 3000) far *= 1.5;
    for (let i = 0; i < 14; i++) { const half = (near + far) / 2; if (fits(half)) far = half; else near = half; }
  }
  const [l, r, b, t] = seen(far), tight = (from, to, room) => clamp(((from + to) / 2) * clamp((to - from) / (room * EDGE) * 2 - 1), -room / 2, room / 2); // a small house keeps the flat in the middle
  return { dist: far, offx: screen.offx + tight(l, r, across) * screen.height, offy: offy - tight(b, t, up) * screen.height };
}

/**
 * The end position of a view.
 * more: plan { w, d } and side (view "flat"), reach in metres ("near"), stop and end as [east, north] ("work"),
 * area as a list of [east, north] ("area"), stack: how high the missing floors reach ("stack").
 */
export function shot(view, house, screen, { plan, side, reach = 240, stop, end, area, stack } = {}) {
  const [across, up] = screen.free, tall = isTall(house), narrow = LENS * Math.min(across * 1.1, up);
  const rest = { glass: 0, flat: 0, clear: 0, lx: 0, lz: 0, haze: 0, offx: screen.offx, offy: screen.offy };
  const fit = (r, pitch) => Math.max((2 * r) / (LENS * across), (2 * r * Math.sin(pitch) + 40) / (LENS * up));

  if (view === "land") return {
    ...rest, yaw: house.yaw, pitch: 0.36, dist: screen.wide ? 300 : 330, glass: 1,
    offx: screen.wide ? -screen.width * 0.2 : 0, offy: screen.wide ? -20 : screen.height * 0.16,
  };
  if (view === "city") return { ...rest, yaw: house.yaw, pitch: 0.55, dist: Math.max(170 / (LENS * across), 170 / (LENS * up)) * (tall ? 1.35 : 1) };
  if (view === "flat" && plan) return {
    ...rest, yaw: flatTurn(house, side) - 0.16, pitch: 1.02, glass: 1, flat: 1, clear: 1,
    dist: Math.max((plan.w + 4.6) / (LENS * across), (plan.d + 3.4) / (LENS * up)),
  };
  if (view === "sun") return { ...rest, yaw: house.yaw, pitch: 0.55, dist: (tall ? 210 : 128) / narrow };
  if (view === "near") return { ...rest, yaw: house.yaw, pitch: 0.82, dist: fit(reach, 0.82) };
  if (view === "work" && stop && end) return {
    ...rest, yaw: Math.atan2(-end[0], end[1]), pitch: 0.4, dist: fit(Math.hypot(...stop) * 1.05, 0.5), lx: stop[0] * 0.75, lz: -stop[1] * 0.75,
  };
  if (view === "area" && area?.length) {
    const x = area.map((p) => p[0]), y = area.map((p) => p[1]);
    const cx = (Math.min(...x) + Math.max(...x)) / 2, cy = (Math.min(...y) + Math.max(...y)) / 2;
    return { ...rest, yaw: 0, pitch: 1.02, dist: fit(Math.max(Math.max(...x) - cx, Math.max(...y) - cy) * 1.12, 1.02), lx: cx, lz: -cy };
  }
  // the house: also for a view whose data is not there yet
  const from = { yaw: house.yaw, pitch: tall ? 0.42 : 0.6 }, dist = ((tall ? 104 : 46) * (view === "stack" ? 1.15 : 1)) / narrow;
  const pose = { ...rest, ...from, dist, glass: 1, clear: 1, ...(!house.hm && wholeHouse(house, from, screen, dist)) };
  return view === "stack" && stack ? holdStack(pose, house, screen, stack) : pose;
}

const NAME = 190; // pixels left of the house for "Listing: 14th floor" and "City: 3 floors": the name, its arrow and the margin, as js/ui/dom.js places it

/**
 * Missing floors stand on the house, `stack` metres high. The camera leaves room left of it for the city's name, so that
 * the name covers neither the red floors nor the front (screen.taken: the panel of a wide screen), and when the floors would
 * reach up under the controls or the house does not fit beside that room, it steps back, also for a sample.
 */
function holdStack(pose, house, screen, stack) {
  const outline = house.outline ?? roofsOf(house).flat(), start = screen.taken + NAME, free = screen.width - start - 10;
  const seen = (held) => outline.flatMap(([east, north]) => [0, stack].map((up) => screenAt(held, house, screen, [east, north, up])));
  const across = seen(pose).map(([x]) => x), high = Math.min(...seen(pose).map(([, y]) => y));
  const cramped = high < (screen.wide ? CONTROLS.wide : CONTROLS.phone) || Math.max(...across) - Math.min(...across) > free;
  const room = { ...screen, free: [Math.min(screen.free[0], free / screen.height / EDGE), screen.free[1]] };
  const held = cramped ? { ...pose, ...wholeHouse({ ...house, outline, top: stack }, pose, room, pose.dist) } : pose;
  return { ...held, offx: held.offx - Math.max(0, start - Math.min(...seen(held).map(([x]) => x))) };
}

/**
 * The picture moved down and to the right, when it has to be: this place, as [east, north, up], is then `y`
 * pixels or more from the top, and a name left of it has its room (175 px for "Listing: 14th floor", arrow and margin).
 */
export function moved(pose, house, screen, place, y) {
  const [x0, y0] = screenAt(pose, house, screen, place), right = Math.max(0, (screen.wide ? screen.end : 0) + 175 - x0); // a sheet at the left takes its own width too
  return { ...pose, offx: pose.offx - right, offy: pose.offy - Math.max(0, y - y0) };
}

/** Where a place, as [east, north, up], is on the screen from this camera position: [x, y] in pixels. */
export function screenAt(pose, house, screen, [east, north, up]) {
  const { position, target } = eyeOf(pose, house), from = (p) => p.map((n, i) => n - position[i]), dot = (a, b) => a.reduce((sum, n, i) => sum + n * b[i], 0);
  const unit = (a) => a.map((n) => n / Math.hypot(...a)), ahead = unit(from(target)), right = unit([-ahead[2], 0, ahead[0]]);
  const above = [right[1] * ahead[2] - right[2] * ahead[1], right[2] * ahead[0] - right[0] * ahead[2], right[0] * ahead[1] - right[1] * ahead[0]];
  const place = from([east, up, -north]), size = screen.height / (LENS * dot(place, ahead));
  return [screen.width / 2 + dot(place, right) * size - pose.offx, screen.height / 2 - dot(place, above) * size - pose.offy];
}

/**
 * What is free for a trip on a wide screen, in pixels. screen.end is where the panel ends, `side` the margin beside it and at
 * the right edge. The top bar ends at 66: `high` is below it, and `top` leaves room for the goal's marker and name. A goal
 * above `off` is out of the picture. `foot` is kept under the lowest listed place.
 */
const GOAL = { side: 20, high: 80, top: 140, off: -40, foot: 70 };

/**
 * The frame of a trip, so that the house, the stop where one boards with its ring, every listed stop's pin head and the
 * goal's marker are in the picture: right of the panel and clear of the controls. The picture moves, and the camera steps
 * back only when they do not fit. A goal far above the screen stays there, and is named at the edge. A stop on the way
 * counts too, when the camera need not step back more than 15 percent further for it.
 */
export function goalClear(pose, house, screen, marks = [], ring = null) {
  const goal = marks.find((m) => m.edge);
  if (!screen.wide || !goal) return pose;
  const listed = marks.filter((m) => !m.edge && / (m|on foot)$/.test(m.small));
  const far = screenAt(pose, house, screen, [goal.x, goal.y, goal.z])[1] < GOAL.off;
  /**
   * The first frame, from here back to `most` metres away, that holds these stops. Null if none does.
   * `lowest`: how far down the picture may bring the goal, in pixels.
   */
  const holding = (stops, most = Infinity, lowest = Infinity) => {
    for (let dist = pose.dist, step = 0; step < 40; step++, dist = Math.min(dist * 1.05, most)) {
      const framed = step ? { ...pose, dist } : pose;
      const at = (place) => screenAt(framed, house, screen, place);
      const [end, high] = at([goal.x, goal.y, goal.z]), heads = stops.map((m) => at([m.x, m.y, m.z]));
      const rim = ring ? ringOn(framed, house, screen, ring) : [], own = at([...house.at, house.top]);
      const across = [own[0], ...heads.flatMap(([x]) => [x - 14, x + 14]), ...rim.filter((_, i) => i % 2 === 0), ...(far ? [] : [end])];
      const down = [own[1], ...heads.flatMap(([, y]) => [y, y + 28]), ...rim.filter((_, i) => i % 2)];
      const west = screen.end + GOAL.side - Math.min(...across), east = screen.width - GOAL.side - Math.max(...across);
      const north = Math.max(GOAL.high - Math.min(...down), far ? -Infinity : GOAL.top - high), south = screen.height - GOAL.foot - Math.max(...down);
      const right = clamp(0, west, east), lower = clamp(0, north, south); // as little as it takes
      if (west > east || north > south || high + lower > lowest) continue;
      return right || lower ? { ...framed, offx: framed.offx - right, offy: framed.offy - lower } : framed;
    }
    return null;
  };
  let best = holding(listed);
  if (!best) return pose;
  // A goal that is far above is not pulled down under the top bar for a stop on the way.
  const lowest = far ? Math.max(GOAL.off, screenAt(best, house, screen, [goal.x, goal.y, goal.z])[1]) : Infinity;
  const most = best.dist * 1.15, held = [...listed];
  for (const stop of marks.filter((m) => !m.edge && !listed.includes(m))) { // the stops on the way
    const wider = holding([...held, stop], most, lowest);
    if (wider) {
      held.push(stop);
      best = wider;
    }
  }
  return best;
}

/** The station ring where the visitor boards, as [east, north, radius]: the dot at the end of the walk. */
export function ringOf(show) {
  const walk = show?.what.paths?.[0], dot = walk && show.what.dots?.find(([x, y]) => x === walk[0] && y === walk[1]);
  return dot ? [dot[0], dot[1], dot[3]] : null;
}

/** What this ring takes on the screen from this camera position: [left, top, right, bottom] in pixels. */
export function ringOn(pose, house, screen, [x, y, r]) {
  const rim = [[x - r, y], [x + r, y], [x, y - r], [x, y + r]].map(([east, north]) => screenAt(pose, house, screen, [east, north, 3]));
  const across = rim.map((p) => p[0]), down = rim.map((p) => p[1]);
  return [Math.min(...across), Math.min(...down), Math.max(...across), Math.max(...down)];
}

/** Where the camera goes to look at one wall of the house: "street", "yard", or straight at the one of a compass word ("NE"), from above the houses beside it. */
export function heardFrom(name, house) {
  const turn = WINDS.indexOf(name) * (Math.PI / 4);
  return turn >= 0 ? { yaw: facing([Math.sin(turn), Math.cos(turn)]), pitch: 0.86 } : name === "yard" ? { yaw: house.yaw + Math.PI * 0.86, pitch: 0.86 } : { yaw: house.yaw, pitch: 0.6 };
}
const WINDS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"]; // clockwise, as compass() in js/walls.js

/**
 * The camera that sees what the page's flat map shows: from high above, north up, at the same size. The map has the place
 * at = [east, north] on the pixel x, y of the screen, and `scale` pixels a metre.
 */
export function above(house, screen, { at: [east, north], scale, x, y }) {
  return { yaw: 0, pitch: 1.5, dist: screen.height / (LENS * scale), lx: east - house.at[0], lz: house.at[1] - north, offx: screen.width / 2 - x, offy: screen.height / 2 - y, clear: 0 };
}

/** A haze that a flight began in opens as after a change of house: from `haze`, `since` ms ago. */
const opened = (haze, since) => Math.max(0, Math.sqrt(haze) - since / HAZE) ** 2;

/** The first flight when the start page already shows the house: a turn, a little up, and down to it. */
export function flightHere(k, a, b, ms = TIMES.arriveHere) {
  const s = soft(k), up = Math.sin(Math.PI * k), now = {};
  for (const key of ["offx", "offy", "glass", "clear", "lx", "lz"]) now[key] = mix(a[key], b[key], s);
  return {
    ...now, haze: opened(a.haze, k * ms * 0.6), // a little slower here: no picture steps in the first flight
    flat: mix(a.flat, 0, Math.min(1, s * 2)), yaw: mix(a.yaw, turnTo(a.yaw, b.yaw), s) - up * 0.34,
    pitch: mix(a.pitch, b.pitch, s) + up * 0.07, dist: mix(a.dist, b.dist, s) + up * 34,
  };
}

/**
 * A flight to another house, on the old flight's path, never a cut and never two houses at once (D-078, D-120). Up to
 * SWAP the camera leaves 250 m towards the next house and rises, while the old house goes into the haze. The house
 * changes inside the full haze, and the camera arrives from 310 m before the next one as the haze opens, comes down and
 * slows down softly. close: how far the haze has closed, 0 to 1 (by default in the last HAZE ms before SWAP).
 * toward is that direction as [east, north], of length 1. reach: the distance the shadows are made for (light.js), so
 * that their reach does not change on the way. back: how far before the next house the arrival begins, m. The glass stays as it is, so night stays night, and half glass, where
 * the faces of an added house fight for depth (city.js), is never drawn.
 */
export function flightThere(k, a, b, toward, ms = TIMES.between, close = clamp(1 - ((SWAP - k) * ms - FULL) / HAZE), back = 310) {
  const [east, north] = toward, all = soft(k);
  const now = { yaw: mix(a.yaw, turnTo(a.yaw, b.yaw), all), offx: mix(a.offx, b.offx, all), offy: mix(a.offy, b.offy, all), up: 0 };
  const high = Math.max(a.dist * 1.05, b.dist, 430); // where one house changes to the other
  if (k < SWAP) {
    const u = k / SWAP, s = soft(u);
    return {
      ...now, up: a.up, reach: a.dist, lx: a.lx + east * 250 * u * u, lz: a.lz - north * 250 * u * u, dist: mix(a.dist, high, s), pitch: mix(a.pitch, 0.42, s),
      // a squared ramp: it starts softly and passes 0.5 late. A haze that the flight began in opens on the same curve.
      haze: Math.max(close ** 2, opened(a.haze, k * ms)), flat: a.flat * (1 - Math.min(1, u * 2.4)), clear: a.clear * (1 - s), glass: a.glass,
    };
  }
  const u = (k - SWAP) / (1 - SWAP), s = soft(u), left = Math.pow(1 - u, 2.2);
  return {
    ...now, reach: b.dist, lx: b.lx - east * back * left, lz: b.lz + north * back * left, dist: mix(high, b.dist, s), pitch: mix(0.42, b.pitch, s),
    haze: clamp(1 - ((k - SWAP) * ms - FULL) / HAZE) ** 2, flat: 0, clear: b.clear * soft(clamp((u - 0.45) / 0.55)), glass: b.glass,
  };
}

/** The true direction from one neighbourhood to the next. */
export function towards(from, to) {
  const east = to.km[0] - from.km[0], north = to.km[1] - from.km[1], length = Math.hypot(east, north) || 1;
  return [east / length, north / length];
}

/**
 * The camera goes on round the old house, the way the flight turns, so that the wait is never a frozen picture. It starts
 * in the second half of the leave, `leaving` ms long, and is at full speed where the leave has slowed down to nothing.
 * since: ms since the flight began.
 */
function goOn(s, f, b, since, leaving) {
  const ramp = leaving / 2, t = Math.max(0, since - ramp), gone = t < ramp ? (t * t) / (2 * ramp) : t - ramp / 2;
  s.yaw += (Math.sign(turnTo(f.a.yaw, b.yaw) - f.a.yaw) || 1) * (DRIFT / Math.cos(s.pitch)) * (gone / 1000);
}

/** The state as a camera in the scene: x is east, y is up, z is south. */
export function eyeOf(s, house) {
  const x = house.at[0] + s.lx, z = -house.at[1] + s.lz;
  const y = house.z + (s.up ?? 0) + mix(house.top * 0.1 * (1 - s.glass), 0.4, s.flat), level = Math.cos(s.pitch) * s.dist;
  return {
    target: [x, y, z],
    position: [x + Math.sin(s.yaw) * level, Math.max(3, y + Math.sin(s.pitch) * s.dist), z + Math.cos(s.yaw) * level],
    near: Math.max(0.5, s.dist * 0.02), far: s.dist + 13000,
  };
}

/** Where the camera is, as createClaimStops() counts: [east, north, up] in the house's metres. */
export function standsAt(s, house) {
  const { position, target } = eyeOf(s, house), turned = ([x, y, z]) => [x, -z, y];
  return { position: turned(position), target: turned(target) };
}
/** The other way round: the part of the state that puts the camera there. */
export function stateAt({ position, target }, s, house) {
  const [east, north, up] = position.map((v, i) => v - target[i]), level = Math.hypot(east, north);
  return {
    yaw: turnTo(s.yaw, Math.atan2(east, -north)), pitch: Math.atan2(up, level), dist: Math.hypot(level, up),
    lx: target[0] - house.at[0], lz: house.at[1] - target[1], up: (s.up ?? 0) + target[2] - eyeOf(s, house).target[1],
  };
}

/**
 * Moves the state. It has its own clock, which a tap makes faster during a flight, so the turn from night to day
 * stays with the flight. Call tick() on every frame with the time; it says if the picture is a new one.
 * calm (reduced motion): every change is there at once.
 */
export function createCamera({ calm = false, state = {} } = {}) {
  const s = { yaw: 0, pitch: 0.4, dist: 300, lx: 0, lz: 0, offx: 0, offy: 0, haze: 0, glass: 0, clear: 0, flat: 0, lift: 1, wave: GROWN, day: 0, ...state };
  const moves = new Map();
  let clock = 0, last = null, flight = null, next = null, fresh = true, zoom = 1, spin = 0, sway = null;

  function go(to, ms = 1100, curve = inout, delay = 0) {
    if (calm) { Object.assign(s, to); fresh = true; return; }
    for (const key in to) moves.set(key, { from: null, to: to[key], start: clock + delay, ms, curve });
  }
  function setNight(night, ms = TIMES.sky, delay = 0) { go({ day: night ? 0 : 1 }, ms, inout, delay); }
  function look(target, ms = TIMES.look, curve = soft) {
    if (flight) { next = { target, ms }; return; } // the flight moves the camera: this view begins where it lands
    const to = typeof target === "function" ? target() : target;
    zoom = 1; spin = 0;
    go({ ...to, yaw: turnTo(s.yaw, to.yaw) }, ms, curve);
  }
  function endFlight(landed) {
    const f = flight, view = next;
    flight = next = null;
    delete s.reach;
    if (landed && view) look(view.target, view.ms, gently); // the flight has only just landed
    f?.done(landed);
  }

  return {
    state: s,
    go,
    get flying() { return !!flight; },
    get busy() { return !!flight || moves.size > 0; },

    /**
     * To the end position of a view (or a function that gives it), from wherever the camera is now. During a flight
     * it waits for the landing. The last one asked for counts, and another flight or stop() forgets it.
     */
    look,

    setNight,

    /**
     * from, to: houses. target: end position, or a function that gives it (the panel may move meanwhile).
     * dawn: the night ends during this flight. onHouse(to) is called once, when the next house must be shown.
     * wait: ms the camera stands still first, from the first frame on: the page fades its flat map out meanwhile.
     * held: true while that fade still runs, which a busy machine starts late. After HELD ms the camera goes anyway.
     * ready: says if that house is built. Until then the camera moves on very slowly around the old one, and a camera that
     * was held that way does not go further out when the house stands.
     * Resolves to true on arrival, to false when another flight takes over or stop() is called.
     */
    fly({ from, to, target, ms = TIMES.between, wait = 0, held = () => false, dawn = false, hold = HOLD, ready = () => true, onHouse = () => {} }) {
      endFlight(false);
      const end = typeof target === "function" ? target : () => target, same = from.id === to.id;
      zoom = 1; spin = 0; sway = null;
      if (calm) {
        if (!same) onHouse(to);
        Object.assign(s, end(), { lift: 1, wave: GROWN }, dawn && { day: 1 });
        fresh = true;
        return Promise.resolve(true);
      }
      for (const key of [...moves.keys()]) if (key !== "day") moves.delete(key);
      if (dawn) setNight(false, ms * DAWN.takes, ms * DAWN.after);
      s.wave = GROWN;
      return new Promise((done) => { flight = { a: { ...s }, end, to, ms, drift: 0, rate: 1, low: 1, close: 0, toward: towards(from, to), same, shown: same, ready, hold, onHouse,
        // by night an added house has little lit around it, and its city ends soon: the arrival begins nearer
        back: !dawn && s.day < 0.5 && to.hm === null ? NEAR : undefined, wait, held, stood: null, start: wait ? Infinity : clock, rush: 1, done }; });
    },

    /** A tap during a flight. */
    faster() { if (flight) flight.rush = RUSH; },

    /** Ends every movement where it is. */
    stop() { moves.clear(); spin = 0; sway = null; endFlight(false); },

    /** The slow swing of the start page, around the place where the camera stands. */
    sway(on) { sway = on && !calm ? { from: null, t: 0 } : null; },

    /** The finger is down: the picture stops turning by itself. */
    hold() { spin = 0; },
    /** A drag, in pixels. */
    turnBy(dx, dy) {
      if (flight) return;
      moves.delete("yaw"); moves.delete("pitch");
      spin = -dx * 0.0055; s.yaw += spin; s.pitch = clamp(s.pitch + dy * 0.004, 0.16, 1.5); fresh = true;
    },
    /** Two fingers or the wheel: k above 1 goes further away. */
    zoomBy(k) {
      if (flight) return;
      const next = clamp(zoom * k, 0.45, 2.2);
      moves.delete("dist"); s.dist *= next / zoom; zoom = next; fresh = true;
    },
    /** The panel or the window has another size: same view, new place, the visitor's zoom stays. */
    refit(target, ms = TIMES.sheet) { if (!flight) go({ offx: target.offx, offy: target.offy, dist: target.dist * zoom }, ms, ease); },

    tick(time) {
      const passed = last === null ? 0 : Math.max(0, time - last);
      last = time;
      const step = passed * (flight && clock >= flight.start ? flight.rush : 1);
      clock += step;
      if (flight?.start === Infinity) {
        const stands = clock - (flight.stood ??= clock);
        if (stands >= flight.wait && (stands >= HELD || !flight.held())) flight.start = clock;
      }
      // Waiting for the next house: the leave slows down and is held at HOLD of its way, where the old neighbourhood still
      // fills the picture (further out the built city ends), and it never stops dead. The haze closes only for a house
      // that stands. A camera that was really held stays there until the haze is full, and goes no further out.
      if (flight && !flight.shown && flight.start !== Infinity) {
        const f = flight, stands = f.ready();
        let late = 0;
        if (!stands) {
          const slowing = f.hold * SWAP * f.ms / 3, left = f.start + f.hold * SWAP * f.ms - (clock - step);
          late = step - clamp(left * Math.min(1, step / slowing), 0, step);
          f.rate = f.low = clamp(left / slowing);
          f.stayed ||= left < 1; // really held: within 1 ms of the flight of HOLD. Slowing down alone is not.
        } else if (f.stayed) late = step;
        else if (f.rate < 1) { // back to full speed, not in one frame
          f.rate = Math.min(1, f.rate + (step * (1 - f.low)) / RECOVER);
          late = step * (1 - f.rate);
        }
        f.start += late; f.drift += late;
        if (stands) f.close += (f.stayed ? step : clamp(clock - f.start - (SWAP * f.ms - FULL - HAZE), 0, step - late)) / HAZE;
      }
      for (const [key, m] of moves) {
        if (clock < m.start) continue;
        m.from ??= s[key];
        const k = clamp((clock - m.start) / m.ms);
        s[key] = k === 1 ? m.to : mix(m.from, m.to, m.curve(k));
        fresh = true;
        if (k === 1) moves.delete(key);
      }
      if (flight) {
        const f = flight;
        if (!f.shown && f.close > 0.999 + FULL / HAZE) { // the haze is full: the house changes, and the arrival begins here
          // after a wait or a long frame the arrival begins at its start, not somewhere inside it
          const since = clock - f.start - SWAP * f.ms;
          if (since < 0 || since > FULL) { f.start += since; f.drift -= since; }
          if (!f.stayed) Object.assign(s, flightThere(SWAP - 1e-6, f.a, f.end(), f.toward, f.ms)); // onHouse() sees the camera at the end of the leave
          f.shown = true; s.lift = 1; f.onHouse(f.to);
        }
        // until then the camera goes no further than the end of the leave
        const k = Math.min(clamp((clock - f.start) / f.ms), f.shown ? 1 : SWAP - 1e-6);
        const b = f.end();
        Object.assign(s, f.same ? flightHere(k, f.a, b, f.ms) : flightThere(k, f.a, b, f.toward, f.ms, f.shown ? undefined : Math.min(1, f.close), f.back));
        if (k < SWAP && !f.same) goOn(s, f, b, f.drift + clock - f.start, SWAP * f.ms * f.hold / HOLD);
        fresh = true;
        if (k === 1) endFlight(true);
      }
      if (Math.abs(spin) > 0.0004) { s.yaw += spin; spin *= 0.93; fresh = true; }
      if (sway && !flight && !moves.has("yaw")) {
        sway.from ??= s.yaw;
        sway.t += Math.min(50, passed) / 1000;
        s.yaw = sway.from + Math.sin(sway.t * 0.11) * 0.22;
        fresh = true;
      }
      const changed = fresh;
      fresh = false;
      return changed;
    },
  };
}
