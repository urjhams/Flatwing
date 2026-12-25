// The page of one card, /c/<code>#<listing number>: for people, and callable by agents. Without the right
// number it shows nothing about a card, and no answer tells whether a code exists.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { onRequest as cards } from '../functions/api/cards/[[path]].js';
import { onRequest as page } from '../functions/c/[code].js';
import { CONSENT_VERSION, TRIAL_CONSENT_VERSION } from '../public/questions.js';
import { cardHtml, start } from '../public/card.js';
import { d1 } from './fake_d1.mjs';

const ORIGIN = 'https://answers.example';
const LISTING = '160384221'; // a sample number
const NOW = Date.parse('2026-12-25T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const LIMIT = { timeout: 5000 };
const NO_CARD = 'No card for this code and number.';
const DASH = String.fromCharCode(0x2014);

const send = (store, handler, method, path, body, headers = {}) => handler({
  request: new Request(ORIGIN + path, {
    method,
    headers: { 'CF-Connecting-IP': '203.0.113.77', ...(body !== undefined && { 'Content-Type': 'application/json' }), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  }),
  env: { DB: store.db },
});
async function make(store, listing = LISTING, version = CONSENT_VERSION) {
  const response = await send(store, cards, 'POST', '/api/cards', { listing, answers: { heat: 'no', side: 'yard' }, consent: true, consent_version: version });
  const { code, private_address } = await response.json();
  return { code, private_address, key: private_address.match(/key=([0-9a-f]+)/)[1] };
}
const ask = async (store, code, ref) => {
  const response = await send(store, page, 'POST', '/c/' + code, { ref });
  return { status: response.status, headers: response.headers, data: await response.json() };
};

// BH-071
test('the page sets its own headers: a strict policy, not indexed, no referrer, not kept', LIMIT, async () => {
  const store = d1();
  const { code } = await make(store);
  const answers = [
    await send(store, page, 'GET', '/c/' + code),
    await send(store, page, 'GET', '/c/nonsense'),
    await send(store, page, 'POST', '/c/' + code, { ref: LISTING }),
  ];
  for (const { headers } of answers) {
    assert.match(headers.get('X-Robots-Tag'), /noindex/);
    assert.equal(headers.get('Referrer-Policy'), 'no-referrer');
    assert.equal(headers.get('Cache-Control'), 'no-store');
    const policy = headers.get('Content-Security-Policy');
    assert.match(policy, /default-src 'none'/);
    assert.match(policy, /script-src 'self'/);
    assert.match(policy, /frame-ancestors 'none'/);
    assert.doesNotMatch(policy, /unsafe|\*|https?:/);
  }
  const html = await answers[0].text();
  assert.doesNotMatch(html, /<script(?![^>]* src=")|\son[a-z]+=|\sstyle=|<style/);
  for (const [, src] of html.matchAll(/(?:src|href)="\/([^"]+)"/g)) {
    assert.ok(existsSync(new URL('../public/' + src, import.meta.url)), src + ' is missing');
  }
});

// BH-071
test('the page itself looks nothing up: it is the same for a card and for a code that never was', LIMIT, async () => {
  const store = d1();
  const { code } = await make(store);
  const never = code === 'FW-2222' ? 'FW-3333' : 'FW-2222';
  store.asked.length = 0;
  const [mine, other] = await Promise.all([code, never].map(async (c) => (await send(store, page, 'GET', '/c/' + c)).text()));
  assert.equal(mine.replaceAll(code, '#'), other.replaceAll(never, '#'));
  assert.deepEqual(store.asked, []);
});

// BH-071
test('for agents the page has the manifest and the exact check_unit call', LIMIT, async () => {
  const html = await (await send(d1(), page, 'GET', '/c/fw-7k2m')).text();
  assert.match(html, /For agents/);
  assert.match(html, /href="\/agent-manifest\.json"/);
  assert.ok(html.includes('check_unit({&#34;code&#34;:&#34;FW-7K2M&#34;,&#34;ref&#34;:&#34;the listing number&#34;})'), html);
});

// BH-071
test('what is no code is not looked up and not repeated', LIMIT, async () => {
  const store = d1();
  for (const path of ['nonsense', '%3Cscript%3Ealert(1)%3C%2Fscript%3E', 'FW-7K2M%22%3E', 'FW-OOOO', 'FW-7K2MM']) {
    const response = await send(store, page, 'GET', '/c/' + path);
    const html = await response.text();
    assert.equal(response.status, 404, path);
    assert.ok(html.includes(NO_CARD), path);
    assert.ok(!html.includes(path) && !html.includes(decodeURIComponent(path)), path);
    assert.doesNotMatch(html, /alert/);
    assert.deepEqual((await ask(store, path, LISTING)).data, { known: false });
  }
  const { code } = await make(store);
  for (const ref of ['x y', '<b>1234</b>', '123', 160384221, null, [LISTING]]) {
    assert.deepEqual((await ask(store, code, ref)).data, { known: false }, JSON.stringify(ref));
  }
  assert.ok(store.asked.every((query) => !/SELECT .* FROM cards/.test(query)), 'nothing may be looked up');
});

// BH-033
// BH-071
test('a wrong number, a wrong code, an old card and a deleted card all answer the same', LIMIT, async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const store = d1();
  const { code } = await make(store);
  const deleted = await make(store);
  await send(store, cards, 'DELETE', '/api/cards/' + deleted.code, undefined, { 'X-Edit-Key': deleted.key });
  const answers = [await ask(store, code, '99999999'), await ask(store, 'FW-2222', LISTING), await ask(store, deleted.code, LISTING)];
  t.mock.timers.setTime(NOW + 30 * DAY);
  answers.push(await ask(store, code, LISTING));
  for (const { status, data } of answers) assert.deepEqual([status, data], [200, { known: false }]);
});

// BH-029
// BH-071
test('with the code and the number the page gets the answers, the kind and the end', LIMIT, async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const store = d1();
  const as_of = new Date(NOW).toISOString();
  const real = await make(store);
  assert.deepEqual((await ask(store, real.code.toLowerCase(), '160 384 221')).data,
    { known: true, ref: LISTING, answers: { heat: 'no', side: 'yard' }, trial: false, as_of, expires: new Date(NOW + 30 * DAY).toISOString() });
  const trial = await make(store, 'WS-103', TRIAL_CONSENT_VERSION);
  const { data } = await ask(store, trial.code, 'ws-103');
  assert.deepEqual([data.ref, data.trial, data.expires], ['WS-103', true, new Date(NOW + DAY).toISOString()]);
});

// BH-071
test('reading on the page counts against the same limit as the shared read, also for wrong codes', LIMIT, async () => {
  const store = d1();
  for (let i = 0; i < 100; i++) await ask(store, 'nonsense', LISTING);
  for (let i = 0; i < 100; i++) await send(store, cards, 'GET', '/api/cards?code=FW-2222&ref=' + LISTING);
  const { status, data } = await ask(store, 'FW-2222', LISTING);
  assert.equal(status, 429);
  assert.deepEqual(Object.keys(data), ['error']);
});

// BH-071
test('the page answers only a JSON question of a small size, and no other method', LIMIT, async () => {
  const store = d1();
  const { code } = await make(store);
  const plainText = await send(store, page, 'POST', '/c/' + code, { ref: LISTING }, { 'Content-Type': 'text/plain' });
  assert.equal(plainText.status, 415);
  const large = await send(store, page, 'POST', '/c/' + code, { ref: LISTING, more: 'x'.repeat(3000) });
  assert.deepEqual(await large.json(), { known: false });
  for (const body of [null, 'text', 5]) assert.deepEqual(await (await send(store, page, 'POST', '/c/' + code, body)).json(), { known: false });
  assert.equal((await send(store, page, 'DELETE', '/c/' + code)).status, 405);
  assert.equal(store.cards().length, 1);
});

const plain = (markup) => markup.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
const CARD = { known: true, ref: LISTING, answers: { heat: 'no', side: 'yard' }, trial: false, as_of: '2026-12-25T12:00:00.000Z', expires: '2027-01-24T12:00:00.000Z' };

// BH-029
// BH-071
test('people read the number, each answer in two languages, the label and the end', LIMIT, () => {
  const text = plain(cardHtml(CARD, 'FW-7K2M', ORIGIN));
  assert.match(text, /by message, not checked/);
  assert.match(text, /Listing 160384221/);
  assert.match(text, /Heating works Heizung läuft No Nein/);
  assert.match(text, /Bedroom Schlafzimmer Yard Hof/);
  assert.doesNotMatch(text, /Cat |Still free/, 'only what was answered');
  assert.match(text, /ends on 24 January 2027 at 13:00/); // Berlin time
  assert.match(text, /endet am 24\. Januar 2027 um 13:00/);
  assert.doesNotMatch(text, /[Tt]rial|verified|\bsafe\b/);
  assert.ok(!text.includes(DASH));
  const trial = plain(cardHtml({ ...CARD, ref: 'WS-103', trial: true }, 'FW-7K2M', ORIGIN));
  assert.match(trial, /trial card, not a real owner/);
  assert.doesNotMatch(trial, /by message, not checked/);
});

// BH-071
// BH-072
test('the card page carries its own link and QR code, and links to no other site', LIMIT, () => {
  const markup = cardHtml(CARD, 'FW-7K2M', ORIGIN);
  assert.ok(markup.includes(`data-copy="${ORIGIN}/c/FW-7K2M#${LISTING}"`));
  assert.match(markup, /<svg class="qr"/);
  assert.match(plain(markup), /only where the portal clearly allows it/);
  assert.doesNotMatch(markup, /href=/);
});

// BH-071
test('every value is escaped, and an answer that is none of the fixed ones is left out', LIMIT, () => {
  const bad = '<img src=x onerror="alert(1)">';
  const markup = cardHtml({ ...CARD, ref: bad, as_of: bad, expires: bad, answers: { heat: bad, [bad]: 'yes', constructor: 'name', cats: 'yes' } }, bad, ORIGIN);
  assert.doesNotMatch(markup, /<img/);
  assert.match(plain(markup), /Cat Katze Yes Ja/);
  assert.doesNotMatch(plain(markup), /Heating/);
});

// Just enough of a page, with the real functions behind fetch.
function open(store, code, hash, copy = async () => {}) {
  const elements = new Map();
  const element = (id) => {
    const listeners = {};
    return {
      hidden: id === 'ask' || id === 'result', value: '', innerHTML: '', textContent: '', dataset: id === 'card' ? { code } : {},
      addEventListener: (type, fn) => (listeners[type] ??= []).push(fn),
      fire(type, target = this) { for (const fn of listeners[type] ?? []) fn({ target, preventDefault() {} }); },
    };
  };
  const $ = (id) => elements.get(id) ?? elements.set(id, element(id)).get(id);
  const paths = [];
  const fetch = async (path, init) => {
    paths.push(path);
    const handler = path.startsWith('/api/') ? cards : page;
    // A function that throws answers 500, as on Pages.
    try {
      return await handler({ request: new Request(ORIGIN + path, init), env: { DB: store.db } });
    } catch {
      return new Response('', { status: 500 });
    }
  };
  start({ document: { getElementById: $ }, location: { hash, origin: ORIGIN }, fetch, copy });
  return { $, paths };
}
async function until(done, what) {
  const end = performance.now() + 2000; // real time: a count of turns runs out on a busy machine
  while (!done() && performance.now() < end) await nextTurn();
  assert.ok(done(), what);
}

// BH-071
test('the number after # opens the card, and it never stands in an address that is asked', LIMIT, async () => {
  const store = d1();
  const { code } = await make(store);
  const { $, paths } = open(store, code, '#' + LISTING);
  await until(() => $('result').innerHTML, 'no card');
  assert.match(plain($('result').innerHTML), /Listing 160384221/);
  assert.deepEqual(paths, ['/c/' + code]);
  assert.equal($('call').textContent, `check_unit({"code":"${code}","ref":"${LISTING}"})`);
  assert.equal($('ask').hidden, true);
});

// BH-071
test('without a number the page asks for it and sends nothing', LIMIT, async () => {
  const store = d1();
  const { code } = await make(store);
  const { $, paths } = open(store, code, '');
  assert.equal($('ask').hidden, false);
  assert.deepEqual(paths, []);
  $('listing').value = ' 160 384 221 ';
  $('ask').fire('submit');
  await until(() => $('result').innerHTML, 'no card');
  assert.match(plain($('result').innerHTML), /Listing 160384221/);
});

// BH-071
test('a wrong number gives the same plain page as a wrong code, with nothing for agents left on it', LIMIT, async () => {
  const store = d1();
  const { code } = await make(store);
  const seen = [];
  for (const [c, hash] of [[code, '#99999999'], ['FW-2222', '#' + LISTING], [code, '#%E0%A4%A'], [code, '#<b>1</b>']]) {
    const { $ } = open(store, c, hash);
    await until(() => $('result').innerHTML, 'no answer');
    seen.push([$('result').innerHTML, $('ask').hidden, $('agents').hidden]);
  }
  for (const one of seen) assert.deepEqual(one, seen[0]);
  assert.ok(plain(seen[0][0]).includes(NO_CARD));
  assert.deepEqual(seen[0].slice(1), [true, true]);
  const html = await (await send(store, page, 'GET', '/c/nonsense')).text();
  assert.ok(html.includes(seen[0][0]), 'the page for what is no code says the same');
});

// BH-071
test('when the card cannot be read the page says so and keeps the number for another try', LIMIT, async () => {
  const store = d1();
  const { code } = await make(store);
  store.db.prepare = () => { throw new Error('the store is down'); };
  const { $ } = open(store, code, '#' + LISTING);
  await until(() => $('result').innerHTML, 'no answer');
  assert.match(plain($('result').innerHTML), /did not work/);
  assert.equal($('ask').hidden, false);
  assert.equal($('listing').value, LISTING);
});

// BH-071
// BH-071
test('when this address read too many cards the page says so and keeps the number', LIMIT, async () => {
  const store = d1();
  const { code } = await make(store);
  // The page's own calls carry no address here, so the day is filled the same way.
  for (let i = 0; i < 200; i++) await send(store, cards, 'GET', `/api/cards?code=${code}&ref=${LISTING}`, undefined, { 'CF-Connecting-IP': '' });
  const { $ } = open(store, code, '#' + LISTING);
  await until(() => $('result').innerHTML, 'no answer');
  assert.match(plain($('result').innerHTML), /Too many cards read from this address today\. .*zu viele Karten gelesen/);
  assert.equal($('ask').hidden, false);
  assert.equal($('listing').value, LISTING);
});

// BH-071
test('"Delete this card" works only with the delete key from the private address', LIMIT, async () => {
  const store = d1();
  const mine = await make(store);
  const other = await make(store);
  const { $ } = open(store, mine.code, '#' + LISTING);
  await until(() => $('result').innerHTML, 'no card');
  const button = { closest: (what) => (what === '#delete' ? button : null) };
  for (const [typed, words] of [['', /private address/], ['not a key', /private address/], [other.private_address, /private address/]]) {
    $('deleted').innerHTML = '';
    $('key').value = typed;
    $('result').fire('click', button);
    await until(() => $('deleted').innerHTML, 'no answer to ' + typed);
    assert.match($('deleted').innerHTML, words);
    assert.equal(store.cards().length, 2);
  }
  $('key').value = mine.private_address;
  $('result').fire('click', button);
  await until(() => store.cards().length === 1, 'not deleted');
  await until(() => /is deleted/.test($('result').innerHTML), 'the page does not say so');
  assert.equal(store.cards()[0].code, other.code);
  assert.equal($('agents').hidden, true);
});

// BH-072
test('the copy button of the card page copies the link of that card and says so', LIMIT, async () => {
  const store = d1();
  const { code } = await make(store);
  const copied = [];
  const { $ } = open(store, code, '#' + LISTING, async (text) => { copied.push(text); });
  await until(() => $('result').innerHTML, 'no card');
  const link = $('result').innerHTML.match(/data-copy="([^"]*)"/)[1];
  const button = { dataset: { copy: link }, innerHTML: '', closest: (what) => (what === '[data-copy]' ? button : null) };
  $('result').fire('click', button);
  await until(() => button.innerHTML, 'the button says nothing');
  assert.deepEqual(copied, [`${ORIGIN}/c/${code}#${LISTING}`]);
  assert.match(plain(button.innerHTML), /Copied Kopiert/);
});

