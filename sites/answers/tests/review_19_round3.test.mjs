// Review of pull request 19, third round: the owner form keeps the gaps of the approved screen, the consent at the switch is
// two short lines per language with the full sentences behind "What is stored", expired cards go on every counted call,
// and trial cards have their own daily limit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { onRequest as cards } from '../functions/api/cards/[[path]].js';
import { onRequest as cardPage } from '../functions/c/[code].js';
import { start } from '../public/page.js';
import { CONSENT_VERSION, TRIAL_CONSENT_VERSION } from '../public/questions.js';
import { d1 } from './fake_d1.mjs';

const LIMIT = { timeout: 30000 };
const read = (name) => readFileSync(new URL('../public/' + name, import.meta.url), 'utf8');
const plain = (markup) => markup.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

// Just enough of a page to see what the script writes into it.
function open(hash = '') {
  const elements = new Map();
  const element = () => ({ innerHTML: '', textContent: '', value: '', addEventListener() {} });
  const $ = (id) => elements.get(id) ?? elements.set(id, element()).get(id);
  start({ document: { getElementById: $ }, location: { hash, hostname: 'answers.example' } });
  return $;
}

const ORIGIN = 'https://answers.example';
const NOW = Date.parse('2026-12-25T12:00:00Z');
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

async function call(store, handler, method, path, body) {
  const response = await handler({
    request: new Request(ORIGIN + path, {
      method,
      headers: { 'CF-Connecting-IP': '203.0.113.77', ...(body && { 'Content-Type': 'application/json' }) },
      body: body && JSON.stringify(body),
    }),
    env: { DB: store.db },
  });
  return { status: response.status, data: await response.json() };
}
const make = (store, listing, consent_version) => call(store, cards, 'POST', '/api/cards', { listing, answers: { heat: 'no' }, consent: true, consent_version });
const trial = (store) => make(store, 'WS-103', TRIAL_CONSENT_VERSION);
const real = (store) => make(store, '160384221', CONSENT_VERSION);
const readCard = (store) => call(store, cards, 'GET', '/api/cards?code=FW-2222&ref=160384221');

// BH-070
test('a quiet site with one read a day keeps no expired row', LIMIT, async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const store = d1();
  await trial(store);
  t.mock.timers.setTime(NOW + DAY - HOUR);
  await readCard(store);
  assert.equal(store.cards().length, 1, 'still live');
  t.mock.timers.setTime(NOW + 2 * DAY - HOUR);
  await readCard(store);
  assert.deepEqual(store.cards(), []);
});

// BH-070
test('every counted call deletes expired cards, also one that is not the first of its day', LIMIT, async (t) => {
  const calls = {
    'a shared read': readCard,
    'a read on the card page': (store) => call(store, cardPage, 'POST', '/c/FW-2222', { ref: '160384221' }),
    'a refused new card': (store) => call(store, cards, 'POST', '/api/cards', { listing: 'x' }),
  };
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  for (const [what, counted] of Object.entries(calls)) {
    t.mock.timers.setTime(NOW);
    const store = d1();
    await trial(store);
    t.mock.timers.setTime(NOW + DAY - HOUR);
    await readCard(store); // the first call of that day, the card is still live
    t.mock.timers.setTime(NOW + DAY);
    await counted(store);
    assert.deepEqual(store.cards(), [], what);
  }
});

// Makes cards until the address is refused, and says how many were made.
async function fill(store, send) {
  for (let made = 0; made < 100; made++) {
    const { status, data } = await send(store);
    if (status === 429) {
      assert.match(data.error, /^Too many cards made from this address today\./);
      return made;
    }
    assert.equal(status, 201);
  }
  return assert.fail('no limit');
}

// BH-070
test('an address can make 30 trial cards a day, and a full day of trials blocks no real card', LIMIT, async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const store = d1();
  assert.equal(await fill(store, trial), 30);
  assert.equal((await real(store)).status, 201);
});

// BH-029
// BH-070
test('an address can make 30 real cards a day, and a full day of them blocks no trial', LIMIT, async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const store = d1();
  assert.equal(await fill(store, real), 30);
  assert.equal((await trial(store)).status, 201);
});

