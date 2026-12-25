// What a site of the directory serves, for the tests that put a stand-in behind the kit's bridge.
import { readFileSync } from "node:fs";

/** data/directory.json as it is committed. */
export const DIRECTORY = JSON.parse(readFileSync(new URL("../data/directory.json", import.meta.url), "utf8"));
/** The public origin of the site of this kind. */
export const originOf = (kind) => new URL(DIRECTORY.find((line) => line.kind === kind).page).origin;

const INPUTS = { check_unit: ["refs", "code", "ref"], get_requirements: ["step", "group", "activity"] };
export const MANIFEST = {
  networks: DIRECTORY.map(({ page }) => ({ name: page.slice(page.lastIndexOf("/") + 1) })),
  actions: { version: 1, bridge: "bridge/action-bridge.html", agentTools: Object.keys(INPUTS) },
};
/** What the bridge answers to "catalog": both reads, with the inputs that Flatwing may send. */
export const CATALOG = Object.entries(INPUTS).map(([name, keys]) => ({
  name, effect: "read", availability: "bridge", inputSchema: { type: "object", properties: Object.fromEntries(keys.map((key) => [key, { type: "string" }])) },
}));
/** The page's own directory file, or undefined for every other address. */
export const ownFile = (url) => (String(url).endsWith("/data/directory.json") ? Response.json(DIRECTORY) : undefined);