// BH-071
test('when the store fails, the page says that the card was not deleted and keeps it', LIMIT, async () => {
  const store = d1();
  const mine = await make(store);
  const { $ } = open(store, mine.code, '#' + LISTING);
  await until(() => $('result').innerHTML, 'no card');
  const card = $('result').innerHTML;
  const { prepare } = store.db;
  store.db.prepare = () => { throw new Error('the store is down'); };
  const button = { closest: (what) => (what === '#delete' ? button : null) };
  $('key').value = mine.private_address;
  $('result').fire('click', button);
  await until(() => $('deleted').innerHTML, 'no answer');
  assert.match(plain($('deleted').innerHTML), /The card is not deleted\. Please try again\. .*Die Karte ist nicht gelöscht\./);
  assert.equal($('result').innerHTML, card, 'the card stays on the page');
  assert.equal(store.cards().length, 1);
  store.db.prepare = prepare;
  $('result').fire('click', button);
  await until(() => store.cards().length === 0, 'a second try does not delete');
});

// BH-071
test('in a browser the script starts itself', LIMIT, async () => {
  const code = 'FW-7K2M';
  const parts = {};
  const document = { getElementById: (id) => (parts[id] ??= { hidden: true, value: '', dataset: { code }, addEventListener() {} }) };
  Object.assign(globalThis, { document, location: { hash: '', origin: ORIGIN } });
  try {
    await import('../public/card.js?browser');
    assert.equal(parts.ask.hidden, false);
  } finally {
    delete globalThis.document;
    delete globalThis.location;
  }
  assert.match(await (await send(d1(), page, 'GET', '/c/' + code)).text(), /<script type="module" src="\/card\.js"><\/script>/);
});

test('no page of this site links to a listing portal', LIMIT, () => {
  for (const name of ['index.html', 'page.js', 'card.js', 'share.js', 'flatwing.js']) {
    assert.doesNotMatch(readFileSync(new URL('../public/' + name, import.meta.url), 'utf8'), /immobilienscout|immoscout|kleinanzeigen|wg-gesucht|immowelt/i, name);
  }
});
