// The limits of model calls per day (UTC): one per address and one for the whole relay. Per address the scheme of
// the answer cards: of the caller only the address is used, kept as a hash with a salt of the day, never in clear.
// The whole relay has a budget of neurons. A call first reserves its worst case and gives back what it did not use.

const PER_DAY = 60;
export const CALLS_A_DAY = 240;
// The free plan gives 10,000 neurons a day; the other 1,000 are a margin (spike/model/NOTES.md, "Neurons",
// from https://developers.cloudflare.com/workers-ai/platform/pricing/).
export const DAY_NEURONS = 9000;
// Gemma 4, neurons per million tokens (same source).
export const INPUT_RATE = 9091;
export const OUTPUT_RATE = 27273;
// Allowed for the chat template on top of one token per byte: our own margin, not a published figure. The one
// measured prompt without a picture was 89 tokens in all (spike/model/NOTES.md, "Binding and measured results").
export const TEMPLATE_TOKENS = 500;
export const EVERYBODY = 'everybody'; // the key of the day's row for the whole relay; an address hash is 64 hex digits

const neurons = (input, output) => Math.ceil((input * INPUT_RATE + output * OUTPUT_RATE) / 1e6);
// The most a call can cost: a token holds at least one byte of text.
export const worstNeurons = (bytes, maxOutput) => neurons(bytes + TEMPLATE_TOKENS, maxOutput);

// What Workers AI's usage record says a call cost, or null when it does not say.
export function usedNeurons(usage) {
  const figure = (x) => typeof x === 'number' && Number.isFinite(x) && x >= 0;
  if (figure(usage?.neurons) && usage.neurons > 0) return Math.ceil(usage.neurons);
  const { prompt_tokens: input, completion_tokens: output } = usage ?? {};
  return figure(input) && figure(output) && input + output > 0 ? neurons(input, output) : null;
}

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

// Counts this call for the whole relay and reserves its worst case. Returns the day of the reservation, or null
// when the call does not fit today; then nothing is counted. One statement checks and adds, so calls at the same
// moment cannot both slip through. Run it after overLimit, which deletes the older days.
export async function reserve(db, worst) {
  const day = new Date().toISOString().slice(0, 10);
  await db.prepare('INSERT OR IGNORE INTO hits (day, who, n, neurons) VALUES (?, ?, 0, 0)').bind(day, EVERYBODY).run();
  const counted = await db.prepare('UPDATE hits SET n = n + 1, neurons = neurons + ? WHERE day = ? AND who = ? AND n < ? AND neurons + ? <= ? RETURNING n')
    .bind(worst, day, EVERYBODY, CALLS_A_DAY, worst, DAY_NEURONS).first('n');
  return counted === null ? null : day;
}

// Puts what a call really used in the place of its reservation, in the row of the day it was reserved.
export async function settle(db, day, reserved, used) {
  await db.prepare('UPDATE hits SET neurons = neurons + ? WHERE day = ? AND who = ?').bind(used - reserved, day, EVERYBODY).run();
}
