// Review of pull request 19, second round: the rent block is closed behind its heading, the consent says what is stored,
// for how long, who sees it and how to delete it, the private address stands first, and the QR code holds the card's link.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { onRequest } from '../functions/api/cards/[[path]].js';
import { start } from '../public/page.js';
import { CONSENT_VERSION, TRIAL_CONSENT_VERSION } from '../public/questions.js';
import { qrSvg } from '../public/qr.js';
import { cardHtml } from '../public/card.js';
import { d1 } from './fake_d1.mjs';

const ORIGIN = 'https://answers.example';
const LISTING = '160384221'; // a sample number
const LIMIT = { timeout: 30000 };
const read = (name) => readFileSync(new URL('../public/' + name, import.meta.url), 'utf8');
const plain = (markup) => markup.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

// Just enough of a page, with the real function behind fetch.
function open(hash = '', store = d1()) {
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
    return onRequest({ request: new Request(ORIGIN + path, init), env: { DB: store.db } });
  };
  start({ document: { getElementById: $ }, location: { hash, hostname: 'answers.example' }, fetch });
  const tap = (answer) => {
    const button = { dataset: { answer }, setAttribute() {}, closest: () => button };
    $('questions').fire('click', button);
  };
  const year = (value) => $('questions').fire('input', { id: 'built', value, validity: {} });
  const agree = () => {
    $('listing').value = LISTING;
    $('share').checked = true;
    $('share').fire('change');
  };
  return { $, sent, tap, year, agree, store };
}
async function until(done, what) {
  const end = performance.now() + 2000; // real time: a count of turns runs out on a busy machine
  while (!done() && performance.now() < end) await nextTurn();
  assert.ok(done(), what);
}
async function made(hash = '') {
  const page = open(hash);
  page.agree();
  page.tap('heat:no');
  page.$('make').fire('click');
  await until(() => page.$('result').innerHTML, 'no done screen');
  return { ...page, card: page.store.cards()[0], markup: page.$('result').innerHTML };
}

// The page as a browser lays it out at 390 px: index.html with what the script filled in, measured by the installed
// Chrome. Without a Chrome that can start (another system, or a sandbox) the measuring is skipped, never passed.
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
function bottomOf(t, page, selector, done, width = 390) {
  if (!existsSync(CHROME)) return t.skip('no Chrome to lay the page out');
  let html = read('index.html')
    .replace('<link rel="stylesheet" href="page.css">', () => `<style>${read('page.css')}html{width:${width}px}</style>`)
    .replace(/<script[\s\S]*?<\/script>/g, '')
    .replace('<div id="questions"></div>', () => `<div id="questions">${page.$('questions').innerHTML}</div>`);
  if (page.$('intro').innerHTML) { // the trial form
    html = html.replace(/(<div id="intro">)[\s\S]*?(<\/div>)/, (all, a, b) => a + page.$('intro').innerHTML + b)
      .replace(/(<span id="terms">)[\s\S]*?(<\/span>\s*<\/label>)/, (all, a, b) => a + page.$('terms').innerHTML + b)
      .replace('<label id="number" class="number">', '<label id="number" class="number" hidden>')
      .replace(/(<button id="make"[^>]*>)[\s\S]*?(<\/button>)/, (all, a, b) => a + page.$('make').innerHTML + b);
  }
  if (done) {
    html = html.replace('<div id="form">', '<div id="form" hidden>')
      .replace('<div id="result" aria-live="polite" hidden></div>', () => `<div id="result">${page.$('result').innerHTML}</div>`);
  }
  html = html.replace('</body>', () => `<script>document.body.dataset.bottom = Math.ceil(document.querySelector('${selector}').getBoundingClientRect().bottom)</script></body>`);
  const dir = mkdtempSync(join(tmpdir(), 'answers-screen-'));
  try {
    writeFileSync(join(dir, 'page.html'), html);
    const dom = execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars',
      `--user-data-dir=${join(dir, 'profile')}`, '--dump-dom', `file://${join(dir, 'page.html')}`],
    { encoding: 'utf8', timeout: 20000, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'ignore'] });
    return Number(dom.match(/data-bottom="(\d+)"/)[1]);
  } catch {
    return t.skip('Chrome did not start here');
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}

