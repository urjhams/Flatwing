// Slice PG-15: the kit's files and the page's actions for agents (SPEC sections 4 and 10). BH-020, BH-014.
//
// The files are read as the kit's build writes them, and the actions are called directly. The page is the real
// js/ui/dom.js on a stand-in document: an action must change what the visitor sees, as the button would.
//
//   agent-manifest.json    actions.module registers the page's actions; bridge/bridge-actions.js the shared ones
//   arguments              show_on_map { flat, property }, add_listing { text }, set_demand { demand, weight },
//                          check_listing { flat }, write_message { flat, question }, note_reply { flat, fact, reply },
//                          ask_owner { flat, fact }, ask_all { fact }, address_facts { address }
//   a refusal              { ok: false, reason }, never a throw
//   get_comparison         { demands, ranking: [{ id }], questions, sources, version }
//   address_facts          { noise, kitas, school, transport, safety }, each with its source
//   agents/marks.js        markQuestionBox(root): data-agent-check on #q and #go; dom.js calls it
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { checkFlat, createState, ranking } from "../js/ui/store.js";

const at = (path) => new URL(`../${path}`, import.meta.url);
function read(path) {
  assert.ok(existsSync(at(path)), `missing: sites/flatwing/${path}`);
  return readFileSync(at(path), "utf8");
}
const json = (path) => JSON.parse(read(path));

// SPEC section 4: action and effect. read_floor_plan is P1 and may come later.
const EFFECTS = {
  get_comparison: "read", show_on_map: "read", add_listing: "write", set_demand: "write", ask_owner: "irreversible",
  check_listing: "read", write_message: "read", ask_all: "irreversible", note_reply: "irreversible", address_facts: "read",
};

