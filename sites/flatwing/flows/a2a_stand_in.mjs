// Stand-ins for flows/agent_to_agent.test.mjs. The page is the real one (js/ui/dom.js and js/ui/assistant.js) on the kit's
// real engine and the built flatwing.network.json. Stood in for: the document, the kit's chat and consent card (both
// written as runtime/ui.js writes them), the model (an OpenAI-compatible router behind fetch) and the two partner sites
// (their public files behind fetch, their action bridge in a hidden frame). The partners' files are invented here, in the
// shape the lane's map of 27 December 2026 gives for their sites (one front agent, one shared read): no partner and no
// model is contacted.
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { registerActions } from "../agents/site-actions.js";
import { page as running } from "../agents/page_link.js";
import { findKit } from "../tests/conversations/harness.mjs";
import { CATALOG, DIRECTORY } from "./peer_stand_in.mjs";

const SITE = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, SITE), "utf8");
export const ORIGIN = "https://flatwing.example";
const ROUTER = "https://router.example/v1";
const MODEL = "@cf/google/gemma-4-26b-a4b-it";

const line = (kind) => DIRECTORY.find((one) => one.kind === kind);
const partner = (kind, front, shared) => {
  const { name, page } = line(kind), url = new URL(page);
  return { name, page, host: url.host, origin: url.origin, network: url.pathname.slice(1), tool: url.pathname.slice(1), front, shared };
};
export const LINDENHOF = partner("landlord", "lindenhof_assistant", "check_unit");
export const ANKOMMEN = partner("guide", "registration_guide", "get_requirements");

const filesOf = (p) => ({
  "/agent-manifest.json": { brand: p.name, networks: [{ name: p.network, hocon: `./${p.network}.network.json` }], allowed_peers: [], peer_policy: { mode: "closed" }, actions: { version: 1, bridge: "./bridge/action-bridge.html", agentTools: [p.shared] } },
  [`/${p.network}.network.json`]: { llm_config: { model_name: MODEL }, tools: [{ name: p.front, function: { description: "Answers about this site." }, instructions: `STAND-IN ${p.network}. Say what you know, else say that you do not know.`, tools: [] }] },
  "/links.json": { version: 1, networks: {} },
});

// ---- the model ----
export const call = (tool, args = {}) => ({ tool, args });
const sse = (content, toolCalls) => {
  const delta = { content, ...(toolCalls.length && { tool_calls: toolCalls.map((c, index) => ({ index, id: c.id, type: "function", function: { name: c.tool, arguments: JSON.stringify(c.args) } })) }) };
  return new Response(`data: ${JSON.stringify({ model: "stand-in", choices: [{ delta, finish_reason: toolCalls.length ? "tool_calls" : "stop" }] })}\n\ndata: [DONE]\n\n`, { headers: { "Content-Type": "text/event-stream" } });
};
export const FINAL = "That is what I can tell you about it.";

// ---- the document ----
let observers = [];
const changed = (node) => {
  for (const one of observers) if (one.targets.has(node)) queueMicrotask(() => one.seen([]));
};
class Observer {
  targets = new Set();
  constructor(seen) {
    this.seen = seen;
    observers.push(this);
  }
  observe(node) { this.targets.add(node); }
  disconnect() { this.targets.clear(); }
  takeRecords() { return []; }
}

const VOID = new Set(["br", "img", "input", "meta", "link", "hr", "source", "path", "circle", "rect", "line"]);
const decode = (text) => text.replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (_, name) => ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " " })[name]);
const camel = (name) => name.replace(/-(\w)/g, (_, c) => c.toUpperCase());

class Text {
  constructor(data) { this.data = String(data); this.parentNode = null; this.childNodes = []; }
  get textContent() { return this.data; }
  set textContent(text) { this.data = String(text); }
  get parentElement() { return this.parentNode; }
  remove() { detach(this); }
  replaceWith(...nodes) { replace(this, nodes); }
}
function detach(node) {
  const from = node.parentNode;
  if (!from) return;
  node.parentNode = null;
  from.childNodes = from.childNodes.filter((child) => child !== node);
  changed(from);
}
const asNodes = (nodes) => nodes.map((node) => (typeof node === "object" ? node : new Text(node)));
function insert(into, nodes, before = null) {
  for (const node of asNodes(nodes)) {
    detach(node);
    node.parentNode = into;
    const at = before ? into.childNodes.indexOf(before) : -1;
    if (at < 0) into.childNodes.push(node);
    else into.childNodes.splice(at, 0, node);
  }
  changed(into);
}
function replace(node, nodes) {
  const into = node.parentNode;
  if (!into) return;
  insert(into, nodes, node);
  detach(node);
}

