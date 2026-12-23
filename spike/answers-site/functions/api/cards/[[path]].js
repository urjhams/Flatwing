// The answer cards: POST /api/cards, GET and DELETE /api/cards/:code. Nothing about the
// caller is read, stored or logged.
import { CONSENT_VERSION, QUESTIONS } from '../../../public/questions.js';

const TTL = 30 * 24 * 60 * 60; // seconds
const MAX_BODY = 2048;
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // no 0 O 1 I L
const LISTING = /^[A-Za-z0-9-]{4,20}$/;
const CODE = /^FW-[2-9A-HJKMNP-Z]{4}$/;

const reply = (data, status = 200) =>
  new Response(data === null ? null : JSON.stringify(data) + '\n', {
    status,
    // _headers does not apply to Functions, so every header is set here.
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-Edit-Token',
      'X-Robots-Tag': 'noindex',
    },
  });
const fail = (error, status = 400) => reply({ error }, status);
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (text) =>
  hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));

function newCode() {
  const limit = 256 - (256 % ALPHABET.length); // rejection sampling, no modulo bias
  let out = '';
  while (out.length < 4) {
    const [b] = crypto.getRandomValues(new Uint8Array(1));
    if (b < limit) out += ALPHABET[b % ALPHABET.length];
  }
  return 'FW-' + out;
}

// Reads at most MAX_BODY bytes; returns null when the body is bigger.
async function readLimited(request) {
  if (!request.body) return '';
  const chunks = [];
  let size = 0;
  for await (const chunk of request.body) {
    size += chunk.byteLength;
    if (size > MAX_BODY) return null;
    chunks.push(chunk);
  }
  return new Blob(chunks).text();
}

// The card, or null when there is none. An expired card is deleted and reads as none.
async function load(db, code) {
  const card = await db.prepare('SELECT * FROM cards WHERE code = ?').bind(code).first();
  if (card && Date.parse(card.expires) <= Date.now()) {
    await db.prepare('DELETE FROM cards WHERE code = ?').bind(code).run();
    return null;
  }
  return card;
}

async function create(request, db) {
  const text = await readLimited(request);
  if (text === null) return fail('body is larger than 2 KB', 413);
  let body;
  try { body = JSON.parse(text); } catch { return fail('body is not valid JSON'); }
  if (!isObject(body)) return fail('body must be a JSON object');

  const { listing, answers, consent, consent_version, ...extra } = body;
  if (Object.keys(extra).length) return fail('unknown field; free text is not accepted');
  if (consent !== true) return fail('consent must be exactly true');
  if (consent_version !== CONSENT_VERSION) return fail('consent_version must be "' + CONSENT_VERSION + '"');
  if (typeof listing !== 'string' || !LISTING.test(listing)) return fail('listing must be 4-20 characters A-Z a-z 0-9 -');
  if (!isObject(answers)) return fail('answers must be an object');
  const entries = Object.entries(answers);
  if (!entries.length) return fail('answers is empty');
  for (const [key, value] of entries) {
    if (!Object.hasOwn(QUESTIONS, key)) return fail('answer key is not allowed');
    if (typeof value !== 'string' || !Object.hasOwn(QUESTIONS[key][1], value)) return fail('value for ' + key + ' is not an allowed code');
  }

  const editToken = hex(crypto.getRandomValues(new Uint8Array(16)));
  const tokenHash = await sha256(editToken);
  const now = Date.now();
  const consentTime = new Date(now).toISOString();
  const expires = new Date(now + TTL * 1000).toISOString();
  await db.prepare('DELETE FROM cards WHERE expires <= ?').bind(consentTime).run();
  const insert = db.prepare('INSERT OR IGNORE INTO cards (code, listing, answers, consent_version, consent_time, expires, token_hash) VALUES (?, ?, ?, ?, ?, ?, ?)');
  for (let i = 0; i < 5; i++) {
    const code = newCode();
    const { meta } = await insert.bind(code, listing, JSON.stringify(answers), consent_version, consentTime, expires, tokenHash).run();
    if (meta.changes === 1) return reply({ code, edit_token: editToken, expires }, 201);
  }
  return fail('could not allocate a code, try again', 503);
}

export async function onRequest({ request, env }) {
  try {
    if (request.method === 'OPTIONS') return reply(null, 204);
    const url = new URL(request.url);
    const path = url.pathname.slice('/api/cards'.length);
    if (path === '' && request.method === 'POST') return await create(request, env.DB);

    const code = path.slice(1);
    if (request.method === 'GET' && path.startsWith('/')) {
      const card = CODE.test(code) && (await load(env.DB, code));
      if (!card) return reply({ known: false });
      if (url.searchParams.get('listing') !== card.listing) return reply({ known: false, reason: 'other_listing' });
      return reply({
        known: true,
        ref: card.listing,
        answers: JSON.parse(card.answers),
        as_of: card.consent_time,
        expires: card.expires,
        source: 'by the person who runs this listing',
      });
    }
    if (request.method === 'DELETE' && CODE.test(code)) {
      const card = await load(env.DB, code);
      if (!card) return fail('no such card', 404);
      if ((await sha256(request.headers.get('X-Edit-Token') ?? '')) !== card.token_hash) return fail('wrong edit token', 403);
      await env.DB.prepare('DELETE FROM cards WHERE code = ?').bind(code).run();
      return reply({ deleted: true });
    }
    return fail('not found', 404);
  } catch {
    return fail('internal error', 500);
  }
}
