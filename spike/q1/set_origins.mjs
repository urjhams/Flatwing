// Points the sites at each other's addresses and rebuilds flatwing and lindenhof.
//   node set_origins.mjs <flatwing-origin> <lindenhof-origin> <answers-origin>
//   node set_origins.mjs      (local: http://127.0.0.1:8080 http://localhost:8081 http://localhost:8791)
// The answers site names no origin, so nothing in it changes.
// Another copy of the kit: AGENTIC_WEB=/path/to/agentic-web
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const here = import.meta.dirname;
const kit = process.env.AGENTIC_WEB || path.resolve(here, "../../../agentic-web");
const LOCAL = ["http://127.0.0.1:8080", "http://localhost:8081", "http://localhost:8791"];
const given = process.argv.slice(2);
if (given.length && given.length !== 3) throw new Error("Give three origins (flatwing, lindenhof, answers), or none for the local ones.");
const [flatwing, lindenhof, answers] = given.length ? given : LOCAL;
for (const origin of [flatwing, lindenhof, answers]) {
  if (!origin || !/^https?:$/.test(new URL(origin).protocol) || new URL(origin).origin !== origin) {
    throw new Error("Give origins with no path and no final slash, such as https://a.example https://b.example https://c.example");
  }
}
if (new Set([flatwing, lindenhof, answers]).size !== 3) throw new Error("The three sites need three different origins.");

const change = (file, edit) => {
  const full = path.join(here, "flatwing", file);
  writeFileSync(full, edit(readFileSync(full, "utf8")));
};
// The network URL is in the agent's tools and in link_labels, and in askOwner's config.
const url = text => {
  const pattern = /https?:\/\/[^\/"\s]+(?=\/lindenhof_homes")/g;
  if (!pattern.test(text)) throw new Error("No partner URL found.");
  return text.replace(pattern, () => lindenhof);
};
change("flatwing.hocon", url);
change("partner-config.js", text => {
  const pattern = /https?:\/\/[^\/"\s]+(?=\/flatwing_answers")/g;
  if (!pattern.test(text)) throw new Error("No answers URL found.");
  return url(text).replace(pattern, () => answers);
});
change("agent-manifest.json", text => JSON.stringify({ ...JSON.parse(text), allowed_peers: [lindenhof] }, null, 2) + "\n");
// Nothing names the flatwing origin: Lindenhof shares check_unit with "*". A list of exact
// callerOrigins in lindenhof/bridge/bridge-actions.js would be rewritten here.

for (const [site, network] of [["lindenhof", "lindenhof_homes"], ["flatwing", "flatwing"]]) {
  const folder = path.join(here, site);
  execFileSync(process.execPath, [
    path.join(kit, "skills/agentify-website/scripts/build_network.mjs"),
    path.join(folder, `${network}.hocon`), "--manifest", path.join(folder, "agent-manifest.json"),
  ], { stdio: "inherit" });
}
console.log(`flatwing ${flatwing} asks lindenhof ${lindenhof} and answers ${answers}`);
