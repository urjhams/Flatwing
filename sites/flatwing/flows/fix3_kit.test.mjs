// Fix round 3: the kit copy. A reviewed HEAD is not enough, the runtime folder on disk must hold only that
// commit's files, and an old copy must not survive a new one. The git program and the folders are stand-ins built
// here; no checkout is read or written.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SITE = fileURLToPath(new URL("..", import.meta.url));
const REVIEWED = "1dea725bfd77e2a6cdeca13eea3547ad7672fabe";
const RUNTIME = "skills/agentify-website/runtime";

function put(root, path, text = "export {};\n") {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}

const files = (folder) => readdirSync(folder, { recursive: true }).sort();

/** copy-runtime.mjs on a stand-in kit at the reviewed commit, with an old copy in place. git status prints `status`. */
function copy(t, { status = "", fails = false } = {}) {
  const root = mkdtempSync(join(tmpdir(), "flatwing-fix3-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  cpSync(join(SITE, "copy-runtime.mjs"), join(root, "site/copy-runtime.mjs"), { recursive: true });
  put(root, "kit/" + RUNTIME + "/index.js");
  put(root, "site/runtime/old.js");
  put(root, "status", status);
  put(root, "bin/git", `#!/bin/sh
echo "$@" >> "${root}/asked"
case "$*" in *" status "*) cat "${root}/status"; exit ${fails ? 128 : 0};; esac
echo ${REVIEWED}
`);
  chmodSync(join(root, "bin/git"), 0o755);
  const before = files(join(root, "kit"));
  const run = spawnSync(process.execPath, [join(root, "site/copy-runtime.mjs"), join(root, "kit")], {
    encoding: "utf8", timeout: 20_000, env: { ...process.env, PATH: `${join(root, "bin")}${delimiter}${process.env.PATH}` },
  });
  assert.deepEqual(files(join(root, "kit")), before, "the kit is only read");
  return {
    run,
    said: (run.stdout + run.stderr).trim(),
    asked: readFileSync(join(root, "asked"), "utf8"),
    kit: join(root, "kit"),
    copy: existsSync(join(root, "site/runtime")) ? files(join(root, "site/runtime")) : [],
  };
}

test("a clean runtime folder replaces the old copy: no old file survives", (t) => {
  const { run, said, asked, kit, copy: kept } = copy(t);
  assert.equal(run.status, 0, said);
  assert.deepEqual(kept, ["index.js"]);
  const line = asked.split("\n").find((one) => one.includes(" status "));
  assert.ok(line.startsWith(`-C ${kit} --no-optional-locks status `), line);
  assert.match(line, / --porcelain .*--ignored .*--untracked-files=all -- skills\/agentify-website\/runtime$/);
});

test("changed, untracked or ignored runtime files, or a status git cannot give, are refused in one sentence", async (t) => {
  const cases = {
    changed: { status: ` M ${RUNTIME}/byok.js\n` },
    untracked: { status: `?? ${RUNTIME}/extra.js\n` },
    ignored: { status: `!! ${RUNTIME}/.env.js\n` },
    "status fails": { fails: true },
  };
  for (const [name, git] of Object.entries(cases)) {
    await t.test(name, (t) => {
      const { run, said, copy: kept } = copy(t, git);
      assert.equal(run.status, 1, said);
      assert.equal(said.split("\n").length, 1, said);
      assert.match(said, /^The kit's .*, so nothing was copied\.$/);
      if (git.status) assert.ok(said.includes(git.status.slice(3).trim()), said);
      assert.deepEqual(kept, ["old.js"], "nothing is copied");
    });
  }
});
