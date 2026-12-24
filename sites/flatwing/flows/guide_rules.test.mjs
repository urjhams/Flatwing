// The rules for the guide that a test can know without a model. The conversations they serve are
// tests/conversations/cases.mjs; the model plays them only in the lead's run.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { findKit } from "../tests/conversations/harness.mjs";

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const json = (path) => JSON.parse(readFileSync(at(path), "utf8"));
const MODEL = "@cf/google/gemma-4-26b-a4b-it"; // the one model the free relay takes

test("every agent uses the one model the free relay takes", () => {
  const network = json("flatwing.network.json");
  assert.equal(network.llm_config.model_name, MODEL);
  for (const agent of network.tools) assert.ok([undefined, MODEL].includes(agent.llm_config?.model_name), agent.name);
});

test("flatwing.network.json is what the kit's build makes from flatwing.hocon", (t) => {
  const kit = findKit();
  assert.ok(kit, "the challenge kit was not found, set FLATWING_KIT");
  const temp = mkdtempSync(join(tmpdir(), "flatwing-network-"));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  for (const file of ["flatwing.hocon", "agent-manifest.json"]) copyFileSync(at(file), join(temp, file));
  const skill = join(kit, "skills/agentify-website");
  execFileSync(process.execPath, [join(skill, "scripts/build_network.mjs"), join(temp, "flatwing.hocon"), "--manifest", join(temp, "agent-manifest.json"), "--runtime", join(skill, "runtime")], { timeout: 20_000, stdio: "pipe" });
  assert.equal(readFileSync(at("flatwing.network.json"), "utf8"), readFileSync(join(temp, "flatwing.network.json"), "utf8"));
});
