// node scripts/check_deploy.mjs <folder>: stops a folder that is not ready to be deployed.
// Exit 0, or exit 1 with one plain sentence. To deploy, run these in order from the repository root:
//   1. npm ci --prefix sites/flatwing --no-audit --no-fund
//   2. node sites/flatwing/copy-runtime.mjs <path to the kit>
//   3. If the partner addresses change, write them into js/ui/partner_config.js and agent-manifest.json.
//   4. npm run prepare-deploy --prefix sites/flatwing   (copies three.js and the plan reader, then checks)
//   5. Deploy the folder sites/flatwing.
import { existsSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { pageFiles } from "../copy-plan-reader.mjs";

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
  for (const file of ["js/vendor/three.module.js", "js/vendor/three.core.js"]) {
    if (!existsSync(join(folder, file))) return `The folder lacks ${file}, so run copy-three.mjs first.`;
  }
  try {
    pageFiles(join(folder, "plan-reader"));
  } catch (error) {
    return `The folder lacks ${relative(folder, error.path).split(sep).join("/")}, so run copy-plan-reader.mjs first.`;
  }
  return null;
}

const found = process.argv[2] ? await problem(process.argv[2]) : "Name the folder to check.";
if (found) {
  console.error(found);
  process.exitCode = 1;
}
