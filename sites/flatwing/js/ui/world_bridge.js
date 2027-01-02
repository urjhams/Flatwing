// Between the page's state and the 3D world (contract "World" in docs/agent/CONTRACTS.md). The world is loaded
// after the page stands, and the page works without it: no WebGL or a failed load leaves everything as it is.
import { SAMPLE_STOPS } from "../../data/baked/sample_stops.js";
import { wallNames } from "./noise.js";
import { PLACES } from "./sample_places.js";
import { checkFlat, fieldsOf, floorOf, ranking, showsRefusal } from "./store.js";

// What a month is made of: the rent, the listing's service charges or else Berlin's average, the rest is heating.
export function costOf(flat) {
  const { rent, size, facts, sample, text } = flat, own = !sample && text ? fieldsOf(flat).service : undefined;
  const all = facts.monthly_eur?.value;
  if (!all || !rent || !size) return [];
  const service = own ?? Math.round(size * 1.93);
  return [["Rent", rent, "#34405c"], ["Service charges", service, "#ffb52e"], ["Heating", all - rent - service, "#ee7a3a"]]
    .map(([title, value, colour]) => ({ title, value, colour, share: value / all, said: title === "Rent" || (title === "Service charges" && own !== undefined) }));
}
// An added flat's month is shown in parts only where the page's panel names them: not when the listing gives the warm rent.
const partsOf = (flat) => (!flat.sample && flat.text && fieldsOf(flat).warm !== undefined ? [] : costOf(flat));
// An added flat's places come with the city's figures (js/berlin.js), in the shape of a sample's (world/shows.js).
const foundBy = ({ noise, shops, kitas, school, parks, commute } = {}) =>
  ({ noise: noise?.places, walls: noise?.value, shops: shops?.places, kitas: kitas?.places, school: school?.places, parks: parks?.places, trip: commute?.places, stops: commute?.places?.stops?.places });
// numbered: the panels number their rows, and each pin carries its row's number (world/shows.js).
const placesOf = (flat) => ({ ...(flat.sample ? { ...PLACES[flat.id], stops: SAMPLE_STOPS.stops[flat.id]?.places } : { ...foundBy(flat.city), names: wallNames(flat) }), cost: partsOf(flat), numbered: true });
// What of them each tile draws: the picture is redrawn, and the camera moves, only when this changes.
const DRAWN = { night: ["noise", "walls", "names"], food: ["shops"], kids: ["kitas", "school"], green: ["parks"], work: ["trip", "stops"], safety: ["area"], money: ["cost"] };

// The stand-in under the rooms of a house the city does not have: one storey that sinks in the view into the flat, and no neighbours.
const BARE = { ground: { centre: [0, 0], outline: [[-6, -6], [6, -6], [6, 6], [-6, 6]], floors: 1 } };

/** ms from the ask for a flight until the house of an added flat must be in the picture. Else the flat map shows until the landing. */
export const PATIENCE = 6000;
const MAP_NIGHT = "#050a1f", MAP_DAY = "#e9edf3"; // #sky.night in page.css, and what a redraw of dom.js writes

/** ms the 3D takes to fade into the flat map, where a house cannot be ready for a flight. */
const CROSSFADE = 350;

/** ms without the graphics card before the page says that the 3D could not be drawn. A 3D that is only late is still being built. */
export const DRAWING = 10_000;

/** What the flat map says while the 3D is on its way. */
export const COMING = "The 3D is still being built.";

/** The flat the picture is of: the open one, and on All flats the first of the list that has a place. Undefined on the start page. */
export function pictured(state) {
  if (state.at !== "list") return state.flats.find((f) => f.id === state.at);
  const flats = ranking(state).map((r) => state.flats.find((f) => f.id === r.id));
  return flats.find((f) => f.sample || f.address) ?? flats[0];
}

/**
 * A sample has its house in the world. An added flat has one when the register gave its ground (flat.city.house, from
 * js/world/near.js). Until then, and where there is none, the page keeps its flat picture: why() says the reason.
 * load: () => the module with mountWorld. onChange: what why() says has changed, without a change of the page's state.
 * mapView: where the flat map on the page looks, { at, scale, x, y } (mapViewOf in js/world/flat_map.js), or null. The 3D begins there.
 * onNote: the line the flat map says about the 3D: COMING, or "" when none is on its way.
 */
