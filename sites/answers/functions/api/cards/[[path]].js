// The answer cards: GET /api/cards?code=&ref= (the shared read), POST /api/cards, PUT and DELETE /api/cards/:code with X-Edit-Key.
// Of the caller only the address is used, to limit making and reading: kept as a hash with a salt of the day, never in clear.
import { CONSENT_VERSION, QUESTIONS } from '../../../public/questions.js';

const DAYS_30 = 30 * 24 * 60 * 60 * 1000;
const MAX_BODY = 2048; // characters
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // no 0 O 1 I L
const LISTING = /^[A-Za-z0-9-]{4,20}$/;
const PER_DAY = { make: 30, read: 200 }; // calls per address and day (UTC)

// _headers does not apply to Functions, so headers are set here.
const reply = (data, status = 200, headers = {}) => Response.json(data, {
  status,
  headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', ...headers },
});
const fail = (error, status = 400) => reply({ error }, status);

const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (text) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));

function newCode() {
  const limit = 256 - (256 % ALPHABET.length); // rejection sampling, no modulo bias
  let out = '';
  while (out.length < 4) {
    const [b] = crypto.getRandomValues(new Uint8Array(1));
    if (b < limit) out += ALPHABET[b % ALPHABET.length];
  }
  return 'FW-' + out;
}

// One IPv6 line usually holds a whole /64, so the /64 counts as one address. IPv4, also written as IPv6, stays as it is.
function caller(ip) {
  if (!ip.includes(':') || ip.includes('.')) return ip;
  const [head, tail] = ip.split('::').map((part) => (part ? part.split(':') : []));
  const groups = tail ? [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail] : head;
  return Array.from({ length: 4 }, (_, i) => parseInt(groups[i] ?? '0', 16).toString(16)).join(':');
}

// Counts this call and says whether the address is over today's limit. Older days are deleted.
async function overLimit(request, db, kind) {
  const day = new Date().toISOString().slice(0, 10);
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  const { meta } = await db.prepare('INSERT OR IGNORE INTO salts (day, salt) VALUES (?, ?)').bind(day, salt).run();
  if (meta.changes === 1) { // the first call of the day
    await db.prepare('DELETE FROM salts WHERE day < ?').bind(day).run();
    await db.prepare('DELETE FROM hits WHERE day < ?').bind(day).run();
    await db.prepare('DELETE FROM cards WHERE expires <= ?').bind(new Date().toISOString()).run();
  }
  const today = await db.prepare('SELECT salt FROM salts WHERE day = ?').bind(day).first('salt');
  const who = await sha256(today + caller(request.headers.get('CF-Connecting-IP') ?? ''));
  const count = await db.prepare('INSERT INTO hits (day, who, kind, n) VALUES (?, ?, ?, 1) ON CONFLICT DO UPDATE SET n = n + 1 RETURNING n')
    .bind(day, who, kind).first('n');
  return count > PER_DAY[kind];
}

// The body as an object with only the allowed fields and a current consent, or { error }.
async function readBody(request, fields) {
  const text = await request.text();
  if (text.length > MAX_BODY) return { error: 'The request is too large.' };
  let body;
  try { body = JSON.parse(text); } catch { return { error: 'The request is not valid JSON.' }; }
  if (!body || typeof body !== 'object') return { error: 'The request is not a JSON object.' };
  const allowed = [...fields, 'consent', 'consent_version'];
  if (Object.keys(body).some((k) => !allowed.includes(k))) return { error: 'Unknown field. Free text is not accepted.' };
  if (body.consent !== true || body.consent_version !== CONSENT_VERSION) {
    return { error: 'Please agree to the current consent text first.' };
  }
  return body;
}

// At least one answer, and only fixed questions with their fixed codes.
function validAnswers(answers) {
  if (!answers || typeof answers !== 'object') return false;
  const entries = Object.entries(answers);
  return entries.length > 0 && entries.every(([key, code]) =>
    Object.hasOwn(QUESTIONS, key) && typeof code === 'string' && Object.hasOwn(QUESTIONS[key][1], code));
}

