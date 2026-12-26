// "Remember and continue" and the rent check in one page (the join of 2026-12-25): what a new answer or a new reading does to
// the rent check when the visitor comes back, which of its values outlive a reload, what never does (GUTHMANN's asking
// rents), how long an answer of a trial card stays, and what "Forget everything on this device" clears in the open tab.
// The page is the real js/ui/dom.js. The document, the storage, the city, the company, the answers site and GUTHMANN are
// stand-ins: no network and no model. Every figure of GUTHMANN here is invented.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { setTimeout as realTimeout } from "node:timers";
import { connect, page as running } from "../agents/page_link.js";
import { directory } from "../js/directory.js";
import { DEVICE, read, TAB, write } from "../js/keep.js";
import { LABELS } from "../js/ladder.js";
import { rentReread, rentState } from "../js/rent_agent.js";
import { AssistantMount } from "../js/ui/assistant.js";
import { partners } from "../js/ui/partners.js";
import { restored, stillOpen, wayOf, whatIsNew } from "../js/ui/remember.js";
import { createRentDesk, rentLines } from "../js/ui/rent_desk.js";
import { createState } from "../js/ui/store.js";
import { DIRECTORY } from "./peer_stand_in.mjs";

const LIMIT = { timeout: 15_000 }, HOUR = 3_600_000;
let modelCalls = 0;
globalThis.__noModelHere = () => { modelCalls++; throw new Error("no model may be called here"); };
registerHooks({
  resolve: (specifier, context, next) => (/runtime\/(?:index|ui)\.js$/.test(specifier)
    ? { url: "data:text/javascript,export const boot = () => globalThis.__noModelHere();", shortCircuit: true } : next(specifier, context)),
});

const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const places = json("../tests/fixtures/rent/wohnlage.json").answers, blocks = json("../tests/fixtures/rent/built.json").answers;
const invented = json("../tests/fixtures/rent/asking_rents_invented.json");
const DISTRICTS = [...invented.districts, { ortsteil_id: "9903", ortsteil_name: "Friedrichshain" }];
const soon = async (times = 40) => { for (let i = 0; i < times; i++) await new Promise((done) => setImmediate(done)); };
/** No wait of a test is for ever: 3 s of the real clock. */
async function until(condition, what) {
  let late = false;
  const timer = realTimeout(() => { late = true; }, 3000);
  try {
    while (!condition()) {
      assert.ok(!late, "waited too long: " + what);
      await soon(1);
    }
  } finally {
    clearTimeout(timer);
  }
}
const words = (html) => html.replace(/&nbsp;/g, " ").replace(/<[^>]*>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/\s+/g, " ").replace(/ ([.,:;)])/g, "$1").trim();
const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() - n * 24 * HOUR).toISOString().slice(0, 10);

class El {
  constructor() {
    Object.assign(this, { children: [], dataset: {}, style: { setProperty() {} }, textContent: "", innerHTML: "", value: "", hidden: false });
    this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
  }
  append(...nodes) { this.children.push(...nodes); }
  appendChild(node) { this.children.push(node); }
  replaceChildren(...nodes) { this.children = nodes; }
  setAttribute() {}
  querySelector() { return null; }
  querySelectorAll() { return []; }
  addEventListener() {}
  closest() { return null; }
  scrollIntoView() {}
  focus() {}
  click() {}
  remove() {}
}
const store = (map) => ({
  get length() { return map.size; },
  key: (i) => [...map.keys()][i] ?? null, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, String(v)), removeItem: (k) => void map.delete(k),
});
const feature = { geometry: { type: "Point", coordinates: [394150, 5819680] }, properties: { adressid: "k90", str_name: "Karl-Marx-Allee", hnr: 90, plz: "10243", ort_name: "Friedrichshain", plr_nr: "02400624" } };
const cityAnswer = (url) => (url.endsWith("/data/directory.json") ? DIRECTORY : url.startsWith("file:") ? JSON.parse(readFileSync(new URL(url), "utf8"))
  : url.includes("wohnlagenadr2026") ? places["Karl-Marx-Allee 90, 10243 Friedrichshain"] : url.includes("ua_gebaeudealter") ? blocks["Karl-Marx-Allee 90"]
    : url.includes("adressen_berlin:") ? { features: [feature] } : { features: [] });
