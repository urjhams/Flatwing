// The files another agent site reads, and that the page runs its network from.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const at = path => new URL(`../${path}`, import.meta.url);
function read(path) {
  assert.ok(existsSync(at(path)), `not built: sites/spree-heat/${path}`);
  return readFileSync(at(path), "utf8");
}
const json = path => JSON.parse(read(path));
const manifest = () => json("agent-manifest.json");
const networkName = () => manifest().networks[0].name;
const network = () => json(`${networkName()}.network.json`);

test("the manifest's front agent is in the network", () => {
  const { front_man: front, hocon } = manifest().networks[0];
  assert.equal(hocon, `./${networkName()}.network.json`);
  const [first] = network().tools;
  assert.equal(first.name, front);
  assert.ok(first.instructions.includes("Spree Heat"));
  read(`${networkName()}.hocon`);
});

/** The kit's skill folder, beside this repository or beside a folder above it (a git worktree sits deeper). */
function kitSkill() {
  for (let folder = at("."); ; folder = new URL("../", folder)) {
    const skill = fileURLToPath(new URL("../agentic-web/skills/agentify-website", folder));
    if (existsSync(skill)) return skill;
    if (folder.pathname === "/") return null;
  }
}

const KIT = kitSkill();
const NO_KIT = !KIT && "the challenge kit (agentic-web) is not beside the repository";

test("the network json is what the kit's build makes from the hocon", { skip: NO_KIT, timeout: 30_000 }, t => {
  const temp = mkdtempSync(join(tmpdir(), "spree-heat-network-"));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const [hocon, built] = [`${networkName()}.hocon`, `${networkName()}.network.json`];
  for (const file of [hocon, "agent-manifest.json"]) copyFileSync(at(file), join(temp, file));
  execFileSync(process.execPath, [join(KIT, "scripts/build_network.mjs"), join(temp, hocon),
    "--manifest", join(temp, "agent-manifest.json"), "--runtime", join(KIT, "runtime")], { timeout: 20_000, stdio: "pipe" });
  assert.equal(read(built), readFileSync(join(temp, built), "utf8"));
});

test("the agent's rules promise nothing that this page does not do", () => {
  const rules = network().commondefs.replacement_strings.grounding_rules;
  assert.doesNotMatch(rules, /done on this site's own page/);
  assert.match(rules, /The page shows each building's kind of heating and whether it is running or has a fault\./);
  assert.match(rules, /You cannot report a fault\./);
});

test("every tool an agent lists exists, and every action is a tool of the network", () => {
  const { tools } = network();
  const names = new Set(tools.map(tool => tool.name));
  for (const tool of tools) for (const used of tool.tools ?? []) assert.ok(names.has(used), used);
  assert.deepEqual(manifest().actions.agentTools, ["building_status"]);
  assert.equal(tools.find(tool => tool.name === "website_building_status")?.toolbox, "website_building_status");
  assert.ok(tools[0].tools.includes("website_building_status"));
});

test("the manifest names the actions and the bridge, and the bridge names the shared module", () => {
  const { actions } = manifest();
  assert.equal(actions.module, "./site-actions.js");
  assert.equal(actions.bridge, "./bridge/action-bridge.html");
  read("bridge/action-bridge.html");
  const bridge = json("bridge/agent-manifest.json");
  assert.deepEqual(bridge.networks.map(each => each.name), [networkName()]);
  assert.equal(bridge.actions.module, "./bridge-actions.js");
});

test("the discovery files the kit's build writes are there", () => {
  assert.equal(json("agent-mcp.json").network, networkName());
  assert.equal(json(".well-known/nsdeploy.json").exports[0].network, networkName());
  assert.equal(json(".well-known/nsdeploy-agent.json").network, networkName());
  assert.ok(Object.hasOwn(json("links.json").networks, networkName()));
});

/** The headers that Cloudflare Pages would send for a path, from _headers. */
function headersFor(path) {
  const headers = {};
  let applies = false;
  for (const line of read("_headers").split("\n")) {
    if (!line.trim()) continue;
    if (!/^\s/.test(line)) applies = line.trim() === path;
    else if (applies) {
      const [key, ...value] = line.trim().split(":");
      headers[key.toLowerCase()] = value.join(":").trim();
    }
  }
  return headers;
}

test("_headers lets every site read the agent files and keeps the sandbox worker closed", () => {
  for (const file of ["/agent-manifest.json", `/${networkName()}.network.json`, "/links.json", "/agent-mcp.json",
    "/.well-known/nsdeploy.json", "/.well-known/nsdeploy-agent.json"]) {
    assert.equal(headersFor(file)["access-control-allow-origin"], "*", file);
  }
  const policy = headersFor("/runtime/sandbox-worker.js")["content-security-policy"] ?? "";
  for (const rule of ["default-src 'none'", "script-src blob:", "connect-src 'none'", "worker-src 'none'"]) {
    assert.ok(policy.includes(rule), rule);
  }
  assert.doesNotMatch(read("_headers"), /x-frame-options|frame-ancestors/i);
});
