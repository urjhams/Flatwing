// PA-03: an owner makes a card, changes it and deletes it.
//
// What the builder has to provide:
//   schema.sql                        the D1 tables (never KV)
//   wrangler.jsonc                    the D1 binding DB
//   public/questions.js               QUESTIONS { key: [label, { code: label }] }, CONSENT_VERSION
//   functions/api/cards/[[path]].js   onRequest({ request, env })
//     POST   /api/cards        { listing, answers, consent: true, consent_version } -> { code, private_address }
//     PUT    /api/cards/:code  { answers, consent: true, consent_version }, header X-Edit-Key
//     DELETE /api/cards/:code  header X-Edit-Key
//   private_address = <origin>/#code=FW-XXXX&key=<secret>. The part after # never reaches a server log.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { onRequest } from '../functions/api/cards/[[path]].js';
import { QUESTIONS, CONSENT_VERSION } from '../public/questions.js';

const ORIGIN = 'https://answers.example';
const LISTING = '160384221'; // a sample number
const DAY = 24 * 60 * 60 * 1000;

// A small stand-in for D1 on node:sqlite.
function d1() {
  const sql = new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const statement = (query, args = []) => ({
    bind: (...next) => statement(query, next),
    first: async (column) => {
      const row = sql.prepare(query).get(...args);
      if (!row) return null;
      return column ? row[column] : { ...row };
    },
    all: async () => ({ success: true, results: sql.prepare(query).all(...args).map((r) => ({ ...r })) }),
    run: async () => {
      const { changes } = sql.prepare(query).run(...args);
      return { success: true, meta: { changes: Number(changes) } };
    },
  });
  const db = {
    prepare: (query) => statement(query),
    batch: async (list) => Promise.all(list.map((s) => s.run())),
    exec: async (query) => sql.exec(query),
  };
  const rows = () => sql
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
    .all()
    .flatMap(({ name }) => sql.prepare(`SELECT * FROM "${name}"`).all().map((r) => ({ ...r })));
  return { db, rows, dump: () => JSON.stringify(rows()) };
}