async function registered(path) {
  read(path);
  const { registerActions } = await import(at(path));
  const actions = new Map();
  registerActions({ register: (a) => { assert.ok(!actions.has(a.name), `${a.name} twice`); actions.set(a.name, a); } });
  return actions;
}
const pageActions = () => registered(json("agent-manifest.json").actions.module.replace(/^\.\//, ""));

const HOUSE = { geometry: { type: "Point", coordinates: [389000, 5820000] }, properties: { adressid: "a1", str_name: "Turmstraße", hnr: 21, plz: "10559", ort_name: "Mitte", plr_nr: "01100101" } };
const TWIN = { ...HOUSE, properties: { ...HOUSE.properties, adressid: "a2", plz: "12623", ort_name: "Mahlsdorf" } };

/** The city's server: the address register, three Kitas, the baked crime table, and nothing else. */
function city(t, houses = [HOUSE]) {
  const asked = [];
  const before = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    asked.push(u);
    const body = u.endsWith("crime.json") ? json("data/baked/crime.json")
      : u.includes("journeys") ? { journeys: [] }
        : { features: u.includes("adressen_berlin") ? houses : u.includes("kita") ? [{}, {}, {}] : [] };
    return { ok: true, status: 200, json: async () => body };
  };
  t.after(() => (globalThis.fetch = before));
  return asked;
}
const CITY_HOSTS = /^(https:\/\/(gdi\.berlin\.de|v6\.bvg\.transport\.rest)\/|file:)/;

let visits = 0;
/** Open the real page on a stand-in document. `made` lists the elements the page or an action created. */
async function visit(t) {
  const element = () => ({ innerHTML: "", textContent: "", value: "", classList: { add() {}, remove() {} }, focus() {}, querySelector: () => null, setAttribute() {}, append() {} });
  const elements = { land: element(), pages: element(), isle: element(), q: element(), go: element() };
  const listeners = {}, made = [];
  const meta = { content: "" };
  const document = {
    body: element(), head: element(),
    getElementById: (id) => elements[id],
    querySelector: (selector) => (selector.includes("theme-color") ? meta : elements[selector.slice(1)] ?? null),
    createElement: (tag) => { made.push(tag); return element(); },
    addEventListener: (type, listener) => (listeners[type] = listener),
  };
  const before = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", { value: document, configurable: true, writable: true });
  t.after(() => (before ? Object.defineProperty(globalThis, "document", before) : delete globalThis.document));
  await import(`../js/ui/dom.js?agent=${++visits}`);
  return {
    made,
    html: () => elements.land.innerHTML + elements.pages.innerHTML,
    press: (action, id) => listeners.click({ target: { closest: () => ({ dataset: { action, id } }) } }),
  };
}

/** The page, its actions and a city, for one test. */
async function setUp(t, houses) {
  const actions = await pageActions();
  const asked = city(t, houses);
  const page = await visit(t);
  const run = async (name, args = {}) => {
    assert.ok(actions.has(name), `no action ${name}`);
    return JSON.parse(JSON.stringify(await actions.get(name).execute(args, {})));
  };
  return { page, asked, actions, run };
}

test("the manifest names flatwing, its two files of actions and the bridge", () => {
  const manifest = json("agent-manifest.json");
  assert.equal(manifest.networks[0].name, "flatwing");
  assert.equal(manifest.networks[0].front_man, "flatwing_guide");
  for (const name of Object.keys(EFFECTS)) assert.ok(manifest.actions.agentTools.includes(name), name);
  const asked = manifest.networks[0].sample_queries.length; // SPEC section 10: 4 to 6, plus one to decline
  assert.ok(asked >= 5 && asked <= 7, `${asked} sample questions`);
  assert.equal(manifest.actions.bridge, "./bridge/action-bridge.html");
  assert.match(read("bridge/action-bridge.html"), /src="\.\.\/runtime\/action-bridge\.js"/);
  const bridge = json("bridge/agent-manifest.json");
  assert.deepEqual(bridge.networks.map((n) => n.name), ["flatwing"]);
  assert.equal(bridge.actions.module, "./bridge-actions.js");
});

test("every action of SPEC section 4 is registered with its effect; only ask_owner and ask_all cannot be undone", async () => {
  const actions = await pageActions();
  for (const [name, effect] of Object.entries(EFFECTS)) {
    const a = actions.get(name);
    assert.ok(a, name);
    assert.equal(a.effect, effect, name);
    assert.equal(a.inputSchema.type, "object", name);
    assert.equal(a.inputSchema.additionalProperties, false, name);
    assert.ok(a.description.length > 20, name);
    assert.ok(a.availability === undefined || a.availability === "local-only", `${name} is the page's own`);
  }
});

// BH-020
test("other sites get address_facts and rent_check, read only, from any origin, and nothing else of the page", async () => {
  const shared = await registered("bridge/bridge-actions.js");
  assert.ok(shared.has("address_facts"));
  for (const a of shared.values()) {
    assert.ok(["address_facts", "rent_check", "read_floor_plan"].includes(a.name), `${a.name} must not be shared`);
    assert.equal(a.effect, "read");
    assert.equal(a.availability, "bridge");
    assert.deepEqual(a.callerOrigins, ["*"]);
  }
});

// BH-020
test("address_facts answers without a page, with sources and no visitor data", async (t) => {
  const shared = await registered("bridge/bridge-actions.js");
  const asked = city(t);
  const facts = JSON.parse(JSON.stringify(await shared.get("address_facts").execute({ address: "Turmstraße 21, 10559 Berlin" }, {})));
  assert.notEqual(facts.ok, false, facts.reason);
  for (const key of ["noise", "kitas", "school", "transport", "safety"]) assert.match(JSON.stringify(facts[key] ?? null), /"source":"[^"]{5,}/, key);
  assert.equal(facts.kitas.value, 3);
  assert.doesNotMatch(JSON.stringify(facts), /Kreuzberg|Karlshorst|Marzahn|WS-10|demands|wants|ranking/);
  assert.ok(asked.every((url) => CITY_HOSTS.test(url)), asked.join("\n"));
});

test("address_facts gives a reason for an address the city does not know", async (t) => {
  const shared = await registered("bridge/bridge-actions.js");
  city(t, []);
  const out = await shared.get("address_facts").execute({ address: "Nirgendweg 999" }, {});
  assert.equal(out.ok, false);
  assert.ok(out.reason.length > 10);
});

