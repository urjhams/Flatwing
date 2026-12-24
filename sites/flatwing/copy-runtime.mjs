// The kit's browser runtime is never committed. Copy it in before serving or deploying:
//   node sites/flatwing/copy-runtime.mjs [path to the kit]
// The runtime handles the visitor's AI key, so only a reviewed kit commit is copied, with a runtime folder
// that holds exactly that commit's files. The old copy is removed first. The kit is only read.
import { spawnSync } from "node:child_process";
import { cpSync, realpathSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// The kit commit whose runtime was reviewed. To raise it: read the kit's changes under
// skills/agentify-website/runtime since this commit, then write the new commit's hash here.
const REVIEWED = "1dea725bfd77e2a6cdeca13eea3547ad7672fabe";

const RUNTIME = "skills/agentify-website/runtime";

/**
 * Why code of the kit may not be copied or run: it is not at the reviewed commit, or one of these folders does not
 * hold exactly that commit's files. The start of a sentence, which the caller ends; null when all is as reviewed.
 */
export function kitFault(kit, folders) {
  const head = spawnSync("git", ["-C", kit, "rev-parse", "HEAD"], { encoding: "utf8" }).stdout?.trim();
  if (head !== REVIEWED) return `The kit is at commit ${head || "(unknown)"}, not at the reviewed commit ${REVIEWED}`;
  // HEAD says nothing about the files on disk: a changed, new or ignored file would be taken too.
  // --no-optional-locks: status must not refresh the kit's index, which is a write.
  for (const folder of folders) {
    const dirty = spawnSync("git", ["-C", kit, "--no-optional-locks", "status", "--porcelain", "--ignored", "--untracked-files=all", "--", folder], { encoding: "utf8" });
    if (dirty.status === 0 && !dirty.stdout.trim()) continue;
    const found = dirty.status === 0 ? `has uncommitted, untracked or ignored files (${dirty.stdout.split("\n")[0].slice(3)})` : "could not be checked with git status";
    return `The kit's ${folder} folder ${found}`;
  }
  return null;
}

// Imported, this file only lends its check. Run, it copies. realpath: node resolves links in import.meta.url only.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const kit = process.argv[2] ? resolve(process.argv[2]) : fileURLToPath(new URL("../../../agentic-web", import.meta.url));
  const fault = kitFault(kit, [RUNTIME]);
  if (fault) {
    console.error(`${fault}, so nothing was copied.`);
    process.exitCode = 1;
  } else {
    const target = fileURLToPath(new URL("runtime", import.meta.url));
    rmSync(target, { recursive: true, force: true });
    cpSync(resolve(kit, RUNTIME), target, { recursive: true });
  }
}
