// Fix round 2 of the product page: the reply an agent hands over is marked like a pasted one, the deploy check
// holds the manifest and the policy to the partner addresses, and the copied runtime is a reviewed one.
// The folders and the git program are small stand-ins built here; no checkout is read or written.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { registerActions } from "../agents/site-actions.js";
import { connect } from "../agents/page_link.js";
import { checkFlat, createState } from "../js/ui/store.js";
import { originOf } from "./peer_stand_in.mjs";
import { takeAllPlans } from "./plans_taken.mjs";
import { READERS } from "./reader_files.mjs";

takeAllPlans(); // these tests are about flats whose bedroom question is open

const SITE = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(SITE, path), "utf8");
const [lindenhof, answers, guide, desk] = ["landlord", "answers", "guide", "desk"].map(originOf);
const PARTNERS = [lindenhof, answers, guide, desk];

function temporary(t) {
  const root = mkdtempSync(join(tmpdir(), "flatwing-fix2-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

function put(root, path, text = "export {};\n") {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}

// ---- note_reply ----
function noteReply(t, reply) {
  let state = createState();
  connect({ get: () => state, update: (next) => (state = next) });
  t.after(() => connect(null));
  const actions = new Map();
  registerActions({ register: (a) => actions.set(a.name, a) });
  const flat = () => state.flats.find((f) => f.id === "marzahn");
  return { run: () => actions.get("note_reply").execute({ flat: "marzahn", fact: "side", reply }), flat, state: () => state };
}

// BH-035
test("an unclear reply that asks for money before a viewing is refused and still marked on the page", async (t) => {
  const reply = "Bitte überweisen Sie die Kaution vor der Besichtigung.";
  const call = noteReply(t, reply);
  const out = await call.run();
  assert.equal(out.ok, false);
  assert.ok(out.signs.length + out.ask.length > 0);
  assert.doesNotMatch(out.reason, /nothing changed/i);
  assert.match(out.reason, /marked on the page/);
  assert.deepEqual(call.flat().replies.map((r) => [r.words, r.clear]), [[reply, false]]);
  const shown = JSON.stringify(checkFlat(call.flat()));
  assert.ok(shown.includes("Kaution vor der Besichtigung"), shown);
  assert.equal(call.state().history.length, 1, "one step, so Undo takes it back");
  assert.equal(call.flat().got?.side, undefined, "no answer is taken from it");
});

// BH-012
test("an unclear reply with no sign and no question is refused and changes nothing", async (t) => {
  const call = noteReply(t, "Rufen Sie mich an");
  const before = call.state();
  const out = await call.run();
  assert.equal(out.ok, false);
  assert.match(out.reason, /nothing changed/);
  assert.equal(call.state().flats, before.flats);
  assert.equal(call.state().history, before.history);
});

// ---- the partner addresses ----
/** The directives of the policy that _headers sends for one path. */
function policy(path) {
  const block = read("_headers").split(/^(?=\/)/m).find((part) => part.split("\n")[0].trim() === path);
  const line = /Content-Security-Policy: (.+)/.exec(block)[1];
  return Object.fromEntries(line.split(";").map((part) => part.trim().split(/\s+/)).map(([name, ...values]) => [name, values]));
}

test("the committed manifest, directory.json and the policy name the same partner origins", () => {
  // changed by plan C of 2026-12-25: GUTHMANN's MCP server is allowed too. It is a public source, no partner, and never framed
  assert.deepEqual(JSON.parse(read("agent-manifest.json")).allowed_peers, [...PARTNERS, "https://mcp.guthmann.estate"]);
  for (const path of ["/", "/index.html"]) {
    const csp = policy(path);
    assert.deepEqual(csp["frame-src"].filter((source) => source !== "'self'"), PARTNERS);
    for (const partner of PARTNERS) assert.ok(csp["connect-src"].includes(partner), `connect-src ${partner}`);
  }
});

/** A folder to deploy with the committed manifest, addresses and policy, or with what is given instead. */
function folder(t, { config = read("data/directory.json"), manifest = read("agent-manifest.json"), headers = read("_headers") } = {}) {
  const root = temporary(t);
  put(root, "index.html", "<!doctype html>");
  put(root, "data/directory.json", config);
  put(root, "agent-manifest.json", manifest);
  put(root, "404.html", "");
  if (headers !== null) put(root, "_headers", headers);
  for (const path of ["runtime/action-transport.js", "js/vendor/three.module.js", "js/vendor/three.core.js", ...READERS.map((r) => r.to)]) put(root, path);
  // The files of the plan step, as the page reaches them.
  for (const path of ["ui/plan_step.js", "ui/plan_step.css", "sheet/read_sheet.js", "sheet/ocr.js", "pdf/read_pdf.js"]) put(root, `plan-reader/${path}`);
  return root;
}

const check = (root) => spawnSync(process.execPath, [join(SITE, "scripts/check_deploy.mjs"), root], { encoding: "utf8", timeout: 20_000 });

function stopsOnHeaders(root) {
  const run = check(root);
  const said = (run.stdout + run.stderr).trim();
  assert.equal(run.status, 1, said);
  assert.equal(said.split("\n").length, 1, `one sentence, not: ${said}`);
  assert.match(said, /^[A-Z].*_headers.*\.$/);
}

test("the committed manifest and policy pass the deploy check", (t) => {
  const run = check(folder(t));
  assert.equal(run.status, 0, run.stdout + run.stderr);
});

const moved = (text) => text.replaceAll(lindenhof, "https://lindenhof.pages.dev").replaceAll("answers-8o0.pages.dev", "answers.pages.dev");

test("new partner addresses pass only when the policy names them too", (t) => {
  const changed = { config: moved(read("data/directory.json")), manifest: moved(read("agent-manifest.json")) };
  stopsOnHeaders(folder(t, changed));
  const run = check(folder(t, { ...changed, headers: moved(read("_headers")) }));
  assert.equal(run.status, 0, run.stdout + run.stderr);
});

test("a policy that lacks one partner in connect-src or frame-src, or has none for the page, is stopped", async (t) => {
  const headers = read("_headers");
  const without = (directive, origin) => headers.replace(new RegExp(`(${directive} [^;]*?) ${origin.replaceAll(".", "\\.")}`, "g"), "$1");
  const cases = {
    "no _headers": null,
    "no policy for /": headers.replace(/^\/\n.*\n/m, ""),
    "connect-src without Lindenhof": without("connect-src", lindenhof),
    "connect-src without the answer cards": without("connect-src", answers),
    "frame-src without Lindenhof": without("frame-src", lindenhof),
    "frame-src without the answer cards": without("frame-src", answers),
  };
  for (const [name, text] of Object.entries(cases)) {
    await t.test(name, (t) => {
      assert.notEqual(text, headers);
      stopsOnHeaders(folder(t, { headers: text }));
    });
  }
});

// ---- the copied runtime ----
const REVIEWED = "1dea725bfd77e2a6cdeca13eea3547ad7672fabe";

/** copy-runtime.mjs run on a stand-in kit, with a git program that says the kit is at `head` (null: it fails). */
function copy(t, head) {
  const root = temporary(t);
  cpSync(join(SITE, "copy-runtime.mjs"), join(root, "site/copy-runtime.mjs"), { recursive: true });
  put(root, "kit/skills/agentify-website/runtime/index.js");
  put(root, "bin/git", `#!/bin/sh\ncase "$*" in *" status "*) exit 0;; esac\necho "$@" > "${root}/asked"\n${head ? `echo ${head}` : "exit 128"}\n`);
  chmodSync(join(root, "bin/git"), 0o755);
  const run = spawnSync(process.execPath, [join(root, "site/copy-runtime.mjs"), join(root, "kit")], {
    encoding: "utf8", timeout: 20_000, env: { ...process.env, PATH: `${join(root, "bin")}${delimiter}${process.env.PATH}` },
  });
  return { root, run, said: (run.stdout + run.stderr).trim(), copied: existsSync(join(root, "site/runtime/index.js")) };
}

test("the runtime is copied from a kit at the reviewed commit", (t) => {
  const { root, run, said, copied } = copy(t, REVIEWED);
  assert.equal(run.status, 0, said);
  assert.ok(copied);
  assert.equal(readFileSync(join(root, "asked"), "utf8").trim(), `-C ${join(root, "kit")} rev-parse HEAD`);
});

test("a kit at another commit, or one git cannot read, is refused in one sentence and nothing is copied", async (t) => {
  for (const head of ["f".repeat(40), null]) {
    await t.test(String(head), (t) => {
      const { run, said, copied } = copy(t, head);
      assert.equal(run.status, 1, said);
      assert.equal(said.split("\n").length, 1, said);
      assert.match(said, /^[A-Z].*\.$/);
      assert.ok(said.includes(REVIEWED), said);
      if (head) assert.ok(said.includes(head), said);
      assert.equal(copied, false);
    });
  }
});
