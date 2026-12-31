// Slice PG-18: a deploy replaces addresses in data/directory.json, and scripts/check_deploy.mjs
// <folder> stops a folder that would reach no partner. The folders are small ones built here.
//
//   <folder>/runtime/                 the kit's runtime, copied in before the deploy
//   <folder>/data/directory.json      the public addresses, each on its own line
//   <folder>/agent-manifest.json      allowed_peers holds the partner addresses
//   exit 0, or exit 1 with one plain sentence
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CATALOG, MANIFEST } from "./peer_stand_in.mjs";
import { READERS } from "./reader_files.mjs";

const RUNTIME = `data:text/javascript,
export const sameOriginAsset = (base, path) => new URL(path, base + "/").href;
export class ActionBridgeClient {
  constructor(url, domain) { return globalThis.__kit.open(url, domain); }
}`;
const CONFIG = new URL("../data/directory.json", import.meta.url);
const SCRIPT = fileURLToPath(new URL("../scripts/check_deploy.mjs", import.meta.url));
const OTHER = { lindenhof: "https://lindenhof.pages.dev", answers: "https://answers.pages.dev" };

const LINDENHOF = "https://lindenhof-2zx.pages.dev";
const ANSWERS = "https://answers-8o0.pages.dev";
const GUIDE = "https://ankommen-registration.pages.dev";
const DESK = "https://landlords-desk.pages.dev";
const SOURCE = "https://mcp.guthmann.estate"; // plan C of 2026-12-25: the MCP server that the agent market_rents names
const CARD = { ref: "WS-103", known: false };

/** A page on `hostname`, with a stand-in network and bridge. Lists every address asked for. */
function visit(t, hostname) {
  const seen = { fetched: [], opened: [] };
  const before = { fetch: globalThis.fetch, location: globalThis.location };
  globalThis.location = { hostname };
  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/data/directory.json")) return new Response(replaced(OTHER.lindenhof, OTHER.answers));
    seen.fetched.push(String(url));
    return Response.json(MANIFEST);
  };
  globalThis.__kit = {
    open(url, domain) {
      seen.opened.push(url);
      return { connect: async () => {}, request: async (type) => (type === "catalog" ? structuredClone(CATALOG) : domain === "answers.pages.dev" ? { ...CARD } : { units: [] }), dispose() {} };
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

const written = () => (existsSync(CONFIG) ? readFileSync(CONFIG, "utf8") : "");

/** The repository's directory with other addresses in it, as a deploy writes it. The answers site's domain is its address. */
const replaced = (lindenhof, answers) => written().replaceAll(LINDENHOF, lindenhof).replaceAll(ANSWERS, answers).replaceAll(new URL(ANSWERS).host, answers.startsWith("https:") ? new URL(answers).hostname : "answers.pages.dev");

registerHooks({
  resolve: (specifier, context, next) => (specifier.endsWith("runtime/action-transport.js") ? { url: RUNTIME, shortCircuit: true } : next(specifier, context)),
});

test("the repository holds the two public addresses, each once and on its own line", () => {
  const lines = written().split("\n");
  const own = [LINDENHOF, ANSWERS].map((address) => lines.filter((line) => line.includes(address)));
  assert.deepEqual(own.map((found) => found.length), [1, 1], "one line for each address");
  assert.notEqual(own[0][0], own[1][0]);
});

test("the page asks the addresses that the deploy wrote into directory.json", async (t) => {
  const seen = visit(t, "flatwing.pages.dev");
  const { partners } = await import("../js/ui/partners.js");
  await assert.doesNotReject(partners.ask({ domain: "lindenhof.example", refs: ["WS-101"] }));
  await assert.doesNotReject(partners.card({ code: "FW-7K2M", ref: "WS-103" }));
  assert.deepEqual(seen.fetched, [`${OTHER.lindenhof}/agent-manifest.json`, `${OTHER.answers}/agent-manifest.json`]);
});

/** A folder as it would be deployed; `runtime: false` leaves the kit's runtime out. */
function folder(t, { runtime = true, lindenhof = LINDENHOF, answers = ANSWERS, peers = [lindenhof, answers, GUIDE, DESK, SOURCE] } = {}) {
  const root = mkdtempSync(join(tmpdir(), "flatwing-deploy-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "data"), { recursive: true });
  writeFileSync(join(root, "data/directory.json"), replaced(lindenhof, answers));
  writeFileSync(join(root, "agent-manifest.json"), JSON.stringify({ allowed_peers: peers }, null, 2));
  writeFileSync(join(root, "404.html"), "");
  for (const file of ["js/vendor/three.module.js", "js/vendor/three.core.js", "plan-reader/ui/plan_step.js", "plan-reader/ui/plan_step.css", "plan-reader/sheet/read_sheet.js", "plan-reader/sheet/ocr.js", "plan-reader/pdf/read_pdf.js", ...READERS.map((r) => r.to)]) {
    mkdirSync(join(root, file, ".."), { recursive: true });
    writeFileSync(join(root, file), "");
  }
  if (runtime) {
    mkdirSync(join(root, "runtime"));
    writeFileSync(join(root, "runtime/action-transport.js"), "export {};\n");
  }
  return root;
}

const check = (root) => spawnSync(process.execPath, [SCRIPT, root], { encoding: "utf8", timeout: 20_000 });

function passes(root) {
  const run = check(root);
  assert.equal(run.status, 0, run.stdout + run.stderr);
}

const EM_DASH = String.fromCharCode(8212);

function stops(root, about) {
  const run = check(root);
  const said = (run.stdout + run.stderr).trim();
  assert.equal(run.status, 1, said);
  assert.equal(said.split("\n").length, 1, `one sentence, not: ${said}`);
  assert.match(said, /^[A-Z].*\.$/, "a plain sentence");
  assert.ok(!said.includes(EM_DASH) && !said.includes("Error:"), said);
  assert.match(said, about);
}

test("a folder with the runtime, two public addresses and both allowed peers passes", (t) => {
  passes(folder(t));
  passes(folder(t, OTHER));
});

test("a folder without runtime/ is stopped", (t) => stops(folder(t, { runtime: false }), /runtime/i));

test("an empty or a local address in directory.json is stopped", async (t) => {
  const bad = ["", "http://localhost:8081", "http://127.0.0.1:8081", "http://lindenhof.localhost:8081"];
  for (const address of bad) {
    for (const key of ["lindenhof", "answers"]) {
      await t.test(`${key}: "${address}"`, (t) => {
        const root = folder(t, { [key]: address, peers: [LINDENHOF, ANSWERS, GUIDE, DESK, SOURCE, address] });
        stops(root, /directory\.json.*"page" must be/);
      });
    }
  }
});

test("allowed_peers without both partner addresses is stopped", async (t) => {
  const cases = { none: [], "only Lindenhof": [LINDENHOF, GUIDE, DESK, SOURCE], "only the answer cards": [ANSWERS, GUIDE, DESK, SOURCE] };
  for (const [name, peers] of Object.entries(cases)) {
    await t.test(name, (t) => stops(folder(t, { peers }), /allowed_peers/));
  }
  await t.test("the old addresses after a deploy changed them", (t) => stops(folder(t, { ...OTHER, peers: [LINDENHOF, ANSWERS, GUIDE, DESK, SOURCE] }), /allowed_peers/));
});
