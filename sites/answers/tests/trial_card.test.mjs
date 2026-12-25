// "Try it as the owner": a trial card for one of the three sample flats. It ends after one day and never
// becomes a real card.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { onRequest } from '../functions/api/cards/[[path]].js';
import { registerActions } from '../public/bridge/bridge-actions.js';
import { CONSENT_VERSION, TRIAL_CONSENT_VERSION } from '../public/questions.js';
import { flatwingAddress } from '../public/flatwing.js';
import { start } from '../public/page.js';
import { toClipboard } from '../public/share.js';
import { d1 } from './fake_d1.mjs';

const ORIGIN = 'https://answers.example';
const NOW = Date.parse('2026-12-25T12:00:00Z');
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const LIMIT = { timeout: 5000 };
const DASH = String.fromCharCode(0x2014);

async function call(store, method, path, body, key) {
  const request = new Request(ORIGIN + path, {
    method,
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.77', ...(key && { 'X-Edit-Key': key }) },
    body: body && JSON.stringify(body),
  });
  const response = await onRequest({ request, env: { DB: store.db } });
  return { status: response.status, data: await response.json() };
}
const order = (listing, version, answers = { heat: 'no' }) => ({ listing, answers, consent: true, consent_version: version });
const change = (version, answers = { heat: 'yes' }) => ({ answers, consent: true, consent_version: version });
const make = (store, listing, version = TRIAL_CONSENT_VERSION) => call(store, 'POST', '/api/cards', order(listing, version));
const read = async (store, code, ref) => (await call(store, 'GET', '/api/cards?' + new URLSearchParams({ code, ref }))).data;
const keyOf = (data) => new URLSearchParams(new URL(data.private_address).hash.slice(1)).get('key');

// BH-070
test('a trial card is made for each sample number and ends 24 hours later', LIMIT, async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  for (const listing of ['WS-101', 'WS-102', 'WS-103']) {
    const store = d1();
    const { status, data } = await make(store, listing);
    assert.equal(status, 201, listing);
    const [card] = store.cards();
    assert.equal(card.consent_version, TRIAL_CONSENT_VERSION);
    assert.equal(Date.parse(card.expires), NOW + DAY);
    t.mock.timers.setTime(NOW + DAY - 1000);
    assert.equal((await read(store, data.code, listing)).known, true);
    t.mock.timers.setTime(NOW + DAY);
    assert.deepEqual(await read(store, data.code, listing), { ref: listing, known: false });
    t.mock.timers.setTime(NOW);
  }
});

// BH-070
test('a trial for any other number is refused in plain words, and nothing is stored', LIMIT, async () => {
  const store = d1();
  for (const listing of ['160384221', 'WS-104', 'WS-1033', 'constructor']) {
    const { status, data } = await make(store, listing);
    assert.equal(status, 400, listing);
    assert.deepEqual(data, { error: 'A trial card is only for the sample flats WS-101, WS-102 and WS-103.' });
  }
  assert.deepEqual(store.cards(), []);
});

// BH-070
test('the shared read says trial: true for a trial card and keeps its shape for a real one', LIMIT, async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const store = d1();
  let check;
  registerActions({ register: (action) => { check = action; } });
  t.mock.method(globalThis, 'fetch', (path, init) => onRequest({ request: new Request(ORIGIN + path, init), env: { DB: store.db } }));
  const as_of = new Date(NOW).toISOString();
  const trial = (await make(store, 'WS-103')).data.code;
  assert.deepEqual(await check.execute({ code: trial, ref: 'WS-103' }),
    { ref: 'WS-103', known: true, answers: { heat: 'no' }, as_of, by: 'card', trial: true });
  assert.deepEqual(await check.execute({ code: trial, ref: 'WS-102' }), { ref: 'WS-102', other_listing: true });
  const real = (await make(store, '160384221', CONSENT_VERSION)).data.code;
  assert.deepEqual(await check.execute({ code: real, ref: '160384221' }),
    { ref: '160384221', known: true, answers: { heat: 'no' }, as_of, by: 'card' });
});

