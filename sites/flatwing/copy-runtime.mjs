// The kit's browser runtime is never committed. Copy it in before serving or deploying:
//   node sites/flatwing/copy-runtime.mjs [path to the kit]
// The runtime handles the visitor's AI key, so only a reviewed kit commit is copied, with a runtime folder
// that holds exactly that commit's files. The old copy is removed first. The kit is only read.
import { spawnSync } from "node:child_process";
import { cpSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

// The kit commit whose runtime was reviewed. To raise it: read the kit's changes under
// skills/agentify-website/runtime since this commit, then write the new commit's hash here.
const REVIEWED = "1dea725";

const RUNTIME = "skills/agentify-website/runtime";
const kit = process.argv[2] ? resolve(process.argv[2]) : fileURLToPath(new URL("../../../agentic-web", import.meta.url));
const head = spawnSync("git", ["-C", kit, "rev-parse", "HEAD"], { encoding: "utf8" }).stdout?.trim();

if (!head?.startsWith(REVIEWED)) {
  console.error(`The kit is at commit ${head || "(unknown)"}, not at the reviewed commit ${REVIEWED}, so nothing was copied.`);
  process.exitCode = 1;
} else {
  // HEAD says nothing about the files on disk: a changed, new or ignored file would be copied too.
  // --no-optional-locks: status must not refresh the kit's index, which is a write.
  const dirty = spawnSync("git", ["-C", kit, "--no-optional-locks", "status", "--porcelain", "--ignored", "--untracked-files=all", "--", RUNTIME], { encoding: "utf8" });
  if (dirty.status !== 0 || dirty.stdout.trim()) {
    const found = dirty.status === 0 ? `has uncommitted, untracked or ignored files (${dirty.stdout.split("\n")[0].slice(3)})` : "could not be checked with git status";
    console.error(`The kit's ${RUNTIME} folder ${found}, so nothing was copied.`);
    process.exitCode = 1;
  } else {
    const target = fileURLToPath(new URL("runtime", import.meta.url));
    rmSync(target, { recursive: true, force: true });
    cpSync(resolve(kit, RUNTIME), target, { recursive: true });
  }
}
