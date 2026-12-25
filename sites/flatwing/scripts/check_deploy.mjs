// node scripts/check_deploy.mjs <folder>: stops a folder that is not ready to be deployed.
// Exit 0, or exit 1 with one plain sentence. To deploy, run these in order from the repository root:
//   1. npm ci --prefix sites/flatwing --no-audit --no-fund
//   2. node sites/flatwing/copy-runtime.mjs <path to the kit>
//   3. If data/directory.json changed: node sites/flatwing/scripts/build_directory.mjs
//      (it writes _headers, agent-manifest.json and links.json; this check runs its --check)
//   4. npm run prepare-deploy --prefix sites/flatwing   (copies three.js and the plan reader, then checks)
//   5. Deploy the folder sites/flatwing.
import { existsSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { pageFiles } from "../copy-plan-reader.mjs";
import { differences } from "./build_directory.mjs";

/** The directives of the policy that _headers sends for "/", by name; none without such a policy. */
function pagePolicy(headers) {
  const block = headers.split(/^(?=\/)/m).find((part) => part.split("\n")[0].trim() === "/");
  const line = /Content-Security-Policy: (.+)/.exec(block ?? "")?.[1] ?? "";
  return Object.fromEntries(line.split(";").map((part) => part.trim().split(/\s+/)).map(([name, ...sources]) => [name, sources]));
}

function problem(folder) {
  if (!existsSync(join(folder, "runtime"))) return "The folder has no runtime/ folder, so run copy-runtime.mjs first.";
  if (!existsSync(join(folder, "agent-manifest.json"))) return "The file agent-manifest.json could not be read, so its allowed_peers are unknown.";
  // The page asks only the sites of data/directory.json, and only where its files let it reach them.
  let other;
  try {
    other = differences(folder);
  } catch (error) {
    return error.message;
  }
  if (other.includes("agent-manifest.json")) return "The allowed_peers in agent-manifest.json do not fit data/directory.json, so run build_directory.mjs.";
  // A folder with a page or a _headers file needs the policy that lets the page reach these sites.
  const headers = join(folder, "_headers");
  if (existsSync(headers) || existsSync(join(folder, "index.html"))) {
    const policy = existsSync(headers) ? pagePolicy(readFileSync(headers, "utf8")) : {};
    if (!policy["frame-src"] || other.includes("_headers")) return 'The file _headers has no policy for "/" whose connect-src and frame-src fit data/directory.json, so run build_directory.mjs.';
    const router = JSON.parse(readFileSync(join(folder, "agent-manifest.json"), "utf8")).llm_router;
    if (router?.publisher_funded && !policy["connect-src"]?.includes(new URL(router.base_url).origin)) return 'The file _headers has no policy for "/" whose connect-src holds the free relay of agent-manifest.json.';
  }
  if (other.length) return `The file ${other[0]} does not fit data/directory.json, so run build_directory.mjs.`;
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

const found = process.argv[2] ? problem(process.argv[2]) : "Name the folder to check.";
if (found) {
  console.error(found);
  process.exitCode = 1;
}
