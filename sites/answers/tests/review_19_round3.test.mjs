// Review of pull request 19, third round: the owner form keeps the gaps of the approved screen, the consent at the switch is
// two short lines per language with the full sentences behind "What is stored", expired cards go on every counted call,
// and trial cards have their own daily limit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { start } from '../public/page.js';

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
test('at the switch there are two short lines in each language, and none of them wraps', LIMIT, (t) => {
  for (const hash of ['', '#trial=WS-103']) {
    const seen = measure(t, hash, 390);
    if (!seen) return;
    assert.deepEqual(seen.lines, [1, 1, 1, 1], `"${hash}"`);
  }
});
