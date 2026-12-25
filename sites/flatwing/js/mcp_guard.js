// GUTHMANN's MCP server, held to the two reads that the page makes itself (rent_sources.js). The kit's runtime offers a
// model every tool of a server, whatever the network file lists, and sends what the model writes. So the client that the
// runtime gets for this server is this one: it names two tools and lets a call go only with arguments that the page
// would build itself, for the district of a flat on the page. No text of the model, no address and no rent can leave.
// The runtime's own consent card stands before each call (ui/assistant.js consent).
import { GUTHMANN, marketArgs, plain } from "./rent_sources.js";

const HOST = new URL(GUTHMANN).hostname;
const object = (properties) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });
const only = (value) => ({ type: typeof value === "number" ? "integer" : "string", enum: [value] });
const { rbs, recent, fields } = marketArgs("");
const TOOLS = [
  { name: "berlin_districts", description: "Berlin's districts with their ids. Call it first.", inputSchema: object({}) },
  {
    name: "market_berlin_apartments", description: "Asking rents of the district of one of the visitor's flats. No other district.",
    inputSchema: object({ rbs: only(rbs), ortsteil_id: { type: "string", pattern: "^\\d{4}$" }, recent: only(recent), fields: only(fields) }),
  },
];
const REFUSED = "Not sent. Only berlin_districts without arguments, then market_berlin_apartments for the district of one of the visitor's flats, with the values of its schema, go to GUTHMANN.";

const isHeld = (url) => {
  try {
    return new URL(url).hostname === HOST;
  } catch {
    return true; // an address that cannot be read is not let through
  }
};
const same = (args, wanted) => args !== null && typeof args === "object" && Object.keys(args).length === Object.keys(wanted).length
  && Object.entries(wanted).every(([key, value]) => args[key] === value);
const rowsOf = (text) => {
  try {
    const { data } = JSON.parse(text);
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
};

function held(client, { districts, gave }) {
  const ids = new Map(); // by name, from the server's own list
  /** The arguments as the page builds them, or null when the call is none of its two reads. */
  const built = (name, args) => {
    if (name === "berlin_districts") return args === undefined || same(args, {}) ? {} : null;
    const id = args?.ortsteil_id;
    const theirs = /^\d{4}$/.test(id) && districts().some((district) => ids.get(plain(district)) === id);
    return name === "market_berlin_apartments" && theirs && same(args, marketArgs(id)) ? marketArgs(id) : null;
  };
  return {
    url: client.url,
    listTools: async () => structuredClone(TOOLS), // the server is not asked, and its words do not reach the model
    async callTool(name, args, span) {
      const sent = built(name, args);
      if (!sent) return REFUSED;
      const text = await client.callTool(name, sent, span);
      if (name === "berlin_districts") for (const row of rowsOf(text)) ids.set(plain(row?.ortsteil_name), row?.ortsteil_id);
      gave?.(text, sent);
      return text;
    },
  };
}

/**
 * Put the guard on an engine of the kit that has just started. `districts` gives the names of the districts of the
 * visitor's flats as they are now; `gave` is told what came back.
 */
export function guardMcp(engine, page) {
  if (typeof engine.resolveMcp !== "function") return;
  const resolve = engine.resolveMcp.bind(engine);
  engine.resolveMcp = async (...args) => {
    const client = await resolve(...args);
    return isHeld(client.url) ? held(client, page) : client;
  };
}
