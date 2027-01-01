// Seams for bh_283 and bh_310: a test puts its own function in the place of one export of a lane's module.
// Import it first, and import the page's views with "await import": a hook only reaches what is resolved after it.
// ponytail: only modules that already exist are wrapped, so nothing changes while the code is not built.
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import "./bh_26_page.mjs"; // first its hooks, then these: the hook that is registered last runs first

const SEAMS = {
  "/js/tasks/register.js": ["papersFor"],
  "/js/tasks/questions.js": ["offeredQuestions"],
  "/js/ui/ask_register.js": ["askGuide"],
  "/js/listing/read/clean.js": ["clean"],
  "/js/ui/read_file.js": ["readFlatFile"],
};
const code = (source) => ({ url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true });
registerHooks({
  resolve: (specifier, context, next) => {
    if (!specifier.startsWith(".") || specifier.endsWith("?real")) return next(specifier, context);
    const url = new URL(specifier, context.parentURL);
    // With the switch off (BH-313). Its own text, so it is its own module.
    if (globalThis.__seams?.modelOff && url.pathname.endsWith("/js/listing/read/read_listing.js")) {
      return code("export const MODEL_READS = false; export const MODEL_WAIT_MS = 6000; export const readListing = (...a) => globalThis.__lanes.readListing(...a);");
    }
    const path = Object.keys(SEAMS).find((one) => url.pathname.endsWith(one));
    if (!path || !existsSync(new URL(url.pathname, "file://"))) return next(specifier, context);
    const real = `${url.origin === "null" ? "file://" : url.origin}${url.pathname}?real`;
    return code(`import * as real from "${real}"; export * from "${real}";` + SEAMS[path].map((name) =>
      `export const ${name} = (...a) => (globalThis.__seams?.${name} ? globalThis.__seams.${name}(real.${name}, ...a) : real.${name}(...a));`).join(""));
  },
});

/** Stand-ins for this test only: { papersFor: (real, ...args) => ... }. */
export const seams = (t, more) => {
  globalThis.__seams = more;
  t.after(() => delete globalThis.__seams);
};

/** One store for localStorage and sessionStorage of every visit of this test, so that a second visit is a reload. */
export const keptStore = (t) => {
  const kept = new Map(), define = Object.defineProperty;
  const box = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, String(value)), removeItem: (key) => kept.delete(key) };
  t.mock.method(Object, "defineProperty", (on, name, how) => define(on, name, on === globalThis && /^(local|session)Storage$/.test(name) && "value" in how ? { ...how, value: box } : how));
  return kept;
};

/** The section "Only the owner knows" of a flat's page. */
export const owners = (html) => {
  const at = html.indexOf('id="owner-knows"');
  return at < 0 ? "" : html.slice(at, html.indexOf("Remove this flat", at));
};