const event = (inner) => "event: message\ndata: " + JSON.stringify({ jsonrpc: "2.0", id: 1, result: { content: [{ type: "text", text: JSON.stringify(inner) }] } }) + "\n\n";
const guthmann = ({ params }) => event(params.name === "berlin_districts" ? { success: true, data: DISTRICTS } : { ...invented.market, data: invented.market.data.map((row) => ({ ...row, ortsteil_id: params.arguments.ortsteil_id })) });

let visits = 0;
/** Opens the page. on: what outlives a reload. ask, card: what a company's site and the answers site say. near: GUTHMANN. */
async function visit(t, on = { tab: new Map(), device: new Map() }, { ask = async () => [], card = async () => ({ known: false }), near = guthmann } = {}) {
  const made = {}, listeners = {}, seen = { fetched: [], asked: [], cards: [], near: [] };
  const get = (id) => (made[id] ??= new El());
  directory.lines = null;
  Object.assign(AssistantMount, { keyed: false, booting: null });
  const globals = {
    document: {
      URL: "https://flatwing.example/", baseURI: "https://flatwing.example/", body: new El(), head: new El(), activeElement: null, getElementById: get, querySelectorAll: () => [],
      querySelector: (selector) => (/^#[\w-]+$/.test(selector) ? get(selector.slice(1)) : new El()), createElement: () => new El(), addEventListener: (type, listener) => (listeners[type] ??= []).push(listener),
    },
    location: { hostname: "flatwing.example", hash: "", pathname: "/", search: "" }, history: { state: null, replaceState() {}, pushState() {}, back() {} }, addEventListener() {},
    navigator: { onLine: true, clipboard: { writeText: async () => {}, readText: async () => "" } }, sessionStorage: store(on.tab), localStorage: store(on.device), caches: undefined,
    fetch: async (url, options) => {
      const address = decodeURIComponent(String(url));
      if (address.startsWith("https://mcp.guthmann.estate/")) {
        const body = JSON.parse(options.body);
        seen.near.push(body.params.name);
        return new Response(await near(body), { headers: { "Content-Type": "text/event-stream" } });
      }
      seen.fetched.push(address);
      return { ok: true, status: 200, json: async () => structuredClone(cityAnswer(address)) };
    },
  };
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  const real = { ...partners };
  partners.ask = async (request) => (seen.asked.push(request.refs), ask(request));
  partners.card = async (request) => (seen.cards.push(request), card(request));
  t.after(() => (Object.assign(partners, real), connect(null)));
  await import("../js/ui/dom.js?integrate2=" + ++visits);
  await soon();
  const fire = async (type, target) => { for (const listener of listeners[type] ?? []) listener({ type, target, preventDefault() {} }); await soon(); };
  const page = {
    on, seen, get, state: () => running.get(), own: () => running.get().flats.filter((f) => !f.sample), kept: () => [...on.tab.values(), ...on.device.values()].join("\n"),
    shown: () => words(running.get().at === null ? get("land").innerHTML : get("pages").innerHTML), html: () => get("pages").innerHTML,
    press: (action, id) => { const button = Object.assign(new El(), { dataset: { action, id } }); button.closest = (selector) => (selector === "[data-action]" ? button : null); return fire("click", button); },
    async type(text) { get("q").value = text; await fire("submit", get("ask-bar")); },
    async add(listing) {
      await page.type("Karl-Marx-Allee 90");
      await until(() => page.own().at(-1)?.asking === false, "the city");
      await page.type(listing);
      assert.equal(page.own().at(-1).text, listing);
    },
    reload: (more) => visit(t, on, more),
    /** Another day: a new tab with what stands on the device. */
    later: (more) => visit(t, { ...on, tab: new Map() }, more),
  };
  return page;
}
const FLAT = "2 Zimmer in Friedrichshain\nKarl-Marx-Allee 90, 10243 Berlin\nKaltmiete: 700 €\nWohnfläche: 60 m²\n";
const LISTING = "Anbieter: Lindenhof Homes, Wohnung WS-201\n" + FLAT, PRIVATE = "Anbieter: Frau Weber, privat\nObjekt-ID: AB-7788\n" + FLAT;
const rewrite = (on, change) => { const entry = JSON.parse(on.device.get(DEVICE)); change(entry); on.device.set(DEVICE, JSON.stringify(entry)); };
const KNOWN = "The year built is now known: 1955. The range is now 354 to 555 € a month; the asked rent is 145 € above its top.";

// ---- the rent check runs again ----
// BH-062
test("coming back: the company's answer to an open question about the year runs the rent check again, and the page says what is new", LIMIT, async (t) => {
  const page = await visit(t, undefined, { ask: async ({ refs }) => refs.map((ref) => ({ ref, known: true, as_of: today() })) });
  await page.add(LISTING);
  await page.press("keep-yes");
  await page.press("ask", "built");
  await page.press("send");
  assert.deepEqual(stillOpen(page.state()).map((one) => one.fact), ["built"], "the company had no answer yet");

  const back = await page.later({ ask: async ({ refs }) => refs.map((ref) => ({ ref, known: true, built: 1955, as_of: today() })) });
  assert.match(back.shown(), /1 question is still open\. Check now\?/);
  await back.press("panel", "rent");
  assert.match(back.shown(), /up to 302 € a month above its top/, "the check of the last visit");
  await back.press("shut");
  assert.deepEqual([back.seen.fetched, back.seen.asked, back.seen.near], [[], [], []], "no request before the press");
  await back.press("keep-check");
  assert.match(back.shown(), /Ask Lindenhof Homes\? Flat WS-201: In which year was the house built\?/);
  assert.deepEqual(back.seen.asked, [], "the press only shows the card");
  await back.press("keep-send", "lindenhof.example");
  assert.deepEqual(back.seen.asked, [["WS-201"]]);
  assert.match(back.shown(), /Karl-Marx-Allee 90: Year built: 1955\. Another site: from the company's own site, Lindenhof Homes \(demo company\), /);
  assert.ok(back.shown().includes("Karl-Marx-Allee 90: " + KNOWN), back.shown());
  assert.doesNotMatch(back.shown(), /still open/);
  await back.press("open", back.own()[0].id);
  await back.press("panel", "rent");
  assert.ok(back.shown().includes(KNOWN + " Undo"), "the line of the rent panel itself");
  assert.match(back.shown(), /The asked rent is 145 € a month above the top of the official range\./);
  assert.deepEqual([back.seen.near, modelCalls], [[], 0]);
});

// BH-063
test("a location class that is read again and is another one runs the rent check again", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add(LISTING);
  await page.press("keep-yes");
  const { id } = page.own()[0];
  rewrite(page.on, ({ flats: [flat] }) => { flat.read = daysAgo(40); flat.city.place.value.wohnlage = "einfach"; });
  const back = await page.later();
  assert.equal(back.own()[0].city.place.value.wohnlage, "einfach");
  assert.deepEqual(back.seen.fetched, []);
  await back.press("keep-again", id);
  await until(() => back.state().reread?.lines, "the figures are read again");
  await soon();
  assert.match(back.shown(), /The location class changed from einfach to mittel\. The range (?:is now|stays) \d+ to \d[\d,]* € a month; the asked rent can be inside it or up to 302 € above its top\./);
  assert.doesNotMatch(back.shown(), /Nothing changed/);
  assert.deepEqual([back.own()[0].read, modelCalls], [daysAgo(40), 0], "the timetable does not answer here, so the day stays");
});

test("the lines of the rent check: none without an answer it uses, none for a check that cannot be made", LIMIT, () => {
  const flat = { id: "added-1", name: "A", text: "", rent: 700, size: 60, facts: {}, open: [], city: { place: { value: { wohnlage: "mittel", part: "Ost" } } } };
  const state = (one) => ({ ...createState(), flats: [one] }), got = (more) => ({ ...flat, got: more }), year = { value: 1955, source: "site", by: "B", date: "2026-12-25" };
  assert.deepEqual(rentLines(state(flat), state(flat), "added-1"), []);
  assert.deepEqual(rentLines(state(flat), state(got({ pets: { ...year, value: "yes" } })), "added-1"), []);
  assert.match(rentLines(state(flat), state(got({ built: year })), "added-1")[0], /^A: The year built is now known: 1955\. The range is now /);
  assert.match(rentLines(state(flat), state(got({ furnished: { ...year, value: "yes" } })), "added-1")[0], /^A: The flat is furnished\. /);
  assert.deepEqual(rentLines(state(flat), createState(), "added-1"), [], "a flat that is gone");
  const good = { ...flat, city: { place: { value: { wohnlage: "gut", part: "Ost" } } } };
  assert.match(rentReread(flat, good), /^The location class changed from mittel to gut\. The range /);
  assert.equal(rentReread(flat, flat), "");
  assert.equal(rentReread({ ...flat, size: undefined }, { ...good, size: undefined }), "");
  assert.match(whatIsNew(state(flat), state(got({ exception: { ...year, value: "first_use" } })), "added-1")[0], /^A: An exception to the rent cap\? First used after 1 October 2014\. Another site: B, 25 Dec 2026\.$/);
  assert.deepEqual([wayOf("built"), wayOf("exception")], ["Year built", "An exception to the rent cap?"]);
  const put = (fact, source, value) => stillOpen({ ...state(got({ [fact]: { value, source, quote: value } })), put: [{ flat: "added-1", fact, to: { kind: "message" }, date: "2026-12-25" }] }).length;
  assert.deepEqual([put("exception", "message", "first_use"), put("built", "message", 1955), put("exception", "message", "perhaps")], [0, 0, 1]);
});

// ---- what outlives a reload ----
test("the year, the furniture, the exception, the location class and the block's ages come back with their source, label and date", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add(LISTING);
  await page.press("panel", "rent");
  page.get("rent-year").value = "1955";
  await page.press("rent-year");
  for (const [fact, reply] of [["furnished", "ja"], ["exception", "Modernisierung in den letzten drei Jahren"]]) {
    await page.press("ask", fact);
    page.get("reply").value = reply;
    await page.press("read");
    await page.press("heard", "yes");
  }
  const [flat] = page.own();
  assert.deepEqual([flat.got.built.value, flat.got.built.source, flat.got.furnished.value, flat.got.exception.value], [1955, "visitor", "yes", "modernised"]);
  assert.ok(flat.rent_news);
  const back = await page.reload(), [again] = back.own();
  assert.deepEqual(again.got, flat.got);
  assert.deepEqual([again.city.place, again.city.ages], [flat.city.place, flat.city.ages]);
  assert.equal(again.rent_news, undefined, "the news of the last press goes with its Undo");
  assert.equal(rentState(again), rentState(flat));
  await back.press("panel", "rent");
  assert.match(back.shown(), /Year built: 1955 You: you said so, /);
  assert.match(back.shown(), /Furnished\?: Furnished An owner: by message, not checked/);
  assert.match(back.shown(), /Location class: mittel, former east .*, 2026/);
  assert.match(back.shown(), /The asked rent is 145 € a month above the top of the official range\./);
  assert.deepEqual([back.seen.fetched, back.seen.asked], [[], []]);
});