async function create(request, db) {
  const body = await readBody(request, ['listing', 'answers']);
  if (body.error) return fail(body.error);
  const { listing, answers } = body;
  if (typeof listing !== 'string' || !LISTING.test(listing)) return fail('Please enter the listing number only.');
  if (!validAnswers(answers)) return fail('Please choose from the given answers.');

  const key = hex(crypto.getRandomValues(new Uint8Array(16)));
  const keyHash = await sha256(key);
  const now = Date.now();
  const time = new Date(now).toISOString();
  const expires = new Date(now + DAYS_30).toISOString();
  await db.prepare('DELETE FROM cards WHERE expires <= ?').bind(time).run();
  const insert = db.prepare('INSERT OR IGNORE INTO cards (code, listing, answers, consent_version, consent_time, expires, key_hash) VALUES (?, ?, ?, ?, ?, ?, ?)');
  for (let i = 0; i < 5; i++) { // a taken code is drawn again
    const code = newCode();
    // Stored and compared in capitals: a phone capitalises the first letter only.
    const { meta } = await insert.bind(code, listing.toUpperCase(), JSON.stringify(answers), CONSENT_VERSION, time, expires, keyHash).run();
    if (meta.changes === 1) {
      // After # the key never reaches a server log.
      const private_address = `${new URL(request.url).origin}/#code=${code}&key=${key}`;
      return reply({ code, private_address }, 201);
    }
  }
  return fail('No free code. Please try again.', 503);
}

// PUT and DELETE. A missing card, an old card and a wrong key all answer the same.
async function changeOrDelete(request, db, code) {
  const keyHash = await sha256(request.headers.get('X-Edit-Key') ?? '');
  const time = new Date().toISOString();
  const mine = 'code = ? AND key_hash = ? AND expires > ?';
  const noCard = () => fail('No card found for this private address.', 404);

  if (request.method === 'DELETE') {
    const { meta } = await db.prepare(`DELETE FROM cards WHERE ${mine}`).bind(code, keyHash, time).run();
    return meta.changes ? reply({ deleted: true }) : noCard();
  }
  const body = await readBody(request, ['answers']);
  if (body.error) return fail(body.error);
  if (!validAnswers(body.answers)) return fail('Please choose from the given answers.');
  // The end date stays: a change does not make the card live longer.
  const { meta } = await db.prepare(`UPDATE cards SET answers = ?, consent_version = ?, consent_time = ? WHERE ${mine}`)
    .bind(JSON.stringify(body.answers), CONSENT_VERSION, time, code, keyHash, time).run();
  return meta.changes ? reply({ code }) : noCard();
}

// The shared read. A deleted, old, unknown or malformed code all answer the same.
// Other sites may read the answer, so every one of them carries CORS.
async function read(request, params, db) {
  const share = (data, status) => reply(data, status, { 'Access-Control-Allow-Origin': '*' });
  if (await overLimit(request, db, 'read')) return share({ error: 'Too many cards read from this address today. Please try again tomorrow.' }, 429);
  const code = (params.get('code') ?? '').trim().toUpperCase(); // as typed from a chat
  // Spaces between digits are grouping, as on the owner's page. Cards are stored without them.
  const typed = (params.get('ref') ?? '').trim();
  const ref = /^[\d\s]+$/.test(typed) ? typed.replace(/\s/g, '') : typed;
  // What is no listing number is not repeated.
  if (!LISTING.test(ref)) return share({ error: 'Please give the listing number only.' }, 400);
  const card = await db.prepare('SELECT listing, answers, consent_time FROM cards WHERE code = ? AND expires > ?')
    .bind(code, new Date().toISOString()).first();
  if (!card) return share({ ref, known: false });
  if (card.listing !== ref.toUpperCase()) return share({ ref, other_listing: true });
  // consent_time is the time of the last change, so it dates the answers.
  return share({ ref, known: true, answers: JSON.parse(card.answers), as_of: card.consent_time, by: 'card' });
}

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const path = url.pathname.slice('/api/cards'.length);
  if (path === '' && request.method === 'GET') return read(request, url.searchParams, env.DB);
  if (path === '' && request.method === 'POST') {
    // Another site's page can send this type only after a preflight, which is not answered.
    const type = (request.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase();
    if (type !== 'application/json') return fail('Please send the card as JSON.', 415);
    if (await overLimit(request, env.DB, 'make')) return fail('Too many cards made from this address today. Please try again tomorrow.', 429);
    return create(request, env.DB);
  }
  if (path.startsWith('/') && ['PUT', 'DELETE'].includes(request.method)) {
    return changeOrDelete(request, env.DB, path.slice(1));
  }
  return fail('Not found.', 404);
}
