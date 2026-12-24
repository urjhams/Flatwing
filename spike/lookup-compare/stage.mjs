// node spike/lookup-compare/stage.mjs [folder]: copies the comparison page and what it imports into one folder that any
// static file server can serve, and prints the folder.
import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const FILES = [
  "spike/lookup-compare/index.html", "spike/lookup-compare/compare.js", "spike/lookup-compare/compare.css",
  "sites/flatwing/js/streets.js", "sites/flatwing/data/baked/streets.json",
];

export function stage(target) {
  for (const file of FILES) {
    mkdirSync(join(target, dirname(file)), { recursive: true });
    cpSync(join(ROOT, file), join(target, file));
  }
  writeFileSync(join(target, "package.json"), '{"type":"module"}\n');
  writeFileSync(join(target, "index.html"), '<!doctype html><meta name="referrer" content="no-referrer"><meta http-equiv="refresh" content="0; url=spike/lookup-compare/">\n');
  return target;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) console.log(stage(resolve(process.argv[2] ?? join(tmpdir(), "lookup-compare"))));
