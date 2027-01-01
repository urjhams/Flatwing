import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { checkUnits } from "../unit-data.js";

// Lindenhof's own site: the page a person reads and the files another agent site reads.
const at = path => new URL(`../${path}`, import.meta.url);
function read(path) {
  assert.ok(existsSync(at(path)), `not built: sites/lindenhof/${path}`);
  return readFileSync(at(path), "utf8");
}
const json = path => JSON.parse(read(path));
const manifest = () => json("agent-manifest.json");
const networkName = () => manifest().networks[0].name;

/** The words a visitor sees without any script. */
const pageText = () => read("index.html")
  .replace(/<!--[^]*?-->|<(script|style)\b[^]*?<\/\1>/g, " ")
  .replace(/<[^>]+>/g, " ")
  .replace(/\s+/g, " ");

/** An element that accepts anything, so the site's own modules load and run without a browser. */
function anything() {
  return new Proxy(function () {}, {
    get: (_, key) => key === "then" ? undefined
      : key === Symbol.toPrimitive ? () => ""
      : key === Symbol.iterator ? [][Symbol.iterator].bind([])
      : anything(),
    set: () => true,
    apply: () => anything(),
    construct: () => anything(),
  });
}

/** Every way out of the tab. Each use is written down. */
const sent = [];
function trap(name) {
  return new Proxy(function () {}, {
    get: (_, key) => key === "then" ? undefined : (sent.push(`${name}.${String(key)}`), trap(name)),
    apply: () => (sent.push(name), trap(name)),
    construct: () => (sent.push(name), trap(name)),
  });
}
function inABrowser() {
  const set = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  set("document", anything());
  set("Option", anything());
  set("confirm", () => true);
  for (const name of ["fetch", "XMLHttpRequest", "WebSocket", "EventSource", "localStorage", "sessionStorage", "indexedDB"]) set(name, trap(name));
  set("navigator", { sendBeacon: trap("sendBeacon") });
}

/** The actions the page gives its own assistant, by name. */
async function pageActions() {
  const { module } = manifest().actions;
  read(module);
  inABrowser();
  const { registerActions } = await import(at(module));
  const actions = new Map();
  registerActions({ register: action => actions.set(action.name, action) });
  return actions;
}
async function bookViewing() {
  const action = (await pageActions()).get("book_viewing");
  assert.ok(action, "the page registers book_viewing");
  return action;
}
const [flat] = checkUnits({ refs: ["WS-101"] }).units;

// BH-009
test("the page lists WS-101 with its facts, so the site makes sense alone", () => {
  const text = pageText().toLowerCase();
  for (const fact of ["WS-101", flat.building, flat.pets, ...flat.viewings.split(", ")]) {
    assert.ok(text.includes(fact.toLowerCase()), `the page says: ${fact}`);
  }
});

// BH-009
test("the page never names WS-102 or WS-103", () => {
  assert.doesNotMatch(read("index.html"), /WS-10[23]/i);
});

test("the page says that the company is invented, with no em dash", () => {
  const text = pageText();
  assert.match(text, /invented/i);
  assert.ok(!text.includes(String.fromCharCode(8212)) && !text.includes("&mdash;"), "no em dash");
});

// BH-009
test("the manifest names the network, its five actions and the bridge", () => {
  const { actions } = manifest();
  assert.deepEqual([...actions.agentTools].sort(), ["answer_claim", "answer_question", "ask_city_facts", "book_viewing", "check_unit"]);
  assert.equal(actions.bridge, "./bridge/action-bridge.html");
  read(actions.module);
  read("bridge/action-bridge.html");
  const bridge = json("bridge/agent-manifest.json");
  assert.deepEqual(bridge.networks.map(network => network.name), [networkName()]);
  assert.equal(bridge.actions.module, "./bridge-actions.js");
});

// BH-009
// BH-026
test("the network file has an agent that can call check_unit and book_viewing", () => {
  const name = networkName();
  read(`${name}.hocon`);
  const { tools } = json(`${name}.network.json`);
  for (const action of ["check_unit", "book_viewing"]) {
    const tool = `website_${action}`;
    assert.ok(tools.some(agent => agent.name === tool && agent.toolbox === tool), `${tool} is a toolbox agent`);
    assert.ok(tools.some(agent => agent.tools?.includes(tool)), `an agent lists ${tool}`);
  }
});