async function call(store, method, path, { body, headers = {} } = {}) {
  const request = new Request(ORIGIN + path, {
    method,
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN, ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const response = await onRequest({ request, env: { DB: store.db } });
  const text = await response.text();
  return { status: response.status, headers: response.headers, data: text ? JSON.parse(text) : null };
}

const questionKeys = () => Object.keys(QUESTIONS);
const codesOf = (key) => Object.keys(QUESTIONS[key][1]);
const pick = (which) => Object.fromEntries(questionKeys().map((k) => [k, codesOf(k).at(which)]));
const order = (extra = {}) => ({
  listing: LISTING,
  answers: pick(0),
  consent: true,
  consent_version: CONSENT_VERSION,
  ...extra,
});

async function make(store, extra, headers) {
  const res = await call(store, 'POST', '/api/cards', { body: order(extra), headers });
  assert.ok(res.status === 200 || res.status === 201, `making a card answered ${res.status}: ${JSON.stringify(res.data)}`);
  return res;
}

function secretOf(data) {
  const address = new URL(data.private_address);
  assert.equal(address.origin, ORIGIN);
  assert.equal(address.search, '', 'the secret must not be in the query, servers log it');
  const fragment = new URLSearchParams(address.hash.slice(1));
  assert.equal(fragment.get('code'), data.code);
  const key = fragment.get('key');
  assert.match(key ?? '', /^[A-Za-z0-9_-]{22,}$/);
  return key;
}

// The stored times of a row, whether kept as text or as a number.
const times = (row) => Object.values(row).flatMap((v) => {
  if (typeof v === 'string' && /^\d{4}-\d\d-\d\d/.test(v)) return [Date.parse(v)];
  if (typeof v === 'number' && v > 1e12) return [v];
  if (typeof v === 'number' && v > 1e9) return [v * 1000];
  return [];
});

const noCard = (store) => {
  assert.ok(!store.dump().includes(LISTING), 'something about the card was stored');
  assert.doesNotMatch(store.dump(), /FW-/);
};

// BH-027
test('there are one to eight fixed questions, each with fixed answer codes', () => {
  const keys = questionKeys();
  assert.ok(keys.length >= 1 && keys.length <= 8, `${keys.length} questions`);
  for (const key of keys) {
    assert.ok(codesOf(key).length >= 2, `${key} has no choice`);
    for (const code of codesOf(key)) assert.match(code, /^[a-z0-9_]{1,20}$/);
  }
  assert.ok(CONSENT_VERSION, 'the consent text has a version');
});

test('the cards live in D1, bound as DB, never in KV', () => {
  const file = new URL('../wrangler.jsonc', import.meta.url);
  assert.ok(existsSync(file), 'sites/answers/wrangler.jsonc is missing');
  const config = readFileSync(file, 'utf8');
  assert.match(config, /"d1_databases"/);
  assert.match(config, /"binding"\s*:\s*"DB"/);
  assert.doesNotMatch(config, /kv_namespaces/);
});

// BH-027
test('a card gives a code and a private address, shown once', async () => {
  const store = d1();
  const res = await make(store);
  assert.match(res.data.code, /^FW-[A-Z0-9]{4}$/);
  const key = secretOf(res.data);
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  assert.ok(!store.dump().includes(key), 'the private key is stored in clear');
});

test('stored: listing number, answer codes, consent version and time, end date in 30 days', async () => {
  const store = d1();
  const before = Date.now();
  const { data } = await make(store);
  const after = Date.now();
  const row = store.rows().find((r) => Object.values(r).includes(data.code));
  assert.ok(row, 'no row holds the code');
  const stored = JSON.stringify(row);
  assert.ok(stored.includes(LISTING));
  for (const code of Object.values(pick(0))) assert.ok(stored.includes(code), `answer ${code} is not stored`);
  assert.ok(Object.values(row).some((v) => String(v) === String(CONSENT_VERSION)), 'consent version is not stored');
  const found = times(row);
  // one second of slack for times kept in whole seconds
  assert.ok(found.some((t) => t >= before - 1000 && t <= after + 1000), 'consent time is not stored');
  assert.ok(found.some((t) => t >= before + 30 * DAY - 1000 && t <= after + 30 * DAY + 1000), 'no end date 30 days ahead');
});

test('nothing about the person is stored', async () => {
  const store = d1();
  const res = await call(store, 'POST', '/api/cards', {
    body: order({ name: 'Erika Beispiel', email: 'erika@example.org', address: 'Beispielweg 7' }),
    headers: { 'CF-Connecting-IP': '203.0.113.77', 'User-Agent': 'SampleBrowser/9' },
  });
  assert.ok(res.status < 500, `answered ${res.status}`); // refusing or ignoring the extra fields are both fine
  for (const secret of ['Erika', 'erika@example.org', 'Beispielweg', '203.0.113.77', 'SampleBrowser']) {
    assert.ok(!store.dump().includes(secret), `${secret} was stored`);
  }
});

// BH-028
test('without consent no card is made and nothing is stored', async () => {
  for (const consent of [undefined, false, 'true', 'false', 1, null]) {
    const store = d1();
    const res = await call(store, 'POST', '/api/cards', { body: order({ consent }) });
    assert.equal(res.status, 400, `consent ${JSON.stringify(consent)}`);
    assert.equal(res.data.code, undefined);
    noCard(store);
  }
});

test('consent to another version of the text does not count', async () => {
  const store = d1();
  const res = await call(store, 'POST', '/api/cards', { body: order({ consent_version: 'not-this-text' }) });
  assert.equal(res.status, 400);
  noCard(store);
});

test('no free text: only the fixed questions and their codes', async () => {
  const first = questionKeys()[0] ?? 'pets';
  const bad = [
    { answers: { ...pick(0), [first]: 'Call me on Tuesday' } },
    { answers: { ...pick(0), note: 'Call me on Tuesday' } },
    { answers: { [first]: ['Call me on Tuesday'] } },
    { answers: { toString: 'yes' } },
    { answers: {} },
    { listing: 'Erika Beispiel, Beispielweg 7' },
  ];
  for (const extra of bad) {
    const store = d1();
    const res = await call(store, 'POST', '/api/cards', { body: order(extra) });
    assert.equal(res.status, 400, JSON.stringify(extra));
    assert.doesNotMatch(store.dump(), /Call me|Erika|FW-/);
  }
});

test('codes and private addresses are random, from crypto.getRandomValues', async (t) => {
  t.mock.method(Math, 'random', () => 0.5);
  const random = t.mock.method(globalThis.crypto, 'getRandomValues');
  const store = d1();
  const codes = new Set();
  const keys = new Set();
  for (let i = 0; i < 20; i++) {
    const { data } = await make(store);
    codes.add(data.code);
    keys.add(secretOf(data));
  }
  assert.ok(random.mock.callCount() >= 20, 'crypto.getRandomValues is not used');
  assert.equal(codes.size, 20);
  assert.equal(keys.size, 20);
});

test('the private address changes the answers', async () => {
  const store = d1();
  const { data } = await make(store);
  const key = secretOf(data);
  const answers = pick(-1);
  const res = await call(store, 'PUT', `/api/cards/${data.code}`, {
    body: { answers, consent: true, consent_version: CONSENT_VERSION },
    headers: { 'X-Edit-Key': key },
  });
  assert.equal(res.status, 200, JSON.stringify(res.data));
  const row = store.rows().find((r) => Object.values(r).includes(data.code));
  assert.ok(row, 'the card keeps its code');
  const stored = JSON.stringify(row);
  assert.ok(stored.includes(LISTING));
  for (const code of Object.values(answers)) assert.ok(stored.includes(code), `answer ${code} is not stored`);
});

test('a change needs consent and takes no free text', async () => {
  const store = d1();
  const { data } = await make(store);
  const key = secretOf(data);
  const saved = store.dump();
  const first = questionKeys()[0];
  for (const body of [
    { answers: pick(-1), consent_version: CONSENT_VERSION },
    { answers: { [first]: 'Call me on Tuesday' }, consent: true, consent_version: CONSENT_VERSION },
  ]) {
    const res = await call(store, 'PUT', `/api/cards/${data.code}`, { body, headers: { 'X-Edit-Key': key } });
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.equal(store.dump(), saved);
  }
});

test('without the right key a card cannot be changed or deleted', async () => {
  const store = d1();
  const mine = (await make(store)).data;
  const other = (await make(store, { listing: '99999999' })).data;
  const saved = JSON.stringify(store.rows().find((r) => Object.values(r).includes(mine.code)));
  const change = { answers: pick(-1), consent: true, consent_version: CONSENT_VERSION };
  for (const headers of [{}, { 'X-Edit-Key': 'x'.repeat(32) }, { 'X-Edit-Key': secretOf(other) }]) {
    for (const [method, body] of [['PUT', change], ['DELETE', undefined]]) {
      const res = await call(store, method, `/api/cards/${mine.code}`, { body, headers });
      assert.ok([401, 403, 404].includes(res.status), `${method} answered ${res.status}`);
      assert.equal(JSON.stringify(store.rows().find((r) => Object.values(r).includes(mine.code))), saved);
    }
  }
});

test('the private address deletes the card', async () => {
  const store = d1();
  const { data } = await make(store);
  const res = await call(store, 'DELETE', `/api/cards/${data.code}`, { headers: { 'X-Edit-Key': secretOf(data) } });
  assert.ok(res.status === 200 || res.status === 204, `answered ${res.status}`);
  assert.ok(!store.dump().includes(data.code), 'the card is still there');
  assert.ok(!store.dump().includes(LISTING), 'the listing number is still there');
});