export function createBridge({ canvas, meta, onLabels, onChange = () => {}, onNote = () => {}, mapView = () => null, load = () => import("../world/index.js") }) {
  let world = null, state = null, ready = false;
  let night = true, reported = null, sky = null, sheet = 0; // night: what the world shows now, or withoutWorld()
  let dawn = false; // the first flat is open, and the 3D has not shown its day yet
  let wanted = null; // the night or day chosen at the first flat before the 3D was asked for it: told with the flight
  let asleep = true; // without a world: no flat was opened since the start page
  let early = false; // the 3D went to the first flat of All flats before any flat was opened: in the start page's night, and the first open flat still brings the day
  let at = null, layer = null, sign = null; // what the world was last told: the flat, its layer with what it draws, the floor sign
  const told = new Map(); // and the floor plan of each flat
  const view = canvas?.getAttribute?.("aria-label"); // what the canvas says to a screen reader without missing floors
  let inside = false; // the visitor chose the Flat view: only the rooms are drawn, no missing floor
  let cityView = false, marked = null; // All flats shows the city, and marks this flat
  let shapes = null, register = null, words = null, off = null, trips = 0; // js/world/houses.js, near.js and labels.js; why no 3D comes in this visit: "webgl" none in this browser, "slow" not drawn; flights asked for
  let late = null, timer = null, lost = false; // the added flat whose house is not in the picture in time, its limit, and the graphics card is gone
  let coming = null, slow = null, clock = null, clockOf = null; // the flat the 3D is made for behind the flat map, the one without a graphics card for DRAWING, and that limit
  const houses = new Map(), broken = new Set(); // of added flats: { ground, floor, house }, and the ones the world could not build
  let fade = null; // the 3D is on its way out, over the flat map

  /** The house of an added flat for the world, with the flat on the floor the listing gives or that was typed with the address. */
  function houseOf(flat) {
    const { ground } = flat.address ? flat.city.house.value : BARE, floor = flat.address ? floorOf(flat) : 0, kept = houses.get(flat.id);
    if (kept?.ground !== ground) houses.set(flat.id, { ground, floor, house: shapes.houseFrom({ ...ground, id: flat.id, floor, later: true }) });
    else if (kept.floor !== floor) houses.set(flat.id, { ground, floor, house: shapes.onFloor(kept.house, floor) });
    return houses.get(flat.id).house;
  }
  /**
   * Why this flat is not in 3D now, or null when it is: "address" no single house yet, "soon" on its way (also in a flight
   * that takes too long), "webgl" no 3D in
   * this browser, "slow" it could not be drawn: the start failed, or the graphics card is gone for DRAWING, "late", "failed" or "none" from the register (near.js), "floors" no number of floors, "broken" not built.
   */
  function why(flat) {
    const reason = missing(flat) ?? (!flat.sample && (coming === flat.id || (at !== flat.id && (state?.at !== "list" || pictured(state)?.id === flat.id) && fromMap(flat.id))) ? "soon" : null);
    return reason === "soon" && slow === flat.id ? "slow" : reason;
  }
  /** A picture can change softly here: the browser animates, and "reduce motion" is off. */
  const animates = () => Boolean(canvas.animate) && !globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  /**
   * The flat map is what the visitor sees: then the 3D takes over from the map. A 3D that shows one flat cross-fades or
   * flies to the next one, also where the house takes a while (mountWorld's cross). Out of the start page, and where
   * nothing can change softly, a flight that would wait in the haze for its house gives way to the map.
   */
  const fromMap = (id) => Boolean(world) && (canvas?.hidden || (world.flies?.(id) === false && (at === null || !animates())));
  /** The part of why() that does not ask what is on the screen. */
  function missing(flat) {
    if (flat.sample) return broken.has(flat.id) ? "broken" : null;
    if (!flat.address) {
      // A house the city does not have still shows its own rooms, from the plan, while "Rooms" is open (BH-387).
      const own = (flat.unbuilt || flat.project) && flat.id === state?.at && state.panel === "rooms" && state.plans?.[flat.id];
      if (!own) return flat.looking && !flat.matches ? "soon" : "address";
      return off ?? (broken.has(flat.id) ? "broken" : ready && !lost ? null : "soon");
    }
    if (off) return off;
    const read = flat.city?.house;
    if (!read) return "soon";
    if (!read.value) return read.why ?? "failed";
    if (!read.value.ground) return "floors";
    if (broken.has(flat.id)) return "broken";
    return ready && !lost && late !== flat.id ? null : "soon";
  }
  /** Slow machines are in the night or in the haze for long (index.js): at the limit the flat map takes over until the landing. */
  function waitFor(flat, trip) {
    endWait();
    if (flat.sample) return;
    timer = setTimeout(() => {
      if (trip !== trips || world.shows?.(flat.id)) return;
      late = flat.id; apply(); onChange();
    }, PATIENCE);
    timer?.unref?.(); // in node a flight that never ends keeps no test waiting
  }
  function endWait() { clearTimeout(timer); late = null; }
  /**
   * map: the flat map stands there, and the 3D takes over from it when the house is built. Else the 3D is seen, and the
   * world cross-fades or flies. under: how much of the 3D was still seen in a fade to the flat map.
   */
  function fly(flat, map = false, under = 1) {
    inside = false;
    const trip = ++trips, to = flat.sample ? flat.id : { id: flat.id, name: flat.name, house: houseOf(flat) };
    if (map) endWait(); else waitFor(flat, trip);
    coming = map ? flat.id : null;
    const onHouse = () => { if (trip === trips && coming !== null) { coming = null; apply(true); onChange(); } };
    Promise.resolve(map ? world.flyTo(to, { map: mapView, onHouse }) : under < 1 ? world.flyTo(to, { under }) : world.flyTo(to)).then((landed) => {
      if (trip !== trips) return; // another flight took over
      const waited = late !== null || coming !== null;
      endWait(); coming = null;
      if (landed && !waited) return;
      if (!landed) broken.add(flat.id);
      if (!landed || !flat.sample || waited) { apply(); onChange(); }
    });
    if (state.at === "list" && at === null && wanted === null) { wanted = night; early = true; }
    at = flat.id; layer = null;
    if (wanted !== null) { const sky = wanted; wanted = null; world.setNight?.(sky); }
    // The house and 150 m around it fly at once. The houses out to 300 m are asked for now and grow when they are there.
    // A flat that came back from the browser's storage has them already (js/keep.js): nothing is asked.
    if (!flat.sample && flat.address) (register.ringOf(flat.city.house.value.ground) ?? Promise.resolve(flat.city.ring?.value ?? [])).then((more) => { if (more.length) world.widen(flat.id, more); });
  }

  /** The limit without a graphics card, for the flat of the picture. It says so once. */
  function watch(id) {
    if (id === clockOf) return;
    clearTimeout(clock); clockOf = id; slow = null;
    if (id === null) return;
    clock = setTimeout(() => { slow = id; tell(pictured(state)); onChange(); }, DRAWING); // the page is drawn again, and asks why()
    clock?.unref?.();
  }

  /** What the flat map says: the 3D is on its way, or nothing when none comes. */
  function tell(open) {
    const waits = Boolean(open) && onMap();
    watch(lost && waits ? open.id : null);
    onNote(waits && !off && slow !== open.id && [null, "soon"].includes(why(open)) ? COMING : "");
  }

  /** Without a world nothing tells the night: the start page is dark, and the first flat brings the day, as in the 3D. */
  function withoutWorld(from) {
    if (state.at === null && from !== null) night = asleep = true;
    else if (asleep && state.at !== null && state.at !== "list") night = asleep = false;
  }

  /** The flat map is what the visitor sees, or gets to see in a moment. It shows the day from the moment the first flat is open. */
  const onMap = () => !canvas || canvas.hidden || Boolean(fade);
  /** The colour of the browser's bars: the 3D's own sky, or while a flat map stands the top of its night or the page's colour by day. */
  function paint() {
    if (!onMap()) { if (sky) meta.content = sky; }
    else if (meta && state && state.at !== null) meta.content = night && !dawn ? MAP_NIGHT : MAP_DAY;
  }

  /**
   * The 3D comes at once and goes softly. It goes at once under "reduce motion", where nothing can animate, and without a
   * graphics card, when the canvas is empty. Its still layers (world.uncross) go the same way. Returns how much of the
   * picture was seen when a fade to the flat map was stopped here, else 1.
   */
  function show(shown, joined) {
    const soft = !shown && !canvas.hidden && ready && !lost && animates();
    if (soft && fade) return 1; // one fade, also over a redraw or the next tap
    if (!shown) world.uncross?.(!soft);
    if (!soft) {
      const comes = shown && joined && fade; // the old picture is just gone: the new house comes in softly too
      const seen = shown && !joined && fade ? Number(globalThis.getComputedStyle?.(canvas).opacity ?? 1) : 1;
      fade?.cancel();
      fade = null;
      canvas.hidden = !shown;
      if (comes) canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: CROSSFADE, easing: "ease-out" });
      return seen;
    }
    const out = canvas.animate([{ opacity: 1 }, { opacity: 0 }], { duration: CROSSFADE, easing: "ease-in-out", fill: "forwards" });
    out.onfinish = () => {
      if (fade !== out) return;
      fade = null;
      canvas.hidden = true;
      out.cancel(); // or it would hold the next picture at nothing
      tell(pictured(state)); paint();
    };
    fade = out;
    onLabels?.([]); // the names go with the picture
    return 1;
  }

  /** The canvas's words for a screen reader: the missing floors only while they are drawn. */
  function say() {
    if (!view) return;
    const [id, floor] = sign ? JSON.parse(sign) : [];
    const drawn = floor && !(inside && told.get(id));
    canvas.setAttribute("aria-label", drawn ? `${view} ${words.floorWords(floor).join(". ")}.` : view);
  }

  /** Night or day from here on: what the 3D or the flat map shows next. */
  function turn(to) {
    night = to; dawn = early = false;
    if (at === null && state.at !== null) wanted = night;
    world?.setNight(night); paint();
    return night;
  }

  /** joined: the 3D stands where the map looks already, so nothing brings it there. */
  function apply(joined = false) {
    if (!world) return;
    const open = pictured(state), list = state.at === "list", stood = canvas.hidden;
    marked = open?.id ?? null;
    const flat = open && coming !== open.id && !missing(open) ? open : null, map = Boolean(flat) && fromMap(flat.id);
    const corrected = flat && !flat.sample && houses.has(flat.id) && houses.get(flat.id).house !== houseOf(flat);
    const flies = Boolean(flat) && (flat.id !== at || corrected);
    const under = show(ready && !lost && !(open && !flat) && !(flies && map), joined);
    if (state.at === null && (at !== null || cityView)) { trips++; endWait(); coming = null; world.home(); at = layer = null; cityView = early = false; }
    if (flies) { fly(flat, map, under); cityView = false; }
    else if (under < 1) canvas.animate([{ opacity: under }, { opacity: 1 }], { duration: CROSSFADE, easing: "ease-out" }); // back from half way
    else if (flat && stood && !canvas.hidden && !joined) world.rejoin?.(mapView); // it was away: the graphics card was gone, or the flight took too long
    if (flat && early && !list) { early = false; world.setNight(false); }
    if (flat && cityView && !list) { world.look("house"); cityView = inside = false; } // back from All flats
    if (canvas.hidden && !stood) onLabels?.([]); // the names go with the picture

    const checks = Boolean(flat) && !list && (state.panel === "offer" || showsRefusal(state, flat)); // the panel shows the listing check's warning
    const floor = (checks && checkFlat(flat)?.floor) || null;
    const next = floor && JSON.stringify([flat.id, floor]);
    if (next !== sign) {
      const before = sign && JSON.parse(sign)[0];
      if (before && before !== flat?.id) world.setFloorSign(before, null);
      if (flat) world.setFloorSign(flat.id, floor);
      sign = next;
    }
    // The houses of the other added flats are made while the camera stands, so that a tap flies there too.
    if (ready) for (const other of state.flats) {
      if (!other.sample && !missing(other)) world.prepare?.({ id: other.id, name: other.name, house: houseOf(other) });
    }
    for (const { id, sample } of state.flats) {
      const plan = state.plans?.[id] ?? null;
      if (!(sample || houses.has(id)) || plan === (told.get(id) ?? null)) continue;
      world.setFlat(id, plan);
      told.set(id, plan);
      if (!plan && id === at) inside = false; // the world went back to the house by itself
    }
    // After the sign: the camera can only look at a sign that is there.
    const name = !flat || list || coming === flat.id ? null : checks ? floor && "ghost" : state.panel;
    const places = name ? placesOf(flat) : undefined;
    const drawn = name && JSON.stringify([name, ...(DRAWN[name] ?? []).map((key) => places[key])]);
    if (drawn !== layer) {
      world.showLayer(name, places);
      layer = drawn;
      inside = false;
    }
    // Last: taking a layer away moves the camera to the house.
    if (list && !cityView) { world.look("city"); cityView = true; inside = false; }
    say();
    tell(open);
    paint();
  }

  return {
    /** Once, when the box and the samples are on the screen. Resolves also when there is no 3D. */
    async start(first) {
      state = first;
      if (!canvas) return;
      for (const [name, gone] of [["webglcontextlost", true], ["webglcontextrestored", false]]) canvas.addEventListener?.(name, () => { lost = gone; apply(); onChange(); });
      try {
        const [{ mountWorld }, ...loaded] = await Promise.all([load(), import("../world/houses.js"), import("../world/near.js"), import("../world/labels.js")]);
        [shapes, register, words] = loaded;
        world = mountWorld(canvas, {
          cross: true,
          onLabels: onLabels && ((names) => onLabels(state.at === "list" && at !== marked ? [] : names)),
          flats: state.flats.filter((f) => f.sample).map((f) => ({ id: f.id, name: f.name, places: placesOf(f) })),
          onReady: () => { ready = true; apply(); onChange(); }, // until the first picture the page keeps its own
          onFail: () => { off = "slow"; apply(); onChange(); },
          onSky: (now) => {
            if (now.night !== reported) { reported = now.night; if (wanted === null) night = now.night; }
            if (!now.night) dawn = false;
            sky = now.themeColor;
            paint();
          },
        });
        world?.setSheet(sheet);
        apply();
      } catch (error) {
        console.info(`No 3D city: ${error.message}`);
      }
      if (!world) { off = "webgl"; tell(pictured(state)); onChange(); }
    },
    why,
    /** The colours of the flat map: true for the night. The first flat brings the day, on the map at once. */
    get night() { return night && !dawn; },
    /** The picture of this flat is on its way: the 3D loads, or the flight goes on. Not where the flat map stands for good. */
    arriving(flat) {
      if (!flat || off || late === flat.id) return false;
      if (why(flat) || !ready) return !ready || why(flat) === "soon";
      return !world.shows(flat.id) || world.busy;
    },
    /** After every redraw of the page. */
    update(next) {
      const from = state?.at;
      state = next;
      if (state.at === null) { dawn = false; wanted = null; }
      else if (state.at !== "list" && (from == null || early)) dawn = true; // also when a reload begins with it
      if (world) apply();
      else { withoutWorld(from); tell(pictured(state)); paint(); }
    },
    /** The camera height: "flat", "house" or "city". */
    look(name) { if (!world) return; world.look(name); inside = name === "flat"; say(); },
    /** The wall that is heard: "yard", "street" or null. Its noise bars beat and the camera turns to it. */
    hear(side) { world?.hear?.(side); },
    /** Turns the picture to one wall of the open flat while its night panel is open: "street", "yard", a compass word, or null to end it. True when the house has that wall. */
    showWall(name) { return world?.showWall?.(name) ?? false; },
    /** Night to day and back, from what is on the screen: the 3D's own sky, or the flat map's. True when it is night now: the page keeps no night of its own. */
    toggleNight() { return turn(!(night && !(dawn && onMap()))); },
    /** The sky a screen asks for. The day of the first flat may still be on its way: that counts as day. */
    setNight(want) { if (want !== (night && !dawn)) turn(want); },
    tap() { world?.faster(); },
    /** The house of a flat as lane world's claim stops take it, or undefined while there is none. */
    houseFor(flat) { return flat.sample ? shapes?.HOMES?.[flat.id] : shapes && flat.city?.house?.value ? houseOf(flat) : undefined; },
    /** F1: the camera goes from claim to claim while the listing is read (js/world/claim_stops.js). */
    showClaims(flat, stops) { world?.showClaims?.(flat.id, stops); },
    sheet(pixels) {
      if (pixels === sheet) return;
      sheet = pixels;
      world?.setSheet(pixels);
    },
  };
}
