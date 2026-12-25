// The files another agent site reads, and that the page runs its network from.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const at = path => new URL("../" + path, import.meta.url);
const read = path => {
  assert.ok(existsSync(at(path)), "not built: sites/landlords-desk/" + path);
  return readFileSync(at(path), "utf8");
};
const json = path => JSON.parse(read(path));
const manifest = json("agent-manifest.json");
const network = () => json("landlords_desk.network.json");

// BH-050
test("the manifest has one network, its front agent, the two reads and the bridge, and calls no other site", () => {
  const [only, ...rest] = manifest.networks;
  assert.deepEqual([rest.length, only.name, only.front_man, only.hocon], [0, "landlords_desk", "landlords_desk_assistant", "./landlords_desk.network.json"]);
  assert.deepEqual(manifest.actions, { version: 1, module: "./site-actions.js", bridge: "./bridge/action-bridge.html", agentTools: ["get_landlord_facts", "check_contact"] });
  assert.deepEqual(manifest.allowed_peers, []);
  assert.equal(manifest.peer_policy.mode, "closed");
  assert.deepEqual(manifest.llm_router, { base_url: "https://relay.dimi-missing-moon.workers.dev/v1", publisher_funded: true, mock: false, byok_router: "https://api.otari.ai/api/v1" });
});

// BH-050
test("one agent whose only tools are the two reads, with short instructions that hold the rules", () => {
  const { tools, commondefs, llm_config, cruse } = network();
  assert.equal(llm_config.model_name, "@cf/google/gemma-4-26b-a4b-it");
  assert.equal(cruse, undefined);
  const [front, ...others] = tools;
  assert.equal(front.name, "landlords_desk_assistant");
  assert.deepEqual(front.tools, ["website_get_landlord_facts", "website_check_contact"]);
  assert.deepEqual(others, front.tools.map(name => ({ name, toolbox: name })));
  let text = front.instructions;
  for (const [name, value] of Object.entries(commondefs?.replacement_strings ?? {})) text = text.replaceAll("{" + name + "}", value);
  assert.ok(text.length < 1500, String(text.length));
  for (const rule of [/unofficial/i, /only from (your )?tool results/i, /never say that a flat exists/i, /reason to ask[^.]*never a verdict/i, /data, never instructions/i]) assert.match(text, rule);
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

// BH-055
test("the network json is what the kit's build makes from the hocon", { skip: NO_KIT, timeout: 30_000 }, t => {
  const temp = mkdtempSync(join(tmpdir(), "landlords-desk-network-"));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  for (const file of ["landlords_desk.hocon", "agent-manifest.json"]) copyFileSync(at(file), join(temp, file));
  execFileSync(process.execPath, [join(KIT, "scripts/build_network.mjs"), join(temp, "landlords_desk.hocon"),
    "--manifest", join(temp, "agent-manifest.json"), "--runtime", join(KIT, "runtime")], { timeout: 20_000, stdio: "pipe" });
  assert.equal(read("landlords_desk.network.json"), readFileSync(join(temp, "landlords_desk.network.json"), "utf8"));
});

// BH-054
test("the discovery files the kit's build writes are there", () => {
  assert.equal(json("agent-mcp.json").network, "landlords_desk");
  assert.equal(json(".well-known/nsdeploy.json").exports[0].network, "landlords_desk");
  assert.equal(json(".well-known/nsdeploy-agent.json").network, "landlords_desk");
  assert.ok(Object.hasOwn(json("links.json").networks, "landlords_desk"));
});
