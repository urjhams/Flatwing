// The first fix round of pull request 22 (the rent check), after the review of 79738aa. The server, the model, the
// document and every figure of GUTHMANN here are stand-ins: no network.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { guardMcp } from "../js/mcp_guard.js";
import { Answers, AssistantMount } from "../js/ui/assistant.js";
import { nearSays } from "../js/rent_agent.js";
import { createRentDesk } from "../js/ui/rent_desk.js";
import { createState } from "../js/ui/store.js";
import { rentCard, rentPanel } from "../js/ui/views/rent.js";
import { rentChange } from "../js/rent_agent.js";
import { approve, connect } from "../agents/page_link.js";
import { registerRentActions } from "../agents/rent-actions.js";
import { listedYear, rentState } from "../js/rent_agent.js";
import { startOver } from "../js/ui/store.js";
import { rentTile } from "../js/ui/views/rent.js";
import { registerActions } from "../agents/site-actions.js";
import { guardFigures, heardIn, rentSays } from "../js/rent_agent.js";
import { findKit, loadKit, unfitKit } from "../tests/conversations/harness.mjs";

const LIMIT = { timeout: 8000 };
const needsKit = { skip: unfitKit() ?? false, timeout: 25_000 };
/** Put globals in place for one test. */
function stand(t, globals) {
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
}

// ---- 1. GUTHMANN's MCP server: only the page's two reads, each behind its own card ----
const URL_ = "https://mcp.guthmann.estate/mcp";
const MARKET = { rbs: "ortsteil", ortsteil_id: "9902", recent: 3, fields: "mietangebotspreis_m2,anzahl_mietangebote" };
const DISTRICTS = [{ ortsteil_id: "9901", ortsteil_name: "Mitte" }, { ortsteil_id: "9902", ortsteil_name: "Kreuzberg" }];
const answerOf = (name) => JSON.stringify(name === "berlin_districts" ? { success: true, data: DISTRICTS } : { success: true, data: [{ mietangebotspreis_m2: 11 }] });

/** A stand-in of the kit's engine with its MCP client; `sent` holds every call that reached the server. */
function standIn() {
  const sent = [];
  const engine = { resolveMcp: async (ref) => ({ url: ref.url ?? ref, listTools: async () => [{ name: "market_vacancy" }], callTool: async (name, args) => (sent.push([name, args]), answerOf(name)) }) };
  return { engine, sent };
}

// BH-014, BH-059
test("a model gets the page's two reads of GUTHMANN and no other tool, and no argument but the district's id leaves", LIMIT, async () => {
  const { engine, sent } = standIn(), gave = [];
  guardMcp(engine, { districts: () => ["Kreuzberg"], gave: (result) => gave.push(result) });
  const client = await engine.resolveMcp({ url: URL_ });
  assert.equal(client.url, URL_);
  const tools = await client.listTools();
  assert.deepEqual(tools.map((tool) => tool.name), ["berlin_districts", "market_berlin_apartments"]);
  assert.ok(tools.every((tool) => tool.inputSchema.additionalProperties === false));
  const refused = async (name, args) => assert.match(await client.callTool(name, args), /^Not sent\./, JSON.stringify([name, args]));
  await refused("market_berlin_apartments", MARKET); // before the list of districts, no id is known to be the flat's
  await refused("market_vacancy", {});
  await refused("berlin_districts", { q: "Oranienstraße 25" });
  await refused("berlin_districts", "700");
  assert.deepEqual(sent, []);
  assert.equal(await client.callTool("berlin_districts", {}), answerOf("berlin_districts"));
  await refused("market_berlin_apartments", { ...MARKET, address: "Oranienstraße 25" });
  await refused("market_berlin_apartments", { ...MARKET, fields: "Oranienstraße 25" });
  await refused("market_berlin_apartments", { ...MARKET, ortsteil_id: "Oranienstraße 25" });
  await refused("market_berlin_apartments", { ...MARKET, ortsteil_id: "0700" }); // a rent in the place of an id
  await refused("market_berlin_apartments", { ...MARKET, ortsteil_id: "9901" }); // a district without a flat of the visitor
  await refused("market_berlin_apartments", { ...MARKET, recent: 700 });
  await refused("market_berlin_apartments", undefined);
  assert.equal(await client.callTool("market_berlin_apartments", { ...MARKET }), "GUTHMANN sent an answer that could not be read.", "the bare answer of this stand-in has no date");
  assert.deepEqual(sent, [["berlin_districts", {}], ["market_berlin_apartments", MARKET]]);
  assert.equal(gave.length, 2, "what came back is told to the guard of the figures");
});

