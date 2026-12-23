// three.js is not tracked: it comes from the package, at the version in package.json. Copy it in before serving or deploying:
//   npm ci --prefix sites/flatwing --no-audit --no-fund && node sites/flatwing/copy-three.mjs
import { cpSync } from "node:fs";
import { fileURLToPath } from "node:url";

for (const [from, to] of [["build/three.module.js", "three.module.js"], ["build/three.core.js", "three.core.js"], ["LICENSE", "LICENSE.three.txt"]]) {
  cpSync(fileURLToPath(new URL(`node_modules/three/${from}`, import.meta.url)), fileURLToPath(new URL(`js/vendor/${to}`, import.meta.url)));
}
