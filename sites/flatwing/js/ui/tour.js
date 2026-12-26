// "Show me in 30 seconds": the real page plays itself. Each scene does what a visitor's tap or typed line does, on a state
// of the tour's own, with recorded answers (data/baked/tour.json) in place of the network. Nothing is asked, no model is
// called and nothing is kept. When it stops the visitor's state comes back, the same one.
// The behaviour is in ../../flows/tour.test.mjs.
import { wallNames } from "./noise.js";
import { createState } from "./store.js";
import { createBar } from "./views/tour.js";

/** ms that a scene waits for the picture at most: a slow machine still sees the whole tour, on the flat map. */
export const WAIT = 8000;
const LOOK = 1500, STEP = 100, SAME_TAP = 700; // ms to look at a picture that came late; between two looks; from a finger to its click
const FIRST = 900_000; // the number of the tour's flat, far from any of the visitor's: the 3D keeps houses by it
const RECORDED = "demo company, recorded"; // what stands at its answer in place of "from the company's own site"

const EXAMPLE = { rent: 600, size: 60 };
const listing = ({ label }) => `Example of the tour, not a real offer\n${label.replace(/, (\d{5}).*/, ", $1 Berlin")}\nKaltmiete: ${EXAMPLE.rent} €\nWohnfläche: ${EXAMPLE.size} m²\nZimmer: 2`;
const longDay = (date) => new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const street = ({ label }) => label.split(",")[0];

/** What the night panel calls the two walls, with the figures it shows. */
function nightSays({ facts }) {
  const { street: front, yard } = wallNames({ city: facts }), { value } = facts.noise;
  return `The same house at night: ${value.street.db} dB at the ${front.toLowerCase()}, ${value.yard.db} dB at the ${yard.toLowerCase()}.`;
}

const flatOf = (state) => state.flats.find((f) => f.id === state.at);
const fake = (state) => state.flats.find((f) => f.id === "karlshorst");
/**
 * key, says(record): its one caption. acts: what the page does, one after the other: go(page, record), there(state): the
 * page has done it, then(page): once it has, hold: ms to read it.
 */
export const SCENES = [
  { key: "address", says: (record) => `${street(record.address)}, a real address. Recorded city data of ${longDay(record.recorded)}.`,
    acts: [{ go: (page, { address }) => page.type(street(address)), there: (state) => flatOf(state)?.address && flatOf(state).asking === false, hold: 4500 }] },
  { key: "night", says: nightSays, acts: [{ go: (page) => page.tap("panel", "night"), there: (state) => state.panel === "night", hold: 4000 }] },
  { key: "rent", says: () => `A rent example: ${EXAMPLE.size} m² for ${EXAMPLE.rent} € cold. A reason to ask, never legal advice or a verdict.`,
    acts: [{ go: (page, { address }) => { page.type(listing(address)); page.tap("panel", "rent"); }, there: (state) => state.panel === "rent" && flatOf(state)?.rent === EXAMPLE.rent, hold: 4500 }] },
  { key: "offer", says: () => "An invented fake offer: the listing says floor 5, the city counts 3 floors.",
    acts: [{ go: (page) => { page.tap("open", "karlshorst"); page.tap("offer"); }, there: (state) => state.at === "karlshorst" && state.panel === "offer", hold: 4500 }] },
  { key: "ask", says: () => 'The tour presses "Send it" for you. Nothing leaves this device: the demo company\'s answer is recorded.',
    acts: [
      { go: (page) => page.tap("ask", "genuine"), there: (state) => state.panel === "ask" && Boolean(state.card?.consent), then: (page) => page.reveal('[data-action="send"]', { block: "end" }), hold: 3500 },
      { go: (page) => page.tap("send"), there: (state) => fake(state)?.company?.knows === false && !state.card.sending, hold: 2500 },
    ] },
  { key: "ranking", says: () => 'The demo company says "not ours", so this flat is last. The list says why.',
    acts: [{ go: (page) => { page.tap("list"); page.reveal(".flats", { block: "end" }); }, there: (state) => state.at === "list", hold: 4000 }] },
];
const END = "That was the product. Type your own address.";
const LEFT = "Your flats are as you left them.";
const MODIFIERS = ["Tab", "Shift", "Control", "Alt", "Meta", "CapsLock"];

/** Something of the visitor's is on its way: its answer would come to a page that shows the tour. */
const underWay = ({ flats, waiting, reread, rents }) => Boolean(waiting || reread?.busy || flats.some((f) => f.asking || (f.looking && !f.matches)) || Object.values(rents ?? {}).some((r) => r.sending));

/** The recorded answers in the shapes of the page's own calls. Whatever else is called fails: nobody is asked. */
function recorded({ address, facts, demo }) {
  const copy = (value) => structuredClone(value);
  return {
    city: { findAddress: async () => [copy(address)], facts: () => Object.fromEntries(Object.entries(copy(facts)).map(([key, value]) => [key, Promise.resolve(value)])) },
    partners: { ask: async ({ domain, refs }) => (domain === demo.domain ? copy(demo.units).filter((unit) => refs.includes(unit.ref)) : []) },
  };
}