test("another server's client is left as it is, and an engine without MCP too", LIMIT, async () => {
  const { engine } = standIn();
  guardMcp(engine, { districts: () => [] });
  assert.deepEqual((await (await engine.resolveMcp("https://tools.example/mcp")).listTools()).map((tool) => tool.name), ["market_vacancy"]);
  assert.doesNotThrow(() => guardMcp({}, { districts: () => [] }));
});

/** The kit's consent card as far as the page touches it: three buttons, one of which can be taken away. */
function cardStandIn(t) {
  const cards = [];
  const document = { activeElement: null, body: null, querySelector: () => null, querySelectorAll: (selector) => (selector === "#ns-msgs .ns-consent" ? cards : []) };
  stand(t, { document });
  const before = [AssistantMount.keyed, AssistantMount.defaultConsent];
  t.after(() => ([AssistantMount.keyed, AssistantMount.defaultConsent] = before));
  AssistantMount.keyed = true;
  const shown = [];
  AssistantMount.defaultConsent = async (info) => {
    const buttons = new Set(["allow", "always", "decline"]);
    cards.push({
      querySelector: (selector) => {
        const name = /data-d="(\w+)"/.exec(selector)?.[1];
        return name && buttons.has(name) ? { remove: () => buttons.delete(name) } : null;
      },
    });
    shown.push({ info, buttons });
    await null;
    return "always"; // pressed although, or because, the card still offered it
  };
  return shown;
}

// BH-014
test("a card for an MCP server or a partner site offers no Always allow, and a press that says always counts for one call", LIMIT, async (t) => {
  const shown = cardStandIn(t);
  assert.equal(await AssistantMount.consent({ kind: "mcp", phase: "call", peerOrigin: "mcp.guthmann.estate" }), "allow");
  assert.deepEqual([...shown[0].buttons], ["allow", "decline"]);
  // changed by the order of 27 December 2026, item F1: a partner site's card offers no Always allow either.
  assert.equal(await AssistantMount.consent({ kind: "network", peerLabel: "Lindenhof Homes", peerOrigin: "lindenhof.example", requestText: "Is there a lift?" }), "allow");
  assert.deepEqual([...shown[1].buttons], ["allow", "decline"]);
});

registerHooks({
  resolve: (specifier, context, next) => (specifier.endsWith("runtime/index.js") && context.parentURL?.endsWith("/js/ui/assistant.js")
    ? { url: "data:text/javascript,export const boot = (...args) => globalThis.__boot22(...args);", shortCircuit: true } : next(specifier, context)),
});

// BH-014
test("the page puts its guard on every runtime that it starts", LIMIT, async (t) => {
  const { engine, sent } = standIn();
  Object.assign(engine, { mockLLM: false, publisherFundedLLM: true, runTurn: async () => ({ text: "" }) });
  const element = () => ({ innerHTML: "", textContent: "" });
  stand(t, { document: { querySelector: element, querySelectorAll: () => [] }, __boot22: async () => ({ engine }) });
  assert.equal(await AssistantMount.start(), engine);
  const client = await engine.resolveMcp({ url: URL_ });
  assert.match(await client.callTool("market_vacancy", {}), /^Not sent\./);
  assert.deepEqual(sent, []);
});