test("the discovery files the kit's build writes are there", () => {
  const name = networkName();
  assert.equal(json("agent-mcp.json").network, name);
  json(".well-known/nsdeploy.json");
  json(".well-known/nsdeploy-agent.json");
  assert.ok(Object.hasOwn(json("links.json").networks, name));
});

/** The headers that Cloudflare Pages would send for a path, from _headers. */
function headersFor(path) {
  const headers = {};
  let applies = false;
  for (const line of read("_headers").split("\n")) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    if (!/^\s/.test(line)) {
      const pattern = line.trim().split("*").map(part => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
      applies = new RegExp(`^${pattern}$`).test(path);
    } else if (applies) {
      const [key, ...value] = line.trim().split(":");
      headers[key.toLowerCase()] = value.join(":").trim();
    }
  }
  return headers;
}

// BH-009
test("_headers lets every site read the agent files", () => {
  const files = ["/agent-manifest.json", `/${networkName()}.network.json`, "/links.json", "/agent-mcp.json",
    "/.well-known/nsdeploy.json", "/.well-known/nsdeploy-agent.json"];
  for (const file of files) assert.equal(headersFor(file)["access-control-allow-origin"], "*", file);
});

test("_headers gives the sandbox worker its content policy and leaves the bridge frameable", () => {
  const policy = headersFor("/runtime/sandbox-worker.js")["content-security-policy"] ?? "";
  for (const rule of ["default-src 'none'", "script-src blob:", "connect-src 'none'", "worker-src 'none'"]) {
    assert.ok(policy.includes(rule), rule);
  }
  const bridge = headersFor("/bridge/action-bridge.html");
  assert.equal(bridge["x-frame-options"], undefined);
  assert.doesNotMatch(bridge["content-security-policy"] ?? "", /frame-ancestors/);
});

// BH-009
test("the page's assistant reads the same answer as other sites", async () => {
  const check = (await pageActions()).get("check_unit");
  assert.equal(check?.effect, "read");
  const request = { refs: ["WS-101", "WS-102", "WS-103"] };
  assert.deepEqual(await check.execute(structuredClone(request)), checkUnits(request));
});

test("book_viewing cannot be undone and takes a flat number and one of that flat's viewing times", async () => {
  const { effect, inputSchema } = await bookViewing();
  assert.equal(effect, "irreversible");
  assert.equal(inputSchema.additionalProperties, false);
  assert.deepEqual([...inputSchema.required].sort(), ["ref", "slot"]);
  assert.deepEqual([...inputSchema.properties.slot.enum].sort(), flat.viewings.split(", ").sort());
});

// The official check calls every action with values it made up.
test("book_viewing refuses made-up values with a reason and does not throw", async () => {
  const { execute, inputSchema } = await bookViewing();
  const slot = inputSchema.properties.slot.enum[0];
  for (const args of [
    { ref: "ZZ-999", slot },
    { ref: "WS-102", slot },
    { ref: "constructor", slot },
    { ref: "WS-101", slot: "Monday 1 January 00:00" },
    { ref: "example", slot: "example" },
  ]) {
    const result = await execute(args);
    assert.equal(result.ok, false, JSON.stringify(args));
    assert.ok(result.reason, JSON.stringify(args));
  }
});

test("book_viewing never touches anything real: nothing is sent or stored", async () => {
  const { execute, inputSchema } = await bookViewing();
  sent.length = 0;
  const result = await execute({ ref: "WS-101", slot: inputSchema.properties.slot.enum[0] });
  assert.equal(result.ok, true);
  assert.deepEqual(sent, []);
  assert.doesNotMatch(read("index.html"), /<form\b[^>]*\saction=/i);
});

test("book_viewing is confirmed in the site's own window, which says it is a demo", async () => {
  read("site.js");
  assert.match(read("index.html"), /<script[^>]+src="(\.\/)?site\.js"/);
  inABrowser();
  const { AssistantMount } = await import(at("site.js"));
  const dialog = AssistantMount.DIALOGS.book_viewing;
  assert.ok(dialog?.title && dialog.confirm && dialog.decline, "its own title and two buttons");
  assert.match(dialog.sentence, /demo/i);
});
