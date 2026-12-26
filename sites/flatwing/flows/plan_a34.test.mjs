// The builder's plan of 2026-12-25, part A, items 3 and 4: what a typed line does.
//   js/ui/store.js      routeOf: "look", "page", "assistant" or "word", for typing and for sending, with and without a key
//   js/ui/views/all.js  the questions the page knows, also as a statement and as "ask ... if ..."
// The page is the real dom.js on a stand-in document: no browser, no network, no model.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { addText, createState, found, ranking, routeOf } from "../js/ui/store.js";
import { readList } from "../js/streets.js";
import { meant } from "../js/ui/views/all.js";
import { FREE_OFFER } from "../js/ui/views/start.js";

const baked = JSON.parse(readFileSync(new URL("../data/baked/streets.json", import.meta.url), "utf8"));
const STREETS = readList(baked);
const LIMIT = { timeout: 8000 };
// The two tests that load the whole page twice take about 2.5 s alone and ran past 8 s when the whole suite ran beside other
// work (seen on 26 December 2026, on this branch and on its base); the tests after them then failed too. The limit only
// guards against a test that never ends: what they assert is unchanged.
const SLOW = { timeout: 40000 };

// Each line with its route. The first block is the scout's table "measured without a key".
const TABLE = [
  ["Ask Lindenhof Homes if my cat is allowed", "page"],
  ["Ask Lindenhof Homes if my cat is allowed.", "page"],
  ["I have a cat", "page"],
  // changed by the plan of 2026-12-25, free model budget: the page's own code has the ranking
  ["Show me the ranking again", "page"],
  ["Tell me about the noise", "assistant"],
  ["I sleep badly", "assistant"],
  ["How loud is Karl-Marx-Allee 90", "assistant"],
  ["Add the flat at Oranienstraße 25", "assistant"],
  ["I earn 3000 euros and need 2 rooms", "assistant"],
  ["Is Turmstraße 21, 10559 Berlin quiet", "assistant"],
  ["Turmstraße 21, 10559 is it loud", "assistant"],
  ["Karl-Marx-Allee 90 how loud is it", "assistant"],
  ["Noise at Karl-Marx-Allee 90", "assistant"],
  ["Thoughts regarding Turmstraße 21", "assistant"],
  ["Wie laut ist Karl-Marx-Allee 90", "assistant"],
  ["I live at Leipziger Straße 47", "assistant"],
  ["Please check Oranienstraße 25", "assistant"],
  ["hello there", "assistant"],
  ["Thank you.", "assistant"],
  ["Which of my flats comes first, and why?", "page"], // changed as above
  // review 17: a listing on one line that asks or commands is still the assistant's
  ["How loud is Karl-Marx-Allee 90, 900 € warm?", "assistant"],
  ["Karl-Marx-Allee 90, 900 € warm, how loud is it", "assistant"],
  ["Add Turmstraße 21, 2 rooms, 700 € warm", "assistant"],
  ["Is Turmstraße 21 with 60 m² and 900 € warm quiet", "assistant"],
  ["my cat likes quiet streets", "assistant"],
  // real addresses, with their usual additions
  ["Karl-Marx-Allee 90", "look"],
  ["karl marx allee 90", "look"],
  ["Leipziger Straße 47", "look"],
  ["Oranienstraße 25, 10999 Berlin", "look"],
  ["Oranienstr. 25 Kreuzberg", "look"],
  ["Karl-Marx-Allee 90, 10243 Berlin, Friedrichshain, 4th floor", "look"],
  ["Turmstraße 21 Hinterhaus 2. OG", "look"],
  ["Turmstraße", "look"],
  ["52.5200, 13.4050", "look"],
  // review 17: a unit label with its number is no word of a sentence
  ["Turmstraße 21 flat 5", "look"],
  ["Turmstraße 21, Wohnung 3", "look"],
  ["Karl-Marx-Allee 90 WE 12", "look"],
  ["Leipziger Straße 47, Whg. Nr. 7", "look"],
  ["Oranienstraße 25, apartment 4", "look"],
  // review 17: an address with a rent or a size is a listing, whatever else it says
  ["Turmstraße 21, 2 rooms, 700 € warm, we look forward to your call", "look"],
  ["Karl-Marx-Allee 90, 850 € warm, you can view it on Saturday", "look"],
  ["Oranienstraße 25, 60 m², 900 € kalt, wir freuen uns auf Ihre Nachricht", "look"],
  // a pasted listing, a listing on one line, links
  ["2-Zimmer-Wohnung\nOranienstr. 25, 10999 Berlin\nKaltmiete 900 €\nWohnfläche 60 m²", "look"],
  ["2 Zimmer, 60 m², Kaltmiete 900 €, Oranienstraße 25", "look"],
  ["I offer 2 rooms, 60 m², 900 € warm", "look"],
  ["https://www.immowelt.de/expose/abc123", "look"],
  ["www.immobilienscout24.de/expose/1", "look"],
  // review 17 round 2: a demand for money with an amount is a listing's or an owner's words (BH-035), a question is not
  ["Please send 500 € before viewing, I am abroad.", "look"],
  ["Überweisen Sie 300 € Kaution vor der Besichtigung", "look"],
  ["Should I send 500 € before viewing?", "assistant"],
  // a misspelled address
  ["karl marx alle 90", "look"],
  // one word
  ["hello", "word"],
  ["pets?", "word"],
];

