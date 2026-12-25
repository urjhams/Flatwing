// The low notes of the last reviews of pull requests 21 and 22. The engine, the server, the model, the document and every
// figure of GUTHMANN here are stand-ins: no network.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { AssistantMount } from "../js/ui/assistant.js";

const LIMIT = { timeout: 8000 };
const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
/** Put globals in place for one test. */
function stand(t, globals) {
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
}
registerHooks({
  resolve: (specifier, context, next) => (specifier.endsWith("runtime/index.js")
    ? { url: "data:text/javascript,export const boot = (...args) => globalThis.__bootLows(...args);", shortCircuit: true } : next(specifier, context)),
});

// ---- the engine of a kit that the page starts ----
const URL_ = "https://mcp.guthmann.estate/mcp";
const invented = json("../tests/fixtures/rent/asking_rents_invented.json");
const answerOf = (name) => JSON.stringify(name === "berlin_districts" ? { success: true, data: invented.districts } : invented.market);
const CLOSED = "The assistant cannot ask GUTHMANN here, so asking rents are only asked by the page's own button in the rent check.";
const client = async (url) => ({ url, listTools: async () => [], callTool: async (name) => answerOf(name) });
const runTurn = async () => ({ text: "" });

/** Start the page's assistant on this stand-in engine, for a visitor with a key. `pill` is the page's status line. */
async function started(t, engine) {
  const pill = { textContent: "", classList: { add() {} } }, element = () => ({ innerHTML: "", textContent: "", focus() {} }), shown = [];
  Object.assign(engine, { mockLLM: false, publisherFundedLLM: true, onConsent: async (info) => (shown.push(info), "allow") });
  stand(t, { document: { activeElement: null, body: null, querySelector: (s) => (s === "#isle" ? pill : element()), querySelectorAll: () => [] }, __bootLows: async () => ({ engine }) });
  const before = [AssistantMount.keyed, AssistantMount.defaultConsent, AssistantMount.defaultReview];
  t.after(() => ([AssistantMount.keyed, AssistantMount.defaultConsent, AssistantMount.defaultReview] = before));
  AssistantMount.keyed = true;
  assert.equal(await AssistantMount.start(), engine);
  const consent = () => engine.onConsent({ kind: "mcp", phase: "call", peerOrigin: "mcp.guthmann.estate" });
  return { pill, shown, consent };
}

// BH-014, BH-059
test("a kit without resolveMcp: every MCP consent is declined with no card, and the page says who asks for rents then", LIMIT, async (t) => {
  const page = await started(t, { runTurn });
  assert.equal(await page.consent(), "decline");
  assert.deepEqual(page.shown, []);
  assert.equal(page.pill.textContent, CLOSED);
});

// BH-057, BH-059
test("a kit without runTurn: MCP consent is declined and no client of GUTHMANN is handed out", LIMIT, async (t) => {
  const engine = { resolveMcp: client };
  const page = await started(t, engine);
  assert.equal(await page.consent(), "decline");
  assert.deepEqual(page.shown, []);
  assert.equal(page.pill.textContent, CLOSED);
  await assert.rejects(engine.resolveMcp(URL_), { message: CLOSED });
  assert.equal((await engine.resolveMcp("https://tools.example/mcp")).url, "https://tools.example/mcp");
});

// BH-014, BH-059
test("a kit with both functions: the card for GUTHMANN is shown, also after a kit that lacked one", LIMIT, async (t) => {
  await started(t, {});
  const page = await started(t, { resolveMcp: client, runTurn });
  assert.equal(await page.consent(), "allow");
  assert.equal(page.shown.length, 1);
  assert.equal(page.pill.textContent, "");
});