const FULL = {
  '': [
    'Leser meines Inserats dürfen diese Antworten 30 Tage lang sehen: wer Code und Inseratsnummer hat.',
    'Gespeichert werden Nummer, Antworten, Uhrzeit, kein Name, keine Adresse; mit der privaten Adresse (einmal nach dem Erstellen) ändere oder lösche ich jederzeit.',
    'Readers of my listing may see these answers for 30 days: anyone with the code and listing number.',
    'Stored are number, answers and time, no name or address; my private address, shown once after making the card, changes or deletes it anytime.',
  ].join(' '),
  '#trial=WS-103': [
    'The sample number, the answers and the time are stored for one day, and anyone who has the code and the listing number can see them.',
    'To delete them sooner, use the private address, shown once after the card is made.',
    'Musternummer, Antworten und Uhrzeit werden einen Tag lang gespeichert, und sehen kann sie, wer Code und Inseratsnummer hat.',
    'Früher löschen geht mit der privaten Adresse, die nur einmal nach dem Erstellen erscheint.',
  ].join(' '),
};

// BH-027
// BH-070
test('the full sentences stand unchanged behind a closed "What is stored" right under the switch', LIMIT, () => {
  const [, summary, full] = read('index.html').match(/<\/label>\s*<details class="stored">\s*<summary id="stored">([\s\S]*?)<\/summary>\s*<div id="full">([\s\S]*?)<\/div>\s*<\/details>/) ?? [];
  assert.ok(summary, 'a closed details element follows the switch');
  assert.equal(plain(summary), 'Was gespeichert wird / What is stored');
  assert.equal(plain(full), FULL['']);
  const $ = open('#trial=WS-103');
  assert.equal(plain($('stored').innerHTML), 'What is stored / Was gespeichert wird');
  assert.equal(plain($('full').innerHTML), FULL['#trial=WS-103']);
});

// The form as a browser lays it out, measured by the installed Chrome. Without one that can start the test is skipped.
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
function measure(t, hash, width) {
  if (!existsSync(CHROME)) return t.skip('no Chrome to lay the page out');
  const $ = open(hash);
  let html = read('index.html')
    .replace('<link rel="stylesheet" href="page.css">', () => `<style>${read('page.css')}html{width:${width}px}</style>`)
    .replace(/<script[\s\S]*?<\/script>/g, '')
    .replace('<div id="questions"></div>', () => `<div id="questions">${$('questions').innerHTML}</div>`);
  if (hash) {
    html = html.replace(/(<span id="terms">)[\s\S]*?(<\/span>\s*<\/label>)/, (all, a, b) => a + $('terms').innerHTML + b)
      .replace('<label id="number" class="number">', '<label id="number" class="number" hidden>');
  }
  const script = `const box = (e) => e.getBoundingClientRect();
    const pills = [...document.querySelectorAll('#questions>.q .sw')].map(box);
    const lines = [...document.querySelectorAll('#terms>span')];
    document.body.dataset.measured = JSON.stringify({
      pills: pills.slice(1).map((b, i) => b.top - pills[i].bottom),
      rent: box(document.querySelector('.rentbox h2')).top - pills.at(-1).bottom,
      lines: lines.map((e) => Math.round(box(e).height / parseFloat(getComputedStyle(e).lineHeight))),
    });`;
  html = html.replace('</body>', () => `<script>${script}</script></body>`);
  const dir = mkdtempSync(join(tmpdir(), 'answers-gaps-'));
  try {
    writeFileSync(join(dir, 'page.html'), html);
    const dom = execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars',
      `--user-data-dir=${join(dir, 'profile')}`, '--dump-dom', `file://${join(dir, 'page.html')}`],
    { encoding: 'utf8', timeout: 20000, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'ignore'] });
    return JSON.parse(dom.match(/data-measured="([^"]*)"/)[1].replaceAll('&quot;', '"'));
  } catch {
    return t.skip('Chrome did not start here');
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}

// BH-073
test('the answer pills and the rent heading keep the gaps of the approved screen', LIMIT, (t) => {
  for (const width of [390, 1280]) {
    for (const hash of ['', '#trial=WS-103']) {
      const seen = measure(t, hash, width);
      if (!seen) return;
      assert.equal(seen.pills.length, 3);
      for (const gap of seen.pills) assert.ok(gap >= 8, `"${hash}" at ${width}: ${gap} px between two pills`);
      assert.ok(seen.rent >= 12, `"${hash}" at ${width}: ${seen.rent} px above the rent heading`);
    }
  }
});

// BH-027
// BH-070
test('at the switch the two short lines in each language do not wrap, and what is stored takes two lines at most', LIMIT, (t) => {
  for (const hash of ['', '#trial=WS-103']) {
    const seen = measure(t, hash, 390);
    if (!seen) return;
    assert.deepEqual(seen.lines, [1, 1, 2, 1, 1, 2], `"${hash}"`);
  }
});
