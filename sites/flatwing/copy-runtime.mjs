// The kit's browser runtime is never committed. Copy it in before serving or deploying:
//   node sites/flatwing/copy-runtime.mjs [path to the kit]
// The runtime handles the visitor's AI key, so only a reviewed kit commit is copied. The kit is only read.
import { spawnSync } from "node:child_process";
import { cpSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

// The kit commit whose runtime was reviewed. To raise it: read the kit's changes under
// skills/agentify-website/runtime since this commit, then write the new commit's hash here.
const REVIEWED = "1dea725";

const kit = process.argv[2] ? resolve(process.argv[2]) : fileURLToPath(new URL("../../../agentic-web", import.meta.url));
const head = spawnSync("git", ["-C", kit, "rev-parse", "HEAD"], { encoding: "utf8" }).stdout?.trim();

if (head?.startsWith(REVIEWED)) cpSync(resolve(kit, "skills/agentify-website/runtime"), fileURLToPath(new URL("runtime", import.meta.url)), { recursive: true });
else {
  console.error(`The kit is at commit ${head || "(unknown)"}, not at the reviewed commit ${REVIEWED}, so nothing was copied.`);
  process.exitCode = 1;
}
