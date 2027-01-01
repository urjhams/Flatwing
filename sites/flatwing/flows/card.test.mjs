// Slice PG-12: an answer card opened by its code (reference 16_card_answers), in the running page.
//
//   the code           in the ladder of a dashed button, on a flat with a listing number: <input id="code">
//                      and a button with data-action="code". The consent card is "Send it" and "Do not send".
//   js/ui/partners.js  partners.card({ code, ref }) -> what check_unit of the answers site says (CONTRACTS):
//                      { ref, known: true, answers, as_of, by: "card" }, { ref, known: false }
//                      or { ref, other_listing: true }.
//
// No portal allows the code in a listing yet (SPEC section 3), so a code is always "by message, not checked".
// The document, the server of the list of owners, the partner and the kit are stand-ins: no browser and no network.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { partners } from "../js/ui/partners.js";
import { CATALOG, MANIFEST, ownFile } from "./peer_stand_in.mjs";
import { takeAllPlans } from "./plans_taken.mjs";
import { test as waiting } from "../../../scripts/waiting.mjs";
import { atViewing } from "./viewing.mjs";

takeAllPlans(); // these tests are about flats whose bedroom question is open

const RUNTIME = `data:text/javascript,
export const sameOriginAsset = (base, path) => new URL(path, base + "/").href;
export class ActionBridgeClient {
  constructor(url, domain) { return globalThis.__kit.open(url, domain); }
}`;
registerHooks({
  resolve: (specifier, context, next) => (specifier.endsWith("runtime/action-transport.js") ? { url: RUNTIME, shortCircuit: true } : next(specifier, context)),
});

const OWNERS = JSON.parse(readFileSync(new URL("../data/directory.json", import.meta.url), "utf8"));
const BY_MESSAGE = "by message, not checked";
const BY_RUNNER = "by the person who runs this listing";
const CLAIM = "That is a claim, not proof";
const OTHER = "This code belongs to another listing. The text may be copied.";
const AGREE = /^send it$/i;
const DECLINE = /^do not send$/i;
const CODE = "FW-7K2M";
const card = (answers) => ({ ref: "WS-103", known: true, answers, as_of: "2026-12-20T10:00:00.000Z", by: "card" });
const ALL = card({ side: "street", cats: "yes", offer: "yes", heat: "yes" });

