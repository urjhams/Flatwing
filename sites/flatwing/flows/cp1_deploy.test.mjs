// The checkpoint review's findings on scripts/deploy/site.sh: it publishes the sites, so it must stop when a step
// fails or an argument is unknown, leave the developers' test page out, and publish only committed files.
// The script runs in a small repository of stand-ins: stub copy steps and a stub wrangler that only writes down
// how it was called. Nothing is deployed, and no network, kit or package is used.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFileSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("../../../scripts/deploy/site.sh", import.meta.url));
const LIMIT = { timeout: 120_000 };

/** A copy step that writes down that it ran, fails if FAIL names it, and writes the generated file it stands for. */
const step = (name, made) => `import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
appendFileSync(process.env.LOG, "${name}\\n");
if (process.env.FAIL === "${name}") { console.error("${name} failed"); process.exit(1); }
${made ? `mkdirSync(new URL("${dirname(made)}/", import.meta.url), { recursive: true });
writeFileSync(new URL("${made}", import.meta.url), "made");` : ""}
`;

const FILES = {
  ".gitignore": ".DS_Store\nnode_modules/\n",
  "HANDOFF.md": "notes\n",
  "sites/flatwing/.gitignore": "runtime/\njs/vendor/\nplan-reader/\n",
  "sites/flatwing/index.html": "page\n",
  "sites/flatwing/_headers": "/\n",
  "sites/flatwing/js/flats.js": "flats\n",
  "sites/flatwing/js/world/index.js": "world\n",
  "sites/flatwing/js/world/flat.js": "flat\n",
  "sites/flatwing/js/world/demo.html": "a developers' test page\n",
  "sites/flatwing/package.json": "{}\n",
  "sites/flatwing/tests/a.test.mjs": "// a test\n",
  "sites/flatwing/copy-three.mjs": step("three", "js/vendor/three.module.js"),
  "sites/flatwing/copy-plan-reader.mjs": step("plan", "plan-reader/index.js"),
  "sites/flatwing/copy-readers.mjs": step("readers", "js/vendor/ocr/made.js"),
  "sites/flatwing/copy-runtime.mjs": step("runtime", "runtime/index.js"),
  "sites/flatwing/scripts/check_deploy.mjs": step("check"),
  "sites/lindenhof/.gitignore": "runtime/\n",
  "sites/lindenhof/index.html": "page\n",
  "sites/lindenhof/copy-runtime.mjs": step("runtime", "runtime/index.js"),
  "sites/answers/.gitignore": "public/runtime/\n",
  "sites/answers/wrangler.jsonc": "{}\n",
  "sites/answers/public/index.html": "page\n",
  "sites/answers/functions/c/[code].js": "// function\n",
  "sites/answers/shared/cards.js": "// shared\n",
  "sites/answers/copy-runtime.mjs": step("runtime", "public/runtime/index.js"),
};

