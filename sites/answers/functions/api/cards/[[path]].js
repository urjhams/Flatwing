// The answer cards: GET /api/cards?code=&ref= (the shared read), POST /api/cards, PUT and DELETE /api/cards/:code with X-Edit-Key.
// Of the caller only the address is used, to limit making and reading: kept as a hash with a salt of the day, never in clear.
import { CONSENT_VERSION, FIRST_YEAR, TRIAL_CONSENT_VERSION, TRIAL_FLATS, isTrial, saidOf } from '../../../public/questions.js';
import { LISTING, MAX_BODY, hex, isJson, overLimit, reply, sha256 } from '../../../shared/cards.js';

const DAY = 24 * 60 * 60 * 1000;
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // no 0 O 1 I L

const fail = (error, status = 400) => reply({ error }, status);

function newCode() {
  const limit = 256 - (256 % ALPHABET.length); // rejection sampling, no modulo bias
  let out = '';
  while (out.length < 4) {
    const [b] = crypto.getRandomValues(new Uint8Array(1));
    if (b < limit) out += ALPHABET[b % ALPHABET.length];
  }
  return 'FW-' + out;
}

const NO_CONSENT = 'Please agree to the current consent text first.';

// The body as an object with only the allowed fields and a current consent, or { error }.
async function readBody(request, fields) {
  const text = await request.text();
  if (text.length > MAX_BODY) return { error: 'The request is too large.' };
  let body;
  try { body = JSON.parse(text); } catch { return { error: 'The request is not valid JSON.' }; }
  if (!body || typeof body !== 'object') return { error: 'The request is not a JSON object.' };
  const allowed = [...fields, 'consent', 'consent_version'];
  if (Object.keys(body).some((k) => !allowed.includes(k))) return { error: 'Unknown field. Free text is not accepted.' };
  if (body.consent !== true || ![CONSENT_VERSION, TRIAL_CONSENT_VERSION].includes(body.consent_version)) {
    return { error: NO_CONSENT };
  }
  return body;
}

// At least one answer, and only fixed questions with their fixed codes, or a year built. Says what is wrong, or null.
function refusal(answers) {
  const entries = answers && typeof answers === 'object' ? Object.entries(answers) : [];
  const wrong = entries.find(([key, value]) => !saidOf(key, value));
  if (wrong?.[0] === 'built') return `Please give the year built as a year from ${FIRST_YEAR} to ${new Date().getFullYear()}, in four digits.`;
  return wrong || !entries.length ? 'Please choose from the given answers.' : null;
}

async function create(request, db) {
  const body = await readBody(request, ['listing', 'answers']);
  // The consent says which kind is asked for, and each kind has its own limit. What has no current consent counts as real.
  if (await overLimit(request, db, !body.error && isTrial(body.consent_version) ? 'trial' : 'make')) {
    return fail('Too many cards made from this address today. Please try again tomorrow.', 429);
  }
  if (body.error) return fail(body.error);
  const { listing, answers } = body;
  if (typeof listing !== 'string' || !LISTING.test(listing)) return fail('Please enter the listing number only.');
  // Which consent text was agreed to says which kind of card it is. A trial can never answer for a real listing.
  const trial = isTrial(body.consent_version);
  if (trial && !Object.hasOwn(TRIAL_FLATS, listing)) return fail('A trial card is only for the sample flats WS-101, WS-102 and WS-103.');
  const wrong = refusal(answers);
  if (wrong) return fail(wrong);

  const key = hex(crypto.getRandomValues(new Uint8Array(16)));
  const keyHash = await sha256(key);
  const now = Date.now();
  const time = new Date(now).toISOString();
  const expires = new Date(now + (trial ? 1 : 30) * DAY).toISOString();
  const insert = db.prepare('INSERT OR IGNORE INTO cards (code, listing, answers, consent_version, consent_time, expires, key_hash) VALUES (?, ?, ?, ?, ?, ?, ?)');
  for (let i = 0; i < 5; i++) { // a taken code is drawn again
    const code = newCode();
    // Stored and compared in capitals: a phone capitalises the first letter only.
    const { meta } = await insert.bind(code, listing.toUpperCase(), JSON.stringify(answers), body.consent_version, time, expires, keyHash).run();
    if (meta.changes === 1) {
      // After # the key never reaches a server log.
      const private_address = `${new URL(request.url).origin}/#code=${code}&key=${key}${trial ? `&trial=${listing}` : ''}`;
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
  const wrong = refusal(body.answers);
  if (wrong) return fail(wrong);
  // The kind stays: with the other kind's consent text a trial would become a real card.
  const stored = await db.prepare(`SELECT consent_version FROM cards WHERE ${mine}`).bind(code, keyHash, time).first('consent_version');
  if (stored === null) return noCard();
  if (isTrial(stored) !== isTrial(body.consent_version)) return fail(NO_CONSENT);
  // The end date stays: a change does not make the card live longer.
  const { meta } = await db.prepare(`UPDATE cards SET answers = ?, consent_version = ?, consent_time = ? WHERE ${mine}`)
    .bind(JSON.stringify(body.answers), body.consent_version, time, code, keyHash, time).run();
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
  const card = await db.prepare('SELECT listing, answers, consent_version, consent_time FROM cards WHERE code = ? AND expires > ?')
    .bind(code, new Date().toISOString()).first();
  if (!card) return share({ ref, known: false });
  if (card.listing !== ref.toUpperCase()) return share({ ref, other_listing: true });
  // consent_time is the time of the last change, so it dates the answers.
  return share({ ref, known: true, answers: JSON.parse(card.answers), as_of: card.consent_time, by: 'card', ...(isTrial(card.consent_version) && { trial: true }) });
}

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const path = url.pathname.slice('/api/cards'.length);
  if (path === '' && request.method === 'GET') return read(request, url.searchParams, env.DB);
  if (path === '' && request.method === 'POST') {
    if (!isJson(request)) return fail('Please send the card as JSON.', 415);
    return create(request, env.DB);
  }
  if (path.startsWith('/') && ['PUT', 'DELETE'].includes(request.method)) {
    return changeOrDelete(request, env.DB, path.slice(1));
  }
  return fail('Not found.', 404);
}