// BH-014, BH-059
test("on the kit's own engine: another tool, an address in an argument and Always allow send nothing they should not", needsKit, async (t) => {
  const kit = await loadKit();
  const { Engine } = await import(pathToFileURL(join(findKit(), "skills/agentify-website/runtime/engine.js")).href);
  const shown = cardStandIn(t), asked = [];
  stand(t, {
    fetch: async (url, options) => {
      const body = JSON.parse(options.body);
      asked.push(body);
      if (body.id === undefined) return new Response(null, { status: 202 });
      const result = body.method === "tools/call" ? { content: [{ type: "text", text: answerOf(body.params.name) }] } : {};
      return Response.json({ jsonrpc: "2.0", id: body.id, result });
    },
  });
  const trace = new kit.TraceBus();
  const engine = Object.assign(Object.create(Engine.prototype), { trace, consent: new Map(), consentTail: Promise.resolve(), onConsent: AssistantMount.consent, _assertAllowedPeer: () => {} });
  guardMcp(engine, { districts: () => ["Kreuzberg"] });
  const ctx = {
    trace, mock: true, displayOrigin: "flatwing.example", baseOrigin: "https://flatwing.example", slyData: {}, actions: new kit.ActionRegistry(),
    network: { classifyTool: () => ({ kind: "mcp" }) }, resolveMcp: (ref, span) => engine.resolveMcp(ref, span, {}, {}), requestConsent: (info) => engine.requestConsent(info),
  };
  const { toolByName } = await kit.buildToolTable(ctx, { tools: [{ url: URL_, tools: ["market_berlin_apartments", "berlin_districts"] }] }, [], undefined);
  assert.deepEqual([...toolByName.keys()], ["mcp_berlin_districts", "mcp_market_berlin_apartments"]);
  const play = async (name, args) => (await kit.executeToolCalls(ctx, [{ id: name, name, args, entry: toolByName.get(name) }], undefined, []))[0].content;
  assert.match(await play("mcp_market_vacancy", { address: "Oranienstraße 25" }), /unknown tool/);
  await play("mcp_berlin_districts", {});
  assert.match(await play("mcp_market_berlin_apartments", { ...MARKET, address: "Oranienstraße 25" }), /^Not sent\./);
  await play("mcp_market_berlin_apartments", { ...MARKET });
  await play("mcp_market_berlin_apartments", { ...MARKET });
  const calls = asked.filter((body) => body.method === "tools/call").map((body) => [body.params.name, body.params.arguments]);
  assert.deepEqual(calls, [["berlin_districts", {}], ["market_berlin_apartments", MARKET], ["market_berlin_apartments", MARKET]]);
  assert.doesNotMatch(JSON.stringify(asked), /Oranien/);
  assert.equal(shown.length, 5, "the discovery and each of the four calls had its own card");
  assert.deepEqual(engine.consent, new Map(), "nothing is remembered");
});

// ---- 2. why there are no asking rents ----
const DOWN = "GUTHMANN did not answer. The check above does not need it.";
const wire = (result) => `data: ${JSON.stringify({ result: { content: [{ type: "text", text: JSON.stringify(result) }] } })}\n\n`;
const districtsAre = (...names) => wire({ success: true, data: names.map((ortsteil_name, i) => ({ ortsteil_id: `990${i + 1}`, ortsteil_name })) });
/** The desk on a page with the sample flat Kreuzberg open; `replies` answer its calls of GUTHMANN in turn. */
function desk(...replies) {
  let state = { ...createState(), at: "kreuzberg" };
  const said = [], asked = [];
  const page = { get: () => state, update: (next) => void (state = next), say: (text) => said.push(text) };
  const post = async (url, options) => {
    asked.push(JSON.parse(options.body));
    const reply = replies.shift();
    return typeof reply === "function" ? reply() : new Response(reply, { headers: { "Content-Type": "text/event-stream" } });
  };
  const own = createRentDesk(page, { post, visit: {} });
  const panel = () => rentPanel({ ...state, panel: "rent" }, state.flats.find((f) => f.id === "kreuzberg")).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
  return { desk: own, asked, said, panel, page, state: () => state, restart: () => void (state = { ...createState(), at: "kreuzberg" }) };
}

