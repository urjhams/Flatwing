// GUTHMANN's MCP server, held to the two reads that the page makes itself (rent_sources.js). The kit's runtime offers a
// model every tool of a server, whatever the network file lists, and sends what the model writes. So the client that the
// runtime gets for this server is this one: it names two tools and lets a call go only with arguments that the page
// would build itself, for the district of a flat on the page. No text of the model, no address and no rent can leave.
// Of an answer the model gets only what the page reads too, named numbers, dates and ids: never the server's own words.
// The runtime's own consent card stands before each call (ui/assistant.js consent).
import { DISTRICTS } from "./berlin.js";
import { noteSent } from "./went_out.js";
import { GUTHMANN, marketArgs, plain, readDistricts, readMarket, reasonOf } from "./rent_sources.js";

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
      if (name === "market_berlin_apartments") noteSent("GUTHMANN", "a public source"); // the model's call, after the visitor's yes
      let given;
      try {
        const text = await client.callTool(name, sent, span);
        if (name === "berlin_districts") {
          const data = readDistricts(text, [...DISTRICTS, ...districts()]);
          for (const row of data) ids.set(plain(row.ortsteil_name), row.ortsteil_id);
          given = JSON.stringify({ success: true, data });
        } else given = JSON.stringify(readMarket(text, sent.ortsteil_id));
      } catch (error) {
        given = reasonOf(error); // the server's error can hold any text too
      }
      gave?.(given, sent);
      return given;
    },
  };
}

/** What the page says where the guard cannot be put on the kit's engine. */
export const MCP_CLOSED = "The assistant cannot ask GUTHMANN here, so asking rents are only asked by the page's own button in the rent check.";

/**
 * Put the guard on an engine of the kit that has just started. `districts` gives the names of the districts of the
 * visitor's flats as they are now; `gave` is told what came back. With `closed` no client of GUTHMANN is handed out.
 * False when there is nothing to put it on: the page then declines every MCP consent (ui/assistant.js).
 */
export function guardMcp(engine, page) {
  if (typeof engine.resolveMcp !== "function") return false;
  const resolve = engine.resolveMcp.bind(engine);
  engine.resolveMcp = async (...args) => {
    const client = await resolve(...args);
    if (!isHeld(client.url)) return client;
    if (page.closed) throw new Error(MCP_CLOSED);
    return held(client, page);
  };
  return true;
}