// BH-017
test("a tampered value of the rent check is dropped, and the flat and its other values stay", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add(LISTING);
  await page.press("panel", "rent");
  page.get("rent-year").value = "1955";
  await page.press("rent-year");
  await page.press("shut");
  const good = page.on.tab.get(TAB), EVIL = '<img src=x onerror="alert(1)">';
  const tampered = (change) => { const entry = JSON.parse(good); change(entry.flats[0]); const got = read(JSON.stringify(entry)), { flats } = restored(createState(), got); return flats.find((f) => !f.sample); };
  assert.equal(tampered(() => {}).got.built.value, 1955);
  for (const [fact, all] of Object.entries({ built: [EVIL, "1955", 1066, 9999, 1955.5, null, {}], furnished: [EVIL, true, "perhaps"], exception: [EVIL, "toString", "all", 7] })) for (const value of all) {
    const flat = tampered((f) => { f.got = { [fact]: { ...f.got.built, value, quote: value }, pets: { value: "yes", source: "message" } }; });
    assert.deepEqual(Object.keys(flat.got), ["pets"], fact + " " + JSON.stringify(value));
  }
  for (const value of [EVIL, "gut", {}, { wohnlage: EVIL, part: "Ost" }, { wohnlage: "gut", part: "Nord" }, { wohnlage: ["gut"], part: "Ost" }]) assert.equal(tampered((f) => { f.city.place.value = value; }).city.place, undefined, JSON.stringify(value));
  const one = { from: 1951, to: 1960, houses: 3 };
  for (const counts of [undefined, [], EVIL, [EVIL], [{ ...one, houses: EVIL }], [{ ...one, houses: 0 }], [{ ...one, from: 1970 }], [{ ...one, to: 1e5 }], Array(50).fill(one)]) assert.equal(tampered((f) => { f.city.ages.value.counts = counts; }).city.ages, undefined, JSON.stringify(counts));
  const { ages } = tampered((f) => { Object.assign(f.city.ages.value, { limit: EVIL, houses: 1e5, built: [EVIL] }); }).city;
  assert.deepEqual(ages.value, page.own()[0].city.ages.value, "only the counts are read, code makes the rest anew");
  page.on.tab.set(TAB, JSON.stringify((() => { const entry = JSON.parse(good), [flat] = entry.flats; flat.city.place.source = EVIL + "S"; flat.got.built.by = EVIL + "B"; return entry; })()));
  const back = await page.reload();
  await back.press("panel", "rent");
  assert.equal(back.state().panel, "rent");
  assert.doesNotMatch(back.html(), /<img|onerror="/);
});

