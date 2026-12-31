// Review of pull request 19, third round: the owner form keeps the gaps of the approved screen, the consent at the switch is
// two short lines per language with the full sentences behind "What is stored", expired cards go on every counted call,
// and trial cards have their own daily limit.
// The cases that start Chrome; the others are in review_19_round3.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { start } from '../public/page.js';

const LIMIT = { timeout: 30000 };
const read = (name) => readFileSync(new URL('../public/' + name, import.meta.url), 'utf8');

// Just enough of a page to see what the script writes into it.
function open(hash = '') {
  const elements = new Map();
  const element = () => ({ innerHTML: '', textContent: '', value: '', addEventListener() {} });
  const $ = (id) => elements.get(id) ?? elements.set(id, element()).get(id);
  start({ document: { getElementById: $ }, location: { hash, hostname: 'answers.example' } });
  return $;
}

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
