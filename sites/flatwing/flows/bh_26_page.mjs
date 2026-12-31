// Shared by the waiting tests bh_26*, bh_27*, bh_28* (the new start page): words of HTML, and the running page on stand-ins.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

export const words = (html) => String(html).replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&#0*39;|&#x27;|&apos;/gi, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
export const buttons = (html) => [...String(html).matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map(([, attrs, inside]) => ({ attrs, text: words(inside) }));
export const action = (html, name) => buttons(html).filter((b) => new RegExp(`data-action="${name}"`).test(b.attrs));

// Invented listing at a public Berlin street.
export const LISTING = "Helle Wohnung\nKarl-Marx-Allee 90\n10243 Berlin\nKaltmiete: 700 €\nWohnfläche: 60 m²\nZimmer: 2";
export const PORTAL_LINK = "https://www.immowelt.de/expose/000000";

registerHooks({
  resolve: (specifier, context, next) => (specifier === "../world/index.js" && context.parentURL.endsWith("/world_bridge.js")
    ? { url: `data:text/javascript,${encodeURIComponent('export function mountWorld(canvas, options) { queueMicrotask(() => options.onReady({})); return new Proxy({}, { get: (_, name) => (name === "then" ? undefined : () => true) }); }')}`, shortCircuit: true }
    : next(specifier, context)),
});

export const soon = async () => {
  for (let i = 0; i < 30; i++) await new Promise((done) => setImmediate(done));
};
const element = (id, add) => ({ id, dataset: {}, style: { setProperty() {} }, textContent: "", innerHTML: "", value: "", hidden: false, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, append() {}, setAttribute() {}, getAttribute: () => null, addEventListener: add, querySelector: () => null, querySelectorAll: () => [], focus() {}, closest: () => null, matches: () => false });

let visits = 0;
/** The real js/ui/dom.js on a stand-in document. The city's register knows no address, and nothing is sent. */
export async function visit(t) {
  const made = {}, listeners = {};
  const listen = (type, listener) => (listeners[type] ??= []).push(listener);
  const quiet = () => {};
  const byId = (id) => (made[id] ||= element(id, quiet));
  const body = Object.assign(element("body", listen), { className: "night land" });
  const document = { baseURI: new URL("../", import.meta.url).href, body, documentElement: element("html", listen), head: element("head", quiet), activeElement: body, getElementById: byId, querySelector: (s) => (/^#[\w-]+$/.test(s) ? byId(s.slice(1)) : element(s, quiet)), querySelectorAll: () => [], createElement: (tag) => element(tag, quiet), addEventListener: listen };
  const stored = () => ({ getItem: () => null, setItem() {}, removeItem() {} });
  const fetch = async () => ({ ok: true, status: 200, json: async () => ({ features: [] }) });
  const globals = { document, history: { pushState() {}, back() {} }, location: { hostname: "flatwing.example", origin: "https://flatwing.example", href: "https://flatwing.example/", pathname: "/", search: "", hash: "" }, sessionStorage: stored(), localStorage: stored(), fetch, addEventListener: listen };
  for (const [name, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  await import(`../js/ui/dom.js?bh26=${++visits}`);
  await soon();
  const fire = async (type, event) => {
    for (const listener of listeners[type] ?? []) listener(event);
    await soon();
  };
  return {
    byId, body, fire,
    shown: () => byId("land").innerHTML + byId("pages").innerHTML,
    async press(name, id) {
      const button = { dataset: { action: name, id }, closest: (s) => (s === "[data-action]" ? button : null) };
      await fire("click", { target: button });
    },
    /** Fill the "+ Add" form's text field and send it. */
    async addListing(text) {
      byId("add-text").value = text;
      await fire("submit", { target: { id: "add-more" }, preventDefault() {} });
    },
  };
}

export const has = (html, pattern, message) => assert.match(words(html), pattern, message);
