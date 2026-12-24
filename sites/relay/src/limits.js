// The limits of model calls per day (UTC): one per address and one for the whole relay. Per address the scheme of
// the answer cards: of the caller only the address is used, kept as a hash with a salt of the day, never in clear.
// The figures of the whole relay: the free plan gives 10,000 neurons a day, and a full call of 16,000 characters
// is about 40 (SPEC.md section 8; the rates per token are in spike/model/NOTES.md).

const PER_DAY = 60;
export const CALLS_A_DAY = 240; // 240 full calls of about 40 neurons are 9,600, inside the free 10,000 a day
export const BYTES_A_DAY = 4_000_000; // 250 times 16,000: as much as the free 10,000 neurons a day pay for in full calls
export const EVERYBODY = 'everybody'; // the key of the day's row for the whole relay; an address hash is 64 hex digits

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

// Counts this call and its bytes for the whole relay, and says whether it would pass today's limit. A call over
// the limit is not counted. One statement checks and adds, so calls at the same moment cannot both slip through.
// Run it after overLimit, which deletes the older days.
export async function overDay(db, bytes) {
  const day = new Date().toISOString().slice(0, 10);
  await db.prepare('INSERT OR IGNORE INTO hits (day, who, n, bytes) VALUES (?, ?, 0, 0)').bind(day, EVERYBODY).run();
  const counted = await db.prepare('UPDATE hits SET n = n + 1, bytes = bytes + ? WHERE day = ? AND who = ? AND n < ? AND bytes + ? <= ? RETURNING n')
    .bind(bytes, day, EVERYBODY, CALLS_A_DAY, bytes, BYTES_A_DAY).first('n');
  return counted === null;
}
