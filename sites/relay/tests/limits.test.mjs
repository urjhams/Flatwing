// The relay's limits: calls per address and day, and what Workers AI says when the free amount is gone.
// Sample addresses kept for documentation; the database is a stand-in for D1 on node:sqlite.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../src/worker.js';
import { CALLS_A_DAY, BYTES_A_DAY, EVERYBODY } from '../src/limits.js';

const LIMIT = { timeout: 5000 };
const MODEL = '@cf/google/gemma-4-26b-a4b-it';
const NOW = Date.parse('2026-12-24T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const IP = '203.0.113.77';
const IP2 = '198.51.100.23';
const SAY = {
  address: 'You have used today\'s free questions from this connection. The rest of the page works without them. They are back tomorrow, or you can use your own AI key.',
  usedUp: 'The free assistant is used up for today. The rest of the page works without it. It is back tomorrow, or you can use your own AI key.',
  failed: 'The free assistant did not answer. Try again in a moment.',
};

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
    run: async () => ({ success: true, meta: { changes: Number(sql.prepare(query).run(...args).changes) } }),
  });
  const rows = (table) => sql.prepare(`SELECT * FROM ${table}`).all().map((r) => ({ ...r }));
  return { prepare: (query) => statement(query), rows };
}

function env(DB = d1(), failure) {
  const e = {
    DB,
    ran: 0,
    AI: {
      run: async () => {
        e.ran++;
        if (failure) throw failure;
        return new Response('data: [DONE]\n\n').body;
      },
    },
  };
  return e;
}

const bodyOf = (content) => JSON.stringify({ model: MODEL, messages: [{ role: 'user', content }], stream: true });
const send = (e, ip, body) => worker.fetch(new Request('https://relay.example/v1/chat/completions', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
  body,
}), e);
const ask = (e, ip = IP, content = 'Hello') => send(e, ip, bodyOf(content));
// A body of exactly so many bytes, and one address for each number.
const sized = (bytes) => bodyOf('a'.repeat(bytes - bodyOf('').length));
const address = (i) => `10.0.${Math.floor(i / 256)}.${i % 256}`;
const addressRows = (e) => e.DB.rows('hits').filter((r) => r.who !== EVERYBODY);
const dayRow = (e) => e.DB.rows('hits').find((r) => r.who === EVERYBODY);

async function refusal(response, status, sentence) {
  assert.equal(response.status, status);
  assert.match(response.headers.get('Content-Type'), /^text\/plain/);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), '*');
  assert.equal(await response.text(), sentence);
}

async function useUp(e, ip, times = 60) {
  for (let i = 0; i < times; i++) assert.equal((await ask(e, ip)).status, 200, `call ${i + 1}`);
}

const clock = (t) => t.mock.timers.enable({ apis: ['Date'], now: NOW });

test('the 61st call of a day from one address is 429 and does not reach Workers AI', LIMIT, async (t) => {
  clock(t);
  const e = env();
  await useUp(e, IP);
  await refusal(await ask(e), 429, SAY.address);
  assert.equal(e.ran, 60);
  assert.equal((await ask(e, IP2)).status, 200, 'another address still passes');
});

test('the next UTC day passes again, and the old rows are gone', LIMIT, async (t) => {
  clock(t);
  const e = env();
  await useUp(e, IP);
  t.mock.timers.setTime(Date.parse('2026-12-24T23:59:59Z'));
  await refusal(await ask(e), 429, SAY.address);
  t.mock.timers.setTime(Date.parse('2026-12-25T00:00:00Z'));
  assert.equal((await ask(e)).status, 200);
  assert.deepEqual(addressRows(e).map((r) => [r.day, r.n]), [['2026-12-25', 1]]);
  assert.deepEqual(e.DB.rows('hits').map((r) => r.day), ['2026-12-25', '2026-12-25']);
  assert.deepEqual(e.DB.rows('salts').map((r) => r.day), ['2026-12-25']);
});

test('two IPv6 addresses of one /64 share a counter, the next /64 does not', LIMIT, async (t) => {
  clock(t);
  const e = env();
  await useUp(e, '2001:db8:1:2::1');
  await refusal(await ask(e, '2001:0db8:0001:0002:ffff:ffff:ffff:ffff'), 429, SAY.address);
  assert.equal((await ask(e, '2001:db8:1:3::1')).status, 200);
});

test('IPv4 addresses written as IPv6 are counted one by one', LIMIT, async (t) => {
  clock(t);
  const e = env();
  await useUp(e, '::ffff:203.0.113.77');
  assert.equal((await ask(e, '::ffff:198.51.100.23')).status, 200);
});

