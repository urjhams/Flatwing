// The assistant runs on the demo's free relay, so a visitor chats without a key. The document
// and the runtime are small stand-ins: the kit is never loaded and nothing is sent.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

const SITE = new URL("../public/", import.meta.url).href;
const STAND_IN = "export const boot = (...args) => globalThis.standInBoot(...args);";
registerHooks({
  resolve: (specifier, context, next) => specifier === "./runtime/index.js"
    ? { url: `data:text/javascript,${encodeURIComponent(STAND_IN)}`, shortCircuit: true }
    : next(specifier, context),
});

const LIMIT = { timeout: 5000 };
const RELAY = "https://relay.dimi-missing-moon.workers.dev/v1";
const MODEL = "@cf/google/gemma-4-26b-a4b-it";
const read = path => readFileSync(new URL(path, SITE), "utf8");
const manifest = JSON.parse(read("agent-manifest.json"));

test("the manifest names the relay as the router this demo pays for", LIMIT, () => {
  assert.deepEqual(manifest.llm_router, {
    base_url: RELAY,
    publisher_funded: true,
    mock: false,
    byok_router: "https://api.otari.ai/api/v1",
  });
});

test("every model named in the network is the relay's model", LIMIT, () => {
  const network = JSON.parse(read("flatwing_answers.network.json"));
  assert.equal(network.llm_config.model_name, MODEL);
  for (const agent of network.tools) assert.equal(agent.llm_config?.model_name ?? MODEL, MODEL, agent.name);
  const named = [...read("flatwing_answers.hocon").matchAll(/"model_name":\s*"([^"]*)"/g)].map(match => match[1]);
  assert.deepEqual(named, [MODEL]);
});

test("the page says where messages go, with and without a key", LIMIT, () => {
  const html = read("index.html");
  for (const sentence of [
    "Ohne eigenen Schlüssel gehen Ihre Nachrichten und die Daten dieser Seite über das Relay dieser Demo an ein kostenloses KI-Modell bei Cloudflare. Mit eigenem Schlüssel gehen sie an den Anbieter dieses Schlüssels.",
    "With no key, your messages and this page's data go to a free AI model on Cloudflare through the relay of this demo. With your own key, they go to that key's provider."
  ]) assert.ok(html.includes(sentence), sentence);
  assert.doesNotMatch(html, /LLM provider you choose|den Sie in den Einstellungen unten wählen/);
});

test("a visitor with no key is asked for none before the first message", LIMIT, async () => {
  const elements = new Map();
  const element = () => ({ textContent: "", addEventListener() {}, append() {}, focus() {} });
  globalThis.document = {
    querySelector: selector => elements.get(selector) ?? elements.set(selector, element()).get(selector),
  };
  globalThis.window = globalThis;
  // As the kit's engine sets it up from this manifest when the browser holds no key.
  const engine = { mockLLM: manifest.llm_router.mock, publisherFundedLLM: manifest.llm_router.publisher_funded === true };
  globalThis.standInBoot = async () => ({ engine });
  const { AssistantMount } = await import(`${SITE}site.js`);
  assert.equal(elements.get("#assistant-status").textContent, "Der Assistent ist mit dieser Seite verbunden. The assistant is connected to this page.");
  assert.equal(elements.get("#ns-msgs .ns-msg.bot").textContent, AssistantMount.GREETING);
});