// BH-059
test("no asking rents: the panel, the card and the agent give the true reason, and say did not answer only for a server that was not reached", LIMIT, async () => {
  const empty = wire({ success: true, data: [], meta: { freshness: { data_as_of: "2026-11-30" } } });
  const cases = [
    [[() => new Response("", { status: 429 })], "GUTHMANN has had too many requests from this connection. Try again in a minute. The check above does not need it."],
    [["nonsense"], "GUTHMANN sent an answer that could not be read. The check above does not need it."],
    [[districtsAre("Mitte")], "GUTHMANN has no district of this name. The check above does not need it."],
    [[districtsAre("Kreuzberg"), empty], "GUTHMANN has no asking rents for this district. The check above does not need it."],
    [[() => new Response("", { status: 500 })], DOWN],
    [[() => { throw new TypeError("no network"); }], DOWN],
  ];
  for (const [replies, sentence] of cases) {
    const run = desk(...replies), flat = run.state().flats.find((f) => f.id === "kreuzberg");
    const rents = await run.desk.near("kreuzberg");
    assert.deepEqual(nearSays(rents, "Kreuzberg", 72), [sentence]);
    assert.ok(run.panel().includes(sentence), sentence);
    assert.ok(rentCard(flat, { rents }).includes(sentence), sentence);
  }
  assert.deepEqual(nearSays({ reason: "Asking rents can only be looked up for a district of Berlin." }, "", 72), ["Asking rents can only be looked up for a district of Berlin. The check above does not need it."]);
  assert.deepEqual(nearSays(null, "Kreuzberg", 72), ["GUTHMANN has not answered yet."]);
});

// ---- 3. who said that there is no exception ----
// BH-012, BH-058
test("no exception is worded by who said it, never as the owner's word when it was not", LIMIT, () => {
  const flat = createState().flats.find((f) => f.id === "kreuzberg");
  const news = (source) => rentChange(flat, { ...flat, got: { exception: { value: "none", source, by: "x", date: "2026-12-25" } } });
  for (const [source, who] of [["visitor", "you said so"], ["trial", "trial card, not a real owner"], ["message", "by message, not checked"], ["site", "from the company's own site"], ["card", "by the person who runs this listing"]]) {
    assert.ok(news(source).startsWith(`No exception was named (${who}). The range `), `${source}: ${news(source)}`);
    assert.doesNotMatch(news(source), /owner names/);
  }
});

// ---- 4. paths that no test read ----
const kreuzberg = () => createState().flats.find((f) => f.id === "kreuzberg");
const plainText = (html) => html.replace(/&nbsp;/g, " ").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");

// BH-057
test("a rent below the official range is said to be below: in the panel, about the middle and on the tile", LIMIT, () => {
  const flat = { ...kreuzberg(), rent: 300 }, state = { ...createState(), at: "kreuzberg", panel: "rent" };
  const panel = plainText(rentPanel(state, flat));
  assert.match(panel, /The asked rent is 115 to \d+ € a month below the bottom of the official range\./);
  assert.match(panel, /It is \d+(?: to \d+)? € below the middle\./);
  assert.match(plainText(rentTile(flat)), /(?:up to )?\d+ € below/);
  assert.doesNotMatch(`${panel} ${rentState(flat)}`, /above the (?:top|middle)|€ above/);
});

// BH-058
test("the year built of another offer on the pasted page is not this flat's", LIMIT, () => {
  const own = "2 Zimmer in Kreuzberg\nKaltmiete: 700 €\n", other = "Ähnliche Angebote\n3 Zimmer in Mitte\nBaujahr: 1975\n";
  assert.equal(listedYear(own + other), undefined);
  assert.equal(listedYear(`${own}Baujahr: 1902\n${other}`), 1902);
});

// BH-013, BH-059
test("without a connection nothing is sent to GUTHMANN, and the panel says so", LIMIT, async (t) => {
  stand(t, { navigator: { onLine: false } });
  const run = desk();
  assert.deepEqual(await run.desk.near("kreuzberg"), { reason: "Asking needs a connection. Nothing was sent." });
  assert.deepEqual(run.asked, []);
  assert.ok(run.panel().includes("Asking needs a connection. Nothing was sent."));
});

// BH-059
test("Send pressed twice asks GUTHMANN once, and its answer does not come back after Start over", LIMIT, async () => {
  let answer;
  const run = desk(() => new Promise((done) => (answer = done)), wire({ success: true, data: [] }));
  run.desk.press("rent-near-send");
  run.desk.press("rent-near-send");
  assert.equal(run.asked.length, 1);
  run.page.update({ ...startOver(run.state()), at: "kreuzberg" });
  answer(new Response(districtsAre("Kreuzberg")));
  for (let i = 0; i < 40; i++) await new Promise((done) => setImmediate(done));
  assert.equal(run.asked.length, 2, "one list of districts and one question, not a second one");
  assert.equal(run.state().rents?.kreuzberg, undefined);
});

