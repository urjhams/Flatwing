// Slice PG-18: where the partners live. On a public address the two partner sites are asked at the public
// addresses of data/directory.json; on this machine the local addresses stay. The network and the kit's
// runtime are stand-ins: nothing is opened and nothing is sent.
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

const LINDENHOF = "https://lindenhof-2zx.pages.dev";
const ANSWERS = "https://answers-8o0.pages.dev";
const CARD = { ref: "WS-103", known: false };

/** A page on `hostname`, with a stand-in network and bridge. Lists every address asked for. */
function visit(t, hostname) {
  const seen = { fetched: [], opened: [] };
  const before = { fetch: globalThis.fetch, location: globalThis.location };
  globalThis.location = { hostname };
  globalThis.fetch = async (url) => {
    const own = ownFile(url); // the page's own directory
    if (own) return own;
    seen.fetched.push(String(url));
    return Response.json(MANIFEST);
  };
  globalThis.__kit = {
    open(url, domain) {
      seen.opened.push(url);
      return { connect: async () => {}, request: async (type) => (type === "catalog" ? structuredClone(CATALOG) : domain === "answers-8o0.pages.dev" ? { ...CARD } : { units: [] }), dispose() {} };
    },
  };
  t.after(() => {
    globalThis.fetch = before.fetch;
    if (before.location === undefined) delete globalThis.location;
    else globalThis.location = before.location;
    delete globalThis.__kit;
  });
  return seen;
}

// BH-009
test("on a public address Lindenhof is asked at its public address", async (t) => {
  const seen = visit(t, "flatwing.pages.dev");
  await assert.doesNotReject(partners.ask({ domain: "lindenhof.example", refs: ["WS-101"] }));
  assert.deepEqual(seen.fetched, [`${LINDENHOF}/agent-manifest.json`]);
  assert.deepEqual(seen.opened, [`${LINDENHOF}/bridge/action-bridge.html`]);
});

// BH-029
test("on a public address an answer card is asked at the public address of the answer cards", async (t) => {
  const seen = visit(t, "flatwing.pages.dev");
  await assert.doesNotReject(partners.card({ code: "FW-7K2M", ref: "WS-103" }));
  assert.deepEqual(seen.fetched, [`${ANSWERS}/agent-manifest.json`]);
  assert.deepEqual(seen.opened, [`${ANSWERS}/bridge/action-bridge.html`]);
});

for (const host of ["localhost", "127.0.0.1", "flatwing.localhost"]) {
  test(`on ${host} the local addresses are asked, never the public ones`, async (t) => {
    const seen = visit(t, host);
    await assert.doesNotReject(partners.ask({ domain: "lindenhof.example", refs: ["WS-101"] }));
    await assert.doesNotReject(partners.card({ code: "FW-7K2M", ref: "WS-103" }));
    assert.deepEqual(seen.fetched, ["http://localhost:8081/agent-manifest.json", "http://localhost:8791/agent-manifest.json"]);
  });
}
