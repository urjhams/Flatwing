// Between the page's state and the 3D world (contract "World" in docs/agent/CONTRACTS.md). The world is loaded
// after the page stands, and the page works without it: no WebGL or a failed load leaves everything as it is.
import { PLACES } from "./sample_places.js";
import { checkFlat } from "./store.js";

// What a month is made of, for the samples: the rent, service charges by Berlin's average, the rest is heating.
export function costOf({ rent, size, facts }) {
  const all = facts.monthly_eur?.value;
  if (!all || !rent || !size) return [];
  const service = Math.round(size * 1.93);
  return [["Rent", rent, "#34405c"], ["Service charges", service, "#ffb52e"], ["Heating", all - rent - service, "#ee7a3a"]]
    .map(([title, value, colour]) => ({ title, value, colour, share: value / all }));
}
const placesOf = (flat) => ({ ...PLACES[flat.id], cost: costOf(flat) });

/**
 * Only the samples have a detailed house (flat.sample). Any other flat keeps the page's flat picture.
 * load: () => the module with mountWorld.
 */
export function createBridge({ canvas, meta, onLabels, load = () => import("../world/index.js") }) {
  let world = null, state = null, ready = false;
  let night = true, reported = null, sky = null, sheet = 0;
  let at = null, layer = null, sign = null; // what the world was last told: the flat, its layer, the floor sign
  const told = new Map(); // and the floor plan of each flat
  let cityView = false; // All flats shows the city

  const paint = () => { if (sky && !canvas.hidden) meta.content = sky; };

  function apply() {
    if (!world) return;
    const open = state.flats.find((f) => f.id === state.at);
    const flat = open?.sample ? open : null;
    canvas.hidden = !ready || Boolean(open && !flat);
    if (state.at === null && (at !== null || cityView)) { world.home(); at = layer = null; cityView = false; }
    if (flat && flat.id !== at) { world.flyTo(flat.id); at = flat.id; layer = null; }
    else if (flat && cityView) world.look("house"); // back from All flats
    if (flat) cityView = false;

    const floor = (flat && state.panel === "offer" && checkFlat(flat)?.floor) || null;
    const next = floor && JSON.stringify([flat.id, floor]);
    if (next !== sign) {
      const before = sign && JSON.parse(sign)[0];
      if (before && before !== flat?.id) world.setFloorSign(before, null);
      if (flat) world.setFloorSign(flat.id, floor);
      sign = next;
    }
    for (const { id, sample } of state.flats) {
      const plan = state.plans?.[id] ?? null;
      if (!sample || plan === (told.get(id) ?? null)) continue;
      world.setFlat(id, plan);
      told.set(id, plan);
    }
    // After the sign: the camera can only look at a sign that is there.
    const name = !flat ? null : state.panel === "offer" ? floor && "ghost" : state.panel;
    if (name !== layer) {
      world.showLayer(name, name ? placesOf(flat) : undefined);
      layer = name;
    }
    // Last: taking a layer away moves the camera to the house.
    if (state.at === "list" && !cityView) { world.look("city"); cityView = true; }
    paint();
  }

  return {
    /** Once, when the box and the samples are on the screen. Resolves also when there is no 3D. */
    async start(first) {
      state = first;
      if (!canvas) return;
      try {
        const { mountWorld } = await load();
        world = mountWorld(canvas, {
          onLabels,
          flats: state.flats.filter((f) => f.sample).map((f) => ({ id: f.id, name: f.name, places: placesOf(f) })),
          onReady: () => { ready = true; apply(); }, // until the first picture the page keeps its own
          onSky: (now) => {
            if (now.night !== reported) night = reported = now.night;
            sky = now.themeColor;
            paint();
          },
        });
        world?.setSheet(sheet);
        apply();
      } catch (error) {
        console.info(`No 3D city: ${error.message}`);
      }
    },
    /** After every redraw of the page. */
    update(next) { state = next; apply(); },
    /** The camera height: "flat", "house" or "city". */
    look(name) { world?.look(name); },
    /** The wall that is heard: "yard", "street" or null. Its noise bars beat and the camera turns to it. */
    hear(side) { world?.hear?.(side); },
    toggleNight() { night = !night; world?.setNight(night); },
    tap() { world?.faster(); },
    sheet(pixels) {
      if (pixels === sheet) return;
      sheet = pixels;
      world?.setSheet(pixels);
    },
  };
}
