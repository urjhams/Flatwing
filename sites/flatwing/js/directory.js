// The sites Flatwing may ask: data/directory.json, one line for each (data/README.md). Nothing else is ever asked,
// whatever a listing, a reply or a typed line names.

export const KINDS = ["landlord", "answers", "guide", "desk"];
const KEYS = ["name", "kind", "domain", "page", "source", "checked_by", "date", "demo", "local", "public"];
const HOST = /^(?=.{1,253}$)(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z][a-z\d-]*[a-z\d]$/;
const DAY = /^(\d{4}-\d{2}-\d{2})(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;

/** A day that the calendar has, alone or with a time: 2026-99-99 and 2026-02-30 are no dates. */
export function isDate(text) {
  const day = typeof text === "string" && DAY.exec(text)?.[1];
  if (!day) return false;
  const at = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().startsWith(day);
}

const isLocal = (host) => ["localhost", "127.0.0.1", "[::1]"].includes(host) || host.endsWith(".localhost");

/** The network URL of the kit: a site's folder, then the network's name, and nothing after it. null for anything else. */
function network(text) {
  if (typeof text !== "string" || !URL.canParse(text)) return null;
  const url = new URL(text);
  return url.href === text && !url.username && !url.password && !url.search && !url.hash && /\/[\w-]+$/.test(url.pathname) ? url : null;
}

/** What is wrong with one line, in one sentence, or null. */
export function faultOf(line) {
  if (line === null || typeof line !== "object" || Array.isArray(line)) return "A line is not an object.";
  const who = typeof line.name === "string" && line.name.trim() ? line.name : "A line without a name";
  const extra = Object.keys(line).find((key) => !KEYS.includes(key));
  if (extra) return `${who}: "${extra}" is not a field of the directory.`;
  for (const key of ["name", "source", "checked_by"]) {
    if (typeof line[key] !== "string" || !line[key].trim() || line[key].length > 120) return `${who}: "${key}" must be a text of at most 120 characters.`;
  }
  if (!KINDS.includes(line.kind)) return `${who}: "kind" must be one of ${KINDS.join(", ")}.`;
  if (typeof line.domain !== "string" || !HOST.test(line.domain)) return `${who}: "domain" must be a host name in small letters.`;
  if (!isDate(line.date) || line.date.length !== 10) return `${who}: "date" must be a real day, such as 2026-12-25.`;
  for (const key of ["demo", "public"]) if (line[key] !== undefined && typeof line[key] !== "boolean") return `${who}: "${key}" must be true or false.`;
  if (line.page !== undefined) {
    const page = network(line.page);
    if (page?.protocol !== "https:" || !HOST.test(page.hostname) || isLocal(page.hostname)) return `${who}: "page" must be the https address of the site's network.`;
    if (!line.demo && page.hostname !== line.domain && !page.hostname.endsWith(`.${line.domain}`)) return `${who}: "page" must be on ${line.domain}.`;
  }
  if (line.local !== undefined && !(line.page && isLocal(network(line.local)?.hostname ?? ""))) return `${who}: "local" must be an address on this machine, beside a "page".`;
  return null;
}

/** The good lines of the file, each with `agent`: whether its site can be asked. And what is wrong with the others. */
export function readDirectory(list) {
  if (!Array.isArray(list)) return { lines: [], faults: ["The directory is not a list."] };
  const lines = [], faults = [];
  for (const line of list) {
    const fault = faultOf(line) ?? (lines.some((other) => other.domain === line.domain) ? `${line.name}: ${line.domain} is listed twice.` : null);
    if (fault) faults.push(fault);
    else lines.push({ ...line, agent: Boolean(line.page) && line.public !== false });
  }
  return { lines, faults };
}

let loading = null;
/** `lines` is null until the file was read. Tests put their own lines there. */
export const directory = {
  lines: null,
  /** The lines, read once when they are first needed. None when the file cannot be read, and then it is read again next time. */
  async list() {
    if (directory.lines) return directory.lines;
    loading ??= fetch(new URL("../data/directory.json", import.meta.url), { signal: AbortSignal.timeout(10_000) })
      .then((reply) => reply.json())
      .then((list) => (Array.isArray(list) ? readDirectory(list).lines : null))
      .catch(() => null)
      .finally(() => (loading = null));
    const read = await loading;
    if (read) directory.lines ??= read;
    return read ?? [];
  },
};

/** The line that a consent card is about, from what was read already: a card never loads anything. */
export const lineOf = (test) => directory.lines?.find(test);

/** Where a line's site is asked. Its local address counts only where the page itself runs on this machine (no location: the tests). */
export function addressOf(line) {
  const host = globalThis.location?.hostname;
  return line.local && (!host || isLocal(host)) ? line.local : line.page;
}
