// Slice PG-13: after the choice (BH-025, BH-021). Under "Go and see it" one more button asks the Ankommen
// registration guide, a site by another team, what a move needs.
//
//   the button         in the "Go and see it" note of the list screen, data-action="register", with
//                      <select id="group"> (non_eu, eu, ch) and <select id="activity">
//                      (employee, student, self_employed, other). The consent card is "Send it" and "Do not send".
//   js/ui/partners.js  partners.register({ step: "anmeldung", group, activity }) -> the answer of the guide's
//                      shared read get_requirements (spike/q1/flatwing/ask-register.js):
//                      { ok: true, sources: [{ title, url }], checked?, deadline: { text }, documents: [{ en, de? }] }
//                      or { ok: true, sources, applies: false, why_not }.
//
// The document, the server of the list of owners, the partners and the kit are stand-ins: no browser and no network.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { partners } from "../js/ui/partners.js";
import { CATALOG, MANIFEST, ownFile } from "./peer_stand_in.mjs";
import { answer, createState, removeFlat } from "../js/ui/store.js";
import { listView } from "../js/ui/views/list.js";
import { takeAllPlans } from "./plans_taken.mjs";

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
const GUIDE = "Ankommen registration guide";
const SILENT = /Ankommen registration guide did not answer\. Nothing changed\./;
const ASK = /^what do i need to register there\?$/i;
const AGREE = /^send it$/i;
const DECLINE = /^do not send$/i;
// A sample answer in the guide's shape. Its words are stand-ins, not the law.
const ANSWER = {
  ok: true,
  deadline: { text: "Sample deadline: within two weeks of moving in." },
  documents: [{ en: "Sample passport", de: "Musterpass" }, { en: "Sample landlord confirmation" }],
  sources: [
    { title: "Sample law page", url: "https://law.example/anmeldung" },
    { title: "Sample service page", url: "https://service.example/anmeldung" },
  ],
  checked: "2026-12-01",
};

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const buttons = (html) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map(([, attrs, inside]) => ({
  text: words(inside),
  data: Object.fromEntries([...attrs.matchAll(/data-([a-z]+)="([^"]*)"/g)].map(([, k, v]) => [k, v])),
  tile: /class="(?:[^"]*\s)?tile(?:\s[^"]*)?"/.test(attrs),
}));
const options = (html, id) => {
  const select = html.match(new RegExp(`<select\\b[^>]*id="${id}"[^>]*>([\\s\\S]*?)</select>`));
  return select ? [...select[1].matchAll(/<option\b[^>]*value="([^"]*)"/g)].map((m) => m[1]) : null;
};
const soon = async () => {
  for (let i = 0; i < 20; i++) await new Promise((done) => setImmediate(done));
};

/** One flat left and every question about it answered: nothing can change the first place. */
const won = () => answer(removeFlat(removeFlat(createState(), "karlshorst"), "marzahn"), "kreuzberg", { genuine: "yes", side: "yard", heating: "yes" }, "test");

// BH-025, BH-021
test("Go and see it is followed by the button, with the two things the guide has to know", () => {
  const html = listView(won());
  assert.match(words(html), /Go and see it/, "premise");
  const button = buttons(html).find((b) => ASK.test(b.text));
  assert.ok(button, `the button after Go and see it: ${words(html)}`);
  assert.equal(button.data.action, "register");
  assert.ok(html.indexOf("Go and see it") < html.indexOf('data-action="register"'), "it follows");
  assert.deepEqual(options(html, "group")?.toSorted(), ["ch", "eu", "non_eu"]);
  assert.deepEqual(options(html, "activity")?.toSorted(), ["employee", "other", "self_employed", "student"]);
});

test("while a question can still change the first place, the guide is not offered", () => {
  assert.doesNotMatch(words(listView(createState())), /register there/i);
});

let visits = 0;
/** Open the page. `reply` is what the guide says; a function answers in its own way. */
async function visit(t, reply = ANSWER) {
  const element = () => ({ innerHTML: "", textContent: "", value: "", classList: { add() {}, remove() {}, toggle() {} }, focus() {}, querySelector: () => null });
  const elements = {};
  const get = (id) => (elements[id] ||= element());
  const meta = { content: "" };
  const listeners = {};
  const calls = [];
  const document = { body: { className: "" }, getElementById: get, querySelector: () => meta, addEventListener: (type, listener) => (listeners[type] = listener) };
  const navigator = { clipboard: { writeText: async () => {}, readText: async () => "" } };
  const fetch = async (url) => ({ ok: true, status: 200, json: async () => (String(url).endsWith("directory.json") ? OWNERS : { features: [] }) });
  for (const [name, value] of Object.entries({ document, navigator, fetch })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  const real = { ...partners };
  partners.ask = async () => [{ ref: "WS-101", known: true, building: "LH-1", bedroom: "yard", floor: 2, pets: "one cat is fine", viewings: "Tue 17:00", as_of: "2026-12-22" }];
  partners.register = async (request) => {
    calls.push(structuredClone(request));
    return structuredClone(await (typeof reply === "function" ? reply() : reply));
  };
  t.after(() => {
    delete partners.register;
    Object.assign(partners, real);
  });
  await import(`../js/ui/dom.js?visit=after-${++visits}`);

  const page = {
    calls,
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
    choose(id, value) {
      const box = Object.assign(get(id), { id, value, dataset: {} });
      listeners.input?.({ target: box });
      listeners.change?.({ target: box });
    },
  };

  // The way a stranger gets there: the company's site says the flat is theirs, the reply "1" says it is heated.
  for (const id of ["karlshorst", "marzahn"]) await page.click({ data: { action: "remove", id } });
  await page.click({ data: { action: "open", id: "kreuzberg" } });
  await page.click({ data: { action: "ask", id: "genuine" } });
  await page.press(AGREE);
  await page.click({ data: { action: "ask", id: "heating" } });
  get("reply").value = "1";
  await page.press(/^read it$/i);
  await page.click({ data: { action: "list" } });
  assert.match(page.shown(), /Go and see it/, `premise: ${page.shown()}`);
  return page;
}

/** Choose who is moving and press the button. */
async function card(t, reply) {
  const page = await visit(t, reply);
  assert.ok(page.find(ASK), `the button after Go and see it: ${page.shown()}`);
  page.choose("group", "eu");
  page.choose("activity", "student");
  await page.press(ASK);
  return page;
}

// BH-021
test("first a consent card that names the guide and what is sent, and nothing leaves before", async (t) => {
  const page = await card(t);
  assert.equal(page.calls.length, 0);
  assert.ok(page.shown().includes(GUIDE), page.shown());
  const sent = [...page.html().matchAll(/<(\w+)\b[^>]*class="sent[^"]*"[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => words(m[2])).join(" ");
  assert.match(sent, /anmeldung|register/i, `the card shows the request: ${page.shown()}`);
  assert.match(sent, /\bEU\b/i);
  assert.match(sent, /student/i);
  assert.ok(page.find(AGREE) && page.find(DECLINE), page.shown());
});

// BH-021
test("then the answer, with its sources and whose answer it is", async (t) => {
  const page = await card(t);
  await page.press(AGREE);
  assert.deepEqual(page.calls, [{ step: "anmeldung", group: "eu", activity: "student" }]);
  const shown = page.shown();
  assert.ok(shown.includes(GUIDE), shown);
  assert.match(shown, /another team/i, "whose answer it is");
  for (const part of [ANSWER.deadline.text, "Sample passport", "Musterpass", "Sample landlord confirmation"]) assert.ok(shown.includes(part), `${part}: ${shown}`);
  for (const { title, url } of ANSWER.sources) {
    assert.ok(shown.includes(title), title);
    assert.ok(page.html().includes(`href="${url}"`), `a link to ${url}`);
  }
  assert.match(shown, /2026-12-01|1 Dec(ember)? 2026/, "when the guide checked its sources");
  assert.match(shown, /Go and see it/);
});

// BH-021
test("when the guide says it does not apply, its reason is shown", async (t) => {
  const page = await card(t, { ok: true, applies: false, why_not: "Sample reason: no registration is needed.", sources: ANSWER.sources });
  await page.press(AGREE);
  assert.ok(page.shown().includes("Sample reason: no registration is needed."), page.shown());
  assert.doesNotMatch(page.shown(), /undefined|did not answer/);
});

// BH-021: the answer is another site's data, never markup or a script.
test("the guide's words are shown as text and only a web address becomes a link", async (t) => {
  const page = await card(t, { ...ANSWER, deadline: { text: "<img src=x onerror=alert(1)>" }, sources: [{ title: "Sample odd source", url: "javascript:alert(1)" }] });
  await page.press(AGREE);
  assert.ok(page.shown().includes("Sample odd source"), page.shown());
  assert.doesNotMatch(page.html(), /<img src=x|href="javascript:/i);
});

// BH-014
test("declining sends nothing and says so", async (t) => {
  const page = await card(t);
  await page.press(DECLINE);
  assert.equal(page.calls.length, 0);
  assert.match(page.shown(), /Nothing was sent/);
  assert.match(page.shown(), /Go and see it/);
});

// BH-013
test("a guide that is down is a plain sentence, and Go and see it stays", async (t) => {
  const page = await card(t, () => Promise.reject(new Error("down")));
  await page.press(AGREE);
  assert.match(page.shown(), SILENT, page.shown());
  assert.match(page.shown(), /Go and see it/);
});

// BH-013
test("a guide that stays silent is given up after 10 seconds, asked once", async (t) => {
  const page = await card(t, () => new Promise(() => {}));
  const agree = page.find(AGREE);
  assert.ok(agree, `a consent card: ${page.shown()}`);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  await page.click(agree);
  await page.click(agree);
  assert.equal(page.calls.length, 1, "one request at a time");
  t.mock.timers.tick(10_000);
  await soon();
  // The stand-in never settles: the page keeps the time limit too, as it does for the other partners.
  assert.match(page.shown(), SILENT, page.shown());
  assert.match(page.shown(), /Go and see it/);
});

// BH-021: the real call. The kit and the network are stand-ins.
test("partners.register asks get_requirements of the guide with the three choices only", async (t) => {
  assert.equal(typeof partners.register, "function", "partners.register is there");
  const seen = { fetched: [], opened: [], requests: [], disposed: 0 };
  const before = globalThis.fetch;
  globalThis.fetch = async (url, more = {}) => {
    const own = ownFile(url); // the page's own directory
    if (own) return own;
    seen.fetched.push({ url: String(url), more });
    return Response.json(MANIFEST);
  };
  let reply = ANSWER;
  globalThis.__kit = {
    open: (url) => {
      seen.opened.push(url);
      return {
        connect: async () => {},
        request: async (type, payload) => {
          if (type === "catalog") return structuredClone(CATALOG);
          seen.requests.push({ type, payload: structuredClone(payload) });
          return structuredClone(reply);
        },
        dispose: () => void seen.disposed++,
      };
    },
  };
  t.after(() => {
    globalThis.fetch = before;
    delete globalThis.__kit;
  });

  const choices = { step: "anmeldung", group: "eu", activity: "student" };
  assert.deepEqual(await partners.register({ ...choices, budget: 1200 }), ANSWER);
  assert.equal(seen.fetched[0].url, "https://ankommen-registration.pages.dev/agent-manifest.json");
  assert.equal(seen.fetched[0].more.credentials, "omit");
  assert.equal(seen.opened[0], "https://ankommen-registration.pages.dev/bridge/action-bridge.html");
  const [{ type, payload }] = seen.requests;
  assert.deepEqual([type, payload.name, payload.args, payload.slyData], ["execute", "get_requirements", choices, {}]);
  assert.equal(seen.disposed, 1, "the hidden frame is gone after the answer");

  reply = { units: [] };
  await assert.rejects(partners.register(choices), "an answer of another shape is no answer");
  assert.equal(seen.disposed, 2);
});
