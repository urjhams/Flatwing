// Slice PG-09: the real partners.ask, the one call that leaves the page for an owner's site.
// The kit's runtime is copied in only before serving, so a stand-in takes its place here. The network is
// a stand-in too: nothing is opened and nothing is sent.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { partners } from "../js/ui/partners.js";
import { CATALOG, MANIFEST, ownFile } from "./peer_stand_in.mjs";

const RUNTIME = `data:text/javascript,
export const sameOriginAsset = (base, path) => new URL(path, base + "/").href;
export class ActionBridgeClient {
  constructor(url, domain) { return globalThis.__kit.open(url, domain); }
}`;
registerHooks({
  resolve: (specifier, context, next) => (specifier.endsWith("runtime/action-transport.js") ? { url: RUNTIME, shortCircuit: true } : next(specifier, context)),
});

const UNITS = [{ ref: "WS-101", known: true, bedroom: "yard", as_of: "2026-12-22" }];
const SENTENCE = "Flat WS-101: Does the bedroom face the street or the yard?";
const ASK = { domain: "lindenhof.example", refs: ["WS-101"], sentence: SENTENCE };
const soon = async () => {
  for (let i = 0; i < 20; i++) await new Promise((done) => setImmediate(done));
};

/** A partner site behind the kit's bridge. `reply` is what its check_unit answers. */
function site(t, { reply = { units: UNITS }, status = 200, execute } = {}) {
  const seen = { fetched: [], opened: [], connected: 0, requests: [], disposed: 0 };
  const before = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    const own = ownFile(url); // the page's own directory
    if (own) return own;
    seen.fetched.push({ url: String(url), options });
    return Response.json(MANIFEST, { status });
  };
  globalThis.__kit = {
    open(url, domain) {
      seen.opened.push({ url, domain });
      return {
        connect: async () => void seen.connected++,
        request: async (type, payload) => {
          assert.ok(seen.connected, "connected before the request");
          if (type === "catalog") return structuredClone(CATALOG);
          seen.requests.push({ type, payload: structuredClone(payload) });
          return execute ? execute() : structuredClone(reply);
        },
        dispose: () => void seen.disposed++,
      };
    },
  };
  t.after(() => {
    globalThis.fetch = before;
    delete globalThis.__kit;
  });
  return seen;
}

// BH-009
test("a listed site is asked once through its bridge, and its units come back", async (t) => {
  const seen = site(t);
  assert.deepEqual(await partners.ask(ASK), UNITS);
  assert.equal(seen.fetched.length, 1);
  assert.match(seen.fetched[0].url, /\/agent-manifest\.json$/);
  assert.equal(seen.opened.length, 1);
  assert.equal(seen.opened[0].domain, "lindenhof.example");
  assert.equal(seen.opened[0].url, new URL(MANIFEST.actions.bridge, seen.fetched[0].url).href, "the bridge that the manifest names");
  assert.equal(seen.requests.length, 1);
  assert.equal(seen.requests[0].type, "execute");
  assert.equal(seen.requests[0].payload.name, "check_unit");
  assert.equal(seen.disposed, 1, "the hidden frame is gone after the answer");
});

// BH-009
test("only the flat numbers leave: no sentence, no cookies, no visitor data", async (t) => {
  const seen = site(t);
  await partners.ask({ ...ASK, budget: 1200 });
  const { args, slyData } = seen.requests[0].payload;
  assert.deepEqual(args, { refs: ["WS-101"] });
  assert.deepEqual(slyData, {});
  assert.equal(seen.fetched[0].options.credentials, "omit");
  assert.doesNotMatch(JSON.stringify([seen.fetched.map((f) => f.url), seen.requests]), /bedroom|1200/);
});

// BH-038
test("a site that is not on the checked list is never opened", async (t) => {
  const seen = site(t);
  await assert.rejects(partners.ask({ ...ASK, domain: "wohnen-beispiel.example" }));
  assert.equal(seen.fetched.length, 0);
  assert.equal(seen.opened.length, 0);
});

// BH-013
test("a manifest that does not answer, or an answer of another shape, is no answer", async (t) => {
  await t.test("manifest", async (t) => {
    const seen = site(t, { status: 503 });
    await assert.rejects(partners.ask(ASK));
    assert.equal(seen.requests.length, 0);
  });
  await t.test("shape", async (t) => {
    const seen = site(t, { reply: { unit: UNITS[0] } });
    await assert.rejects(partners.ask(ASK));
    assert.equal(seen.disposed, 1);
  });
});

// BH-013
test("a silent site is given up after 10 seconds, not before, and its frame is removed", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const seen = site(t, { execute: () => new Promise(() => {}) });
  let outcome = "waiting";
  partners.ask(ASK).then(
    () => (outcome = "answered"),
    () => (outcome = "given up"),
  );
  await soon();
  assert.equal(seen.requests.length, 1, "the request is out");
  t.mock.timers.tick(9_999);
  await soon();
  assert.equal(outcome, "waiting");
  t.mock.timers.tick(1);
  await soon();
  assert.equal(outcome, "given up");
  assert.equal(seen.disposed, 1);
  assert.equal(seen.fetched[0].options.signal.aborted, true);
});
