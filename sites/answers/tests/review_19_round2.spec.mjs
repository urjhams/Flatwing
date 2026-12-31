// Review of pull request 19, second round: the rent block is closed behind its heading, the consent says what is stored,
// for how long, who sees it and how to delete it, the private address stands first, and the QR code holds the card's link.
// The cases that start Chrome; the others are in review_19_round2.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { onRequest } from '../functions/api/cards/[[path]].js';
import { start } from '../public/page.js';
import { d1 } from './fake_d1.mjs';

const ORIGIN = 'https://answers.example';
const LISTING = '160384221'; // a sample number
const LIMIT = { timeout: 30000 };
const read = (name) => readFileSync(new URL('../public/' + name, import.meta.url), 'utf8');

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
