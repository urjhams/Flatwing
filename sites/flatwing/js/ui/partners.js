// The partner sites, asked from the page: one object of functions, so that tests pass stand-ins.
//   ask({ domain, refs, sentence }) -> the units of the site's check_unit answer (js/ladder.js)
//   card({ code, ref }) -> the answers site's check_unit answer for one answer card
//   register({ step, group, activity }) -> the registration guide's get_requirements answer (views/after.js)
// The kit's bridge never asks for consent itself: the page shows its consent card before it calls this.

import { answers, lindenhof } from "./partner_config.js";

const LIMIT_MS = 10_000;
// Where each site of the checked list publishes its network. Never an address that a listing names.
// The public addresses of our two sites come from partner_config.js.
const LOCAL = { "lindenhof.example": "http://localhost:8081/lindenhof_homes", "answers.example": "http://localhost:8791/flatwing_answers" };
const PUBLIC = { "lindenhof.example": `${lindenhof}/lindenhof_homes`, "answers.example": `${answers}/flatwing_answers` };
// A site by another team, so its address never changes with ours.
const FIXED_ADDRESS = { "ankommen-registration.pages.dev": "https://ankommen-registration.pages.dev/registration_desk" };
/** The local addresses count only where the page itself runs on this machine (no location: the tests). */
const networkOf = (domain) => {
  const host = globalThis.location?.hostname;
  const local = !host || ["localhost", "127.0.0.1", "[::1]"].includes(host) || host.endsWith(".localhost");
  return FIXED_ADDRESS[domain] ?? (local ? LOCAL : PUBLIC)[domain];
};

/** One shared read in a hidden frame, within LIMIT_MS for all steps. Only args leave. */
async function read(domain, args, name = "check_unit") {
  const network = networkOf(domain);
  if (!network) throw new Error(`no address for ${domain}`);
  const abort = new AbortController();
  let client, timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => {
      abort.abort();
      reject(new Error("no answer in time"));
    }, LIMIT_MS);
  });
  const work = async () => {
    // The kit's runtime is copied in before serving and never committed.
    const { ActionBridgeClient, sameOriginAsset } = await import("../../runtime/action-transport.js");
    const base = network.slice(0, network.lastIndexOf("/"));
    const response = await fetch(`${base}/agent-manifest.json`, { credentials: "omit", signal: abort.signal });
    if (!response.ok) throw new Error(`the manifest answered ${response.status}`);
    const manifest = await response.json();
    abort.signal.throwIfAborted();
    client = new ActionBridgeClient(sameOriginAsset(base, manifest.actions.bridge), domain);
    await client.connect();
    const reply = await client.request("execute", { name, args, requestId: crypto.randomUUID(), slyData: {} });
    return reply;
  };
  try {
    return await Promise.race([work(), late]);
  } finally {
    clearTimeout(timer);
    client?.dispose();
  }
}

const shaped = (reply, fits) => {
  if (!fits) throw new Error("the answer has another shape");
  return reply;
};

const ask = async ({ domain, refs }) => {
  const reply = await read(domain, { refs });
  return shaped(reply, Array.isArray(reply?.units)).units;
};

const card = async ({ code, ref }) => {
  const reply = await read("answers.example", { code, ref });
  return shaped(reply, reply?.ref === ref && (reply.other_listing === true || reply.known === false
    || (reply.known === true && reply.by === "card" && typeof reply.as_of === "string" && typeof reply.answers === "object" && reply.answers !== null)));
};

const texts = (list, key) => Array.isArray(list) && list.every((entry) => typeof entry?.[key] === "string");

const register = async ({ step, group, activity }) => {
  const reply = await read("ankommen-registration.pages.dev", { step, group, activity }, "get_requirements");
  return shaped(reply, reply?.ok === true && texts(reply.sources, "title") && reply.sources.length > 0
    && (reply.applies === false || (typeof reply.deadline?.text === "string" && texts(reply.documents, "en"))));
};

export const partners = { ask, card, register };