// BH-059
test("GUTHMANN's asking rents are never in the storage, and a reload has none", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add(LISTING);
  await page.press("keep-yes");
  await page.press("panel", "rent");
  await page.press("rent-near");
  await page.press("rent-near-send");
  assert.match(page.shown(), /Asking rents in Friedrichshain in 2026: about 11 € per m²/);
  await page.press("want", "bike"); // something else is kept after it
  const none = (kept) => { assert.ok(kept.includes("WS-201")); for (const never of ["GUTHMANN", "guthmann", "eur_m2", "offers", "rents", "9903"]) assert.ok(!kept.includes(never), never); };
  none(page.kept());
  const back = await page.later();
  assert.equal(back.state().rents, undefined);
  await back.press("panel", "rent");
  assert.match(back.shown(), /Compare with asking rents nearby/);
  assert.doesNotMatch(back.shown(), /Asking rents in Friedrichshain/);
  none(back.kept());
  assert.deepEqual(back.seen.near, []);
});

// ---- a trial card ----
test("an answer of a trial card comes back with its label until its day is over, and then all it did is taken back", LIMIT, async (t) => {
  const made = new Date(Date.now() - HOUR).toISOString();
  const page = await visit(t, undefined, { card: async ({ ref }) => ({ ref, known: true, trial: true, by: "card", as_of: made, answers: { heat: "no", built: 1955 } }) });
  await page.add(PRIVATE);
  await page.press("keep-yes");
  const before = page.own()[0];
  await page.press("ask", "heating");
  page.get("code").value = "FW-7K2M";
  await page.press("code");
  await page.press("card-send");
  assert.deepEqual([page.own()[0].got.heating.source, page.own()[0].got.built.source], ["trial", "trial"]);
  const back = await page.later(), [flat] = back.own();
  assert.deepEqual([flat.got.heating.label, flat.got.built.label, flat.got.built.date], [LABELS.trial, LABELS.trial, made]);
  await back.press("panel", "rent");
  assert.match(back.shown(), /This check uses the answer of a trial card, not a real owner\./);

  const over = new Date(Date.now() - 25 * HOUR).toISOString();
  rewrite(page.on, ({ flats: [kept] }) => { for (const got of Object.values(kept.got)) got.date = over; });
  const next = await page.later(), [now] = next.own();
  assert.deepEqual([now.got, now.facts, now.open.map((q) => q.id), now.closed], [{}, before.facts, before.open.map((q) => q.id), undefined]);
  await next.press("panel", "rent");
  assert.doesNotMatch(next.shown(), /trial card|1955/);
  await next.press("want", "bike");
  assert.doesNotMatch(next.kept(), /trial/, "nor is it written again");
});

