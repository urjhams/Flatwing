// The rent questions of a card (plan part C): year built, furnished, an exception to the rent cap. All optional.
// The keys and codes are the ones the Flatwing page takes from a card (docs/agent/CONTRACTS.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { onRequest as cards } from '../functions/api/cards/[[path]].js';
import { onRequest as page } from '../functions/c/[code].js';
import { CONSENT_VERSION, TRIAL_CONSENT_VERSION } from '../public/questions.js';
import { start } from '../public/page.js';
import { cardHtml } from '../public/card.js';
import { d1 } from './fake_d1.mjs';

const ORIGIN = 'https://answers.example';
const LISTING = '160384221'; // a sample number
const LIMIT = { timeout: 5000 };
const NOW = Date.parse('2026-12-25T12:00:00Z');
const EXCEPTIONS = ['none', 'first_use', 'full_modernisation', 'previous_rent', 'modernised', 'temporary', 'landlords_home', 'welfare', 'dormitory'];
const YEAR = 'Please give the year built as a year from 1850 to 2026, in four digits.';
const CHOOSE = 'Please choose from the given answers.';

async function call(store, handler, method, path, body, key) {
  const request = new Request(ORIGIN + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(key && { 'X-Edit-Key': key }) },
    body: body && JSON.stringify(body),
  });
  const response = await handler({ request, env: { DB: store.db } });
  return { status: response.status, data: await response.json() };
}
const order = (answers, version = CONSENT_VERSION, listing = LISTING) => ({ listing, answers, consent: true, consent_version: version });
const make = (store, answers, version, listing) => call(store, cards, 'POST', '/api/cards', order(answers, version, listing));
const plain = (markup) => markup.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

// BH-073
test('a card with only rent answers is made, and both reads give them back', LIMIT, async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  for (const answers of [{ built: 1850 }, { built: 2026 }, { furnished: 'no' }, ...EXCEPTIONS.map((exception) => ({ exception })),
    { heat: 'yes', built: 1968, furnished: 'yes', exception: 'none' }]) {
    const store = d1();
    const { status, data } = await make(store, answers);
    assert.equal(status, 201, JSON.stringify(answers));
    const read = await call(store, cards, 'GET', `/api/cards?code=${data.code}&ref=${LISTING}`);
    assert.deepEqual(read.data.answers, answers);
    assert.deepEqual((await call(store, page, 'POST', '/c/' + data.code, { ref: LISTING })).data.answers, answers);
  }
});

// BH-073
test('a year out of range, a word and a code that is not on the list are refused in a plain sentence', LIMIT, async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const store = d1();
  const good = (await make(store, { built: 1900 })).data;
  const key = good.private_address.match(/key=([0-9a-f]+)/)[1];
  const saved = store.cards();
  for (const [answers, words] of [
    ...[1849, 2027, 1895.5, '1895', 'old', null, true].map((built) => [{ built }, YEAR]),
    ...['maybe', 1, null, 'constructor'].map((furnished) => [{ furnished }, CHOOSE]),
    ...['new building', 'First_use', ['none'], 'toString'].map((exception) => [{ exception }, CHOOSE]),
    [{ cold_rent: 900 }, CHOOSE], [{ constructor: 'yes' }, CHOOSE], [{}, CHOOSE],
  ]) {
    assert.deepEqual(await make(store, answers), { status: 400, data: { error: words } }, JSON.stringify(answers));
    const change = { answers, consent: true, consent_version: CONSENT_VERSION };
    assert.deepEqual(await call(store, cards, 'PUT', '/api/cards/' + good.code, change, key), { status: 400, data: { error: words } });
  }
  assert.deepEqual(store.cards(), saved);
});

// The owner's page with the real function behind fetch.
function open(store, hash = '') {
  const elements = new Map();
  const element = () => {
    const listeners = {};
    return {
      disabled: false, checked: false, hidden: false, value: '', innerHTML: '', textContent: '',
      addEventListener: (type, fn) => (listeners[type] ??= []).push(fn),
      fire(type, target = this) { for (const fn of listeners[type] ?? []) fn({ target }); },
    };
  };
  const $ = (id) => elements.get(id) ?? elements.set(id, element()).get(id);
  const sent = [];
  const fetch = (path, init) => {
    sent.push(JSON.parse(init.body));
    return cards({ request: new Request(ORIGIN + path, init), env: { DB: store.db } });
  };
  start({ document: { getElementById: $ }, location: { hash, hostname: 'answers.example' }, fetch });
  const tap = (answer) => {
    const button = { dataset: { answer }, setAttribute() {}, closest: () => button };
    $('questions').fire('click', button);
  };
  const year = (value, badInput = false) => $('questions').fire('input', { id: 'built', value, validity: { badInput } });
  const agree = () => {
    $('listing').value = LISTING;
    $('share').checked = true;
    $('share').fire('change');
  };
  return { $, sent, tap, year, agree };
}
async function until(done, what) {
  const end = performance.now() + 2000;
  while (!done() && performance.now() < end) await nextTurn();
  assert.ok(done(), what);
}