test("get_comparison gives what the list shows", async (t) => {
  const { run } = await setUp(t);
  const out = await run("get_comparison");
  assert.deepEqual(out.ranking.map((r) => r.id), ranking(createState()).map((r) => r.id));
  for (const key of ["demands", "questions", "sources", "version"]) assert.ok(out[key] !== undefined, key);
});

test("show_on_map opens the flat and its property on the page", async (t) => {
  const { page, run } = await setUp(t);
  await run("show_on_map", { flat: "marzahn", property: "night" });
  // lead's ruling, 23 December: the h2 says what the facts mean, the selected tab shows which flat is open.
  assert.match(page.html(), /data-id="marzahn" aria-current="true"/);
  assert.match(page.html(), /calculated/i);
  assert.equal((await run("show_on_map", { flat: "nowhere", property: "night" })).ok, false);
});

test("set_demand changes what matters as the pill does: the page shows it and Undo is there", async (t) => {
  const { page, run } = await setUp(t);
  const before = (await run("get_comparison")).version;
  await run("set_demand", { demand: "bike", weight: 1 });
  assert.notDeepEqual((await run("get_comparison")).version, before);
  page.press("list");
  assert.match(page.html(), /data-id="bike" aria-pressed="true"/);
  assert.match(page.html(), /data-action="undo"/);
});

test("add_listing puts the flat on the page", async (t) => {
  const { page, run } = await setUp(t);
  const out = await run("add_listing", { text: "Turmstraße 21, 10559 Berlin" });
  assert.notEqual(out.ok, false, out.reason);
  // lead's ruling, 23 December: the h2 says what the facts mean, the selected tab shows which flat is open.
  assert.match(page.html(), /data-id="added-1" aria-current="true"><i>\d+<\/i><span>Turmstraße 21</);
});

test("add_listing never opens a portal and says why", async (t) => {
  const { asked, run } = await setUp(t);
  const out = await run("add_listing", { text: "https://www.immobilienscout24.de/expose/1" });
  assert.equal(out.ok, false);
  assert.match(out.reason, /I can't open this link/);
  assert.deepEqual(asked, []);
});

test("add_listing answers an address that exists twice with the matching addresses", async (t) => {
  const { run } = await setUp(t, [HOUSE, TWIN]);
  const out = JSON.stringify(await run("add_listing", { text: "Turmstraße 21" }));
  assert.match(out, /10559 Mitte/);
  assert.match(out, /12623 Mahlsdorf/);
});

test("check_listing gives the same result as \"Really on offer?\", with sources", async (t) => {
  const { run } = await setUp(t);
  const out = await run("check_listing", { flat: "karlshorst" });
  const flat = createState().flats.find((f) => f.id === "karlshorst");
  assert.equal(out.level, checkFlat(flat).level);
  assert.equal(out.signs.length, checkFlat(flat).signs.length);
  assert.ok(out.signs.every((s) => s.source), "every sign says where it comes from");
});

test("write_message gives German text with its meaning, and no link", async (t) => {
  const { run } = await setUp(t);
  const out = await run("write_message", { flat: "kreuzberg", question: "side" });
  assert.match(out.german, /WS-101.*Schlafzimmer/);
  assert.match(out.meaning, /bedroom/);
  assert.doesNotMatch(out.german, /https?:|www\.|\.de\b/);
});

test("note_reply quotes a clear reply; an unclear one changes nothing", async (t) => {
  const { run } = await setUp(t);
  const start = (await run("get_comparison")).version;
  const before = (await run("get_comparison")).ranking;
  await run("note_reply", { flat: "marzahn", fact: "side", reply: "Rufen Sie mich an" });
  assert.deepEqual((await run("get_comparison")).ranking, before);
  const out = await run("note_reply", { flat: "marzahn", fact: "side", reply: "zum Hof" });
  assert.notEqual(out.ok, false, out.reason);
  assert.match(JSON.stringify(out), /zum Hof/);
  assert.notDeepEqual((await run("get_comparison")).version, start);
});

// BH-014: the official check calls every action with made-up values, the irreversible ones too.
test("made-up values break nothing and reach no partner", async (t) => {
  const { page, asked, actions, run } = await setUp(t, []);
  const madeUp = (s) => s.type === "object" ? Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, madeUp(v)]))
    : s.type === "array" ? [madeUp(s.items)] : s.enum ? s.enum.at(-1) : s.type === "string" ? "made-up value 987" : s.type === "boolean" ? true : 987;
  for (const name of Object.keys(EFFECTS)) {
    assert.ok(actions.has(name), name);
    for (const args of [madeUp(actions.get(name).inputSchema), {}]) await assert.doesNotReject(run(name, args), name);
  }
  for (const name of ["ask_owner", "check_listing", "write_message", "note_reply", "show_on_map"]) {
    assert.equal((await run(name, { flat: "made-up", fact: "side", question: "side", reply: "ja", property: "night" })).ok, false, name);
  }
  assert.ok(!page.made.includes("iframe"), "no partner frame was opened");
  assert.ok(asked.every((url) => CITY_HOSTS.test(url)), asked.join("\n"));
});