test('only a salted hash of the address and a count are stored, and the salt changes with the day', LIMIT, async (t) => {
  clock(t);
  const e = env();
  await ask(e, IP, 'a private question');
  const [hit] = addressRows(e);
  assert.deepEqual(Object.keys(hit), ['day', 'who', 'n', 'bytes']);
  assert.match(hit.who, /^[0-9a-f]{64}$/);
  assert.doesNotMatch(JSON.stringify([e.DB.rows('hits'), e.DB.rows('salts')]), /203\.0\.113|private/);
  const other = env();
  await ask(other);
  assert.notEqual(addressRows(other)[0].who, hit.who, 'the hash has no salt');
  t.mock.timers.setTime(NOW + DAY);
  await ask(e);
  assert.notEqual(addressRows(e)[0].who, hit.who, 'the same hash on the next day');
});

test('a database that fails or is missing refuses the call and nothing reaches Workers AI', LIMIT, async () => {
  const broken = { prepare: () => { throw new Error('D1_ERROR'); } };
  for (const DB of [broken, null]) {
    const e = env(DB);
    await refusal(await ask(e), 503, SAY.failed);
    assert.equal(e.ran, 0);
  }
});

test('Workers AI errors 3036 and 3040 give the used-up sentence', LIMIT, async () => {
  for (const message of [
    '3036: You have used up your daily free allocation of 10,000 neurons.',
    'AiError: you have used up your daily free allocation',
    '3040: Capacity temporarily exceeded, please try again.',
    'InferenceUpstreamError: 3040',
  ]) {
    await refusal(await ask(env(d1(), new Error(message))), 429, SAY.usedUp);
  }
});

test('the limits of the whole relay are 240 calls and 4,000,000 bytes a day, under a key no hash can equal', LIMIT, () => {
  assert.equal(CALLS_A_DAY, 240);
  assert.equal(BYTES_A_DAY, 4_000_000);
  assert.doesNotMatch(EVERYBODY, /^[0-9a-f]{64}$/);
});

test('call 241 of a day, each from another address, is 429 and does not reach Workers AI; the next day passes', LIMIT, async (t) => {
  clock(t);
  const e = env();
  for (let i = 0; i < 240; i++) assert.equal((await ask(e, address(i))).status, 200, `call ${i + 1}`);
  await refusal(await ask(e, address(240)), 429, SAY.usedUp);
  await refusal(await ask(e, address(241)), 429, SAY.usedUp);
  assert.equal(e.ran, 240);
  assert.equal(dayRow(e).n, 240, 'a refused call is not counted');
  t.mock.timers.setTime(NOW + DAY);
  assert.equal((await ask(e, address(240))).status, 200);
  assert.deepEqual([dayRow(e).day, dayRow(e).n, dayRow(e).bytes], ['2026-12-25', 1, sized(dayRow(e).bytes).length]);
  assert.equal(e.DB.rows('hits').filter((r) => r.day !== '2026-12-25').length, 0, 'old days are gone');
});

test('the call that would pass 4,000,000 bytes in a day is refused, one that just fits is not', LIMIT, async (t) => {
  clock(t);
  const e = env();
  for (let i = 0; i < 124; i++) assert.equal((await send(e, address(i), sized(32_000))).status, 200, `call ${i + 1}`);
  assert.equal((await send(e, address(124), sized(31_000))).status, 200);
  await refusal(await send(e, address(125), sized(1_001)), 429, SAY.usedUp);
  assert.equal(e.ran, 125);
  assert.deepEqual([dayRow(e).n, dayRow(e).bytes], [125, 3_999_000], 'a refused call adds nothing');
  assert.equal((await send(e, address(126), sized(1_000))).status, 200);
  assert.equal(dayRow(e).bytes, 4_000_000);
  await refusal(await ask(e, address(127)), 429, SAY.usedUp);
  assert.equal(e.ran, 126);
  t.mock.timers.setTime(NOW + DAY);
  assert.equal((await send(e, address(127), sized(32_000))).status, 200);
});

test('the bytes counted are bytes, not letters', LIMIT, async (t) => {
  clock(t);
  const e = env();
  const body = bodyOf('Grüße');
  await send(e, IP, body);
  assert.equal(dayRow(e).bytes, Buffer.byteLength(body));
});

test('calls over the limit of their address take nothing from the day of everybody', LIMIT, async (t) => {
  clock(t);
  const e = env();
  await useUp(e, IP);
  for (let i = 0; i < 5; i++) await refusal(await ask(e), 429, SAY.address);
  assert.equal(dayRow(e).n, 60);
  assert.equal((await ask(e, IP2)).status, 200);
});

test('a database that fails only at the count of the whole day refuses the call', LIMIT, async (t) => {
  clock(t);
  const DB = d1();
  const e = env({ ...DB, prepare: (query) => {
    if (/bytes/.test(query)) throw new Error('D1_ERROR');
    return DB.prepare(query);
  } });
  await refusal(await ask(e), 503, SAY.failed);
  assert.equal(e.ran, 0);
});