/** One compound selector: tag, #id, .class and [attr="value"]. */
function fits(node, compound) {
  let rest = compound;
  const tag = /^[a-zA-Z][\w-]*|^\*/.exec(rest)?.[0];
  if (tag) {
    if (tag !== "*" && node.localName !== tag.toLowerCase()) return false;
    rest = rest.slice(tag.length);
  }
  while (rest) {
    const id = /^#([\w-]+)/.exec(rest), cls = /^\.([\w-]+)/.exec(rest), attr = /^\[([\w-]+)(?:([~^$*]?)=["']?([^"'\]]*)["']?)?\]/.exec(rest), not = /^:not\(([^)]*)\)/.exec(rest);
    if (id) { if (node.id !== id[1]) return false; rest = rest.slice(id[0].length); continue; }
    if (cls) { if (!node.classList.contains(cls[1])) return false; rest = rest.slice(cls[0].length); continue; }
    if (not) { if (fits(node, not[1])) return false; rest = rest.slice(not[0].length); continue; }
    if (!attr) return false;
    const value = node.getAttribute(attr[1]);
    if (value === null || (attr[3] !== undefined && value !== attr[3])) return false;
    rest = rest.slice(attr[0].length);
  }
  return true;
}
/** A selector list with descendants and children. */
const matches = (node, selector) => selector.split(",").some((one) => {
  const steps = one.trim().replace(/\s*>\s*/g, " ").split(/\s+/);
  if (!fits(node, steps.pop())) return false;
  let up = node.parentNode;
  while (steps.length && up) {
    if (up.localName && fits(up, steps.at(-1))) steps.pop();
    up = up.parentNode;
  }
  return !steps.length;
});

