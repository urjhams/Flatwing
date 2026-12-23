// node scripts/check_deploy.mjs <folder>: stops a folder that is not ready to be deployed.
// Exit 0, or exit 1 with one plain sentence.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const isLocal = (host) => ["localhost", "127.0.0.1", "[::1]"].includes(host) || host.endsWith(".localhost");

async function problem(folder) {
  if (!existsSync(join(folder, "runtime"))) return "The folder has no runtime/ folder, so run copy-runtime.mjs first.";
  let config, manifest;
  try {
    config = await import(`data:text/javascript,${encodeURIComponent(readFileSync(join(folder, "js/ui/partner_config.js"), "utf8"))}`);
  } catch {
    return "The file js/ui/partner_config.js could not be read.";
  }
  const addresses = [config.lindenhof, config.answers];
  if (!addresses.every((a) => URL.canParse(a) && !isLocal(new URL(a).hostname))) return "An address in partner_config.js is empty or local.";
  try {
    manifest = JSON.parse(readFileSync(join(folder, "agent-manifest.json"), "utf8"));
  } catch {
    return "The file agent-manifest.json could not be read, so its allowed_peers are unknown.";
  }
  if (!addresses.every((a) => manifest.allowed_peers?.includes(a))) return "The allowed_peers in agent-manifest.json do not hold both partner addresses.";
  return null;
}

const found = process.argv[2] ? await problem(process.argv[2]) : "Name the folder to check.";
if (found) {
  console.error(found);
  process.exitCode = 1;
}
