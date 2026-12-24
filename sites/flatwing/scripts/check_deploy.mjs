// node scripts/check_deploy.mjs <folder>: stops a folder that is not ready to be deployed.
// Exit 0, or exit 1 with one plain sentence. To deploy, run these in order from the repository root:
//   1. npm ci --prefix sites/flatwing --no-audit --no-fund
//   2. node sites/flatwing/copy-runtime.mjs <path to the kit>
//   3. If the partner addresses change, write them into js/ui/partner_config.js, agent-manifest.json and
//      _headers (connect-src and frame-src of both "/" and "/index.html").
//   4. npm run prepare-deploy --prefix sites/flatwing   (copies three.js and the plan reader, then checks)
//   5. Deploy the folder sites/flatwing.
import { existsSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { pageFiles } from "../copy-plan-reader.mjs";

const isLocal = (host) => ["localhost", "127.0.0.1", "[::1]"].includes(host) || host.endsWith(".localhost");

/** The directives of the policy that _headers sends for "/", by name; none without such a policy. */
function pagePolicy(headers) {
  const block = headers.split(/^(?=\/)/m).find((part) => part.split("\n")[0].trim() === "/");
  const line = /Content-Security-Policy: (.+)/.exec(block ?? "")?.[1] ?? "";
  return Object.fromEntries(line.split(";").map((part) => part.trim().split(/\s+/)).map(([name, ...sources]) => [name, sources]));
}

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
  // A folder with a page or a _headers file needs the policy that lets the page reach both partners.
  const headers = join(folder, "_headers");
  if (existsSync(headers) || existsSync(join(folder, "index.html"))) {
    const policy = existsSync(headers) ? pagePolicy(readFileSync(headers, "utf8")) : {};
    const reached = (name) => addresses.every((a) => policy[name]?.includes(new URL(a).origin));
    if (!reached("connect-src") || !reached("frame-src")) return 'The file _headers has no policy for "/" whose connect-src and frame-src hold both partner addresses of partner_config.js.';
    const router = manifest.llm_router;
    if (router?.publisher_funded && !policy["connect-src"]?.includes(new URL(router.base_url).origin)) return 'The file _headers has no policy for "/" whose connect-src holds the free relay of agent-manifest.json.';
  }
  for (const file of ["js/vendor/three.module.js", "js/vendor/three.core.js"]) {
    if (!existsSync(join(folder, file))) return `The folder lacks ${file}, so run copy-three.mjs first.`;
  }
  try {
    pageFiles(join(folder, "plan-reader"));
  } catch (error) {
    return `The folder lacks ${relative(folder, error.path).split(sep).join("/")}, so run copy-plan-reader.mjs first.`;
  }
  // Without it the host serves index.html for every unknown path, where the policy of _headers does not apply.
  if (!existsSync(join(folder, "404.html"))) return "The folder lacks 404.html, so an unknown path would show the page without its policy.";
  return null;
}

const found = process.argv[2] ? await problem(process.argv[2]) : "Name the folder to check.";
if (found) {
  console.error(found);
  process.exitCode = 1;
}
