// The assistant boots on the demo's free relay. The document and the runtime are stand-ins: nothing is sent.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

const SITE = new URL("../", import.meta.url).href;
const STAND_IN = "export const boot = (...args) => globalThis.standInBoot(...args);";
registerHooks({
  resolve: (specifier, context, next) => specifier === "./runtime/index.js"
    ? { url: "data:text/javascript," + encodeURIComponent(STAND_IN), shortCircuit: true }
    : next(specifier, context),
});
const LIMIT = { timeout: 5000 };

const elements = new Map();
const element = () => ({ textContent: "" });
globalThis.document = { querySelector: selector => elements.get(selector) ?? elements.set(selector, element()).get(selector) };
const status = () => elements.get("#assistant-status").textContent;
const { startAssistant, GREETING } = await import(SITE + "site.js");

// BH-055
test("with the free relay the visitor is asked for no key and is greeted", LIMIT, async () => {
  let asked;
  const engine = { mockLLM: false, publisherFundedLLM: true };
  globalThis.standInBoot = async (...args) => { asked = args; return { engine }; };
  assert.equal(await startAssistant(), engine);
  assert.deepEqual(asked, ["#agent-app", { originUrl: SITE, sandboxWorkerUrl: SITE + "runtime/sandbox-worker.js" }]);
  assert.equal(status(), "Assistant connected to this page.");
  assert.equal(elements.get("#ns-msgs .ns-msg.bot").textContent, GREETING);
});

// BH-055
test("with no paid relay and no key the page asks for one", LIMIT, async () => {
  globalThis.standInBoot = async () => ({ engine: { mockLLM: false, publisherFundedLLM: false } });
  await startAssistant();
  assert.match(status(), /needs your AI provider key/);
});

// BH-055
test("a runtime that cannot load leaves the page usable", LIMIT, async t => {
  t.mock.method(console, "error", () => {});
  globalThis.standInBoot = async () => { throw new Error("no runtime"); };
  assert.equal(await startAssistant(), null);
  assert.equal(status(), "The assistant could not load. You can still use the page directly.");
});
