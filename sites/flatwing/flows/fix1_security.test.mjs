// Fix round 1 of the product page, the security findings: a key is kept only when its provider is known, the reply
// an agent hands over is confirmed by the visitor, and the page that holds the key sends a Content-Security-Policy.
// runtime/index.js and runtime/ui.js are stand-ins: the kit's runtime is not part of the repository.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { registerActions } from "../agents/site-actions.js";
import { connect } from "../agents/page_link.js";
import { originOf } from "./peer_stand_in.mjs";
import { createState } from "../js/ui/store.js";

const module = (code) => `data:text/javascript,${encodeURIComponent(code)}`;
let ui = "";
let visit = 0;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.endsWith("runtime/index.js")) return { url: module("export const boot = (...args) => globalThis.__boot(...args);"), shortCircuit: true };
    if (specifier.endsWith("runtime/ui.js")) return { url: module(`// ${visit}\n${ui}`), shortCircuit: true };
    const found = next(specifier, context);
    return specifier.includes("assistant.js?") ? { ...found, url: `${found.url.split("?")[0]}?fix1=${visit}` } : found;
  },
});

const FAILING = 'throw new Error("the file did not arrive");';
const KNOWS_ONE = 'export const providerForApiKey = (key) => key.startsWith("otk_") ? { router: "https://provider.example/v1", model: "a-model" } : null;';
const KEY = "otk_sample-not-a-real-key";

const stubGlobals = (t, globals) => {
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
};

/** A fresh assistant, with what the browser keeps and what the runtime was booted with. */
async function fresh(t, runtimeUi) {
  visit++;
  ui = runtimeUi;
  const kept = new Map();
  const boots = [];
  const storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) };
  stubGlobals(t, {
    sessionStorage: storage,
    localStorage: storage,
    document: { URL: import.meta.url, querySelector: () => null },
    __boot: async (...args) => (boots.push(args), { engine: { mockLLM: false } }),
  });
  // start() writes into #agent-app.
  globalThis.document.querySelector = (selector) => (selector === "#agent-app" ? {} : null);
  const { AssistantMount } = await import("../js/ui/assistant.js?fix1");
  return { AssistantMount, kept, boots };
}

// BH-031
test("when the kit's list of providers cannot be loaded, no key is kept and nothing starts", async (t) => {
  const { AssistantMount, kept, boots } = await fresh(t, FAILING);
  const said = await AssistantMount.useKey(KEY);
  assert.equal(said, "The assistant could not load, so your key was not saved.");
  assert.deepEqual([...kept], []);
  assert.deepEqual(boots, []);
  assert.equal(AssistantMount.keyed, false);
});

// BH-031
test("a key of no known provider is not stored", async (t) => {
  const { AssistantMount, kept, boots } = await fresh(t, KNOWS_ONE);
  assert.match(await AssistantMount.useKey("zz-sample-not-a-real-key"), /Nothing was saved/);
  assert.deepEqual([...kept], []);
  assert.deepEqual(boots, []);
});

// BH-031
test("a key of a known provider is kept with that provider's router only", async (t) => {
  const { AssistantMount, kept, boots } = await fresh(t, KNOWS_ONE);
  await AssistantMount.useKey(KEY);
  assert.equal(kept.get("nsweb-byok-router"), "https://provider.example/v1");
  assert.equal(boots[0][1].router, "https://provider.example/v1");
});

// ---- note_reply ----
class Element {
  constructor(tag) { Object.assign(this, { tag, children: [], handlers: {}, textContent: "", returnValue: "" }); }
  append(...nodes) { for (const node of nodes) { node.parent = this; this.children.push(node); } }
  setAttribute() {}
  addEventListener(name, handler) { this.handlers[name] = handler; }
  click() { this.handlers.click(); }
  showModal() {}
  close(value) { this.returnValue = value; this.handlers.close(); }
  remove() { this.parent.children = this.parent.children.filter((child) => child !== this); }
  focus() {}
  all(tag) { return this.children.flatMap((child) => [...(child.tag === tag ? [child] : []), ...child.all(tag)]); }
}

