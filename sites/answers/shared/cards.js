// What both functions of the answer cards need: the answers' headers, the hash and the limits.
export const LISTING = /^[A-Za-z0-9-]{4,20}$/;
export const MAX_BODY = 2048; // characters
// Calls per address and day (UTC). Trial cards count apart, so that visitors trying it block no real card on their line.
const PER_DAY = { make: 30, trial: 30, read: 200 };

// _headers does not apply to Functions, so headers are set here.
export const reply = (data, status = 200, headers = {}) => Response.json(data, {
  status,
  headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', ...headers },
});

export const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const sha256 = async (text) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));

// One IPv6 line usually holds a whole /64, so the /64 counts as one address. IPv4, also written as IPv6, stays as it is.
function caller(ip) {
  if (!ip.includes(':') || ip.includes('.')) return ip;
  const [head, tail] = ip.split('::').map((part) => (part ? part.split(':') : []));
  const groups = tail ? [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail] : head;
  return Array.from({ length: 4 }, (_, i) => parseInt(groups[i] ?? '0', 16).toString(16)).join(':');
}

// Counts this call and says whether the address is over today's limit. Expired cards go with every counted call, so that
// no card stays because the site is quiet. Older days are deleted with the first call of a day.
export async function overLimit(request, db, kind) {
  const day = new Date().toISOString().slice(0, 10);
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  const { meta } = await db.prepare('INSERT OR IGNORE INTO salts (day, salt) VALUES (?, ?)').bind(day, salt).run();
  if (meta.changes === 1) { // the first call of the day
    await db.prepare('DELETE FROM salts WHERE day < ?').bind(day).run();
    await db.prepare('DELETE FROM hits WHERE day < ?').bind(day).run();
  }
  await db.prepare('DELETE FROM cards WHERE expires <= ?').bind(new Date().toISOString()).run();
  const today = await db.prepare('SELECT salt FROM salts WHERE day = ?').bind(day).first('salt');
  const who = await sha256(today + caller(request.headers.get('CF-Connecting-IP') ?? ''));
  const count = await db.prepare('INSERT INTO hits (day, who, kind, n) VALUES (?, ?, ?, 1) ON CONFLICT DO UPDATE SET n = n + 1 RETURNING n')
    .bind(day, who, kind).first('n');
  return count > PER_DAY[kind];
}

/** Another site's page can send this type only after a preflight, which is not answered. */
export const isJson = (request) =>
  (request.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase() === 'application/json';