/** A repository with these files committed, the script in it, and the ways to run it and to change it. */
function repo(t) {
  const base = mkdtempSync(join(tmpdir(), "cp1-deploy-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, "repo"), temp = join(base, "tmp"), log = join(base, "log"), wrangler = join(base, "wrangler");
  mkdirSync(temp);
  writeFileSync(wrangler, '#!/bin/sh\necho "wrangler $*" >>"$LOG"\n', { mode: 0o755 });
  const put = (path, text) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  for (const [path, text] of Object.entries(FILES)) put(path, text);
  mkdirSync(join(root, "scripts/deploy"), { recursive: true });
  copyFileSync(SCRIPT, join(root, "scripts/deploy/site.sh"));
  // No settings of this machine: a commit needs no name or key of anyone.
  const env = {
    ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_"))),
    GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: "test", GIT_AUTHOR_EMAIL: "test@example.invalid", GIT_COMMITTER_NAME: "test", GIT_COMMITTER_EMAIL: "test@example.invalid",
    TMPDIR: temp, KIT: join(base, "kit"), WRANGLER: wrangler, LOG: log,
  };
  const git = (...args) => {
    const run = spawnSync("git", ["-C", root, ...args], { encoding: "utf8", env });
    assert.equal(run.status, 0, run.stderr);
    return run.stdout.trim();
  };
  const commit = () => {
    git("add", "-A");
    git("commit", "-q", "-m", "stand-in");
    return git("rev-parse", "HEAD");
  };
  git("init", "-q", "--template=");
  const head = commit();
  const run = (args, more = {}) => {
    rmSync(log, { force: true });
    const done = spawnSync("sh", [join(root, "scripts/deploy/site.sh"), ...args], { encoding: "utf8", timeout: 30_000, env: { ...env, ...more } });
    const lines = existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : [];
    return {
      status: done.status, stdout: done.stdout, stderr: done.stderr, said: done.stdout + done.stderr,
      steps: lines.filter((line) => !line.startsWith("wrangler ")),
      uploads: lines.filter((line) => line.startsWith("wrangler ")),
      last: done.stdout.trim().split("\n").at(-1),
    };
  };
  return { root, head, put, git, commit, run, change: (path) => appendFileSync(join(root, path), "not committed\n") };
}

const uploaded = (run, site) => {
  assert.equal(run.status, 0, run.said);
  assert.equal(run.uploads.length, 1, run.said);
  assert.match(run.uploads[0], new RegExp(`^wrangler pages deploy \\S+ --project-name ${site} --branch main$`));
};
const stopped = (run, what) => {
  assert.deepEqual(run.uploads, [], `${what}: nothing is uploaded\n${run.said}`);
  assert.notEqual(run.status, 0, `${what}: the script fails\n${run.said}`);
};

// ---- a step that fails ----
test("a failed copy of three.js, of the plan reader or of the readers stops the deploy and the staging, before any later step", LIMIT, (t) => {
  const r = repo(t);
  for (const [fail, ran] of [["three", ["three"]], ["plan", ["three", "plan"]], ["readers", ["three", "plan", "readers"]]]) {
    for (const args of [["flatwing"], ["flatwing", "--stage-only"]]) {
      const run = r.run(args, { FAIL: fail }), what = `${fail} fails, ${args.join(" ")}`;
      stopped(run, what);
      assert.deepEqual(run.steps, ran, what);
      assert.equal(run.stdout.trim(), "", `${what}: no staged folder is named`);
    }
  }
});

test("as today: the last copy step or the check stops the script when it fails, and so does the copy of another site", LIMIT, (t) => {
  const r = repo(t);
  for (const [site, fail] of [["flatwing", "runtime"], ["flatwing", "check"], ["lindenhof", "runtime"], ["answers", "runtime"]]) {
    stopped(r.run([site], { FAIL: fail }), `${fail} fails for ${site}`);
  }
});

test("as today: when every step passes they run in order, staging names the folder and a deploy uploads it", LIMIT, (t) => {
  const r = repo(t);
  const staged = r.run(["flatwing", "--stage-only"]);
  assert.equal(staged.status, 0, staged.said);
  assert.deepEqual([staged.steps, staged.uploads], [["three", "plan", "readers", "runtime", "check"], []]);
  for (const file of ["index.html", "_headers", "js/flats.js", "runtime/index.js", "js/vendor/three.module.js", "js/vendor/ocr/made.js", "plan-reader/index.js"]) assert.ok(existsSync(join(staged.last, file)), file);
  const deployed = r.run(["flatwing"]);
  uploaded(deployed, "flatwing");
  assert.deepEqual(deployed.steps, ["three", "plan", "readers", "runtime", "check"]);
  uploaded(r.run(["lindenhof"]), "lindenhof");
  uploaded(r.run(["answers"]), "answers");
});

// ---- an argument the script does not know ----
test("an unknown or extra argument stops the script with the usage line, and nothing is deployed", LIMIT, (t) => {
  const r = repo(t);
  for (const args of [
    ["flatwing", "--stage-onyl"], ["flatwing", "--dry-run"], ["flatwing", "--preview"], ["flatwing", "--stage-only=1"],
    ["flatwing", "--stage-only", "--force"], ["flatwing", "--dry-run", "--stage-only"], ["lindenhof", "stage-only"], ["answers", "--STAGE-ONLY"],
  ]) {
    const run = r.run(args), what = args.join(" ");
    stopped(run, what);
    assert.equal(run.status, 2, what);
    assert.match(run.stderr, /usage: .*flatwing\|lindenhof/, what);
  }
});

test("as today: an unknown site or no site at all gives the usage line", LIMIT, (t) => {
  const r = repo(t);
  for (const args of [[], ["nope"], ["--stage-only"]]) {
    const run = r.run(args);
    stopped(run, args.join(" "));
    assert.equal(run.status, 2);
    assert.match(run.stderr, /usage: .*flatwing\|lindenhof/);
  }
});

// ---- the developers' test page ----
test("the developers' test page js/world/demo.html is not staged, and so not published", LIMIT, (t) => {
  const run = repo(t).run(["flatwing", "--stage-only"]);
  assert.equal(run.status, 0, run.said);
  assert.ok(!existsSync(join(run.last, "js/world/demo.html")), "js/world/demo.html");
});

test("as today: the city view's own files are staged, and tests, tools and package files are not", LIMIT, (t) => {
  const run = repo(t).run(["flatwing", "--stage-only"]);
  for (const file of ["js/world/index.js", "js/world/flat.js"]) assert.ok(existsSync(join(run.last, file)), file);
  for (const file of ["tests", "scripts", "package.json", "copy-three.mjs", ".gitignore"]) assert.ok(!existsSync(join(run.last, file)), file);
});

// ---- only committed files are published ----
test("a deploy is refused while the site folder has a file that is not committed and would be published", LIMIT, (t) => {
  const cases = [
    ["an untracked note", "flatwing", (r) => r.put("sites/flatwing/notes-draft.md", "draft\n")],
    ["an untracked file with spaces, deep in the site", "flatwing", (r) => r.put("sites/flatwing/js/world/my new file.js", "x\n")],
    ["a changed page", "flatwing", (r) => r.change("sites/flatwing/index.html")],
    ["a change that is added but not committed", "flatwing", (r) => (r.change("sites/flatwing/js/flats.js"), r.git("add", "sites/flatwing/js/flats.js"))],
    ["a deleted file", "flatwing", (r) => rmSync(join(r.root, "sites/flatwing/js/flats.js"))],
    ["an untracked file while git is set to hide them", "flatwing", (r) => (r.git("config", "status.showUntrackedFiles", "no"), r.put("sites/flatwing/notes-draft.md", "draft\n"))],
    ["a changed page of Lindenhof", "lindenhof", (r) => r.change("sites/lindenhof/index.html")],
    ["an untracked file in the answers page", "answers", (r) => r.put("sites/answers/public/notes.txt", "draft\n")],
    ["a changed function of the answers site", "answers", (r) => r.change("sites/answers/functions/c/[code].js")],
    ["changed code that the answers functions share", "answers", (r) => r.change("sites/answers/shared/cards.js")],
    ["changed settings of the answers site", "answers", (r) => r.change("sites/answers/wrangler.jsonc")],
  ];
  for (const [what, site, dirty] of cases) {
    const r = repo(t);
    dirty(r);
    const run = r.run([site]);
    stopped(run, what);
    assert.notEqual(run.stderr.trim(), "", `${what}: the script says why`);
  }
});

test("as today: files that are not committed still can be staged, so they can be looked at", LIMIT, (t) => {
  const r = repo(t);
  r.put("sites/flatwing/notes-draft.md", "draft\n");
  r.change("sites/flatwing/index.html");
  const run = r.run(["flatwing", "--stage-only"]);
  assert.equal(run.status, 0, run.said);
  assert.ok(existsSync(join(run.last, "notes-draft.md")));
  assert.deepEqual(run.uploads, []);
});

test("as today: what is ignored or never published does not stop a deploy", LIMIT, (t) => {
  const r = repo(t);
  // Ignored: what the copy steps made on an earlier run, and what macOS leaves behind.
  r.run(["flatwing", "--stage-only"]);
  r.put("sites/flatwing/.DS_Store", "x");
  // Never staged: a coding tool's folder, tests, and the link to the packages that a worktree has.
  r.put("sites/flatwing/.claude/notes.json", "{}");
  r.put("sites/flatwing/tests/scratch.txt", "x");
  r.put("sites/flatwing/flows/scratch.txt", "x");
  symlinkSync(join(r.root, "scripts"), join(r.root, "sites/flatwing/node_modules"));
  // Not this site.
  r.change("HANDOFF.md");
  r.change("sites/lindenhof/index.html");
  r.put("sites/answers/public/notes.txt", "draft\n");
  uploaded(r.run(["flatwing"]), "flatwing");
  const other = repo(t);
  other.put("sites/answers/tests/scratch.txt", "x");
  other.change("sites/flatwing/index.html");
  uploaded(other.run(["answers"]), "answers");
});

test("a deploy prints the commit that it publishes", LIMIT, (t) => {
  const r = repo(t);
  const first = r.run(["flatwing"]);
  uploaded(first, "flatwing");
  assert.ok(first.said.includes(r.head.slice(0, 7)), `the commit ${r.head.slice(0, 7)} is named\n${first.said}`);
  r.change("sites/answers/public/index.html");
  const next = r.commit();
  const second = r.run(["answers"]);
  uploaded(second, "answers");
  assert.ok(second.said.includes(next.slice(0, 7)), `the commit ${next.slice(0, 7)} is named\n${second.said}`);
});

// ---- what the check's header says about deploying ----
test("the header of check_deploy.mjs says that scripts/deploy/site.sh stages and deploys", () => {
  const header = readFileSync(new URL("../scripts/check_deploy.mjs", import.meta.url), "utf8").split(/^import /m)[0];
  assert.match(header, /scripts\/deploy\/site\.sh/);
  assert.doesNotMatch(header, /Deploy the folder sites\/flatwing/);
});
