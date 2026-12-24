// The limit of model calls per address and day (UTC), the scheme of the answer cards: of the caller only the
// address is used, kept as a hash with a salt of the day, never in clear.

const PER_DAY = 60;

const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (text) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));

// One IPv6 line usually holds a whole /64, so the /64 counts as one address. IPv4, also written as IPv6, stays as it is.
function caller(ip) {
  if (!ip.includes(':') || ip.includes('.')) return ip;
  const [head, tail] = ip.split('::').map((part) => (part ? part.split(':') : []));
  const groups = tail ? [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail] : head;
  return Array.from({ length: 4 }, (_, i) => parseInt(groups[i] ?? '0', 16).toString(16)).join(':');
}

// Counts this call and says whether the address is over today's limit. Older days are deleted.
export async function overLimit(request, db) {
  const day = new Date().toISOString().slice(0, 10);
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  const { meta } = await db.prepare('INSERT OR IGNORE INTO salts (day, salt) VALUES (?, ?)').bind(day, salt).run();
  if (meta.changes === 1) { // the first call of the day
    await db.prepare('DELETE FROM salts WHERE day < ?').bind(day).run();
    await db.prepare('DELETE FROM hits WHERE day < ?').bind(day).run();
  }
  const today = await db.prepare('SELECT salt FROM salts WHERE day = ?').bind(day).first('salt');
  const who = await sha256(today + caller(request.headers.get('CF-Connecting-IP') ?? ''));
  const count = await db.prepare('INSERT INTO hits (day, who, n) VALUES (?, ?, 1) ON CONFLICT DO UPDATE SET n = n + 1 RETURNING n')
    .bind(day, who).first('n');
  return count > PER_DAY;
}
