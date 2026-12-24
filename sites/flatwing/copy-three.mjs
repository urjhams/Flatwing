// three.js is not tracked: it comes from the package, at the version in package.json. Copy it in before serving or deploying:
//   npm ci --prefix sites/flatwing --no-audit --no-fund && node sites/flatwing/copy-three.mjs
// The minified files are taken: 179 kB gzipped instead of 395. They keep the names that the import map of index.html and
// scripts/check_deploy.mjs know, so the first one has to import the second by that name.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const from = (file) => fileURLToPath(new URL(`node_modules/three/${file}`, import.meta.url)), to = (file) => fileURLToPath(new URL(`js/vendor/${file}`, import.meta.url));
const parts = readFileSync(from("build/three.module.min.js"), "utf8").split('"./three.core.min.js"');
if (parts.length < 2) throw new Error("three.module.min.js does not import ./three.core.min.js any more: look at the new version of three.js.");

mkdirSync(to("."), { recursive: true });
writeFileSync(to("three.module.js"), parts.join('"./three.core.js"'));
cpSync(from("build/three.core.min.js"), to("three.core.js"));
cpSync(from("LICENSE"), to("LICENSE.three.txt"));