test("a trial card's day: 24 hours from its time, the same day where only a day is given, and no other answer is touched", LIMIT, () => {
  const now = Date.parse("2026-12-25T12:00:00Z"), trial = (date) => ({ value: "yard", source: "trial", by: LABELS.trial, label: LABELS.trial, date });
  const flat = (date) => ({
    id: "added-1", name: "A", text: "x", open: ["genuine"], closed: ["side"], got: { side: trial(date), pets: { value: "yes", source: "message", date: "2026-01-01" } },
    facts: { night_db: { value: 40, source: "map", by: LABELS.trial }, late: { value: 1, source: "map" } }, apart: [{ fact: "pets", quote: "no", source: "trial", date }, { fact: "pets", quote: "no", source: "message", date: "2026-01-01" }],
  });
  const put = [{ flat: "added-1", fact: "side", to: { kind: "card", code: "FW-7K2M" }, date: "2026-12-24" }, { flat: "added-1", fact: "side", to: { kind: "message" }, date: "2026-12-24" }];
  const entry = (date) => JSON.stringify({ v: 1, written: "2026-12-25", remember: "2026-12-25", next: 2, wants: {}, flats: [flat(date)], put });
  for (const date of ["2026-12-25", "2026-12-24T12:00:01Z", "2026-12-25T12:00:00Z"]) assert.equal(read(entry(date), now).flats[0].got.side?.label, LABELS.trial, date);
  for (const date of ["2026-12-24", "2026-12-24T12:00:00Z", "2099-01-01", undefined]) {
    const got = read(entry(date), now), [one] = got.flats;
    assert.deepEqual([Object.keys(one.got), Object.keys(one.facts), one.open, one.closed, one.apart.length], [["pets"], ["late"], ["genuine", "side"], undefined, 1], String(date));
    assert.deepEqual(got.put.map((p) => p.to.kind), ["message"], "the card is gone, so it is not asked again");
  }
  const live = { ...createState(), flats: [{ ...flat("2026-12-20"), open: [], closed: {} }] };
  assert.doesNotMatch(write(live, { today: "2026-12-25" }), /trial/);
});