const REPLY = "zum Hof";
const realTimeout = setTimeout; // taken before any test can mock it
/** An answer that never comes fails the test instead of hanging it. */
async function within(promise, ms = 1000) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, fail) => (timer = realTimeout(() => fail(new Error(`the confirmation gave no answer within ${ms} ms`)), ms)))]);
  } finally {
    clearTimeout(timer);
  }
}

async function agentCallsNoteReply(t, args) {
  const { AssistantMount } = await fresh(t, KNOWS_ONE);
  const body = new Element("body");
  stubGlobals(t, { document: { URL: "https://flatwing.example/", body, activeElement: {}, createElement: (tag) => new Element(tag) } });
  let state = createState();
  connect({ get: () => state, update: (next) => (state = next) });
  t.after(() => connect(null));
  const actions = new Map();
  registerActions({ register: (a) => actions.set(a.name, a) });
  const action = actions.get("note_reply");
  const before = state;
  const item = { action: "note_reply", origin: "https://flatwing.example", effect: action.effect, arguments: args };
  // The kit's ActionRegistry: confirm first, run only on a yes.
  const run = async () => ((await AssistantMount.review([item])) ? action.execute(args) : null);
  return { action, body, run, changed: () => state !== before };
}

// BH-014
test("note_reply is confirmed by the visitor, who sees the reply: a no records nothing", async (t) => {
  const call = await agentCallsNoteReply(t, { flat: "marzahn", fact: "side", reply: REPLY });
  assert.equal(call.action.effect, "irreversible", "the kit asks before a website_* tool only for this effect");
  const answer = call.run();
  const [dialog] = call.body.all("dialog");
  assert.ok(dialog.all("dd").some((dd) => dd.textContent === REPLY), "the reply is in the dialog, word for word");
  dialog.all("button")[1].click();
  assert.equal(await within(answer), null);
  assert.equal(call.changed(), false);
});

// BH-011
test("note_reply runs after the visitor's yes", async (t) => {
  const call = await agentCallsNoteReply(t, { flat: "marzahn", fact: "side", reply: REPLY });
  const answer = call.run();
  call.body.all("button")[0].click();
  assert.notEqual((await within(answer)).ok, false);
  assert.equal(call.changed(), true);
});

test("note_reply for a flat that is not there is refused without a dialog", async (t) => {
  const call = await agentCallsNoteReply(t, { flat: "made-up", fact: "side", reply: REPLY });
  await assert.rejects(within(call.run()), /no such flat/);
  assert.deepEqual(call.body.all("dialog"), []);
  assert.equal(call.changed(), false);
});

// ---- the policy of the page ----
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

/** The directives of the Content-Security-Policy that _headers sends for one path. */
function policy(path) {
  const block = read("_headers").split(/^(?=\/)/m).find((part) => part.split("\n")[0].trim() === path);
  const line = /Content-Security-Policy: (.+)/.exec(block ?? "")?.[1];
  assert.ok(line, `a Content-Security-Policy for ${path}`);
  return Object.fromEntries(line.split(";").map((part) => part.trim().split(/\s+/)).map(([name, ...values]) => [name, values]));
}

// BH-031
test("the page that holds the visitor's key sends a policy that lets through what it loads", () => {
  const importMap = /<script type="importmap">([\s\S]*?)<\/script>/.exec(read("index.html"))[1];
  const hash = `'sha256-${createHash("sha256").update(importMap).digest("base64")}'`;
  for (const path of ["/", "/index.html"]) {
    const csp = policy(path);
    assert.deepEqual(csp["default-src"], ["'self'"]);
    assert.deepEqual(csp["script-src"], ["'self'", hash], "no inline or foreign script; the import map by its hash");
    for (const partner of ["landlord", "answers"].map(originOf)) {
      assert.ok(csp["connect-src"].includes(partner), `connect-src ${partner}`);
      assert.ok(csp["frame-src"].includes(partner), `frame-src ${partner}`);
    }
    for (const host of ["https://gdi.berlin.de", "https://v6.bvg.transport.rest", "https://api.otari.ai", "https://api.anthropic.com"]) {
      assert.ok(csp["connect-src"].includes(host), `connect-src ${host}`);
    }
  }
});
