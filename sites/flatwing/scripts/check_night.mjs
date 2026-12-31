// node scripts/check_night.mjs [--seed 20261225] [--count 30] [--cache <folder>] [--out <file.json>]
// The check of random addresses (plan of 2026-12-25, parts N and S): no street without calculated noise is called quiet
// anywhere. It takes addresses from the baked list of streets with a fixed seed, adds the fixed cases, opens each one in
// the running page (js/ui/dom.js, without a browser) with the live city services, collects every text about the night and
// the sun, and holds them against the rules (broken()). Exit 1 when a rule is broken. With --cache a second run asks nothing again.
// flows/plan_ns_check.test.mjs runs the same rules over recorded answers, without a network.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { page as link } from "../agents/page_link.js";
import { registerActions } from "../agents/site-actions.js";
import { url, WFS } from "../js/berlin.js";
import { isKnown } from "../js/ui/noise.js";
import { answerTo, askedOf } from "../js/ui/views/answers.js";
import { tileWords } from "../js/ui/views/city.js";
import { compass, median, sideOf, wallsOf } from "../js/walls.js";
import { mapOf } from "../js/world/flat_map.js";
import { showOf } from "../js/world/shows.js";
import { colourOf, PALE, SIDE } from "../js/world/sides.js";

/** The fixed cases, each with its place in the city's metres: some of these streets exist more than once. */
export const FIXED = [
  ["Weserstraße 50", [394018, 5816019]], ["Karl-Marx-Allee 90", [394151, 5819681]], ["Rathenaustraße 47", [400228, 5813397]], ["Akeleiweg 2", [398313, 5810636]],
  ["Gersdorfstraße 85", [389665, 5811634]], ["Rathausstraße 30 A", [389841, 5811595]], ["Bornholmer Straße 80", [392005, 5823831]], ["Sonnenallee 100", [393989, 5815799]],
  ["Nürnberger Straße 38", [387012, 5817838]], ["Leipziger Straße 47", [391255, 5818993]], ["Oranienstraße 25", [392800, 5817935]],
];

/* Which addresses */

/** Numbers from 0 to 1, always the same ones for a seed (mulberry32). */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Random addresses: a street of the baked list, then one of the houses the register has in it. { picked: [label], skipped: [street] } */
export async function pick(streets, count, random, get) {
  const left = [...streets], picked = [], skipped = [];
  while (picked.length < count && left.length) {
    const [[name, id]] = left.splice(Math.floor(random() * left.length), 1);
    const { features } = await get(url("adressen_berlin:adressen_berlin", `str_nr='${id}'`, 5000));
    const houses = features.map((f) => f.properties).filter((p) => p.hnr).sort((a, b) => a.hnr - b.hnr || String(a.hnr_zusatz ?? "").localeCompare(String(b.hnr_zusatz ?? "")) || String(a.adressid).localeCompare(String(b.adressid)));
    if (!houses.length) skipped.push(name);
    else {
      const p = houses[Math.floor(random() * houses.length)];
      picked.push(`${p.str_name} ${p.hnr}${p.hnr_zusatz || ""}, ${p.plz} Berlin`);
    }
  }
  return { picked, skipped };
}

/* The network: at most four requests at once, spaced, each answer kept */

const isFile = (address) => address.startsWith("file:");
const fromDisk = (address) => { const text = readFileSync(fileURLToPath(address), "utf8"); return { ok: true, status: 200, json: async () => JSON.parse(text) }; };

