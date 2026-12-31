// The live demo from the question to all flats to the other team's guide, in order (live-demo.md DS-05 to DS-08),
// through the running page. The document, the city's register and the partner sites are stand-ins: no browser, no network.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { partners } from "../js/ui/partners.js";
import { test as waiting } from "../../../scripts/waiting.mjs";
import { atViewing } from "./viewing.mjs";

const OWNERS = JSON.parse(readFileSync(new URL("../data/directory.json", import.meta.url), "utf8"));
const HOUSE = { geometry: { type: "Point", coordinates: [389000, 5820000] }, properties: { adressid: "a1", str_name: "Turmstraße", hnr: 21, plz: "10559", ort_name: "Mitte", plr_nr: "01100101" } };

const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const buttons = (html) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map(([, attrs, inside]) => ({
  text: words(inside),
  data: Object.fromEntries([...attrs.matchAll(/data-([a-z]+)="([^"]*)"/g)].map(([, k, v]) => [k, v])),
  tile: /class="(?:[^"]*\s)?tile(?:\s[^"]*)?"/.test(attrs),
  row: /class="(?:[^"]*\s)?flat(?:\s[^"]*)?"/.test(attrs),
}));
const soon = async () => {
  for (let i = 0; i < 40; i++) await new Promise((done) => setImmediate(done));
};

const GUIDE = "Ankommen registration guide";
const QUESTION = /The answer could change which flat is in first place/;

let demos = 0;
/** The walk through the running page. viewing: stop at Ms Weber's flat and ask what stands under "Check at the viewing". then: stop on All flats after DS-06 and hand over the page. */
async function walk(t, { viewing = false, then } = {}) {
  const element = () => ({ innerHTML: "", textContent: "", value: "", classList: { add() {}, remove() {}, toggle() {} }, focus() {}, querySelector: () => null });
  const elements = {};
  const get = (id) => (elements[id] ||= element());
  const meta = { content: "" };
  const listeners = {};
  const sent = [];
  const document = { body: { className: "" }, getElementById: get, querySelector: () => meta, addEventListener: (type, listener) => (listeners[type] = listener) };
  const navigator = { clipboard: { writeText: async () => {}, readText: async () => "" } };
  const fetch = async (url) => ({ ok: true, status: 200, json: async () => (String(url).endsWith("directory.json") ? OWNERS : { features: [HOUSE] }) });
  for (const [name, value] of Object.entries({ document, navigator, fetch })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  const real = { ...partners };
  t.after(() => Object.assign(partners, real));
  partners.ask = async (request) => {
    sent.push(["ask", request.refs]);
    return [{ ref: "WS-101", known: true, pets: "yes", as_of: "2026-12-22" }, { ref: "WS-102", known: false }];
  };
  partners.card = async (request) => {
    sent.push(["card", request]);
    return { known: true, answers: { side: "yard", cats: "yes", offer: "yes" }, as_of: "2026-12-22" };
  };
  partners.register = async (request) => {
    sent.push(["register", request]);
    return { ok: true, deadline: { text: "Sample deadline." }, documents: [{ en: "Sample passport" }], sources: [{ title: "Sample law page", url: "https://law.example/anmeldung" }] };
  };
  await import("../js/ui/dom.js?demo=" + ++demos);

  const html = () => get("pages").innerHTML;
  const shown = () => words(html());
  const click = async (data) => {
    listeners.click({ target: { closest: () => ({ dataset: data }) } });
    await soon();
  };
  const press = async (match) => {
    const button = buttons(html()).find((b) => !b.tile && match(b));
    assert.ok(button, `the button is on the page: ${shown()}`);
    await click(button.data);
  };
  const submit = async (text) => {
    get("q").value = text;
    await listeners.submit({ preventDefault() {} });
    await soon();
  };
  const order = () => buttons(html()).filter((b) => b.row).map((b) => b.data.id);

  // DS-05: All flats, the arrow on "Can I bring my cat?", ask all three.
  await click({ action: "list" });
  await submit("");
  await press((b) => b.data.action === "all-send");
  assert.match(shown(), /Kreuzberg: Pets: yes Another site: from the company's own site, Lindenhof Homes \(demo company\)/, "Kreuzberg is answered");
  assert.match(shown(), /Lindenhof Homes does not know this flat/);
  assert.equal(order().at(-1), "karlshorst", "last place");

  // DS-06: the code from the chat, typed for Ms Weber's listing.
  await click({ action: "open", id: "marzahn" });
  if (viewing) return atViewing(html(), /pets|cat|dog/i);
  await click({ action: "ask", id: "side" });
  get("code").value = "FW-7K2M";
  await press((b) => b.data.action === "code");
  await press((b) => b.data.action === "card-send");
  assert.deepEqual(sent.at(-1), ["card", { code: "FW-7K2M", ref: "WS-103" }]);
  assert.match(shown(), /by message, not checked/);

  // DS-08: the question that could still change first place stays on top. The registration step has its own test.
  await click({ action: "list" });
  assert.match(shown(), QUESTION, "premise: a deciding question is open");
  if (then) return then({ html, shown, click, press, sent });

  // DS-07: any address in Berlin (D-014: it comes after DS-08, and the samples step aside).
  await submit("Turmstraße 21, 10559 Berlin");
  await click({ action: "list" });
  assert.equal(order().length, 1, `his flat stands alone: ${shown()}`);
  assert.match(shown(), /Turmstraße 21 is your first flat\./);
}

// BH-026
waiting("DS-05: a flat without an agent has its question under Check at the viewing (BH-026)", (t) => walk(t, { viewing: true }));

// BH-029, BH-021, BH-003
test("DS-05 to DS-07: ask all, an answer card by code, then an added address", (t) => walk(t));

waiting("BH-314 DS-08: the registration step is the entry on the flat, and All flats holds none", (t) => walk(t, {
  then: async ({ html, shown, click, press, sent }) => {
    assert.doesNotMatch(html(), /data-action="register"/);
    await click({ action: "open", id: "kreuzberg" });
    assert.ok(html().includes('id="register-here"'));
    await press((b) => b.data.action === "register-papers");
    await press((b) => b.data.action === "register-group" && b.data.id === "non_eu");
    assert.ok(shown().includes(GUIDE), "the consent card names the guide");
    assert.equal(sent.filter(([kind]) => kind === "register").length, 0, "nothing before Send it");
    await press((b) => b.data.action === "consent-yes");
    assert.deepEqual(sent.at(-1), ["register", { step: "anmeldung", group: "non_eu", activity: "other" }]);
    assert.match(shown(), /a site by another team/);
    assert.ok(html().includes('href="https://law.example/anmeldung"'), "with its source");
  },
}));