// BH-073
test('the rent block of both forms is closed behind its heading, with one line on what it is for', LIMIT, () => {
  for (const [hash, heading, why] of [
    ['', 'Für die Mietprüfung (freiwillig) For the rent check (optional)', 'Zum Prüfen der Miete. To check the rent.'],
    ['#trial=WS-103', 'For the rent check (optional) Für die Mietprüfung (freiwillig)', 'To check the rent. Zum Prüfen der Miete.'],
  ]) {
    const questions = open(hash).$('questions').innerHTML;
    const [, tag, summary, inside] = questions.match(/(<details[^>]*>)\s*<summary>([\s\S]*?)<\/summary>([\s\S]*)<\/details>/) ?? [];
    assert.ok(summary, 'the block is a details element');
    assert.doesNotMatch(tag, /\sopen\b/);
    assert.equal(plain(summary), `${heading} ${why}`);
    for (const inner of ['id="built"', 'data-answer="furnished:yes"', 'data-answer="exception:none"']) assert.ok(inside.includes(inner), inner);
    assert.doesNotMatch(inside, /data-answer="(side|cats|offer|heat):/);
  }
});

// BH-073
test('the closed block says in its heading how many answers it holds, and sends nothing when it holds none', LIMIT, () => {
  for (const [hash, one, two, check] of [
    ['', '1 Antwort / 1 answer', '2 Antworten / 2 answers', 'Baujahr prüfen / Check the year'],
    ['#trial=WS-103', '1 answer / 1 Antwort', '2 answers / 2 Antworten', 'Check the year / Baujahr prüfen'],
  ]) {
    const { $, sent, tap, year, agree } = open(hash);
    const said = () => $('rent-count').textContent;
    tap('heat:no');
    assert.equal(said(), '');
    year('1968');
    assert.equal(said(), one);
    tap('furnished:no');
    assert.equal(said(), two);
    year('95');
    assert.equal(said(), check, 'a year that holds the button back is not hidden');
    year('');
    tap('furnished:no');
    assert.equal(said(), '');
    agree();
    $('make').fire('click');
    assert.deepEqual(sent[0].answers, { heat: 'no' });
  }
  assert.match(read('page.css'), /details\[open\][^{}]*\.count[^{}]*\{display:none\}/);
});

// BH-073
test('on a fresh form at 390 by 844 and at 1280 by 820 the questions, the consent and the button are on one screen', LIMIT, (t) => {
  for (const [width, height] of [[390, 844], [1280, 820]]) {
    for (const hash of ['', '#trial=WS-103']) {
      const bottom = bottomOf(t, open(hash), '#make', false, width);
      if (bottom === undefined) return;
      assert.ok(bottom > 400 && bottom <= height, `the button of "${hash}" ends at ${bottom} px of ${height}`);
    }
  }
});

// BH-027
test('the consent of the real form says at the switch what is stored, for how long, who sees it and how to delete it', LIMIT, () => {
  const label = read('index.html').match(/<label class="consent">[\s\S]*?<\/label>/)[0];
  assert.equal(plain(label), [
    "Leser meines Inserats dürfen das sehen",
    "Leser meines Inserats dürfen diese Antworten 30 Tage lang sehen: wer Code und Inseratsnummer hat.",
    "Gespeichert werden Nummer, Antworten, Uhrzeit, kein Name, keine Adresse; mit der privaten Adresse (einmal nach dem Erstellen) ändere oder lösche ich jederzeit.",
    "Readers of my listing may see these answers for 30 days: anyone with the code and listing number.",
    "Stored are number, answers and time, no name or address; my private address, shown once after making the card, changes or deletes it anytime.",
  ].join(' '));
});

// BH-070
test('the consent of the trial form says the same for its one day, in English and German', LIMIT, () => {
  assert.equal(plain(open('#trial=WS-103').$('terms').innerHTML), [
    "Trial card for a sample flat (Probekarte)",
    "The sample number, the answers and the time are stored for one day, and anyone who has the code and the listing number can see them.",
    "To delete them sooner, use the private address, shown once after the card is made.",
    "Musternummer, Antworten und Uhrzeit werden einen Tag lang gespeichert, und sehen kann sie, wer Code und Inseratsnummer hat.",
    "Früher löschen geht mit der privaten Adresse, die nur einmal nach dem Erstellen erscheint.",
  ].join(' '));
});

// BH-027
// BH-070
test('the changed consent texts have new versions, and a card made under the old ones keeps its version', LIMIT, async () => {
  assert.equal(CONSENT_VERSION, '2026-12-25');
  assert.equal(TRIAL_CONSENT_VERSION, 'trial-2026-12-25-2');
  for (const [listing, old] of [[LISTING, '2026-12-23'], ['WS-103', 'trial-2026-12-25']]) {
    const store = d1();
    const send = (consent_version) => onRequest({ request: new Request(ORIGIN + '/api/cards', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ listing, answers: { heat: 'no' }, consent: true, consent_version }) }), env: { DB: store.db } });
    assert.equal((await send(old)).status, 400, old + ' is no longer the text on the page');
    assert.equal((await send(old.startsWith('trial-') ? TRIAL_CONSENT_VERSION : CONSENT_VERSION)).status, 201);
    store.db.prepare('UPDATE cards SET consent_version = ?').bind(old).run();
    const { code } = store.cards()[0];
    const read = await onRequest({ request: new Request(`${ORIGIN}/api/cards?code=${code}&ref=${listing}`), env: { DB: store.db } });
    assert.equal((await read.json()).known, true);
    assert.equal(store.cards()[0].consent_version, old);
  }
});