const words = (html) => html.replace(/<\/?q\b[^>]*>/g, '"').replace(/&[lrb]dquo;/g, '"').replace(/<[^>]*>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const buttons = (html) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map(([, attrs, inside]) => ({
  attrs,
  text: words(inside),
  data: Object.fromEntries([...attrs.matchAll(/data-([a-z]+)="([^"]*)"/g)].map(([, k, v]) => [k, v])),
  tile: /class="(?:[^"]*\s)?tile(?:\s[^"]*)?"/.test(attrs),
  dashed: /class="(?:[^"]*\s)?q(?:\s[^"]*)?"/.test(attrs),
}));
const soon = async () => {
  for (let i = 0; i < 20; i++) await new Promise((done) => setImmediate(done));
};

let visits = 0;
/** Open the page. `reply` is what the answers site says; a function answers in its own way. */
async function visit(t, reply = ALL) {
  const element = () => ({ innerHTML: "", textContent: "", value: "", classList: { add() {}, remove() {}, toggle() {} }, focus() {}, querySelector: () => null });
  const elements = {};
  const get = (id) => (elements[id] ||= element());
  const meta = { content: "" };
  const listeners = {};
  const calls = [];
  const siteCalls = [];
  const document = { body: { className: "" }, getElementById: get, querySelector: () => meta, addEventListener: (type, listener) => (listeners[type] = listener) };
  const navigator = { clipboard: { writeText: async () => {}, readText: async () => "" } };
  const fetch = async (url) => ({ ok: true, status: 200, json: async () => (String(url).endsWith("directory.json") ? OWNERS : { features: [] }) });
  for (const [name, value] of Object.entries({ document, navigator, fetch })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  const real = { ...partners };
  partners.ask = async (request) => {
    siteCalls.push(request);
    return [];
  };
  partners.card = async (request) => {
    calls.push(structuredClone(request));
    return structuredClone(await (typeof reply === "function" ? reply(request) : reply));
  };
  t.after(() => {
    delete partners.card;
    Object.assign(partners, real);
  });
  await import(`../js/ui/dom.js?visit=card-${++visits}`);

  const page = {
    calls,
    siteCalls,
    html: () => get("pages").innerHTML,
    shown: () => words(get("pages").innerHTML),
    async click(button) {
      listeners.click({ target: { closest: () => ({ dataset: button.data }) } });
      await soon();
    },
    find: (name) => buttons(page.html()).find((b) => !b.tile && name.test(b.text)),
    async press(name) {
      const button = page.find(name);
      assert.ok(button, `a button ${name} on the page: ${page.shown()}`);
      await page.click(button);
    },
    // BH-326: an open question has no button of its own any more. Its way in is its entry of "Check at the viewing" with the
    // field for a reply; the panel of one question opens as the assistant opens it (the action "ask").
    tile(fact) {
      const hit = buttons(page.html()).find((b) => b.tile && b.data.id === fact);
      if (hit) return hit;
      const entry = new RegExp(`<li data-fact="${fact}">([\\s\\S]*?)</li>`).exec(page.html());
      assert.ok(entry, `an entry of Check at the viewing for ${fact}`);
      assert.match(page.html(), /<textarea\b[^>]*id="reply"/, "with the field for a reply");
      return { attrs: "", text: words(entry[1]), data: { action: "ask", id: fact }, tile: true, dashed: true };
    },
    order: () => buttons(page.html()).filter((b) => b.data.action === "open" && !b.tile).map((b) => b.data.id),
    async flat(id) {
      await page.click({ data: { action: "open", id } });
    },
    async ladder(fact) {
      await page.click(page.tile(fact));
      if (!/<textarea\b[^>]*id="reply"/.test(page.html())) await page.click({ data: { action: "ask", id: fact } });
    },
    /** Type a code into the ladder and press its button. */
    async code(text) {
      assert.match(page.html(), /<input\b[^>]*id="code"/, `a box for the code from the chat: ${page.shown()}`);
      const box = Object.assign(get("code"), { id: "code", value: text });
      listeners.input?.({ target: box });
      const go = buttons(page.html()).find((b) => b.data.action === "code");
      assert.ok(go, "a button that opens the card");
      await page.click(go);
    },
  };
  return page;
}

/** The Marzahn flat (a listing number, no website), its ladder for the bedroom side. */
async function marzahn(t, reply) {
  const page = await visit(t, reply);
  await page.flat("marzahn");
  await page.ladder("side");
  return page;
}

async function open(page, code = CODE) {
  await page.code(code);
  await page.press(AGREE);
}

const listed = (html) => html.match(/<section id="viewing-check"[\s\S]*?<\/section>/)?.[0] ?? "";
const stillListed = (page, questions = [/Bedroom side/, /Pets allowed\?/, /Heating works\?/]) => {
  for (const question of questions) assert.match(listed(page.html()), question);
};

function toCheck(page) {
  atViewing(page.html(), /bedroom|side/i);
  assert.match(page.html(), /<textarea\b[^>]*id="reply"/, "with a place for the reply");
}

function nothingAnswered(page) {
  assert.ok(page.tile("genuine").dashed, "genuine stays open");
  for (const answer of ["Yard side", "Street side", "Pets: yes", "Heating: yes"]) assert.ok(!page.shown().includes(answer), `no answer is shown: ${answer}`);
}

// BH-029, BH-031
test("the code is sent only after consent, and only the code and the listing number leave", async (t) => {
  const page = await marzahn(t);
  await page.code(" fw-7k2m ");
  assert.equal(page.calls.length, 0, "not a single request before the visitor agreed");
  assert.ok(page.shown().includes(CODE) && page.shown().includes("WS-103"), `the card says what is sent: ${page.shown()}`);
  assert.ok(page.find(AGREE) && page.find(DECLINE), `a consent card: ${page.shown()}`);
  await page.press(AGREE);
  assert.equal(page.calls.length, 1);
  const { code, ref, domain, sentence, ...more } = page.calls[0];
  assert.deepEqual([code, ref, more], [CODE, "WS-103", {}]);
  assert.equal(page.siteCalls.length, 0);
});

// BH-029, BH-018
test("the answers of the card show at once, by message, not checked, the ranking moves and Undo takes them back", async (t) => {
  const page = await visit(t);
  await page.flat("marzahn");
  for (const id of ["sun", "commute", "cost"]) await page.click({ data: { action: "want", id } });
  await page.flat("marzahn");
  const before = page.order();
  assert.equal(before[0], "marzahn");
  await page.ladder("side");
  await open(page);

  for (const [fact, answer] of [["side", /Street side/], ["pets", /Pets: yes/], ["heating", /Heating: yes/]]) {
    const tile = page.tile(fact);
    assert.ok(!tile.dashed, `${fact} is answered: ${tile.text}`);
    assert.match(tile.text, answer);
    assert.match(tile.text, /20 Dec/, "with the date of the card");
  }
  assert.ok(page.shown().includes(BY_MESSAGE), page.shown());
  assert.ok(!page.shown().includes(BY_RUNNER), "a typed code is a message");
  assert.notEqual(page.order()[0], "marzahn", "the ranking moved");

  await page.press(/^undo$/i);
  assert.deepEqual(page.order(), before);
});

waiting("BH-326 the answers of the card show at once, by message, not checked, the ranking moves and Undo takes them back", async (t) => {
  const page = await marzahn(t);
  await open(page);
  await page.press(/^undo$/i);
  stillListed(page);
});

// BH-030
test("Still free: yes on a card stays a claim", async (t) => {
  const page = await marzahn(t, card({ offer: "yes" }));
  await open(page);
  assert.ok(page.tile("genuine").dashed, "the button stays dashed");
  assert.match(page.tile("genuine").text + page.tile("genuine").attrs, /claim, not proof/i);
  await page.ladder("genuine");
  assert.ok(page.shown().includes(CLAIM), page.shown());
  assert.doesNotMatch(page.shown(), /\bverified\b/i);
});

// BH-032
waiting("the code of another listing: the sentence, no answers, and a sign at Really on offer? (BH-275)", async (t) => {
  const page = await marzahn(t, { ref: "WS-103", other_listing: true });
  await open(page);
  assert.ok(page.shown().includes(OTHER), page.shown());
  nothingAnswered(page);
  stillListed(page);
  toCheck(page);
  await page.click({ data: { action: "offer", id: "genuine" } });
  assert.ok(page.shown().includes(OTHER), `the sign: ${page.shown()}`);
});

// BH-033
waiting("a deleted or old card: no answers, the question stands to check at the viewing, no hint of old ones (BH-033)", async (t) => {
  const page = await marzahn(t, { ref: "WS-103", known: false });
  await open(page);
  assert.match(page.shown(), /\bno (answers?|card)\b/i, page.shown());
  assert.doesNotMatch(page.shown(), /deleted|expired|no longer|too old|used to|earlier answer/i);
  nothingAnswered(page);
  stillListed(page);
  toCheck(page);
});

// BH-014
test("declining sends nothing and says so", async (t) => {
  const page = await marzahn(t);
  await page.code(CODE);
  await page.press(DECLINE);
  assert.equal(page.calls.length, 0);
  assert.match(page.shown(), /Nothing was sent/);
  nothingAnswered(page);
});

// BH-031
test("what is not a code is never sent", async (t) => {
  const page = await marzahn(t);
  await page.code("my budget is 1,200 €");
  const agree = page.find(AGREE);
  if (agree) await page.click(agree);
  assert.equal(page.calls.length, 0);
  nothingAnswered(page);
});

// BH-013
waiting("an answers site that stays silent: nothing changed within 10 seconds, the question stands to check at the viewing (BH-013)", async (t) => {
  const page = await marzahn(t, () => new Promise(() => {}));
  await page.code(CODE);
  const agree = page.find(AGREE);
  assert.ok(agree, `a consent card: ${page.shown()}`);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  await page.click(agree);
  await page.click(agree);
  assert.equal(page.calls.length, 1, "one request at a time");
  t.mock.timers.tick(10_000);
  await soon();
  // The stand-in never settles: the page keeps the time limit too, as climb() does for a site.
  assert.match(page.shown(), /did not answer\. Nothing changed\./);
  nothingAnswered(page);
  stillListed(page);
  toCheck(page);
});

test("an answer the card cannot give is not taken and not shown", async (t) => {
  const page = await marzahn(t, card({ side: "<img src=x>", price: "1" }));
  await open(page);
  assert.equal(page.calls.length, 1);
  assert.doesNotMatch(page.html(), /<img/i);
});

waiting("BH-326 an answer the card cannot give is not taken and not shown", async (t) => {
  const page = await marzahn(t, card({ side: "<img src=x>", price: "1" }));
  await open(page);
  stillListed(page, [/Bedroom side/]);
});

waiting("BH-326 declining sends nothing and says so", async (t) => {
  const page = await marzahn(t);
  await page.code(CODE);
  await page.press(DECLINE);
  stillListed(page);
});

waiting("BH-326 what is not a code is never sent", async (t) => {
  const page = await marzahn(t);
  await page.code("my budget is 1,200 €");
  stillListed(page);
});

// BH-029, BH-031: the real call. The kit and the network are stand-ins.
test("partners.card asks check_unit of the answers site with the code and the listing number only", async (t) => {
  assert.equal(typeof partners.card, "function", "partners.card is there");
  const seen = { fetched: [], requests: [], disposed: 0 };
  const before = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    const own = ownFile(url); // the page's own directory
    if (own) return own;
    seen.fetched.push({ url: String(url), options });
    return Response.json(MANIFEST);
  };
  let reply = ALL;
  globalThis.__kit = {
    open: () => ({
      connect: async () => {},
      request: async (type, payload) => {
        if (type === "catalog") return structuredClone(CATALOG);
        seen.requests.push({ type, payload: structuredClone(payload) });
        return structuredClone(reply);
      },
      dispose: () => void seen.disposed++,
    }),
  };
  t.after(() => {
    globalThis.fetch = before;
    delete globalThis.__kit;
  });

  assert.deepEqual(await partners.card({ code: CODE, ref: "WS-103", budget: 1200 }), ALL);
  const [{ type, payload }] = seen.requests;
  assert.deepEqual([type, payload.name, payload.args, payload.slyData], ["execute", "check_unit", { code: CODE, ref: "WS-103" }, {}]);
  assert.equal(seen.fetched[0].options.credentials, "omit");
  assert.equal(seen.disposed, 1, "the hidden frame is gone after the answer");

  reply = { units: [] };
  await assert.rejects(partners.card({ code: CODE, ref: "WS-103" }), "an answer of another shape is no answer");
  assert.equal(seen.disposed, 2);
});