// BH-070
test('a change to a trial keeps it a trial and does not make it live longer', LIMIT, async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const store = d1();
  const { data } = await make(store, 'WS-103');
  t.mock.timers.setTime(NOW + DAY - MINUTE);
  assert.equal((await call(store, 'PUT', '/api/cards/' + data.code, change(TRIAL_CONSENT_VERSION), keyOf(data))).status, 200);
  const [card] = store.cards();
  assert.deepEqual([card.answers, card.consent_version, Date.parse(card.expires)], ['{"heat":"yes"}', TRIAL_CONSENT_VERSION, NOW + DAY]);
  assert.equal((await read(store, data.code, 'WS-103')).trial, true);
  t.mock.timers.setTime(NOW + DAY);
  assert.equal((await read(store, data.code, 'WS-103')).known, false);
});

// BH-070
test('the consent text of the other kind of card never turns a trial into a real card, or a real one into a trial', LIMIT, async () => {
  const store = d1();
  for (const [listing, mine, other] of [['WS-103', TRIAL_CONSENT_VERSION, CONSENT_VERSION], ['160384221', CONSENT_VERSION, TRIAL_CONSENT_VERSION]]) {
    const { data } = await make(store, listing, mine);
    const saved = store.cards();
    const { status } = await call(store, 'PUT', '/api/cards/' + data.code, change(other), keyOf(data));
    assert.equal(status, 400, listing);
    assert.deepEqual(store.cards(), saved);
  }
});

// BH-070
test('the private address of a trial opens the trial form, and deletes the card', LIMIT, async () => {
  const store = d1();
  const { data } = await make(store, 'WS-102');
  const hash = new URLSearchParams(new URL(data.private_address).hash.slice(1));
  assert.deepEqual([...hash.keys()], ['code', 'key', 'trial']);
  assert.equal(hash.get('trial'), 'WS-102');
  assert.equal((await call(store, 'DELETE', '/api/cards/' + data.code, undefined, keyOf(data))).status, 200);
  assert.deepEqual(store.cards(), []);
});

// BH-033
test('a real card still lives 30 days, also for a sample number, and its address names no trial', LIMIT, async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const store = d1();
  const { data } = await make(store, 'WS-103', CONSENT_VERSION);
  assert.equal(Date.parse(store.cards()[0].expires), NOW + 30 * DAY);
  assert.doesNotMatch(data.private_address, /trial/);
  assert.equal(Object.hasOwn(await read(store, data.code, 'WS-103'), 'trial'), false);
});

// BH-070
test('making trial cards counts against the same limit per address and day', LIMIT, async () => {
  const store = d1();
  for (let i = 0; i < 30; i++) assert.equal((await make(store, 'WS-103')).status, 201);
  assert.equal((await make(store, 'WS-103')).status, 429);
});

// Just enough of a page, with the real function behind fetch.
function open(store, hash, hostname = 'answers.example', copy) {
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
  const fetch = async (path, init) => {
    sent.push(JSON.parse(init.body ?? 'null'));
    return onRequest({ request: new Request(ORIGIN + path, init), env: { DB: store.db } });
  };
  start({ document: { getElementById: $ }, location: { hash, hostname }, fetch, copy });
  const tap = (answer) => {
    const button = { dataset: { answer }, setAttribute() {}, closest: () => button };
    $('questions').fire('click', button);
  };
  return { $, sent, tap };
}
async function until(done, what) {
  const end = performance.now() + 2000; // real time: a count of turns runs out on a busy machine
  while (!done() && performance.now() < end) await nextTurn();
  assert.ok(done(), what);
}
const plain = (markup) => markup.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

