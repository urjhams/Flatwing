// The one way to ask another site (docs/agent/CONTRACTS.md, "Directory and peer client"). It takes a line of the
// directory, never an address from a listing or a reply, and it is called only after the visitor agreed: the kit's
// bridge asks nobody for consent. What comes back is data. It is cut and cleaned here, before the page or a model sees it.
import { addressOf, isDate } from "./directory.js";
import { RENT_UNIT } from "./rent_questions.js";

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
 * A reply as the page may use it: texts of 600 characters, lists of 50, 6 levels, `all` (8,000) characters as JSON. What
 * goes past a limit is left out.
 */
export function clean(reply, all = MOST.all) {
  let left = all;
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

// What the page shows of each read, or gives the model (js/ui/partners.js, js/ladder.js, cardSaid in js/ui/store.js).
// 1 is a text, a number or yes or no. { list, room } is a list and its share of the 8,000 characters. What a field is read
// by or comes from stands first, so that the cut takes it last.
const list = (of, room = MOST.all) => ({ list: of, room });
const SOURCE = { url: 1, date: 1 };
const QUOTES = list({ source: 1, date: 1, words: 1 }, 1_400);
/** What only the owner can say about the rent, from a site or a card: a year, yes or no, the id of an exception. */
const RENT = Object.fromEntries(Object.values(RENT_UNIT).map(([field]) => [field, 1]));
/** An owner's agent's answer to a question or about a claim (contract "Owner agent's answer"). */
const OWNER = { ref: 1, known: 1, answer: 1, condition: 1, rule: 1, question: 1, statement: 1, kind: 1, onward: { by: 1, as_of: 1 }, by: 1, as_of: 1 };
const USED = {
  answer_question: OWNER,
  answer_claim: OWNER,
  check_unit: {
    ref: 1, known: 1, other_listing: 1, by: 1, as_of: 1, trial: 1, answers: { side: 1, cats: 1, offer: 1, heat: 1, ...RENT },
    units: list({ ref: 1, known: 1, as_of: 1, bedroom: 1, floor: 1, pets: 1, viewings: 1, ...RENT }, 6_000),
  },
  get_requirements: {
    ok: 1, applies: 1, checked: 1, deadline: { text: 1 }, why_not: 1,
    sources: list({ url: 1, title: 1 }, 2_800), documents: list({ en: 1, de: 1 }, 2_500),
  },
  check_contact: { known: 1, answer: 1, sentence: 1, host: 1, companies: list(1, 600), sources: list(SOURCE, 2_500), contact_pages: list({ url: 1 }, 2_000) },
  get_landlord_facts: {
    known: 1, name: 1, companies: list(1, 600), flat_search: SOURCE, contact: { page: 1 },
    commission: QUOTES, money_before_viewing: QUOTES, warnings: QUOTES, applying: QUOTES,
  },
};

/**
 * The fields of a reply that the page uses, cut to the limits: a field it never uses takes no room. `shortened` is true
 * where something of a used field was left out. A reply that is no object has none of the fields.
 */
function used(reply, fields) {
  let shortened = false;
  /** The value in the form of `shape`. A value of another form is null. The shape bounds the depth. */
  const pick = (value, shape) => {
    if (typeof value === "string") shortened ||= value.length > MOST.text;
    if (value === null || typeof value !== "object") return value;
    if (shape === 1 || Array.isArray(value) !== Boolean(shape.list)) return null;
    if (!shape.list) return Object.fromEntries(Object.entries(shape).filter(([key]) => Object.hasOwn(value, key)).map(([key, of]) => [key, pick(value[key], of)]));
    shortened ||= value.length > MOST.list;
    const kept = clean(value.slice(0, MOST.list).map((one) => pick(one, shape.list)), Infinity);
    for (; size(kept) > shape.room; kept.pop()) shortened = true; // whole entries only
    return kept;
  };
  const kept = clean(typeof reply === "object" && reply !== null && !Array.isArray(reply) ? pick(reply, fields) : {});
  return shortened ? { ...kept, shortened } : kept;
}

// Markup, links, pictures, a fenced block (the kit draws one as a form) and the signs of bold or code.
const DRAWN = [[/```[\s\S]*?(?:```|$)/g, " "], [/<\/?[a-z!][^<>]*>?/gi, " "], [/!?\[([^\]]*)\]\([^)]*\)/g, "$1"],
  [/\b(?:https?:\/\/|www\.)[^\s<>"']+/gi, "(link removed)"], [/\*\*|__|`|^#+\s/gm, ""]];

/** The same words with nothing drawn, line breaks kept and no cut at 600 (the guide's answer, js/tasks/register.js). */
export function bareWords(text) {
  const bare = String(text ?? "").slice(0, MOST.all).replace(/\p{Cf}+/gu, "");
  return DRAWN.reduce((out, [what, by]) => out.replace(what, by), bare);
}

/** Free words of another site, as a partner's agent answers them: plain text, at most 600 characters. */
export function plainWords(text) {
  return clean(bareWords(text).replace(/\s+/g, " ").trim());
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
 * catalog says that the read is one and needs nothing else. `leaving` is called at that moment, just before they go.
 */
export async function askPeer(line, read, args, leaving = () => {}) {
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
    leaving(); // from here on the question is on its way: a site that was down or does not share this read got nothing
    return used(await client.request("execute", { name: read, args, requestId: crypto.randomUUID(), slyData: {} }), USED[read]);
  };
  try {
    return await Promise.race([work(), late]);
  } finally {
    clearTimeout(timer);
    client?.dispose();
  }
}