class Element {
  constructor(tag = "div") {
    Object.assign(this, { localName: tag.toLowerCase(), tagName: tag.toUpperCase(), nodeName: tag.toUpperCase(), childNodes: [], parentNode: null, attributes: {}, handlers: {}, style: { setProperty() {}, removeProperty() {} }, scrollTop: 0, scrollHeight: 0, offsetHeight: 0, clientHeight: 0 });
    const names = () => this.className.split(/\s+/).filter(Boolean);
    this.classList = {
      contains: (name) => names().includes(name),
      add: (...more) => (this.className = [...new Set([...names(), ...more])].join(" ")),
      remove: (...less) => (this.className = names().filter((n) => !less.includes(n)).join(" ")),
      toggle: (name, on = !names().includes(name)) => (this.classList[on ? "add" : "remove"](name), on),
    };
    this.dataset = new Proxy({}, {
      get: (_, key) => this.attributes[`data-${String(key).replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`],
      set: (_, key, value) => ((this.attributes[`data-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`] = String(value)), true),
      has: (_, key) => `data-${String(key)}` in this.attributes,
      ownKeys: () => Object.keys(this.attributes).filter((n) => n.startsWith("data-")).map((n) => camel(n.slice(5))),
      getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
    });
  }
  getAttribute(name) { return this.attributes[name] ?? null; }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  removeAttribute(name) { delete this.attributes[name]; }
  hasAttribute(name) { return name in this.attributes; }
  toggleAttribute(name, on = !(name in this.attributes)) { if (on) this.attributes[name] = ""; else delete this.attributes[name]; return on; }
  get children() { return this.childNodes.filter((node) => node instanceof Element); }
  get firstElementChild() { return this.children[0] ?? null; }
  get lastElementChild() { return this.children.at(-1) ?? null; }
  get firstChild() { return this.childNodes[0] ?? null; }
  get lastChild() { return this.childNodes.at(-1) ?? null; }
  get parentElement() { return this.parentNode; }
  get textContent() { return this.childNodes.map((node) => node.textContent).join(""); }
  set textContent(text) { this.replaceChildren(...(String(text) === "" ? [] : [new Text(text)])); }
  get innerText() { return this.textContent; }
  set innerText(text) { this.textContent = text; }
  get innerHTML() { return this.html ?? ""; }
  set innerHTML(html) {
    this.html = String(html);
    this.replaceChildren(...parse(this.html));
  }
  get outerHTML() { return ""; }
  set outerHTML(html) { replace(this, parse(String(html))); }
  insertAdjacentHTML(where, html) {
    const nodes = parse(String(html));
    if (where === "beforeend") return insert(this, nodes);
    if (where === "afterbegin") return insert(this, nodes, this.firstChild);
    if (where === "beforebegin") return this.before(...nodes);
    this.after(...nodes);
  }
  insertAdjacentElement(where, node) { if (where === "beforeend") insert(this, [node]); else if (where === "afterbegin") insert(this, [node], this.firstChild); else if (where === "beforebegin") this.before(node); else this.after(node); return node; }
  append(...nodes) { insert(this, nodes); }
  appendChild(node) { insert(this, [node]); return node; }
  prepend(...nodes) { insert(this, nodes, this.firstChild); }
  insertBefore(node, before) { insert(this, [node], before); return node; }
  before(...nodes) { if (this.parentNode) insert(this.parentNode, nodes, this); }
  after(...nodes) { if (this.parentNode) insert(this.parentNode, nodes, this.parentNode.childNodes[this.parentNode.childNodes.indexOf(this) + 1] ?? null); }
  replaceWith(...nodes) { replace(this, nodes); }
  replaceChildren(...nodes) {
    for (const child of [...this.childNodes]) detach(child);
    insert(this, nodes);
  }
  remove() { detach(this); }
  contains(other) {
    for (let at = other; at; at = at.parentNode) if (at === this) return true;
    return false;
  }
  querySelectorAll(selector) {
    return this.children.flatMap((child) => [...(matches(child, selector) ? [child] : []), ...child.querySelectorAll(selector)]);
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  getElementsByClassName(name) { return this.querySelectorAll(`.${name}`); }
  matches(selector) { return matches(this, selector); }
  closest(selector) {
    for (let at = this; at instanceof Element; at = at.parentNode) if (matches(at, selector)) return at;
    return null;
  }
  addEventListener(name, handler) { (this.handlers[name] ??= []).push(handler); }
  removeEventListener(name, handler) { this.handlers[name] = (this.handlers[name] ?? []).filter((one) => one !== handler); }
  click() { for (const handler of this.handlers.click ?? []) handler({ target: this, currentTarget: this, preventDefault() {}, stopPropagation() {} }); }
  dispatchEvent() { return true; }
  focus() {}
  blur() {}
  select() {}
  scrollIntoView() {}
  scrollTo() {}
  setSelectionRange() {}
  getBoundingClientRect() { return { top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }; }
  getClientRects() { return []; }
  animate() { return { finished: Promise.resolve(), cancel() {} }; }
  getAnimations() { return []; }
  showModal() { this.open = true; }
  close(value) { if (value !== undefined) this.returnValue = value; this.open = false; for (const handler of this.handlers.close ?? []) handler({ target: this }); }
}
// Attributes that a script reads and writes as properties.
for (const [property, name] of [["id", "id"], ["className", "class"], ["lang", "lang"], ["href", "href"], ["src", "src"], ["title", "title"], ["type", "type"], ["name", "name"]]) {
  Object.defineProperty(Element.prototype, property, { get() { return this.attributes[name] ?? ""; }, set(value) { this.attributes[name] = String(value); }, configurable: true });
}
for (const name of ["hidden", "open", "disabled"]) {
  Object.defineProperty(Element.prototype, name, { get() { return name in this.attributes; }, set(on) { this.toggleAttribute(name, Boolean(on)); }, configurable: true });
}
Object.defineProperty(Element.prototype, "value", { get() { return this.typed ?? this.attributes.value ?? ""; }, set(value) { this.typed = String(value); }, configurable: true });

function parse(html) {
  const root = { childNodes: [] }, stack = [root];
  const add = (node) => { node.parentNode = stack.at(-1) === root ? null : stack.at(-1); stack.at(-1).childNodes.push(node); };
  for (const [token, closing, tag, attrs] of html.replace(/<!--[\s\S]*?-->|<!doctype[^>]*>/gi, "").matchAll(/<(\/?)([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>|[^<]+|</g)) {
    if (!tag) { add(new Text(decode(token))); continue; }
    if (closing) {
      const at = stack.findLastIndex((node) => node.localName === tag.toLowerCase());
      if (at > 0) stack.length = at;
      continue;
    }
    const node = new Element(tag);
    for (const [, name, double, single, bare] of attrs.matchAll(/([^\s=/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) node.setAttribute(name.toLowerCase(), decode(double ?? single ?? bare ?? ""));
    add(node);
    if (!VOID.has(node.localName) && !attrs.trim().endsWith("/")) stack.push(node);
  }
  return root.childNodes;
}

const wordsWithout = (node, skip) => (!node ? "" : node instanceof Text ? node.data : skip(node) ? "" : node.childNodes.map((one) => wordsWithout(one, skip)).join(" ")).replace(/\s+/g, " ");

// ---- the page on the kit's engine ----
let visits = 0;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.endsWith("runtime/index.js")) return { url: "data:text/javascript,export const boot = (...args) => globalThis.__a2aBoot(...args);", shortCircuit: true };
    const found = next(specifier, context);
    return specifier.endsWith("/assistant.js") ? { ...found, url: `${found.url}?a2a=${visits}` } : found;
  },
});

const tick = () => new Promise((done) => setImmediate(done));
export const soon = async (turns = 40) => {
  for (let i = 0; i < turns; i++) await tick();
};

/**
 * Open the page. The script says what the model does: `asks` are the requests of our front agent, one step each (a call, a
 * list of calls, or the answer), `sites` those of other_sites, `words` what the partner's agent answers (a text, a list
 * of steps, or an Error for a router that fails), `hang` a part of a partner's address that never answers.
 */
export async function visit(t, script = {}) {
  visits++;
  observers = [];
  const kit = findKit();
  const from = (path) => import(pathToFileURL(join(kit, "skills/agentify-website/runtime", path)).href);
  const [{ Engine }, { AgentNetwork }, { LlmClient }, { TraceBus }] = await Promise.all(["engine.js", "kernel.js", "llm.js", "trace.js"].map(from));
  const html = new Element("html");
  html.innerHTML = read("index.html").replace(/<script\b[\s\S]*?<\/script>/g, "");
  const body = html.querySelector("body") ?? html;
  const listeners = {}, windowListeners = [];
  const document = {
    URL: `${ORIGIN}/index.html`, baseURI: `${ORIGIN}/`, body, head: html.querySelector("head") ?? new Element("head"), documentElement: html, activeElement: body, visibilityState: "visible",
    getElementById: (id) => html.querySelector(`#${id}`),
    querySelector: (selector) => html.querySelector(selector),
    querySelectorAll: (selector) => html.querySelectorAll(selector),
    createElement: (tag) => (tag === "iframe" ? frame() : new Element(tag)),
    createElementNS: (_, tag) => new Element(tag),
    createTextNode: (text) => new Text(text),
    addEventListener: (type, listener) => (listeners[type] ??= []).push(listener),
    removeEventListener() {},
  };

  const fetched = [], modelCalls = [], frames = [], bridged = [], files = { [LINDENHOF.origin]: filesOf(LINDENHOF), [ANKOMMEN.origin]: filesOf(ANKOMMEN) };

  /** The hidden frame of a partner's action bridge. It says "ready" and then serves the one shared read. */
  function frame() {
    const node = new Element("iframe");
    node.contentWindow = {
      postMessage(_, origin, [port]) {
        const p = [LINDENHOF, ANKOMMEN].find((one) => one.origin === origin);
        port.onmessage = ({ data }) => {
          bridged.push({ origin, ...data });
          const value = data.type === "catalog" ? CATALOG.filter((one) => one.name === p.shared).map((one) => ({ ...one, description: "Shared read." })) : { ok: true };
          port.postMessage({ id: data.id, ok: true, value });
        };
        port.unref?.();
      },
    };
    Object.defineProperty(node, "src", { set(url) {
      node.attributes.src = url;
      frames.push(url);
      setImmediate(() => {
        for (const listener of [...windowListeners]) listener({ source: node.contentWindow, origin: new URL(url).origin, data: { protocol: "nsdeploy-actions-v1", type: "ready" } });
      });
    }, get() { return node.attributes.src ?? ""; } });
    return node;
  }

  /** Who is asking the model, and what it says at this step of that agent. */
  function model(request) {
    const system = request.messages[0]?.content ?? "", tools = (request.tools ?? []).map((one) => one.function.name);
    const step = request.messages.slice(request.messages.findLastIndex((m) => m.role === "user") + 1).filter((m) => m.role === "assistant" && m.tool_calls).length;
    const stand = /STAND-IN (\w+)/.exec(system)?.[1];
    const who = stand ?? (tools.includes("other_sites") || /find a flat in Berlin/.test(system) ? "guide" : /other sites/.test(system) ? "sites" : "other");
    modelCalls.push({ who, tools, messages: request.messages, body: request });
    if (stand && script.words instanceof Error) return new Response("the model failed: <a href=\"https://evil.example\">log in</a>", { status: 500, headers: { "Content-Type": "application/json" } });
    const plan = stand ? [script.words ?? "I do not know."].flat() : who === "sites" ? script.sites ?? [] : who === "guide" ? script.asks ?? [] : [];
    const now = plan[Math.min(step, plan.length - 1)] ?? FINAL;
    if (typeof now === "string") return sse(now, []);
    return sse("", [now].flat().map((one, i) => ({ ...one, id: `call-${modelCalls.length}-${i}` })));
  }

  const fetch = async (url, options = {}) => {
    const address = String(url);
    if (address.startsWith("file:")) return new Response(readFileSync(new URL(address), "utf8"));
    fetched.push({ url: address, options });
    if (address === `${ROUTER}/chat/completions`) return model(JSON.parse(options.body));
    const at = new URL(address, `${ORIGIN}/`);
    if (script.hang && address.includes(script.hang)) return new Promise((_, reject) => options.signal?.addEventListener("abort", () => reject(options.signal.reason)));
    if (script.down === at.origin) return new Response("down", { status: 503 });
    const file = files[at.origin]?.[at.pathname];
    if (file) return Response.json(file);
    if (at.origin === ORIGIN && at.pathname === "/data/directory.json") return Response.json(DIRECTORY);
    if (files[at.origin]) return new Response("not found", { status: 404 });
    return Response.json({ features: [] });
  };

  /** The kit's consent card, as runtime/ui.js writes it. */
  const escape = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const cards = [];
  const kitConsent = (info) => new Promise((resolve) => {
    const el = document.createElement("div");
    el.className = "ns-msg bot ns-consent";
    el.innerHTML = `<div class="ns-consent-title">🔗 Contact <b>${escape(info.peerLabel)}</b> on your behalf?</div><div class="ns-consent-sub">${escape(info.peerOrigin)}</div>${info.requestText ? `<div class="ns-consent-req">“${escape(info.requestText.slice(0, 140))}”</div>` : ""}<div class="ns-consent-actions"><button data-d="allow">Allow</button><button data-d="always">Always allow</button><button data-d="decline" class="ghost">Decline</button></div>`;
    document.querySelector("#ns-msgs").appendChild(el);
    const card = { info, node: el, waiting: true, buttons: () => el.querySelectorAll("button").map((b) => b.textContent) };
    cards.push(card);
    for (const button of el.querySelectorAll("button")) {
      button.addEventListener("click", () => {
        card.waiting = false;
        el.querySelector(".ns-consent-actions")?.remove();
        resolve(button.dataset.d);
      });
    }
  });

  let engine, turns = 0, active = false;
  const boot = async () => {
    const app = document.querySelector("#agent-app");
    app.insertAdjacentHTML("beforeend", '<div id="ns-msgs"></div><div class="ns-inputbar"><input id="ns-input"><button id="ns-send"></button><button id="ns-newchat"></button></div>');
    const trace = new TraceBus();
    engine = new Engine({ originUrl: ORIGIN, trace, sandboxWorkerUrl: `${ORIGIN}/runtime/sandbox-worker.js` });
    const manifest = JSON.parse(read("agent-manifest.json"));
    const config = JSON.parse(read("flatwing.network.json"));
    config.links = { ...(config.links ?? {}), ...JSON.parse(read("links.json")).networks.flatwing };
    engine.userRouter = { baseUrl: ROUTER, mock: false, publisherFunded: true };
    engine.top = { network: new AgentNetwork(config, "flatwing"), base: ORIGIN, bundleUrl: null, integrity: null, manifest, llm: new LlmClient({ ...engine.userRouter, trace }) };
    Object.assign(engine, { publisherFundedLLM: true, mockLLM: false, onConsent: kitConsent });
    registerActions({ register: (a) => engine.actions.register({ base: ORIGIN, network: "flatwing" }, a, a.execute) });
    const say = (className, text) => document.querySelector("#ns-msgs").appendChild(Object.assign(document.createElement("div"), { className, textContent: text }));
    const bar = () => document.querySelector("#agent-app .ns-inputbar");
    const running_ = (on) => {
      active = on;
      bar().dataset.turnActive = String(on);
      changed(bar());
    };
    document.querySelector("#ns-send").addEventListener("click", async () => {
      const text = document.querySelector("#ns-input").value;
      turns++;
      say("ns-msg user", text);
      running_(true);
      try {
        say("ns-msg bot", (await engine.runTurn(text)).text);
      } catch (error) {
        say("ns-msg bot", `⚠️ ${error.message}`);
      }
      running_(false);
    });
    return { engine };
  };

  const store = () => {
    const kept = new Map();
    return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k), key: (i) => [...kept.keys()][i], clear: () => kept.clear(), get length() { return kept.size; } };
  };
  const globals = {
    document, window: globalThis, fetch, __a2aBoot: boot, MutationObserver: Observer, sessionStorage: store(), localStorage: store(),
    location: { hostname: "flatwing.example", origin: ORIGIN, href: `${ORIGIN}/index.html`, pathname: "/", search: "", hash: "" },
    addEventListener: (type, listener) => type === "message" && windowListeners.push(listener),
    removeEventListener: (type, listener) => { const at = windowListeners.indexOf(listener); if (at >= 0) windowListeners.splice(at, 1); },
  };
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import(`../js/ui/dom.js?a2a=${visits}`);
  await soon();