/** A fetch for the page. asked() is how many requests went out since the last call, settled() waits for those on their way. */
export function politeFetch(folder, { most = 4, gap = 150, ask = fetch } = {}) {
  if (folder) mkdirSync(folder, { recursive: true });
  const waiting = [], onWay = new Map();
  let busy = 0, count = 0, last = 0;
  const next = async () => {
    if (busy >= most || !waiting.length) return;
    busy++;
    const go = waiting.shift();
    last = Math.max(Date.now(), last + gap);
    await wait(last - Date.now());
    await go();
    busy--;
    next();
  };
  // The trip starts at a time that moves on: without it a run on another day would ask again.
  const keyOf = (address) => createHash("sha1").update(address.replace(/([?&]departure=)[^&]*/, "$1")).digest("hex");
  async function load(address) {
    count++;
    for (let turn = 0; ; turn++) {
      const reply = await ask(address, { signal: AbortSignal.timeout(30_000) }).catch(() => null);
      if (reply?.ok) return { status: reply.status, body: await reply.json() };
      // A city service that is down would look like "not checked": the run stops instead. The timetable may fail, it says nothing about the night.
      if (turn === 2) { if (address.startsWith(WFS)) throw new Error("the city did not answer: " + address); return { status: reply?.status ?? 503, body: {} }; }
      await wait(2000 * (turn + 1));
    }
  }
  const got = async (address) => {
    const file = folder && join(folder, keyOf(address) + ".json");
    if (file && existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
    if (!onWay.has(address)) onWay.set(address, new Promise((done, failed) => {
      waiting.push(() => load(address).then((read) => { if (file) writeFileSync(file, JSON.stringify(read)); done(read); }, failed));
      next();
    }).finally(() => onWay.delete(address)));
    return onWay.get(address);
  };
  const polite = async (from) => {
    const address = String(from);
    if (isFile(address)) return fromDisk(address);
    const { status, body } = await got(address);
    return { ok: status < 400, status, json: async () => structuredClone(body) };
  };
  return Object.assign(polite, { asked: () => { const was = count; count = 0; return was; }, waits: () => onWay.size > 0, settled: () => Promise.allSettled([...onWay.values()]) });
}

/* The running page, without a browser */

// A stand-in for the 3D that keeps what it is told. The names it would write in the picture come from js/world/shows.js.
const WORLD = `export function mountWorld(canvas, { onReady }) {
  queueMicrotask(() => onReady({}));
  return new Proxy({}, { get: (_, name) => (name === "then" ? undefined : (...args) => { globalThis.toldWorld?.push([name, ...args]); return name === "flyTo" ? Promise.resolve(true) : true; }) });
}`;
let hooked = false;
function hook() {
  if (hooked) return;
  hooked = true;
  registerHooks({ resolve: (specifier, context, next) => (specifier === "../world/index.js" && context.parentURL?.includes("/world_bridge.js") ? { url: "data:text/javascript," + encodeURIComponent(WORLD), shortCircuit: true } : next(specifier, context)) });
}

export const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const between = (html, from, to) => { const at = html.indexOf(from), end = html.indexOf(to, at); return at < 0 ? "" : html.slice(at, end < 0 ? undefined : end); };
const soon = async (times = 4) => { for (let i = 0; i < times; i++) await new Promise((done) => setImmediate(done)); };
async function until(condition, what, limit) {
  for (const end = Date.now() + limit; !condition(); await wait(2)) if (Date.now() > end) throw new Error("too late: " + what);
}
let visits = 0;

/** Runs work() with the page's globals in place, and puts back what was there. */
async function withGlobals(given, work) {
  const before = Object.keys(given).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  for (const [key, value] of Object.entries(given)) Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  try {
    return await work();
  } finally {
    for (const [key, was] of before) if (was) Object.defineProperty(globalThis, key, was); else delete globalThis[key];
  }
}

/** The two walls as the night panel shows them: { yard, street }, each { name, db, state, own: the bedroom is on it }, db null without a figure of its own. Null without a panel of walls. */
export function cardsOf(panel) {
  const [yard, street] = [...panel.matchAll(/<div class="wall([^"]*)"><span>(.*?)<\/span>(.*?)<\/div>/g)].map(([, look, name, card]) => ({
    name, own: look.startsWith(" on"), db: Number(/<b>(\d+)<small> dB/.exec(card)?.[1] ?? NaN) || null, state: /<b class="none">(.*?)<\/b>/.exec(card)?.[1] ?? null }));
  return street ? { yard, street } : null;
}
/** The flat map with the night panel open: the colour of each dot, and the lines under the name. */
export const dotsOf = (map) => ({ dots: [...map.matchAll(/class="noise"[^>]*fill="([^"]+)"/g)].map((m) => m[1]), caption: [...map.matchAll(/<span>(.*?)<\/span>/g)].map((m) => words(m[1])).join(" ") });
/**
 * Where the flat map or the 3D says something else about a wall than the panel's cards, as [place, what is wrong].
 * sides: of each noise point. bars: [dB or null, colour] of each point in the 3D. house: which of the two has a house to mark.
 */
export function wrongWalls({ cards, sides, dots, caption, bars, house = { map: true, world: true } }) {
  const found = [], fail = (where, what) => found.push([where, what]);
  if (!cards) return dots.length || bars.length ? [["map", "marks walls that the panel does not have"]] : [];
  for (const [where, list, drawn] of [["map", dots, house.map], ["3D", bars, house.world]]) if (list.length !== (drawn ? sides.length : 0)) fail(where, list.length + " marks for " + sides.length + " points");
  // The walls between the two have no card. Their points count as the street's do: without its road they are only traffic from further away.
  const own = (side) => cards[side === "end" ? "street" : side].db !== null;
  sides.forEach((side, i) => {
    const want = own(side) ? SIDE[side] : PALE;
    if (house.map && dots[i] !== want) fail("map", "a dot on the " + side + " side is " + dots[i] + ", not " + want);
    if (!house.world) return;
    if (bars[i]?.[1] !== want) fail("3D", "a bar on the " + side + " side is " + bars[i]?.[1] + ", not " + want);
    if (own(side) !== Number.isFinite(bars[i]?.[0])) fail("3D", "a bar on the " + side + " side has " + (own(side) ? "no value" : "a value"));
  });
  if (house.map) for (const [side, colour] of [["street", "Orange"], ["yard", "Blue"]]) {
    const { name, db, state } = cards[side], line = caption.split(/(?<=\.) /).find((part) => part.includes("the " + name.toLowerCase())) ?? "";
    const right = db !== null ? line === colour + ": the " + name.toLowerCase() + ", " + db + " dB." : sides.includes(side) ? line.startsWith("Pale: ") && line.endsWith(", " + state + ".") : line.startsWith("No dots: ");
    if (!right) fail("map, caption", "says of the " + name.toLowerCase() + ": " + (line || "nothing"));
    if (!/^(?:Street|Yard) /.test(name) && /\b(?:street|yard)\b/i.test(caption)) fail("map, caption", "says street or yard where the panel names the walls by compass");
  }
  return found;
}

/**
 * Where a tile calls a wall otherwise than the panel's cards do, as [place, what is wrong]. tiles: [[place, its words]].
 * Where the cards go by compass word, no tile says street or yard (D-019).
 */
export function wrongNames(cards, tiles) {
  if (!cards) return [];
  const names = [cards.street.name, cards.yard.name], compass = !/^(?:Street|Yard) /.test(cards.street.name);
  return tiles.flatMap(([where, text]) => [
    ...(text.match(/\b[A-Z][a-z]+(?:-[a-z]+)? wall\b/g) ?? []).filter((name) => !names.includes(name)).map((name) => [where, "another name for the wall than in the panel: " + name]),
    ...(compass && /\b(?:street|yard)\b/i.test(text) ? [[where, "says street or yard where the panel names the walls by compass"]] : []),
    // Without the street's figure the night tile is about the bedroom's wall, else the wall in front, and says which one that is.
    ...(/^not (?:calculated|checked)\b/.test(text) && !text.includes((cards.yard.own ? cards.yard : cards.street).name) ? [[where, "does not name the wall in front as the panel does"]] : []),
  ]);
}

/** Opens one address in the running page and collects all it says about the night and the sun, to the visitor and to agents. */
export function collect(address, { fetch, near, limit = 60_000 }) {
  hook();
  const elements = {}, listeners = {}, toldWorld = [];
  const element = () => ({ innerHTML: "", textContent: "", value: "", dataset: {}, style: {}, classList: { add() {}, remove() {}, toggle() {} }, focus() {}, setAttribute() {}, querySelector: () => null });
  const get = (id) => (elements[id] ??= element());
  const document = { body: { className: "" }, getElementById: get, querySelector: () => ({ content: "" }), addEventListener: (type, listener) => (listeners[type] = listener) };
  return withGlobals({ document, fetch, toldWorld, console: { ...console, info() {} } }, async () => {
    await import("../js/ui/dom.js?night=" + ++visits);
    await soon();
    const id = "added-1", flat = () => link.get().flats.find((f) => f.id === id);
    const press = async (action, what) => { listeners.click({ target: { closest: (selector) => (selector === "[data-action]" ? { dataset: { action, id: what } } : null) } }); await soon(); };
    get("q").value = address;
    listeners.submit({ target: {}, preventDefault() {} });
    await until(() => flat()?.address || flat()?.matches || !flat(), "the register", limit);
    if (flat()?.matches) {
      const far = ({ at }) => (near ? Math.hypot(at[0] - near[0], at[1] - near[1]) : 0);
      await press("choose", [...flat().matches].sort((a, b) => far(a) - far(b))[0].id);
    }
    if (!flat()?.address) throw new Error("the page did not take the address " + address + ": " + link.get().notice);
    await until(() => flat().city?.noise && !flat().asking, "the city's figures", limit);
    await soon();

    const html = () => get("pages").innerHTML;
    // A question's own words (the capsule and the assistant say them); the row of questions carries only names (D-040).
    const tile = (name) => words(Object.values(tileWords(flat(), name)).join(" "));
    const panel = () => between(html(), '<div class="pan">', "<h3>What the city knows");
    const listens = (part) => [...part.matchAll(/data-action="listen" data-id="(\w+)"/g)].map((m) => m[1]);
    /** What stands on the page of the flat: its headline, two tiles, the panel of the night. */
    const seen = async () => {
      await press("open", id);
      const headline = words(/<h2>([\s\S]*?)<\/h2>/.exec(html())?.[1] ?? "");
      await press("panel", "night");
      await until(() => flat().city.hints || !fetch.waits?.(), "the hints", limit); await soon(12);
      const night = panel();
      return { headline, tile: tile("night"), sunTile: tile("sun"), panel: words(night), listens: listens(night), cards: cardsOf(night) };
    };
    const sunPanel = async () => { await press("open", id); await press("panel", "sun"); return { tile: tile("sun"), panel: words(panel()) }; };

    const { noise, house } = flat().city;
    const out = { address: flat().address.label, name: flat().name, floors: house?.value?.ground?.floors ?? null, noise, outline: house?.value?.outline ?? [], street: house?.value?.ground?.street ?? null, at: flat().address.at };
    out.flat = await seen();
    out.sun = await sunPanel();
    // The names in the 3D, from what the page told it when the night panel opened.
    const layer = toldWorld.findLast(([name, what]) => name === "showLayer" && what === "night"), flown = toldWorld.findLast(([name, where]) => name === "flyTo" && where?.house);
    out.labels = (layer && flown && showOf("night", flown[1].house, layer[2])?.marks.map(({ title, small }) => title + ": " + small)) || [];
    // The marks on the walls, on the flat map and in the 3D, for the same places.
    const bars = (layer && flown && showOf("night", flown[1].house, layer[2])?.what.noise) || [];
    out.walls = { cards: out.flat.cards, sides: (noise.places ?? []).map((place) => place[3]), ...dotsOf(mapOf(flat(), { flats: link.get().flats, night: true })), bars: bars.map(([, , db, side]) => [db, colourOf(db, side)]), house: { map: Boolean(house?.value?.outline?.length), world: Boolean(house?.value?.ground) } };
    out.chosen = {};
    for (const side of ["yard", "street"]) {
      await press("panel", "night");
      if (!panel().includes('data-action="wall" data-id="' + side + '"')) continue;
      await press("wall", side);
      out.chosen[side] = { ...(await seen()), night_db: flat().facts.night_db?.value ?? null };
      await press("undo");
    }

    const actions = new Map();
    registerActions({ register: (action) => actions.set(action.name, action) });
    const answer = (question) => { const state = link.get(), asked = askedOf(state, question); return asked ? answerTo(state, asked).html : ""; };
    /** The list with the three samples beside the address, what the page answers there, and what an agent reads. */
    const compared = async () => {
      await press("list");
      const list = between(html(), '<div class="flats">', '</div>'), ids = [...list.matchAll(/data-action="open" data-id="([^"]+)"/g)].map((m) => m[1]);
      const rows = list.split("<button "), row = rows.find((part) => part.includes('data-id="' + id + '"')) ?? "";
      const comparison = await actions.get("get_comparison").execute({});
      return {
        order: ids.filter((one) => one === id || !/Don't pay yet|Ruled out|not ours/.test(rows.find((part) => part.includes('data-id="' + one + '"')))), row: words("<" + row), note: words(/<p class="src compared">[\s\S]*?<\/p>/.exec(html())?.[0] ?? ""), goAndSee: words(between(html(), '<div class="note">', '<div class="chips"')),
        quietest: answer("Which flat is quietest?"), first: answer("Which flat is first?"), sleep: answer("Which flat is best for sleep?"),
        agent: comparison.ranking.find((r) => r.id === id), sources: comparison.sources,
        // A flat with a red warning, or one that is ruled out, stands after all others whatever its night figure is (D-017).
        agentOrder: comparison.ranking.filter((r) => r.id === id || !(r.warning || r.ruled_out || r.out)).map((r) => r.id),
      };
    };
    await press("list");
    await press("open", "samples");
    // All wishes at once: each press would draw the whole list again.
    const wish = async (on) => { const state = link.get(); link.update({ ...state, wants: Object.fromEntries(Object.keys(state.wants).map((key) => [key, on(key) ? 1 : 0])) }); await soon(); };
    await wish((key) => key === "quiet");
    out.onlyQuiet = await compared();
    await wish(() => true);
    out.allWishes = await compared();
    out.agentSun = out.allWishes.agent.figures.sun ?? null;
    // The samples leave one by one, until this flat moves to first place: the page says so in one line.
    await wish((key) => key === "quiet");
    out.notices = [];
    for (const sample of ["kreuzberg", "karlshorst", "marzahn"]) {
      get("isle").textContent = "";
      await press("remove", sample);
      out.notices.push(get("isle").textContent);
    }
    out.notices = out.notices.filter(Boolean);
    out.facts = await actions.get("address_facts").execute({ address: out.address });
    // The message goes (BH-274): while the tool is there, what it writes is checked.
    const writer = actions.get("write_message");
    if (writer) {
      const { german, meaning } = await writer.execute({ flat: id, question: "night" });
      out.message = { german, meaning };
    }
    // The flat's own floor, last: it changes the sun and nothing else.
    await sunPanel();
    if (/data-action="floor" data-id="0"/.test(html())) { await press("floor", "0"); out.ground = { ...(await sunPanel()), agent: (await (await wish(() => true), actions.get("get_comparison").execute({}))).ranking.find((r) => r.id === id).figures.sun ?? null }; }
    return out;
  });
}

/* The rules */

const JUDGED = /\bquiet\w*|\bcalm\w*|\bsilen\w*|\bpeaceful|\bruhig\w*|\bleise\w*|\bsleep in\b|\bsleep well|\bgood nights?\b|\bfirst choice|\bbest for sleep/i;
const INTERNAL = /\bundefined\b|\bNaN\b|\bnull\b|\[object|\b(?:night_db|sun_h|commute_min|monthly_eur|street_robbery|break_ins|bike_theft|kitas_500m|school_m|supermarket_m|noNight|genuine|added-\d)\b/;
// The name of the wish, where the text says that it was not compared.
const NOT_COMPARED = /Quiet nights could not be compared|Quiet nights: no figure, so it is not compared/g;
const leaves = (value) => (typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(leaves) : []);
/** The paragraphs of an answer that are about this flat: those that name it, and all of them when it stands first. */
const about = (html, name) => { const parts = html.split(/(?=<p>)/).map(words).filter(Boolean); return parts[0]?.startsWith(name) ? parts : parts.filter((part) => part.includes(name)); };
const room = (db, less) => (db - less < 25 ? "under 25 dB" : db - less + " dB");

/** The middle values worked out a second time, from the points and the outline of the house alone. Null for a house next door. */
export function middles({ noise, outline, street, at }) {
  if (!noise.value || noise.value.next || !street || !outline.length) return null;
  const walls = outline.flatMap(wallsOf), sides = { street: [], yard: [], end: [] };
  const away = ([x, y], { a, b }) => { const dx = b[0] - a[0], dy = b[1] - a[1], k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - a[0] - k * dx, y - a[1] - k * dy); };
  for (const [east, north, db] of noise.places) sides[sideOf(walls.reduce((best, wall) => (away([at[0] + east, at[1] + north], wall) < away([at[0] + east, at[1] + north], best) ? wall : best)), street)].push(db);
  const middle = (list) => (list.length ? Math.round(Math.round(median(list) * 10) / 10) : null);
  return { street: middle(sides.street), yard: middle(sides.yard), faces: compass(street) };
}

/** "calculated", "not calculated", "not checked", "no point on the entrance wall" or "no figure": the street in front of this address. */
export const kindOf = ({ noise: { value } }) => (!value ? "no figure" : !value.street ? "no point on the entrance wall" : value.street.calculated === true ? "calculated" : value.street.calculated === false ? "not calculated" : "not checked");

/** The rules an address breaks, each as [place, what is wrong]. Empty when it passes. */
export function broken(seen) {
  const found = [], fail = (where, what) => found.push([where, what]);
  const { noise: { value }, name, flat, onlyQuiet, allWishes } = seen, kind = kindOf(seen);
  const named = [seen.address, seen.address.split(",")[0], name];
  const plain = (text) => named.reduce((said, own) => said.replaceAll(own, "X"), text);
  const lists = { "only Quiet nights": onlyQuiet, "all wishes": allWishes };
  const texts = [
    ["tile", flat.tile], ["panel", flat.panel], ["headline", flat.headline], ...seen.labels.map((text) => ["3D", text]),
    ...Object.entries(seen.chosen).flatMap(([side, s]) => [["tile, wall " + side, s.tile], ["panel, wall " + side, s.panel], ["headline, wall " + side, s.headline]]),
    ...Object.entries(lists).flatMap(([wishes, l]) => [["row, " + wishes, l.row], ["note, " + wishes, l.note],
      ...["quietest", "first", "sleep"].flatMap((q) => about(l[q], name).map((text) => ["answer " + q + ", " + wishes, text])), ...leaves({ ...l.agent, id: "" }).map((text) => ["get_comparison, " + wishes, text])]),
    ...seen.notices.map((text) => ["notice", text]), ...leaves(seen.facts.noise).map((text) => ["address_facts", text]),
    ...(seen.message ? [["message", seen.message.german], ["message, meaning", seen.message.meaning]] : []),
  ].map(([where, text]) => [where, plain(text)]);
  const sunTexts = [["sun tile", flat.sunTile], ["sun panel", seen.sun.panel], ["get_comparison, sun", seen.agentSun ?? ""], ["sun panel, ground floor", seen.ground?.panel ?? ""], ["get_comparison, sun, ground floor", seen.ground?.agent ?? ""]];

  // (d) nothing internal
  for (const [where, text] of [...texts, ...sunTexts]) if (INTERNAL.test(text)) fail(where, "holds an internal word: " + INTERNAL.exec(text)[0]);

  /** A flat without a night figure that counts: it stands last, is not judged for Quiet nights and is never called best. */
  const withoutFigure = (wishes, l) => {
    for (const [where, order] of [["list", l.order], ["get_comparison", l.agentOrder]]) if (order.at(-1) !== "added-1") fail(where + ", " + wishes, "above a flat with a night figure");
    if (l.agent.meets.includes("Quiet nights") || l.agent.fails.includes("Quiet nights")) fail("get_comparison, " + wishes, "Quiet nights is met or failed");
    for (const q of ["quietest", "first", "sleep"]) if (words(l[q]).startsWith(name)) fail("answer " + q + ", " + wishes, "called first or best");
  };

  if (kind !== "calculated") { // (a)
    const sides = { street: value?.street ?? null, yard: value?.yard ?? null };
    for (const [where, text] of texts) {
      const judged = JUDGED.exec(text.replace(NOT_COMPARED, ""));
      if (judged) fail(where, "judges the night: " + judged[0]);
    }
    for (const [where, s] of [["", flat], ...Object.entries(seen.chosen).map(([side, s]) => [", wall " + side, s])]) {
      if (s.listens.includes("street")) fail("panel" + where, "a sound button for the street side");
      for (const side of s.listens) if (!isKnown(sides, side)) fail("panel" + where, "a sound button for the " + side + " side, which has no figure of its own");
      if (/\d/.test(s.tile)) fail("tile" + where, "a figure on the tile: " + s.tile);
      const own = value ? ["street", "yard"].filter((side) => isKnown(sides, side)).map((side) => String(sides[side].db)) : [];
      for (const [, db, after] of s.panel.matchAll(/(\d+) dB( from further away)?/g)) if (!after && !own.length) fail("panel" + where, db + " dB stands without 'from further away'");
      if (value && !/Ask the owner about the bedroom side/.test(s.panel)) fail("panel" + where, "no next step");
      if (s.night_db != null) fail("ranking" + where, "a night figure counts: " + s.night_db);
    }
    if (value && isKnown(sides, "yard") && seen.labels.length && !seen.labels.some((label) => label.includes(sides.yard.db + " dB"))) fail("3D", "no " + sides.yard.db + " dB at the back, whose road is calculated");
    for (const label of seen.labels) if (/dB/.test(label) && !["street", "yard"].some((side) => value && isKnown(sides, side) && label.includes(sides[side].db + " dB"))) fail("3D", "a figure that is not the wall's own: " + label);
    for (const [wishes, l] of Object.entries(lists)) {
      withoutFigure(wishes, l);
      if (l.agent.figures.room_estimate) fail("get_comparison, " + wishes, "an estimate for the room");
      if (value && !/not calculated|could not be checked|has no point/.test(l.agent.figures.night_noise)) fail("get_comparison, " + wishes, "does not say that the street is not calculated");
    }
    // What is said about the street has to be true: it can be in the city's map and not in front of the house, or nobody could check it.
    if (seen.noise.mapped || kind !== "not calculated") for (const [where, text] of texts) if (/did not calculate (?:this street|the noise of its street)/.test(text)) fail(where, "says that the city left the street out, which is not so or not known");
    // A back with a calculated road of its own is not "only traffic from further away".
    if (value && isKnown(sides, "yard")) for (const [where, text] of [["get_comparison", onlyQuiet.agent.figures.night_noise], ["address_facts", seen.facts.noise.means]]) if (!text.includes("yard side " + sides.yard.db + " dB")) fail(where, "calls the calculated " + sides.yard.db + " dB at the back traffic from further away");
    if (value && (Object.hasOwn(seen.facts.noise.value, "quiet") || !/further away/.test(seen.facts.noise.means))) fail("address_facts", "does not say what the figure is");
  } else { // (b)
    const { street, yard } = value, sides = [["street", street], ["yard", yard]].filter(([, side]) => side);
    const said = value.next ? "No figure for this house. Next door: " + (yard ? yard.db + " dB at the back, " : "") + street.db + " dB at the street"
      : (yard ? yard.db + " or " : "") + street.db + " dB at night";
    if (flat.tile !== said) fail("tile", "not the middle values: " + flat.tile);
    for (const [side, { db }] of sides) {
      if (!flat.panel.includes(db + " dB outside the wall")) fail("panel", "no '" + db + " dB outside the wall' for the " + side);
      const said = [...flat.panel.matchAll(/In the room (.+?) with the window closed, (.+?) tilted, (.+?) open\./g)].map((m) => m.slice(1).map((text) => text.replace("about ", "")).join());
      if (!said.includes([28, 16, 10].map((less) => room(db, less)).join())) fail("panel", "no right estimate for the room for " + db + " dB");
      if (!flat.listens.includes(side)) fail("panel", "no sound button for the " + side);
      if (!onlyQuiet.agent.figures.night_noise?.includes(db + " dB")) fail("get_comparison", "no " + db + " dB");
      if (seen.labels.length && !seen.labels.some((label) => label.includes(db + " dB"))) fail("3D", "no " + db + " dB for the " + side);
      const [closed, tilted, open] = [28, 16, 10].map((less) => room(db, less));
      if (!onlyQuiet.agent.figures.room_estimate?.includes(closed + " window closed, " + tilted + " tilted, " + open + " open")) fail("get_comparison", "no right estimate for the room for " + db + " dB");
    }
    if (!/^outside the wall/.test(seen.facts.noise.means ?? "")) fail("address_facts", "does not say that the figure is outside the wall");
    // A wall without a point: the bedroom may be behind it until the side is picked.
    if (!yard) for (const [wishes, l] of Object.entries(lists)) withoutFigure(wishes, l);
  }
  for (const label of seen.labels) if (!flat.panel.includes(label.split(":")[0])) fail("3D", "another name for the wall than in the panel: " + label);
  found.push(...wrongWalls(seen.walls));
  found.push(...wrongNames(flat.cards, [["tile", plain(flat.tile)], ["sun tile", plain(flat.sunTile)]]));
  for (const [side, s] of Object.entries(seen.chosen)) found.push(...wrongNames(s.cards, [["tile, wall " + side, plain(s.tile)]])); // its own cards mark the bedroom's wall
  const again = middles(seen);
  if (again) for (const side of ["street", "yard"]) if ((value[side]?.db ?? null) !== again[side]) fail("figures", side + " is " + value[side]?.db + ", worked out again " + again[side]);

  // (c) the sun
  const { panel } = seen.sun, range = "\\d+(?:\\.\\d)? to \\d+(?:\\.\\d)? h|no free wall|\\d+(?:\\.\\d)? h on every floor";
  if (seen.floors) {
    if (!new RegExp("21 March (?:" + range + ") (?:" + range + ") 21 June (?:" + range + ") (?:" + range + ") 21 December (?:" + range + ") (?:" + range + ")").test(panel)) fail("sun panel", "not three dates with a range each: " + panel);
    if (!/From the lowest to the highest floor/.test(panel)) fail("sun panel", "does not say that the range is over the floors");
    if (!/Trees, balconies and roof shapes are not counted\./.test(panel)) fail("sun panel", "does not say what is not counted");
    if (/^\d+(?:\.\d)? h/.test(flat.sunTile) && !/every floor/.test(flat.sunTile)) fail("sun tile", "one figure while the floor is not known: " + flat.sunTile);
    if (seen.agentSun && !/floor is not known/.test(seen.agentSun)) fail("get_comparison", "sun without a word about the floor: " + seen.agentSun);
    if (seen.ground && !/For the ground floor\./.test(seen.ground.panel)) fail("sun panel", "the ground floor is not taken");
    if (seen.ground?.agent && !/ground floor/.test(seen.ground.agent)) fail("get_comparison", "sun without the floor it is for: " + seen.ground.agent);
  }
  return found;
}

/* The run */

/** One line of the table in docs/agent/NIGHT_CHECK.md. */
export function rowOf(seen, wrong) {
  const { value } = seen.noise, wall = (side) => (!side ? "no point" : side.db + " dB " + side.faces + (isKnown(value, side === value.street ? "street" : "yard") ? "" : ", from further away"));
  return "| " + [seen.address, kindOf(seen) + (value?.next ? ", house next door" : ""), value?.street?.road ? value.street.road.name + ", " + value.street.road.metres + " m" : "-", value ? wall(value.street) : "-", value ? wall(value.yard) : "-", seen.flat.tile, wrong.length ? "FAIL" : "pass"].join(" | ") + " |";
}

/** Asks until the page got everything from the kept answers: its own time limits are not made for a queue of four. */
export async function steady(address, near, polite) {
  for (let turn = 0; turn < 6; turn++) {
    polite.asked();
    const seen = await collect(address, { fetch: polite, near }).catch((error) => error);
    await polite.settled();
    if (polite.asked()) continue;
    if (seen instanceof Error) throw seen;
    return seen;
  }
  throw new Error("still asking after six visits: " + address);
}

/** The whole run: prints the table and gives the number of addresses that break a rule. ask, fixed and say: for the test. */
export async function main(args, { ask, fixed = FIXED, say = console.log } = {}) {
  const option = (name, other) => { const at = args.indexOf("--" + name); return at < 0 ? other : args[at + 1]; };
  const seed = Number(option("seed", 20261225)), count = Number(option("count", 30)), folder = option("cache"), polite = politeFetch(folder, { ...(ask && { ask, gap: 0 }) });
  const { streets } = JSON.parse(readFileSync(new URL("../data/baked/streets.json", import.meta.url), "utf8"));
  const { picked, skipped } = await pick(streets, count, seeded(seed), async (address) => (await polite(address)).json());
  for (const street of skipped) say("skipped, the register has no house number there: " + street);
  const all = [], cases = [...picked.map((address) => [address]), ...fixed];
  let bad = 0;
  for (const [address, near] of cases) {
    const seen = await steady(address, near, polite), wrong = broken(seen);
    all.push({ ...seen, wrong });
    if (wrong.length) bad++;
    say(rowOf(seen, wrong));
    for (const [where, what] of wrong) say("    " + where + ": " + what);
  }
  const random = all.slice(0, picked.length), kinds = Object.entries(Object.groupBy(random, kindOf)).map(([kind, list]) => list.length + " " + kind);
  say("Seed " + seed + ". " + all.length + " addresses, " + bad + " fail. The " + random.length + " random ones: " + kinds.join(", ") + ".");
  if (option("out")) writeFileSync(option("out"), JSON.stringify(all, null, 1));
  return bad;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exit(await main(process.argv.slice(2)) ? 1 : 0); // the page's own timers would keep it waiting
}