test("every typed line has one route: look up, the page's own code, the assistant, or one word", LIMIT, () => {
  const got = TABLE.map(([line]) => [line, routeOf(createState(), line, STREETS)]);
  assert.deepEqual(got, TABLE);
});

test("without the street index the routes of addresses and sentences are the same", LIMIT, () => {
  const lines = TABLE.filter(([line]) => !line.startsWith("Thoughts"));
  assert.deepEqual(lines.map(([line]) => [line, routeOf(createState(), line)]), lines);
});

test("a sentence with an address adds no flat and starts no look-up", LIMIT, () => {
  for (const [line, route] of TABLE.filter(([, route]) => route === "assistant" || route === "page")) {
    const state = addText(createState(), line, { streets: STREETS });
    assert.equal(state.history.length, 0, `${route}: ${line}`);
    assert.ok(!state.missed, line);
  }
});

test("no street of the city's index reads as a sentence", LIMIT, () => {
  const names = [...new Set(baked.streets.map(([name]) => name))];
  const state = createState();
  assert.deepEqual(names.filter((name) => routeOf(state, `${name} 7`) === "assistant"), []);
});

// D-017: a red flat shows no number, so the sentence names it.
test("the address of a red flat is said by its name, not by a number it does not show", LIMIT, () => {
  let state = addText(createState(), "Oranienstraße 25, 10999 Berlin");
  const id = state.flats.at(-1).id;
  state = found(state, id, [{ id: "a1", label: "Oranienstraße 25, 10999 Berlin", district: "Kreuzberg", at: [13.42, 52.5] }]);
  const listing = "2 Zimmer\nOranienstraße 25, 10999 Berlin\nKaltmiete 900 €";
  const red = addText(state, `${listing}\nBitte überweisen Sie die Kaution vor der Besichtigung per Western Union.`, { join: true });
  assert.equal(red.notice, "This is the address of Oranienstraße 25. The listing text was added to it.");
  const plain = addText(state, listing, { join: true });
  const number = ranking(plain).findIndex((r) => r.id === id) + 1;
  assert.equal(plain.notice, `This is the address of flat ${number}. The listing text was added to it.`);
});

test("pets and the bedroom side are known as statements and as ask-if, in English and German", LIMIT, () => {
  const known = {
    pets: ["is my cat allowed", "Is my dog allowed here?", "I have a cat", "We have two dogs.", "Ask Lindenhof Homes if my cat is allowed",
      "Please ask them whether I can bring my cat", "Ich habe eine Katze", "Ist mein Hund erlaubt?", "Frag Lindenhof Homes, ob meine Katze erlaubt ist",
      "Frag ob ich meinen Hund mitbringen darf"],
    side: ["which side is the bedroom on", "Ask Lindenhof Homes if the bedroom faces the street", "ask them which side the bedroom is on",
      "Auf welcher Seite ist das Schlafzimmer?", "Liegt das Schlafzimmer zur Straße oder zum Hof?", "Frag, ob das Schlafzimmer zum Hof liegt"],
  };
  for (const [fact, lines] of Object.entries(known)) for (const line of lines) assert.equal(meant(line)?.[0], fact, line);
  for (const line of ["my cat likes quiet streets", "I have a cat that hates noise", "Ask Lindenhof Homes if my cat is allowed to sleep on the street side",
    "Is my cat allowed and is there a lift?", "I have a dog and a budget", "Ask Lindenhof Homes about the lift"]) assert.equal(meant(line), undefined, line);
});