test("the network has flatwing_guide and listing_reader, each under 5,000 characters", () => {
  read("flatwing.hocon");
  const network = json("flatwing.network.json");
  const agent = (name) => network.tools.find((a) => a.name === name);
  const guide = agent("flatwing_guide");
  const reader = agent("listing_reader");
  assert.ok(guide && reader);
  const shared = network.commondefs?.replacement_strings ?? {};
  for (const a of [guide, reader]) {
    const text = a.instructions.replace(/\{(\w+)\}/g, (all, key) => shared[key] ?? all);
    assert.ok(text.length > 100 && text.length < 5000, `${a.name}: ${text.length} characters`);
  }
  assert.deepEqual(reader.tools ?? [], [], "listing_reader gets text and returns fields, nothing else");
  assert.ok(guide.tools.includes("listing_reader"));
  for (const name of Object.keys(EFFECTS)) assert.ok(guide.tools.includes(`website_${name}`), `website_${name}`);
});

test("the discovery files of the kit's build are there", () => {
  assert.equal(json("agent-mcp.json").network, "flatwing");
  json(".well-known/nsdeploy.json");
  json(".well-known/nsdeploy-agent.json");
  assert.ok(Object.hasOwn(json("links.json").networks, "flatwing"));
});

test("other sites may read the agent files, the bridge can be framed, the sandbox worker is closed", () => {
  const blocks = new Map();
  let path;
  for (const line of read("_headers").split("\n")) {
    if (line.startsWith("/")) blocks.set((path = line.trim()), "");
    else if (path) blocks.set(path, blocks.get(path) + line + "\n");
  }
  for (const file of ["agent-manifest.json", "flatwing.network.json", "links.json", "agent-mcp.json", ".well-known/nsdeploy.json", ".well-known/nsdeploy-agent.json"]) {
    assert.match(blocks.get("/" + file) ?? "", /Access-Control-Allow-Origin: \*/, file);
  }
  assert.match(blocks.get("/runtime/sandbox-worker.js") ?? "", /Content-Security-Policy: default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'/);
  assert.doesNotMatch(read("_headers"), /X-Frame-Options|frame-ancestors/i);
});

test("the kit's runtime is copied in by a script and never committed", () => {
  assert.match(read("copy-runtime.mjs"), /skills\/agentify-website\/runtime/);
  assert.match(read(".gitignore"), /^runtime\/$/m);
});

test("the question box carries the official check's marks, and the page puts them on", async () => {
  read("agents/marks.js");
  const { markQuestionBox } = await import(at("agents/marks.js"));
  const marks = {};
  const box = (id) => ({ setAttribute: (name, value) => name === "data-agent-check" && (marks[id] = value) });
  const found = { "#q": box("q"), "#go": box("go") };
  markQuestionBox({ querySelector: (selector) => found[selector] ?? null });
  assert.deepEqual(marks, { q: "input", go: "send" });
  assert.doesNotThrow(() => markQuestionBox({ querySelector: () => null }));
  // flows/dom.test.mjs's stand-in answers every selector with the theme-colour meta, which takes no attributes.
  assert.doesNotThrow(() => markQuestionBox({ querySelector: () => ({ content: "" }) }));
  assert.match(read("js/ui/dom.js"), /markQuestionBox\(/);
});