// BH-070
test('the trial form names the sample flat, asks about the heating first, and needs no typing', LIMIT, async () => {
  const { $, sent, tap } = open(d1(), '#trial=WS-103');
  assert.match(plain($('intro').innerHTML), /^ ?Trial .*Marzahn.*WS-103/);
  assert.equal($('number').hidden, true);
  const questions = $('questions').innerHTML;
  assert.deepEqual([...questions.matchAll(/data-answer="([a-z]+):yes"/g)].map((m) => m[1]).slice(0, 2), ['heat', 'offer']);
  assert.match(plain(questions), /^ ?Heating works Heizung läuft Yes Ja No Nein/);
  assert.equal(plain($('terms').innerHTML).trim(),
    'Trial card for a sample flat (Probekarte) The sample number, the answers and the time are stored for one day, and anyone who has the code and the listing number can see them. To delete them sooner, use the private address, shown once after the card is made. Musternummer, Antworten und Uhrzeit werden einen Tag lang gespeichert, und sehen kann sie, wer Code und Inseratsnummer hat. Früher löschen geht mit der privaten Adresse, die nur einmal nach dem Erstellen erscheint.');
  assert.match(plain($('make').innerHTML), /^ ?Make the trial card/);
  assert.doesNotMatch($('about').innerHTML, /30/);
  tap('heat:no');
  assert.equal($('make').disabled, true, 'no consent yet');
  $('share').checked = true;
  $('share').fire('change');
  assert.equal($('make').disabled, false);
  $('make').fire('click');
  assert.deepEqual(sent, [order('WS-103', TRIAL_CONSENT_VERSION)]);
});

// BH-070
test('when a trial card cannot be made, the trial form says so in English first, and then in German', LIMIT, async () => {
  for (const [full, words] of [
    [true, /^ ?Too many cards came from this connection today\. Please try again tomorrow\. Heute kamen zu viele Karten/],
    [false, /^ ?That did not work\. Please try again\. Das hat nicht geklappt\./],
  ]) {
    const store = d1();
    // The page's own calls carry no address here, so the day is filled the same way.
    const send = () => onRequest({ request: new Request(ORIGIN + '/api/cards', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(order('WS-103', TRIAL_CONSENT_VERSION)) }), env: { DB: store.db } });
    if (full) for (let i = 0; i < 30; i++) await send();
    else store.db.prepare = () => { throw new Error('the store is down'); };
    const { $, tap } = open(store, '#trial=WS-103');
    tap('heat:no');
    $('share').checked = true;
    $('share').fire('change');
    $('make').fire('click');
    await until(() => $('result').innerHTML, 'the form says nothing');
    assert.match(plain($('result').innerHTML), words);
  }
});

// BH-070
test('any other value after #trial= is ignored: the normal form shows', LIMIT, () => {
  for (const hash of ['#trial=160384221', '#trial=ws-103', '#trial=', '#trial=constructor', '#trial=<b>x</b>', '']) {
    const { $ } = open(d1(), hash);
    assert.notEqual($('number').hidden, true, hash);
    assert.equal($('intro').innerHTML, '', hash);
    assert.match(plain($('questions').innerHTML), /^ ?Schlafzimmer/, hash);
  }
});

async function made(hash, hostname, copy) {
  const store = d1();
  const page = open(store, hash, hostname, copy);
  page.$('listing').value = '160384221';
  page.tap('heat:no');
  page.$('share').checked = true;
  page.$('share').fire('change');
  page.$('make').fire('click');
  await until(() => page.$('result').innerHTML, 'no done screen');
  return { ...page, card: store.cards()[0], markup: page.$('result').innerHTML };
}

// BH-070
test('after a trial: the code, "Trial. Gone in one day.", and the way back to Flatwing', LIMIT, async () => {
  for (const [hostname, home] of [['answers.example', 'https://flatwing.pages.dev/'], ['127.0.0.1', 'http://localhost:8080/sites/flatwing/']]) {
    const { card, markup } = await made('#trial=WS-103', hostname);
    assert.ok(markup.includes(`<p class="code">${card.code}</p>`));
    assert.match(plain(markup), /Trial\. Gone in one day\./);
    assert.ok(markup.includes(`href="${home}#card=${card.code}"`), markup);
    assert.match(plain(markup), /Back to Flatwing and ask/);
    assert.ok(!markup.includes(DASH));
  }
});