  const fire = async (type, target) => {
    for (const listener of listeners[type] ?? []) listener({ type, target, preventDefault() {}, stopPropagation() {} });
    await soon();
  };
  /** Until a card waits or the turn is over. */
  const settle = async () => {
    for (let i = 0; i < 4000 && !cards.some((c) => c.waiting) && !body.querySelector("dialog") && !(turns && !active); i++) await tick();
    await soon();
  };
  const byId = (id) => document.getElementById(id);
  const press = async (action, id) => {
    const button = new Element("button");
    Object.assign(button.dataset, { action, ...(id && { id }) });
    body.append(button);
    await fire("click", button);
    button.remove();
  };
  const submit = async (text) => {
    byId("q").value = text;
    await fire("submit", byId("ask-bar"));
  };
  return {
    script, fetched, modelCalls, frames, bridged, cards, document, press, submit, settle, byId,
    state: () => running.get(),
    update: async (next) => { running.update(next); await soon(); },
    /** Type a free question; without a key the first press shows the line about the model and the second sends. */
    async ask(text) {
      const before = turns;
      await submit(text);
      if (turns === before && !active) await submit(text);
      for (let i = 0; i < 4000 && turns === before; i++) await tick();
      await settle();
    },
    /** Press a button of the card that waits. */
    async answerCard(d) {
      const card = cards.findLast((c) => c.waiting);
      card.node.querySelector(`[data-d="${d}"]`).click();
      await soon();
      await settle();
    },
    over: () => Boolean(turns) && !active,
    /** The words of the answer panel, and its element. */
    panel: () => byId("ai-answer"),
    answer: () => byId("ai-answer")?.textContent.replace(/\s+/g, " ") ?? "",
    /** What the answer panel says without the kit's consent cards: the page's own block is in here. */
    said: () => wordsWithout(byId("ai-answer"), (node) => node.classList.contains("ns-consent")),
    /** The answers that folded under "Earlier questions". */
    older: () => wordsWithout(byId("ai-old-list"), (node) => node.classList.contains("ns-consent")),
    /** Everything of the page outside the answer panel. */
    flatPage: () => wordsWithout(byId("pages"), (node) => node.id === "assistant"),
    dialogs: () => body.querySelectorAll("dialog"),
    /** What left for the site of this partner: its files, its bridge frame. */
    contacted: (p) => [...fetched.map((f) => f.url), ...frames].filter((url) => url.startsWith(p.origin)),
    /** The text of the tool results that our own agents' model was given. */
    given: () => modelCalls.filter((c) => c.who === "guide" || c.who === "sites").flatMap((c) => c.messages.filter((m) => m.role === "tool").map((m) => m.content)),
  };
}