// ---- forgetting ----
// BH-064
test("Forget everything also clears the asking rents and GUTHMANN's list of districts of the open tab", LIMIT, async (t) => {
  let hold = null;
  const page = await visit(t, undefined, { near: (body) => (hold && body.params.name !== "berlin_districts" ? new Promise((done) => hold.push(() => done(guthmann(body)))) : guthmann(body)) });
  const ask = async () => { await page.press("panel", "rent"); await page.press("rent-near"); await page.press("rent-near-send"); };
  const forget = async () => { await page.press("home"); await page.press("keep-forget"); await page.press("keep-forget-yes"); await until(() => page.own().length === 0, "forgotten"); };
  await page.add(LISTING);
  await ask();
  assert.ok(Object.values(page.state().rents)[0].rents);
  await forget();
  assert.equal(page.state().rents, undefined);
  assert.match(page.kept(), /^(\d{13}(\n\d{13})*)?$/, "only the time of the forgetting");
  hold = [];
  await page.add(LISTING);
  await ask();
  assert.deepEqual(page.seen.near, ["berlin_districts", "market_berlin_apartments", "berlin_districts", "market_berlin_apartments"], "the list is read anew");
  await forget();
  hold.forEach((answer) => answer());
  await soon();
  assert.equal(page.state().rents, undefined, "an answer on its way is dropped");
  assert.match(page.kept(), /^(\d{13}(\n\d{13})*)?$/);
});

test("the rent desk forgets the list it was given to keep", LIMIT, () => {
  const memory = { districts: Promise.resolve(new Map()) };
  createRentDesk({}, { visit: memory }).forget();
  assert.deepEqual(memory, {});
});

// BH-061
test("the question whether to remember says that the listing text and the answers are kept", LIMIT, async (t) => {
  const page = await visit(t);
  await page.add(LISTING);
  assert.ok(page.shown().includes("Remember my flats on this device? Remember Not now Kept in this browser only: your flats with their listing text, your wishes and the answers. No account, nothing on a server. You can forget everything at any time."), page.shown());
});
