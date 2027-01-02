// Shared by the waiting tests bh_26*, bh_27*, bh_28* (the new start page): words of HTML, and the running page on stand-ins.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

export const words = (html) => String(html).replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&#x27;|&apos;/gi, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
/** Markup that a listing, a PDF, a link or another site may hold. A view shows it as text. */
export const TAG = "<img src=x onerror=alert(1)>";
export const asText = (html, message) => (assert.doesNotMatch(String(html), /<img[\s/]+src=x/i, message), assert.ok(words(html).includes(TAG), `${message ?? "the tag"} shows as text`));
/** The consent card's stand-in: it writes each card down and says yes, or what stands next in `answers`. */
export const standInCard = (answers = [], log = []) => {
  const cards = [];
  return { cards, consent: async (card) => (cards.push(card), log.push(`card ${card.to.name}`), answers.shift() ?? true) };
};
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

// The lanes' modules, and the one client of the other sites (js/peer.js), in the place of the real ones.
const LANES = {
  "/js/listing/read/read_listing.js": ["readListing", "MODEL_READS", "MODEL_WAIT_MS"],
  "/js/listing/check/check_claims.js": ["checkClaims"],
  "/js/listing/check/which_fits.js": ["evidence", "whichFits"],
  "/js/world/claim_stops.js": ["createClaimStops"],
  "/js/tasks/too_early.js": ["tooEarly"],
  "/js/tasks/register.js": ["REGISTER_STEP_1", "REGISTER_ASKS", "OWNER_UNKNOWN", "GROUPS", "ACTIVITY_SENT", "signsState", "signsRequest", "toolRequest", "papersFor", "guideAsk", "guideAnswer"],
  "/js/tasks/rent_marks.js": ["rentMarks"],
  "/js/peer.js": ["askPeer"],
};
const QUIET = {
  MODEL_READS: true,
  MODEL_WAIT_MS: 6000,
  readListing: async () => ({ claims: [], by: "page" }),
  checkClaims: async (claims) => claims,
  evidence: () => null,
  whichFits: () => "not known",
  createClaimStops: () => ({ add() {}, tap() {}, tick() {}, camera: () => null, labels: () => [] }),
  tooEarly: async () => null,
  REGISTER_STEP_1: "Will the owner sign the Wohnungsgeberbestätigung? You need it to register.",
  REGISTER_ASKS: "Will the owner sign the Wohnungsgeberbestätigung?",
  OWNER_UNKNOWN: "The owner named in the listing does not know this flat.",
  GROUPS: [{ value: "eu", label: "EU citizen" }, { value: "ch", label: "Swiss citizen" }, { value: "non_eu", label: "Not an EU citizen" }],
  ACTIVITY_SENT: "other",
  signsState: () => ({ state: "not asked yet" }),
  signsRequest: (ref) => ({ ref, question: "Will the owner sign the Wohnungsgeberbestätigung?" }),
  toolRequest: (group) => ({ group, activity: "other" }),
  papersFor: async () => ({ fromOwner: { paper: null, signs: { state: "not asked yet" } }, fromYou: [], deadline: null, sources: [], checked: null }),
  guideAsk: (text) => ({ request: text }),
  guideAnswer: (words) => ({ words, sources: [], more: false }),
  rentMarks: () => ({ bar: null, marks: [] }),
  askPeer: async () => { throw new Error("no site answers"); },
};
registerHooks({
  resolve: (specifier, context, next) => {
    if (!globalThis.__lanes || !specifier.startsWith(".") || specifier.endsWith("?real")) return next(specifier, context);
    const url = new URL(specifier, context.parentURL);
    const path = Object.keys(LANES).find((one) => url.pathname.endsWith(one));
    if (!path) return next(specifier, context);
    const real = path === "/js/peer.js" ? `export * from "${url.href}?real";` : "";
    const code = real + LANES[path].map((name) => (/^[A-Z]/.test(name) ? `export const ${name} = globalThis.__lanes.${name};` : `export const ${name} = (...args) => globalThis.__lanes.${name}(...args);`)).join("");
    return { url: `data:text/javascript,${encodeURIComponent(code)}`, shortCircuit: true };
  },
});

export const soon = async () => {
  for (let i = 0; i < 30; i++) await new Promise((done) => setImmediate(done));
};
const element = (id, add) => ({ id, dataset: {}, style: { setProperty() {} }, textContent: "", innerHTML: "", value: "", hidden: false, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, append() {}, setAttribute() {}, getAttribute: () => null, addEventListener: add, querySelector: () => null, querySelectorAll: () => [], focus() {}, closest: () => null, matches: () => false });

let visits = 0;
/** The real js/ui/dom.js on a stand-in document. The city's register answers with `features` (no address unless given), and nothing is sent. */
export async function visit(t, { lanes, features = [] } = {}) {
  const made = {}, listeners = {}, created = [];
  if (lanes) globalThis.__lanes = { ...QUIET, ...lanes };
  const listen = (type, listener) => (listeners[type] ??= []).push(listener);
  const quiet = () => {};
  const byId = (id) => (made[id] ||= element(id, quiet));
  const body = Object.assign(element("body", listen), { className: "night land" });
  const document = { baseURI: new URL("../", import.meta.url).href, body, documentElement: element("html", listen), head: element("head", quiet), activeElement: body, getElementById: byId, querySelector: (s) => (/^#[\w-]+$/.test(s) ? byId(s.slice(1)) : element(s, quiet)), querySelectorAll: () => [], createElement: (tag) => created[created.push(element(tag, quiet)) - 1], addEventListener: listen };
  const stored = () => ({ getItem: () => null, setItem() {}, removeItem() {} });
  const fetched = [];
  // With stand-ins for the lanes the page also gets its list of sites, which a consent card is built from.
  const fetch = async (url) => (fetched.push(String(url)), { ok: true, status: 200, json: async () => (lanes && String(url).endsWith("data/directory.json") ? JSON.parse(readFileSync(new URL("../data/directory.json", import.meta.url), "utf8")) : { features }) });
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
  const all = () => [...Object.values(made), ...created].map((one) => one.innerHTML).join("");
  return {
    byId, body, fire, fetched, all,
    /** Press the button with this action as the page drew it, with all its data attributes. */
    async click(name) {
      const [, attrs] = [...all().matchAll(/<button\b([^>]*)>/g)].filter((m) => m[1].includes(`data-action="${name}"`)).at(-1) ?? [];
      assert.ok(attrs, `a button with the action ${name}`);
      const dataset = Object.fromEntries([...attrs.matchAll(/data-([\w-]+)="([^"]*)"/g)].map(([, key, value]) => [key.replace(/-(\w)/g, (_, c) => c.toUpperCase()), words(value)]));
      const button = { dataset, closest: (s) => (s === "[data-action]" ? button : null) };
      await fire("click", { target: button });
    },
    /** Paste a text into the empty box and press Search. */
    async search(text) {
      if (text !== undefined) await fire("paste", { target: byId("q"), clipboardData: { getData: () => text }, preventDefault() {} });
      await fire("submit", { target: byId("ask-bar"), preventDefault() {} });
    },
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