// BH-073
test('both forms offer the three rent questions under their own heading, the year as a number field', LIMIT, (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  for (const [hash, heading] of [['', /Für die Mietprüfung \(freiwillig\) For the rent check \(optional\)/],
    ['#trial=WS-103', /For the rent check \(optional\) Für die Mietprüfung \(freiwillig\)/]]) {
    const markup = open(d1(), hash).$('questions').innerHTML;
    const [four, rent] = markup.split('<h2');
    assert.doesNotMatch(four, /furnished|exception|built/);
    assert.match(plain('<h2' + rent), heading);
    assert.deepEqual([...rent.matchAll(/<(?:input|textarea|select)\b[^>]*>/g)].map((m) => m[0]),
      ['<input id="built" type="number" inputmode="numeric" min="1850" max="2026" step="1" autocomplete="off">']);
    assert.deepEqual([...rent.matchAll(/data-answer="([a-z]+):([a-z_]+)"/g)].map((m) => `${m[1]}:${m[2]}`),
      ['furnished:yes', 'furnished:no', ...EXCEPTIONS.map((code) => 'exception:' + code)]);
    for (const words of [/Baujahr/, /Year built/, /Möbliert/, /Furnished/, /Ausnahme von der Mietpreisbremse/, /An exception to the rent cap/,
      /Keine/, /None/, /Erste Nutzung nach dem 1\. Oktober 2014/, /First used after 1 October 2014/]) assert.match(plain(rent), words);
    assert.ok(!markup.includes(String.fromCharCode(0x2014)));
  }
});

// BH-073
test('a form sends the year as a number, also when nothing else is answered', LIMIT, async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  for (const [hash, listing] of [['', LISTING], ['#trial=WS-103', 'WS-103']]) {
    const store = d1();
    const { $, sent, year, agree } = open(store, hash);
    agree();
    assert.equal($('make').disabled, true, 'nothing is answered yet');
    year('1895');
    assert.equal($('make').disabled, false);
    $('make').fire('click');
    await until(() => $('result').innerHTML, 'no done screen');
    assert.deepEqual(sent[0].answers, { built: 1895 });
    assert.equal(sent[0].listing, listing);
    assert.equal(store.cards()[0].answers, '{"built":1895}');
  }
});

// BH-073
test('a year that is none holds the button back, and an emptied field is no answer', LIMIT, (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const { $, sent, tap, year, agree } = open(d1());
  agree();
  tap('furnished:yes');
  for (const [value, badInput] of [['1849'], ['2027'], ['95'], ['1.9e3'], ['', true]]) {
    year(value, badInput);
    assert.equal($('make').disabled, true, value);
  }
  year('');
  assert.equal($('make').disabled, false);
  $('make').fire('click');
  assert.deepEqual(sent[0].answers, { furnished: 'yes' });
});

// BH-073
test('the card page shows the rent answers with the others, and leaves out what is none', LIMIT, (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const card = { known: true, ref: 'WS-103', trial: true, as_of: '2026-12-25T12:00:00.000Z', expires: '2026-12-26T12:00:00.000Z' };
  const text = plain(cardHtml({ ...card, answers: { heat: 'no', built: 1968, furnished: 'no', exception: 'full_modernisation' } }, 'FW-7K2M', ORIGIN));
  assert.match(text, /Heating works Heizung läuft No Nein Year built Baujahr 1968 Furnished Möbliert No Nein/);
  assert.match(text, /An exception to the rent cap Ausnahme von der Mietpreisbremse First letting after a comprehensive modernisation Erste Vermietung nach umfassender Modernisierung/);
  const none = plain(cardHtml({ ...card, answers: { heat: 'no', built: '<b>', furnished: 'constructor', exception: 'x' } }, 'FW-7K2M', ORIGIN));
  assert.doesNotMatch(none, /Year built|Furnished|exception/);
});