// ---- the page ----
const STAND_IN = "data:text/javascript,export const boot = (...args) => globalThis.__boot(...args);";
const STAND_IN_UI = "data:text/javascript,export const providerForApiKey = () => null;";
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.endsWith("runtime/index.js")) return { url: STAND_IN, shortCircuit: true };
    if (specifier.endsWith("runtime/ui.js")) return { url: STAND_IN_UI, shortCircuit: true };
    const found = next(specifier, context);
    // Each visit loads its own assistant, so that none keeps the engine of the one before.
    return specifier.endsWith("/assistant.js") ? { ...found, url: `${found.url}?a34=${visits}` } : found;
  },
});
const soon = () => new Promise((done) => setImmediate(done));
const settle = async () => { for (let i = 0; i < 20; i++) await soon(); };

class Element {
  constructor(tag, { dataset = {}, id = "" } = {}) {
    Object.assign(this, { tag, dataset, id, attributes: {}, value: "", innerHTML: "", textContent: "", hidden: false, placeholder: "" });
    const on = new Set();
    this.classList = { add: (c) => on.add(c), remove: (c) => on.delete(c), contains: (c) => on.has(c), toggle: (c, set) => (set ? on.add(c) : on.delete(c)) };
  }
  setAttribute(name, value) { this.attributes[name] = value; }
  getAttribute(name) { return this.attributes[name] ?? null; }
  removeAttribute(name) { delete this.attributes[name]; }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  append() {}
  remove() {}
  focus() {}
  scrollIntoView() {}
  addEventListener() {}
  closest() { return this.dataset.action ? this : null; }
}

// One house the stand-in register knows.
const HOUSE = { geometry: { type: "Point", coordinates: [389000, 5820000] }, properties: { adressid: "a1", str_name: "Oranienstraße", hnr: 25, plz: "10999", ort_name: "Kreuzberg", plr_nr: "02100101" } };

let visits = 0;
/** Open the real page. `sent` gets each question the assistant gets; `fetched` each request. */
async function visit(t, { keyed = false } = {}) {
  visits++;
  const sent = [], fetched = [], made = {};
  const byId = (id) => (made[id] ||= new Element("div", { id }));
  Object.assign(byId("ns-send"), { click: () => sent.push(byId("ns-input").value) });
  const engine = { byokKey: keyed ? "a-key-of-the-visitors-own" : "", publisherFundedLLM: !keyed, trace: new EventTarget(), actions: { catalog: () => [] } };
  const listeners = {};
  const body = new Element("body");
  const document = {
    URL: "https://flatwing.example/index.html", baseURI: "https://flatwing.example/", body, head: new Element("head"), activeElement: body,
    getElementById: byId,
    querySelector: (s) => (/^#[\w-]+$/.test(s) ? byId(s.slice(1)) : s.startsWith("#ns-msgs") ? null : new Element("div")),
    querySelectorAll: () => [],
    createElement: (tag) => new Element(tag),
    addEventListener: (type, listener) => (listeners[type] ??= []).push(listener),
  };
  const store = (entries = {}) => { const kept = new Map(Object.entries(entries)); return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) }; };
  const globals = {
    document, window: globalThis,
    location: { hostname: "flatwing.example", origin: "https://flatwing.example", href: "https://flatwing.example/index.html", pathname: "/", search: "", hash: "" },
    sessionStorage: store(keyed ? { "nsweb-byok-tab-key": "a-key-of-the-visitors-own", "nsweb-byok-router": "" } : {}),
    localStorage: store(),
    fetch: async (url, options) => {
      const asked = `${decodeURIComponent(String(url)).replaceAll("+", " ")} ${JSON.stringify(options ?? {})}`;
      fetched.push(asked);
      const own = /\/data\/(directory\.json|baked\/streets\.json)/.exec(asked)?.[1];
      const json = own ? JSON.parse(readFileSync(new URL(`../data/${own}`, import.meta.url), "utf8")) : { features: asked.includes("Oranienstraße") ? [HOUSE] : [] };
      return { ok: true, status: 200, json: async () => json };
    },
    __boot: async () => ({ engine }),
  };
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import(`../js/ui/dom.js?a34=${visits}`);
  await settle();
  const fire = async (type, target) => {
    for (const listener of listeners[type] ?? []) listener({ type, target, preventDefault() {}, stopPropagation() {} });
    await settle();
  };
  return {
    sent, fetched,
    html: () => (made.land?.innerHTML ?? "") + (made.pages?.innerHTML ?? ""),
    atBox: () => byId("free-ask").innerHTML,
    box: () => byId("q").value,
    async type(text) { byId("q").value = text; await fire("input", byId("q")); },
    async send(text) { byId("q").value = text; await fire("submit", byId("ask-bar")); },
    async paste(text) {
      byId("q").value = "";
      for (const listener of listeners.paste ?? []) listener({ target: byId("q"), preventDefault() {}, clipboardData: { getData: () => text } });
      await settle();
    },
  };
}
// "Thoughts regarding" needs the street index, which this page has not fetched: no address field had the focus.
const ONE_LINE = TABLE.filter(([line]) => !line.includes("\n") && !line.startsWith("Thoughts"));
const register = (page) => page.fetched.filter((url) => url.includes("adressen"));

