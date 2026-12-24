// Review findings of the answer cards: how a person really types a number or a code, and one IPv6 line.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { onRequest } from '../functions/api/cards/[[path]].js';
import { CONSENT_VERSION } from '../public/questions.js';
import { start } from '../public/page.js';

const ORIGIN = 'https://answers.example';
const ANSWERS = { side: 'yard', cats: 'yes' };
const NBSP = String.fromCharCode(160);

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
  return { db: { prepare: (query) => statement(query) } };
}

async function call(store, method, path, { ip = '203.0.113.77', body } = {}) {
  const request = new Request(ORIGIN + path, {
    method,
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
    body: body && JSON.stringify(body),
  });
  const response = await onRequest({ request, env: { DB: store.db } });
  return { status: response.status, data: await response.json() };
}
const make = (store, listing, ip) => call(store, 'POST', '/api/cards', {
  ip,
  body: { listing, answers: ANSWERS, consent: true, consent_version: CONSENT_VERSION },
});
const read = (store, code, ref, ip) => call(store, 'GET', '/api/cards?' + new URLSearchParams({ code, ref }), { ip });

// BH-029
test('the letter case of a listing number does not turn an honest card into another listing', async () => {
  for (const [typed, listed] of [['ws-103', 'WS-103'], ['Ws-103', 'WS-103'], ['WS-103', 'ws-103']]) {
    const store = d1();
    const { code } = (await make(store, typed)).data;
    const { data } = await read(store, code, listed);
    assert.equal(data.known, true, `${typed} read as ${listed}: ${JSON.stringify(data)}`);
    assert.equal(data.ref, listed, 'the number is answered as it was asked');
    assert.deepEqual((await read(store, code, 'WS-104')).data, { ref: 'WS-104', other_listing: true });
  }
});

// BH-029
test('a code typed in lower case or copied with spaces finds its card', async () => {
  const store = d1();
  const { code } = (await make(store, '160384221')).data;
  for (const typed of [code.toLowerCase(), ` ${code}`, `${code} `, ` ${code.toLowerCase()}  `]) {
    assert.equal((await read(store, typed, '160384221')).data.known, true, JSON.stringify(typed));
  }
});

// Just enough of a page: what the owner types, and whether the card can be made.
function open() {
  const elements = new Map();
  const sent = [];
  const element = () => {
    const listeners = {};
    return {
      disabled: false, checked: false, hidden: false, value: '', innerHTML: '', textContent: '',
      addEventListener: (type, fn) => (listeners[type] ??= []).push(fn),
      fire(type, target = this) { for (const fn of listeners[type] ?? []) fn({ target }); },
    };
  };
  const $ = (id) => elements.get(id) ?? elements.set(id, element()).get(id);
  start({
    document: { getElementById: $ },
    location: { hash: '' },
    fetch: async (path, init) => {
      sent.push(JSON.parse(init.body));
      return Response.json({ code: 'FW-2222', private_address: ORIGIN + '/#code=FW-2222&key=ab' }, { status: 201 });
    },
  });
  const button = { dataset: { answer: 'cats:yes' }, setAttribute() {}, closest: () => button };
  $('questions').fire('click', button);
  $('share').checked = true;
  return {
    type(value) {
      $('listing').value = value;
      $('listing').fire('input');
    },
    make() {
      $('make').fire('click');
      return sent;
    },
  };
}

// BH-027
test('a pasted label is never stored as part of the listing number', () => {
  for (const pasted of ['Scout-ID 160384221', 'ID 160384221', 'Nr 160 384 221', 'Online-ID: 160384221']) {
    const page = open();
    page.type(pasted);
    for (const body of page.make()) assert.equal(body.listing, '160384221', `"${pasted}" was sent as ${body.listing}`);
  }
});

// BH-027
test('a number typed in groups or with a space around it is the number', () => {
  for (const typed of ['160 384 221', ' 160384221 ', ['160', '384', '221'].join(NBSP)]) {
    const page = open();
    page.type(typed);
    assert.equal(page.make()[0]?.listing, '160384221', JSON.stringify(typed));
  }
});

// BH-027
test('the page says to enter the number without words', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(html.match(/<label id="number"[\s\S]*?<\/label>/)[0], /ohne Wörter/);
});

// Calls until the answer is 429, each time from another address.
async function allowed(send, address) {
  for (let i = 0; i < 1000; i++) {
    if ((await send(address(i))).status === 429) return i;
  }
  return 1000;
}
const inOneLine = (i) => `2001:db8:1:2::${i.toString(16)}`;
const NOW = Date.parse('2026-12-23T12:00:00Z');

// BH-029
test('one IPv6 line (a /64) has one limit for reading and one for making', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const store = d1();
  assert.ok(await allowed((ip) => read(store, 'FW-2222', '160384221', ip), inOneLine) < 1000, 'reading is not limited');
  assert.ok(await allowed((ip) => make(store, '160384221', ip), inOneLine) < 1000, 'making is not limited');
  // The same line written in other ways.
  for (const ip of ['2001:0DB8:0001:0002:ffff:ffff:ffff:ffff', '2001:db8:1:2:0:0:0:1']) {
    assert.equal((await read(store, 'FW-2222', '160384221', ip)).status, 429, ip);
  }
  assert.equal((await read(store, 'FW-2222', '160384221', '2001:db8:1:3::1')).status, 200, 'the next line is free');
});

test('a shortened IPv6 address is counted with its own line', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const store = d1();
  await allowed((ip) => read(store, 'FW-2222', '160384221', ip), (i) => `2001:db8::${i.toString(16)}`);
  assert.equal((await read(store, 'FW-2222', '160384221', '2001:db8:0:0:1::')).status, 429);
  assert.equal((await read(store, 'FW-2222', '160384221', '2001:db8:0:1::')).status, 200);
});

test('IPv4 addresses written as IPv6 are still counted one by one', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const store = d1();
  await allowed((ip) => read(store, 'FW-2222', '160384221', ip), () => '::ffff:203.0.113.1');
  assert.equal((await read(store, 'FW-2222', '160384221', '::ffff:203.0.113.2')).status, 200);
});
