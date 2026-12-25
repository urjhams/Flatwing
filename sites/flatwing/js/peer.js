// The one way to ask another site (docs/agent/CONTRACTS.md, "Directory and peer client"). It takes a line of the
// directory, never an address from a listing or a reply, and it is called only after the visitor agreed: the kit's
// bridge asks nobody for consent. What comes back is data. It is cut and cleaned here, before the page or a model sees it.
import { addressOf, isDate } from "./directory.js";

const LIMIT_MS = 10_000; // for everything
const MANIFEST_BYTES = 64 * 1024;
const MOST = { text: 600, list: 50, depth: 6, all: 8_000 };

/** The first `most` characters, never half of a pair. */
const cut = (text, most) => text.slice(0, most).replace(/\p{Cs}$/u, "");
const size = (value) => JSON.stringify(value).length;

/** Text without control characters, at most 600 characters. A text that has the form of a date but is none is null. */
function cleanText(text) {
  const plain = cut(text.slice(0, MOST.text * 4).replace(/\p{Cf}+/gu, "").replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, " "), MOST.text);
  return /^\d{4}-\d{2}-\d{2}(?:T[\d:.Z+-]*)?$/.test(plain) && !isDate(plain) ? null : plain;
}

/**
 * A reply as the page may use it: texts of 600 characters, lists of 50, 6 levels, 8,000 characters as JSON. What goes
 * past a limit is left out.
 */
export function clean(reply) {
  let left = MOST.all;
  /** The value, or undefined when there is no room for it any more. */
  const walk = (value, level) => {
    let kept = null; // what is neither text, a number, yes or no, a list nor a plain object
    if (typeof value === "string") {
      kept = cleanText(value);
      // A quote or a backslash takes two characters in JSON, so the room is measured there.
      while (kept && size(kept) > left) kept = cut(kept, kept.length - Math.max(1, Math.ceil((size(kept) - left) / 2)));
    } else if (typeof value === "boolean" || Number.isFinite(value)) kept = value;
    else if (value !== null && typeof value === "object" && level <= MOST.depth) return inside(value, level);
    if (size(kept) > left) return undefined;
    left -= size(kept);
    return kept;
  };
  const inside = (value, level) => {
    if (left < 2) return undefined;
    left -= 2;
    const list = Array.isArray(value), kept = list ? [] : {};
    for (const key of (list ? [...value.slice(0, MOST.list).keys()] : Object.keys(value).slice(0, MOST.list))) {
      if (!list && !/^(?!__proto__$)[\w-]{1,60}$/.test(key)) continue;
      const before = left;
      left -= list ? 1 : size(key) + 2; // the comma, the name and its colon
      const item = left > 0 ? walk(value[key], level + 1) : undefined;
      if (item === undefined) {
        left = before;
        break;
      }
      kept[key] = item;
    }
    return kept;
  };
  return walk(reply, 1) ?? null;
}

/** The manifest's text, up to the limit. A longer one is not read to its end. */
async function shortText(response) {
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let text = "", bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    bytes += value.byteLength;
    if (bytes > MANIFEST_BYTES) {
      reader.cancel().catch(() => {});
      throw new Error("the manifest is too long");
    }
    text += decoder.decode(value, { stream: true });
  }
}

/** A refusal with a sentence of ours for the visitor (`says`). Nothing was executed. */
function notShared(line) {
  const says = `${line.name} does not share this read. Nothing about your flat was sent.`;
  return Object.assign(new Error(says), { says });
}

/** Whether the read, as the site's bridge describes it, changes nothing, takes what we send and needs no more. */
function fits(offer, args) {
  const { properties, required = [] } = offer?.inputSchema ?? {};
  return offer?.effect === "read" && offer.availability !== "top-level"
    && Array.isArray(required) && required.every((key) => Object.hasOwn(args, key))
    && Object.keys(args).every((key) => Object.hasOwn(properties ?? {}, key));
}

/**
 * One shared read of the site of a directory line, in a hidden frame. Only `args` leave, and only once the site's own
 * catalog says that the read is one and needs nothing else.
 */
export async function askPeer(line, read, args) {
  if (!line?.agent) throw new Error("this site cannot be asked");
  const address = addressOf(line);
  const base = address.slice(0, address.lastIndexOf("/")), name = address.slice(base.length + 1);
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
    const { ActionBridgeClient, sameOriginAsset } = await import("../runtime/action-transport.js");
    const response = await fetch(`${base}/agent-manifest.json`, { credentials: "omit", redirect: "error", signal: abort.signal });
    if (!response.ok) throw new Error(`the manifest answered ${response.status}`);
    const { networks, actions } = JSON.parse(await shortText(response));
    if (!Array.isArray(networks) || !networks.some((one) => one?.name === name) || actions?.version !== 1) throw new Error("the manifest is not the one of this network");
    if (!Array.isArray(actions.agentTools) || !actions.agentTools.includes(read)) throw notShared(line);
    const bridge = sameOriginAsset(base, actions.bridge);
    abort.signal.throwIfAborted();
    client = new ActionBridgeClient(bridge, line.domain);
    await client.connect();
    const catalog = await client.request("catalog");
    if (!Array.isArray(catalog) || !fits(catalog.find((one) => one?.name === read), args)) throw notShared(line);
    abort.signal.throwIfAborted();
    return clean(await client.request("execute", { name: read, args, requestId: crypto.randomUUID(), slyData: {} }));
  };
  try {
    return await Promise.race([work(), late]);
  } finally {
    clearTimeout(timer);
    client?.dispose();
  }
}
