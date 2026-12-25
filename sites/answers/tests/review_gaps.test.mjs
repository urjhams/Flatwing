// Review findings of the answer cards: choosing an answer, expired and oversized requests, a taken code, change mode.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { onRequest } from '../functions/api/cards/[[path]].js';
import { CONSENT_VERSION } from '../public/questions.js';
import { start } from '../public/page.js';

const ORIGIN = 'https://answers.example';
const LISTING = '160384221'; // a sample number
const DAY = 24 * 60 * 60 * 1000;
const read = (name) => readFileSync(new URL('../public/' + name, import.meta.url), 'utf8');
const card = { listing: LISTING, answers: { cats: 'yes' }, consent: true, consent_version: CONSENT_VERSION };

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
  const codes = () => sql.prepare('SELECT code FROM cards ORDER BY code').all().map((r) => r.code);
  return { db: { prepare: (query) => statement(query) }, codes };
}

async function call(store, method, path, body, key) {
  const request = new Request(ORIGIN + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(key && { 'X-Edit-Key': key }) },
    body,
  });
  const response = await onRequest({ request, env: { DB: store.db } });
  return { status: response.status, data: await response.json() };
}
const make = (store, body = JSON.stringify(card)) => call(store, 'POST', '/api/cards', body);

// BH-033
test('an expired card can be neither changed nor deleted', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-23T12:00:00Z') });
  const store = d1();
  const { code, private_address } = (await make(store)).data;
  const key = private_address.split('key=')[1];
  t.mock.timers.setTime(Date.now() + 31 * DAY);
  const { listing, ...change } = card;
  assert.equal((await call(store, 'PUT', '/api/cards/' + code, JSON.stringify(change), key)).status, 404);
  assert.equal((await call(store, 'DELETE', '/api/cards/' + code, undefined, key)).status, 404);
});

test('a body over the size limit is refused, even when the card in it is good', async () => {
  const store = d1();
  const { status } = await make(store, JSON.stringify(card) + ' '.repeat(2048));
  assert.equal(status, 400);
  assert.deepEqual(store.codes(), []);
});

test('a taken code is drawn again', async (t) => {
  const bytes = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1]; // FW-2222, FW-2222 again, then FW-3333
  const random = crypto.getRandomValues.bind(crypto);
  t.mock.method(crypto, 'getRandomValues', (array) => {
    if (array.length !== 1) return random(array);
    array[0] = bytes.shift();
    return array;
  });
  const store = d1();
  assert.equal((await make(store)).data.code, 'FW-2222');
  assert.equal((await make(store)).data.code, 'FW-3333');
  assert.deepEqual(store.codes(), ['FW-2222', 'FW-3333']);
});

// The page with buttons that keep what is set on them.
function open(hash = '') {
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
    location: { hash },
    fetch: async (path, init) => {
      sent.push(JSON.parse(init.body));
      return Response.json({ code: 'FW-2222', private_address: ORIGIN + '/#code=FW-2222&key=ab' }, { status: 201 });
    },
  });
  const parentElement = { querySelectorAll: () => buttons };
  const buttons = ['cats:yes', 'cats:no'].map((answer) => {
    const attributes = {};
    const button = { dataset: { answer }, parentElement, attributes, closest: () => button, setAttribute: (name, value) => { attributes[name] = value; } };
    return button;
  });
  const tap = (i) => $('questions').fire('click', buttons[i]);
  const pressed = () => buttons.map((b) => b.attributes['aria-pressed']);
  const make = () => {
    $('listing').value = LISTING;
    $('share').checked = true;
    $('share').fire('change');
    $('make').fire('click');
  };
  return { $, tap, pressed, make, sent };
}

// BH-027
test('the chosen answer is shown as pressed, and a second tap takes it out of what is sent', () => {
  const page = open();
  page.tap(0);
  assert.deepEqual(page.pressed(), ['true', 'false']);
  page.tap(1);
  assert.deepEqual(page.pressed(), ['false', 'true']);
  page.tap(1);
  assert.deepEqual(page.pressed(), ['false', 'false']);
  page.make();
  assert.deepEqual(page.sent, [], 'no answer is left, so there is nothing to make');

  const other = open();
  other.tap(0);
  other.$('questions').fire('click', { closest: () => null });
  other.make();
  assert.deepEqual(other.sent[0].answers, { cats: 'yes' });
});

test('the form is hidden once the card is made', async () => {
  const page = open();
  page.tap(0);
  page.make();
  for (const end = performance.now() + 2000; !page.$('form').hidden && performance.now() < end;) await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(page.$('form').hidden, true);
});

test('change mode hides the number and the how-to lines, and keeps the English line', () => {
  const page = open('#code=FW-2222&key=ab');
  assert.equal(page.$('number').hidden, true);
  assert.equal(page.$('make').innerHTML, 'Änderungen speichern<small lang="en">Save changes</small>');
  assert.ok(read('page.css').includes('#form:has(#edit:not([hidden]))~.about .how{display:none}'));
});

test('the consent terms are in German before they are in English', () => {
  const label = read('index.html').match(/<label class="consent">[\s\S]*?<\/label>/)[0];
  const german = label.indexOf('Leser meines Inserats dürfen diese Antworten 30 Tage lang sehen');
  assert.ok(german >= 0 && german < label.indexOf('lang="en"'));
});