// BH-001
test("typing without a key shows the line for the assistant's sentences only, and sends nothing", LIMIT, async (t) => {
  const page = await visit(t);
  for (const [line, route] of ONE_LINE) {
    await page.type(line);
    assert.equal(page.atBox(), route === "assistant" ? FREE_OFFER : "", line);
  }
  assert.deepEqual(page.sent, []);
  assert.deepEqual(register(page), []);
});

test("typing with a key shows no line", LIMIT, async (t) => {
  const page = await visit(t, { keyed: true });
  for (const [line] of ONE_LINE) {
    await page.type(line);
    assert.equal(page.atBox(), "", line);
  }
});

for (const keyed of [false, true]) {
  const how = keyed ? "with a key" : "without a key";

  test(`no sentence reaches the city's register, ${how}`, SLOW, async (t) => {
    for (const [line] of ONE_LINE.filter(([, route]) => route === "assistant")) {
      const page = await visit(t, { keyed });
      await page.send(line);
      if (!keyed) {
        assert.deepEqual(page.sent, [], `the line comes first: ${line}`);
        assert.equal(page.atBox(), FREE_OFFER, line);
        await page.send(line);
      }
      assert.deepEqual(page.sent, [line]);
      assert.deepEqual(register(page), [], line);
    }
  });

  // BH-026
  test(`sending a known question ${how} asks all flats, with no model call`, LIMIT, async (t) => {
    for (const line of ["I have a cat", "Ask Lindenhof Homes if my cat is allowed"]) {
      const page = await visit(t, { keyed });
      await page.send(line);
      assert.deepEqual(page.sent, [], line);
      assert.equal(page.atBox(), "", line);
      assert.match(page.html(), /One question for all flats/, line);
      assert.match(page.html(), /Ask Lindenhof Homes\?/, "the company's card");
      assert.match(page.html(), /Are pets allowed\?/, line);
    }
  });

  // D-015: the flat with only an address has no owner to ask.
  test(`an address-only flat still gets its own answer to a cat in a statement, ${how}`, LIMIT, async (t) => {
    const page = await visit(t, { keyed });
    await page.send("Oranienstraße 25, 10999 Berlin");
    assert.ok(register(page).length > 0, "the address is looked up");
    await page.send("I have a cat");
    assert.deepEqual(page.sent, []);
    assert.match(page.html(), /I have no data on this for this flat\./);
    assert.doesNotMatch(page.html(), /One question for all flats/);
  });

  test(`words about a cat in another sentence are not the pets question, ${how}`, LIMIT, async (t) => {
    const page = await visit(t, { keyed });
    await page.send("my cat likes quiet streets");
    assert.doesNotMatch(page.html(), /Ask Lindenhof Homes\?/);
  });

  test(`sending a lone word ${how} says today's sentence and asks no model`, LIMIT, async (t) => {
    const page = await visit(t, { keyed });
    await page.send("hello");
    assert.deepEqual(page.sent, []);
    assert.match(page.html(), /I can.{1,6}t find an address or a listing/);
  });
}

test("a pasted listing is looked up and never offered to a model, though the box shows it on one line", LIMIT, async (t) => {
  const page = await visit(t);
  // Review 17 round 4: no rent, size or room, so only the lines tell it from a sentence.
  await page.paste("Die Wohnung ist ruhig und hell\nOranienstr. 25, 10999 Berlin\nWir freuen uns auf Ihre Nachricht");
  assert.equal(page.atBox(), "");
  await page.send(page.box());
  assert.equal(page.atBox(), "");
  assert.deepEqual(page.sent, []);
  assert.ok(register(page).length > 0);
});