// BH-027
// BH-072
test('every done screen has the link of the card page, its QR code and the copy button, without the delete key', LIMIT, async () => {
  for (const [hash, listing] of [['', '160384221'], ['#trial=WS-101', 'WS-101']]) {
    const { card, markup } = await made(hash);
    const link = `${ORIGIN}/c/${card.code}#${listing}`;
    assert.ok(markup.includes(`>${link}</p>`), markup);
    assert.ok(markup.includes(`data-copy="${link}"`));
    assert.match(markup, /<svg class="qr"/);
    assert.match(plain(markup), /Copy the link/);
    assert.match(plain(markup), /only where the portal clearly allows it/);
  }
  assert.doesNotMatch((await made('')).markup, /Flatwing|Trial/i);
});

// BH-072
test('"Copy the link" copies the link and says so, and says when it could not', LIMIT, async () => {
  const copied = [];
  for (const [copy, words] of [[async (text) => { copied.push(text); }, /Copied/], [async () => { throw new Error('refused'); }, /Not copied/]]) {
    const { $ } = await made('', undefined, copy);
    const button = { dataset: { copy: 'https://answers.example/c/FW-7K2M#WS-103' }, innerHTML: '', closest: (what) => (what === '[data-copy]' ? button : null) };
    $('result').fire('click', button);
    await until(() => button.innerHTML, 'the button says nothing');
    assert.match(button.innerHTML, words);
  }
  assert.deepEqual(copied, ['https://answers.example/c/FW-7K2M#WS-103']);
});

// BH-072
test('in a browser the link goes to the clipboard', LIMIT, async (t) => {
  const was = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  t.after(() => (was ? Object.defineProperty(globalThis, 'navigator', was) : delete globalThis.navigator));
  const written = [];
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { writeText: async (text) => { written.push(text); } } } });
  await toClipboard('https://answers.example/c/FW-7K2M#WS-103');
  assert.deepEqual(written, ['https://answers.example/c/FW-7K2M#WS-103']);
});

// BH-070
test('a trial opened by its private address is changed as a trial', LIMIT, async () => {
  const store = d1();
  const { data } = await make(store, 'WS-103');
  const { $, sent, tap } = open(store, new URL(data.private_address).hash);
  assert.ok($('edit').textContent.includes(data.code));
  tap('heat:yes');
  $('share').checked = true;
  $('share').fire('change');
  $('make').fire('click');
  await until(() => $('result').innerHTML, 'no answer');
  assert.match($('result').innerHTML, /Saved/);
  assert.equal(sent[0].consent_version, TRIAL_CONSENT_VERSION);
  assert.equal(store.cards()[0].consent_version, TRIAL_CONSENT_VERSION);
});

// BH-070
test('the way back is one of two fixed addresses, whatever the host is called', LIMIT, () => {
  for (const host of ['localhost', '127.0.0.1', '[::1]', 'answers.localhost']) {
    assert.equal(flatwingAddress(host), 'http://localhost:8080/sites/flatwing/', host);
  }
  for (const host of ['answers.example', 'localhost.example', '127.0.0.1.example', '', undefined]) {
    assert.equal(flatwingAddress(host), 'https://flatwing.pages.dev/', String(host));
  }
});

// BH-070
test('the page has the places that the trial form fills, and the sending stays off in the markup', LIMIT, () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(html, /<button id="make"[^>]*\sdisabled[\s>]/);
  for (const id of ['intro', 'terms', 'about', 'number', 'questions']) assert.match(html, new RegExp(`id="${id}"`), id);
});