const svgs = (markup) => markup.match(/<svg[\s\S]*?<\/svg>/g) ?? [];
const CARD = { known: true, ref: LISTING, answers: { heat: 'no' }, trial: false, as_of: '2026-12-25T12:00:00.000Z', expires: '2027-01-24T12:00:00.000Z' };

// BH-072
test('the QR code of a done screen and of the card page holds exactly the link of that card', LIMIT, async () => {
  for (const [hash, listing] of [['', LISTING], ['#trial=WS-101', 'WS-101']]) {
    const { card, markup } = await made(hash);
    assert.deepEqual(svgs(markup), [qrSvg(`${ORIGIN}/c/${card.code}#${listing}`)]);
  }
  assert.deepEqual(svgs(cardHtml(CARD, 'FW-7K2M', ORIGIN)), [qrSvg(`${ORIGIN}/c/FW-7K2M#${LISTING}`)]);
});

// BH-072
test('the private address stands in no QR code and in no link that is shown for sharing', LIMIT, async () => {
  for (const hash of ['', '#trial=WS-101']) {
    const page = open(hash);
    page.agree();
    page.tap('heat:no');
    page.$('make').fire('click');
    await until(() => page.$('result').innerHTML, 'no done screen');
    const markup = page.$('result').innerHTML;
    const [code, key] = [page.store.cards()[0].code, markup.match(/key=([0-9a-f]{32})/)[1]];
    const address = markup.match(/<p class="address">([^<]*key=[^<]*)<\/p>/)[1].replaceAll('&amp;', '&');
    assert.equal(markup.split(key).length - 1, 1, 'the delete key is written once, in the private address');
    for (const secret of [address, address.replaceAll('&', '&amp;')]) assert.ok(!svgs(markup).includes(qrSvg(secret)), 'a QR code of the private address');
    const shared = [...markup.matchAll(/(?:data-copy|href)="([^"]*)"/g)].map((m) => m[1]);
    assert.ok(shared.length, code);
    for (const link of shared) assert.doesNotMatch(link, new RegExp(`key|${key}`));
  }
});

// BH-071
test('the card page dates the answers and says when the card ends, in English and in German', LIMIT, () => {
  const text = plain(cardHtml(CARD, 'FW-7K2M', ORIGIN));
  assert.ok(text.includes('Answered on 25 December 2026 at 13:00. This card ends on 24 January 2027 at 13:00.'), text); // Berlin time
  assert.ok(text.includes('Beantwortet am 25. Dezember 2026 um 13:00. Die Karte endet am 24. Januar 2027 um 13:00.'), text);
});

// BH-027
// BH-070
// BH-072
test('on both done screens the private address stands before the QR code and the link', LIMIT, async (t) => {
  for (const hash of ['', '#trial=WS-103']) {
    const page = await made(hash);
    const at = (part) => page.markup.indexOf(part);
    assert.ok(at('key=') > 0 && at('key=') < at('<svg') && at('key=') < at('data-copy='), `"${hash}": ${page.markup.slice(0, 200)}`);
    const bottom = bottomOf(t, page, '#result .address', true);
    if (bottom !== undefined) assert.ok(bottom <= 844, `the private address of "${hash}" ends at ${bottom} px`);
  }
});

// BH-073
test('the hint under an invalid year is 17 px', LIMIT, () => {
  assert.match(read('page.css'), /\.year:has\(input:invalid\) \.hint\{[^}]*font-size:17px/);
});
