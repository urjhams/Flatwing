// The assistant below the buildings: the page mounts the kit's runtime, so the published agent
// files run on the page itself. The document and the runtime are small stand-ins here.
// The kit's runtime is never loaded and nothing is sent.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

const SITE = new URL("../", import.meta.url).href;
const STAND_IN = "export const boot = (...args) => globalThis.standInBoot(...args);";
registerHooks({
  resolve: (specifier, context, next) => specifier === "./runtime/index.js"
    ? { url: `data:text/javascript,${encodeURIComponent(STAND_IN)}`, shortCircuit: true }
    : next(specifier, context),
});

const LIMIT = { timeout: 5000 };
const html = readFileSync(new URL("index.html", SITE), "utf8");
const section = html.match(/<section id="assistant"[\s\S]*?<\/section>/)?.[0] ?? "";
const RUNTIME_GREETING = "Hello. Ask me anything about this site.";
const GREETING = "I can tell you whether the heating works in a building we supply. Give me the building code.";

let visits = 0;
/** A visitor opens the page: a fresh copy of site.js boots the stand-in runtime. */
async function visit({ engine = { byokKey: "sk-sample" }, broken = false, answer = false } = {}) {
  const status = { textContent: "" };
  const message = { textContent: RUNTIME_GREETING };
  const body = {};
  const booted = [];
  const reviewed = [];
  const input = { focus() { globalThis.document.activeElement = input; } };
  globalThis.document = {
    body, activeElement: body,
    querySelector: selector => ({ "#assistant-status": status, "#ns-msgs .ns-msg.bot": message, "#ns-input": input })[selector] ?? null,
  };
  globalThis.window = globalThis;
  engine.onActionConfirm = async items => { reviewed.push(items); return answer; };
  globalThis.standInBoot = async (...args) => {
    booted.push(args);
    if (broken) throw new Error("runtime/index.js is missing");
    return { engine };
  };
  const { AssistantMount } = await import(`${SITE}site.js?visit=${++visits}`);
  return { status, message, body, input, engine, booted, reviewed, AssistantMount };
}

test("the page mounts the assistant below the buildings, with the slots the runtime needs", LIMIT, () => {
  assert.ok(section, "index.html has no assistant section");
  assert.ok(html.indexOf('<section id="assistant"') > html.lastIndexOf("</article>"), "below the buildings");
  assert.match(section, /id="assistant-status" role="status"/);
  assert.match(section, /id="agent-app"/);
  for (const slot of ["header", "chat", "agents", "settings"]) assert.match(section, new RegExp(`data-ns-slot="${slot}"`), slot);
  assert.match(html, /<script type="module" src="site\.js"><\/script>/);
  assert.match(section, /go to the LLM provider you choose/);
});

test("the runtime starts from the site's own folder, and with a key the visitor is greeted", LIMIT, async () => {
  const site = await visit();
  assert.deepEqual(site.booted, [["#agent-app", { originUrl: SITE, sandboxWorkerUrl: `${SITE}runtime/sandbox-worker.js` }]]);
  assert.equal(site.status.textContent, "Assistant connected to this page.");
  assert.equal(site.message.textContent, GREETING);
  assert.deepEqual(site.AssistantMount.DIALOGS, {});
});

test("without a key of their own the visitor is told to add one, and gets no greeting", LIMIT, async () => {
  for (const byokKey of [undefined, "", "demo"]) {
    const site = await visit({ engine: { byokKey } });
    assert.equal(site.status.textContent, "Assistant needs your AI provider key. Add it in AI model settings below.");
    assert.equal(site.message.textContent, RUNTIME_GREETING);
  }
});

test("no key is asked for when the model is a mock or the publisher pays", LIMIT, async () => {
  for (const engine of [{ mockLLM: true }, { publisherFundedLLM: true }]) {
    const site = await visit({ engine });
    assert.equal(site.status.textContent, "Assistant connected to this page.");
  }
});

test("a runtime that cannot load leaves a plain sentence, and the page stays usable", LIMIT, async t => {
  t.mock.method(console, "error", () => {});
  const site = await visit({ broken: true });
  assert.equal(site.status.textContent, "The assistant could not load. You can still use the page directly.");
  assert.equal(await site.AssistantMount.start(), null);
});

test("the runtime's own dialog decides, and focus goes back to the chat", LIMIT, async () => {
  for (const answer of [true, false]) {
    const site = await visit({ answer });
    const items = [{ action: "something", origin: "https://partner.example", effect: "irreversible", arguments: {} }];
    assert.equal(await site.engine.onActionConfirm(items), answer);
    assert.deepEqual(site.reviewed, [items]);
    assert.equal(globalThis.document.activeElement, site.input);
    const elsewhere = {};
    globalThis.document.activeElement = elsewhere;
    await site.engine.onActionConfirm(items);
    assert.equal(globalThis.document.activeElement, elsewhere);
  }
});
