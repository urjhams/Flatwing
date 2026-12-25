// The kit's browser runtime is never committed. Copy it in before serving or deploying:
//   node sites/landlords-desk/copy-runtime.mjs [path to the kit]
import { cpSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const kit = process.argv[2] ? resolve(process.argv[2]) : fileURLToPath(new URL("../../../agentic-web", import.meta.url));
cpSync(resolve(kit, "skills/agentify-website/runtime"), fileURLToPath(new URL("runtime", import.meta.url)), { recursive: true });
