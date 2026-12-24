// The shared read and the card function, as other sites and other pages call them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { onRequest } from '../functions/api/cards/[[path]].js';
import { CONSENT_VERSION } from '../public/questions.js';
import { registerActions } from '../public/bridge/bridge-actions.js';

test('check_unit rejects when the card store does not answer ok', async (t) => {
  let check;
  registerActions({ register: (action) => { check = action; } });
  t.mock.method(globalThis, 'fetch', async () => Response.json({ error: 'Too many.' }, { status: 429 }));
  await assert.rejects(check.execute({ code: 'FW-2222', ref: '160384221' }), /429/);
});

const ORIGIN = 'https://answers.example';
const NOW = Date.parse('2026-12-23T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;

function d1() {
  const sql = new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const statement = (query, args = []) => ({
    bind: (...next) => statement(query, next),
    first: async (column) => {
      const row = sql.prepare(query).get(...args);
      return row ? (column ? row[column] : { ...row }) : null;
    },
    run: async () => ({ success: true, meta: { changes: Number(sql.prepare(query).run(...args).changes) } }),
  });
  const column = (query) => sql.prepare(query).all().map((r) => Object.values(r)[0]);
  return { db: { prepare: (query) => statement(query) }, column };
}

async function call(store, method, path, { body, type = 'application/json' } = {}) {
  const request = new Request(ORIGIN + path, {
    method,
    headers: { ...(type && { 'Content-Type': type }), 'CF-Connecting-IP': '203.0.113.77' },
    body: body && new TextEncoder().encode(JSON.stringify(body)), // bytes get no type of their own
  });
  const response = await onRequest({ request, env: { DB: store.db } });
  return { status: response.status, data: await response.json() };
}
const card = (listing = '160384221') => ({ listing, answers: { cats: 'yes' }, consent: true, consent_version: CONSENT_VERSION });
const make = (store, listing, type) => call(store, 'POST', '/api/cards', { body: card(listing), type });
const read = (store, code, ref) => call(store, 'GET', '/api/cards?' + new URLSearchParams({ code, ref }));

test('the first call of a day deletes old salts, old counts and expired cards', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const store = d1();
  await make(store);
  t.mock.timers.setTime(NOW + 31 * DAY);
  await read(store, 'FW-2222', '160384221'); // only a read: no card is made
  assert.deepEqual(store.column('SELECT day FROM salts'), ['2027-01-23']);
  assert.deepEqual(store.column('SELECT DISTINCT day FROM hits'), ['2027-01-23']);
  assert.deepEqual(store.column('SELECT code FROM cards'), []);
});

test('a card that expires during the day is deleted when the next card is made', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const store = d1();
  const old = (await make(store)).data.code;
  t.mock.timers.setTime(NOW + 30 * DAY - 1000);
  await read(store, old, '160384221'); // the first call of that day, the card is still live
  t.mock.timers.setTime(NOW + 30 * DAY + 1000);
  const fresh = (await make(store)).data.code;
  assert.deepEqual(store.column('SELECT code FROM cards'), [fresh]);
});

test('the shared read takes a listing number given in groups', async () => {
  const store = d1();
  const { code } = (await make(store, '160384221')).data;
  for (const ref of ['160 384 221', ' 160384221 ', ['160', '384', '221'].join(String.fromCharCode(160))]) {
    const { status, data } = await read(store, code, ref);
    assert.equal(status, 200, ref);
    assert.equal(data.known, true, ref);
    assert.equal(data.ref, '160384221');
  }
  // Only digits lose their spaces: a label is never joined to the number.
  assert.equal((await read(store, code, 'ID 160384221')).status, 400);
});

test('a card is made only from a request that says it is JSON, and a refused one does not count', async () => {
  const store = d1();
  for (const type of ['', 'text/plain', 'application/x-www-form-urlencoded', 'text/plain; application/json']) {
    assert.equal((await make(store, '160384221', type)).status, 415, type);
  }
  assert.deepEqual(store.column('SELECT code FROM cards'), []);
  assert.deepEqual(store.column('SELECT n FROM hits'), []);
  assert.equal((await make(store, '160384221', 'Application/JSON; charset=utf-8')).status, 201);
});
