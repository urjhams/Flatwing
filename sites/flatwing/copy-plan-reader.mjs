// The page loads the floor plan step from ./plan-reader/, which is not tracked. Copy it in before serving or deploying:
//   node sites/flatwing/copy-plan-reader.mjs
import { cpSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { join, posix } from "node:path";
import { fileURLToPath } from "node:url";

// What the page asks for by name: the step (js/ui/dom.js) and its style (js/ui/plan.js).
const ENTRIES = ["ui/plan_step.js", "ui/plan_step.css"];
// The readers of a sheet's words and of a PDF, for when a file is chosen (js/ui/read_file.js). The page does not import
// that module yet. ponytail: scripts/check_deploy.mjs does not look for these; move them into ENTRIES once it does.
const READS = ["sheet/read_sheet.js", "sheet/ocr.js", "pdf/read_pdf.js"];
const IMPORT = /^\s*(?:import|export)\s(?:[^;'"]*?\sfrom\s*)?["'](\.[^"']+)["']/gm;

/** Every file under `root` the page can reach, from the entries along their imports. Throws when one is not there. */
export function pageFiles(root, entries = ENTRIES) {
  const found = new Set(entries);
  for (const file of found) {
    const text = readFileSync(join(root, file), "utf8");
    for (const [, path] of text.matchAll(IMPORT)) found.add(posix.join(posix.dirname(file), path));
  }
  return [...found];
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const from = fileURLToPath(new URL("../../packages/plan-reader/", import.meta.url));
  const to = fileURLToPath(new URL("plan-reader/", import.meta.url));
  const files = pageFiles(from, [...ENTRIES, ...READS]);
  rmSync(to, { recursive: true, force: true });
  for (const file of files) cpSync(join(from, file), join(to, file));
}
