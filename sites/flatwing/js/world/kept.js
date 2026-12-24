// Keeps what the city's register answered, in the browser's own storage (Cache API): the register itself forbids the browser
// to keep it (Cache-Control: no-store). A second visit, or an address next door, is built without the network.
// It works the same without storage: every fault here means "not kept".

/** Metres: addresses in the same square share one answer. The furthest two are 57 m apart, so 90 m around each of them,
 * as much as the flat map shows, are inside the 150 m of the first answer. */
export const TILE = 40;
export const DAYS = 30;
const NAME = "flatwing-buildings-1", DAY = 86_400_000;
const PATIENCE = 500; // ms: storage that does not answer is no storage

export const tileOf = ([east, north]) => `${Math.floor(east / TILE)}-${Math.floor(north / TILE)}`;
const addressOf = (part, tile) => `/kept/buildings/${part}/${tile}`; // only a name: nothing is ever asked there

function inTime(promise) {
  let timer;
  return Promise.race([promise, new Promise((_, no) => { timer = setTimeout(() => no(new Error("late")), PATIENCE); })]).finally(() => clearTimeout(timer));
}
const isOld = (reply, now) => !(now - Number(reply.headers.get("x-read")) < DAYS * DAY);

let forgotten = 0;
/** Taken before something is asked for, and given to write(): what was begun before the last forget() is not kept. */
export const mark = () => forgotten;

/** Takes away everything that is older than 30 days. */
async function sweep(cache, now) {
  for (const key of await cache.keys()) {
    const reply = await cache.match(key);
    if (reply && isOld(reply, now)) await cache.delete(key);
  }
}

/** part: "near" or "far". The entry as it was written, or null. Old entries are deleted afterwards. */
export async function read(part, tile, { store = globalThis.caches, now = Date.now() } = {}) {
  let cache, entry = null;
  try {
    entry = await inTime((async () => {
      cache = await store.open(NAME);
      const reply = await cache.match(addressOf(part, tile));
      return reply && !isOld(reply, now) ? await reply.json() : null;
    })());
  } catch {
    // Not kept.
  }
  // Outside the limit above: a slow walk over the other entries must not lose the one that was asked for.
  if (cache) await inTime(sweep(cache, now)).catch(() => {});
  return entry;
}

/** Writes an entry, and takes away everything that is older than 30 days. True when it is kept. */
export async function write(part, tile, entry, { store = globalThis.caches, now = Date.now(), since = forgotten } = {}) {
  try {
    return await inTime((async () => {
      if (since !== forgotten) return false;
      const cache = await store.open(NAME);
      if (since !== forgotten) return false;
      await cache.put(addressOf(part, tile), new Response(JSON.stringify(entry), { headers: { "content-type": "application/json", "x-read": String(now) } }));
      await sweep(cache, now);
      return true;
    })());
  } catch {
    return false;
  }
}

/** True when an entry is there to forget. Old entries are deleted first. */
export async function holds({ store = globalThis.caches, now = Date.now() } = {}) {
  try {
    // has() first: open() would make an empty cache.
    return await inTime((async () => {
      if (!(await store.has(NAME))) return false;
      const cache = await store.open(NAME);
      await sweep(cache, now);
      return (await cache.keys()).length > 0;
    })());
  } catch {
    return false;
  }
}

/** Takes away every entry ("Start over"). True when the storage did it. */
export async function forget({ store = globalThis.caches } = {}) {
  forgotten++;
  try {
    await inTime(store.delete(NAME));
    return true;
  } catch {
    return false;
  }
}