/** The rent actions on a stand-in of the running page. */
function actions(t, state) {
  const made = new Map();
  registerRentActions({ register: (action) => made.set(action.name, action) });
  connect({ get: () => state, update: (next) => void (state = next), send: async () => ({ answers: [], companies: [], notes: [] }) });
  t.after(() => connect(null));
  return (name, args) => made.get(name).execute(args);
}

// BH-013
test("a question that was sent and not answered is said to have no answer, and changes nothing", LIMIT, async (t) => {
  const run = actions(t, createState()), args = { flat: "kreuzberg", what: "built" };
  approve("rent_ask", args, [{ name: "Lindenhof Homes" }]);
  const out = await run("rent_ask", args);
  assert.equal(out.say[0], "No answer came, so nothing changed.");
  assert.equal(out.answer, undefined);
});

// BH-059
test("a flat with no known district is refused before GUTHMANN is named to anybody", LIMIT, async (t) => {
  const run = actions(t, { ...createState(), flats: [{ id: "a", name: "A" }] });
  assert.deepEqual(await run("rent_asking_rents", { flat: "a" }), { ok: false, reason: "The district of this flat is not known." });
});

// ---- 5. low findings ----
// BH-012
test("a note about an exception takes only an answer the rent check knows, so the confirmed note cannot break it", LIMIT, () => {
  for (const [fact, text] of [["exception", "yes"], ["exception", "Yes"], ["exception", "maybe"]]) {
    const run = desk(), before = run.state();
    const done = run.desk.note("kreuzberg", fact, text);
    assert.equal(done.ok, false, text);
    assert.ok(done.reason, text);
    assert.equal(run.state(), before, text);
  }
  for (const [text, value] of [["no", "none"], ["none", "none"], ["modernised", "modernised"]]) assert.deepEqual(desk().desk.note("kreuzberg", "exception", text), { ok: true, value }, text);
  assert.deepEqual(desk().desk.note("kreuzberg", "furnished", "Yes"), { ok: true, value: "yes" });
});

// BH-057
test("the guard keeps the figures of the exception texts and of what other tools gave, and no figure the model sent itself", LIMIT, () => {
  const says = rentSays(kreuzberg());
  const quoted = "The rule does not apply to a flat that was first used and let after 1 October 2014.";
  assert.equal(guardFigures(quoted, says), quoted);
  const heard = heardIn({ flats: [{ night: 62, monthly_eur: 1377 }] }, {});
  const other = "It is 62 dB at night, and 1,377 € a month, or 1377.";
  assert.equal(guardFigures(other, says, heard), other);
  assert.equal(guardFigures('It is {"x":63} dB.', says, heardIn('{"data":[63,64]}', {})), 'It is {"x":63} dB.');
  assert.doesNotMatch(guardFigures("The fair rent is 651 €.", says, heardIn({ reason: "651 is not a year" }, { value: "651" })), /651/);
});

// BH-057
test("every action of the page tells the guard what it gave", LIMIT, async (t) => {
  const made = new Map(), gave = [];
  registerActions({ register: (action) => made.set(action.name, action) });
  const state = createState();
  connect({ get: () => state, gave: (result, args) => gave.push([result, args]) });
  t.after(() => connect(null));
  const out = await made.get("get_comparison").execute({});
  assert.deepEqual(gave, [[out, {}]]);
  await made.get("address_facts").execute({ address: "" });
  assert.equal(gave.length, 2);
});

// BH-057
test("on a runtime the page started, a figure another tool gave stays in an answer that used the rent check", LIMIT, async (t) => {
  const element = () => ({ innerHTML: "", textContent: "" });
  const engine = { mockLLM: false, publisherFundedLLM: true, history: [], runTurn: async () => ({ text: "It is 62 dB at night. It should be 651 €." }) };
  stand(t, { document: { querySelector: element, querySelectorAll: () => [] }, __boot22: async () => ({ engine }) });
  const before = AssistantMount.answers, answers = Object.assign(Object.create(Answers.prototype), { running: {}, watch() {} });
  t.after(() => (AssistantMount.answers = before));
  AssistantMount.answers = answers;
  await AssistantMount.start();
  answers.told("kreuzberg", ["The top is 839 €."]);
  answers.gave({ night: 62 }, {});
  assert.equal((await engine.runTurn("x")).text, "It is 62 dB at night. The top is 839 €.");
});