/**
 * What js/ui/dom.js gives:
 *   doc                     the document
 *   get()                   the page's state
 *   swap(next)              puts another { state, typed, ... } on the page and returns the one before it
 *   load()                  a promise of [the recorded answers, the directory]
 *   outside                 { city, partners }: the objects whose functions ask the world outside
 *   tap(action, id), type(text), reveal(selector, options), box(), say(text)
 *   busy(), arriving()      a question is on its way; the picture of the open flat is
 */
export function createTour(page) {
  let bar = null, kept = null, real = null, loading = false, over = false, run = 0, timer, swallow = false;

  const wait = (ms) => new Promise((done) => { timer = setTimeout(done, ms); });
  /** The ms until the page has done this act and shows it. The picture may be late, the act may not. */
  async function came(act, mine) {
    const from = Date.now(), gone = () => Date.now() - from; // the clock, not the steps: a busy machine makes them long
    while (gone() < WAIT && mine === run) {
      if (act.there(page.get()) && !page.arriving()) return gone();
      await wait(STEP);
    }
    if (mine === run && !act.there(page.get())) throw new Error("the page did not follow the tour");
    return WAIT;
  }

  async function scenes(record, mine) {
    const all = SCENES.flatMap((scene) => scene.acts).reduce((sum, act) => sum + act.hold, 0);
    let done = 0;
    for (const scene of SCENES) {
      for (const act of scene.acts) {
        done += act.hold;
        bar.say(scene.says(record), Number((done / all).toFixed(3)), act.hold);
        act.go(page, record);
        const gone = await came(act, mine);
        if (mine !== run) return;
        act.then?.(page);
        await wait(Math.max(act.hold - gone, LOOK));
        if (mine !== run) return;
      }
    }
    over = true;
    bar.end(END);
  }

  function swapCalls(record) {
    real = Object.entries(page.outside).map(([name, calls]) => [calls, { ...calls }, name]);
    const played = recorded(record);
    for (const [calls, , name] of real) {
      for (const key of Object.keys(calls)) calls[key] = played[name]?.[key] ?? (async () => { throw new Error("the tour asks nobody"); });
    }
  }

  /** Ends it at once. words: what the page says, or nothing. False when no tour plays. */
  function stop(words = over ? LEFT : `Stopped. ${LEFT}`) {
    if (!kept) return false;
    const before = kept, held = bar.holds(page.doc.activeElement);
    run++;
    clearTimeout(timer);
    kept = null;
    for (const [calls, own] of real) Object.assign(calls, own);
    page.swap(before);
    bar.hide();
    if (words) page.say(words);
    if (held) page.doc.querySelector('#land [data-action="tour"]')?.focus?.({ preventScroll: true });
    return true;
  }

  // A tap or a key outside the bar stops the tour and does nothing else: it was meant for a page that is gone now.
  const take = (event) => { event.preventDefault(); event.stopPropagation(); };
  function tapped(event) {
    if (event.type === "click" && swallow) {
      swallow = false;
      return take(event);
    }
    if (!kept || bar.holds(event.target)) return;
    stop();
    if (event.type === "click") return take(event);
    swallow = true; // the click of the same tap comes next, if one comes
    setTimeout(() => { swallow = false; }, SAME_TAP);
  }
  function typed(event) {
    if (!kept) return;
    if (event.key !== "Escape" && (MODIFIERS.includes(event.key) || event.ctrlKey || event.metaKey || event.altKey || bar.holds(event.target))) return;
    stop();
    take(event);
  }
  function build() {
    bar = createBar(page.doc, { stop: () => stop(), start: () => { stop(""); page.box().focus(); } });
    for (const type of ["pointerup", "click"]) page.doc.addEventListener(type, tapped, true);
    page.doc.addEventListener("keydown", typed, true);
  }

  async function play() {
    if (kept || loading) return;
    const blocked = () => page.busy() || underWay(page.get());
    if (blocked()) return page.say("Something is still being looked up. Press again in a moment.");
    loading = true;
    const record = await page.load().then(([read]) => read, () => null);
    loading = false;
    if (!record) return page.say("The tour could not be loaded. Try again.");
    if (page.get().at !== null || blocked()) return; // the visitor went on
    if (!bar) build();
    const mine = ++run;
    over = false;
    swapCalls(record);
    kept = page.swap({ state: { ...createState(), next: FIRST }, typed: "" });
    bar.show();
    scenes(record, mine).catch((error) => {
      if (mine !== run) return;
      console.error("The tour stopped", error);
      stop(`The tour could not go on. ${LEFT}`);
    });
  }

  return {
    play, stop,
    get playing() { return kept !== null; },
    /** A state with a site's answer in it: while the tour plays, that answer says that it was recorded. */
    label: (state) => (!kept ? state : { ...state, flats: state.flats.map((f) => (f.got?.genuine?.source === "site" ? { ...f, got: { ...f.got, genuine: { ...f.got.genuine, label: RECORDED } } } : f)) }),
    /** The page as other agents get it: they read the visitor's own state, and whatever they do ends the tour first. */
    guard(link) {
      const guarded = {};
      for (const name of Object.keys(link)) {
        const own = Object.getOwnPropertyDescriptor(link, name).value;
        if (name === "get") guarded.get = () => kept?.state ?? own();
        else if (typeof own === "function") guarded[name] = (...all) => { stop(); return own(...all); };
        else Object.defineProperty(guarded, name, { enumerable: true, get() { stop(); return link[name]; } });
      }
      return guarded;
    },
  };
}
