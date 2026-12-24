// The page's free path: a typed question reaches the assistant without a key, through the project's free relay.
// The real js/ui/dom.js runs on a stand-in document; the kit's runtime is a stand-in too, so no model is called
// and nothing is sent. Not proven here: the look, and a real call of the relay from a browser.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const RELAY = "https://relay.dimi-missing-moon.workers.dev";
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

// ---- the configuration ----
test("the manifest sends a visitor without a key to the free relay, and their own key elsewhere", () => {
  assert.deepEqual(JSON.parse(read("agent-manifest.json")).llm_router, {
    base_url: `${RELAY}/v1`, publisher_funded: true, mock: false, byok_router: "https://api.otari.ai/api/v1",
  });
});

test("both policy blocks of _headers let the page reach the relay", () => {
  const lines = read("_headers").split("\n").filter((line) => line.includes("default-src 'self'"));
  assert.equal(lines.length, 2);
  for (const line of lines) assert.ok(/connect-src ([^;]*)/.exec(line)[1].split(" ").includes(RELAY), line);
});

test("a deploy folder whose policy does not reach the relay is stopped", { timeout: 20_000 }, (t) => {
  const site = fileURLToPath(new URL("../", import.meta.url));
  const root = mkdtempSync(join(tmpdir(), "flatwing-free-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const file of ["js/ui/partner_config.js", "agent-manifest.json", "_headers", "404.html"]) cpSync(join(site, file), join(root, file), { recursive: true });
  for (const file of ["runtime/action-transport.js", "js/vendor/three.module.js", "js/vendor/three.core.js", "plan-reader/ui/plan_step.js", "plan-reader/ui/plan_step.css"]) {
    mkdirSync(join(root, file, ".."), { recursive: true });
    writeFileSync(join(root, file), "");
  }
  const check = () => spawnSync(process.execPath, [join(site, "scripts/check_deploy.mjs"), root], { encoding: "utf8", timeout: 10_000 });
  const whole = check();
  assert.equal(whole.status, 0, whole.stderr);
  writeFileSync(join(root, "_headers"), read("_headers").replaceAll(` ${RELAY}`, ""));
  const short = check();
  assert.equal(short.status, 1);
  assert.match(short.stderr, /^The file _headers .*relay.*\.\n$/);
});
