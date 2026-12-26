// Pull request 25, fix round 1: the switch itself says what is stored, and that the name and the address are not.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { start } from '../public/page.js';

const read = (name) => readFileSync(new URL('../public/' + name, import.meta.url), 'utf8');
const plain = (markup) => markup.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

/** What stands at the switch of a form: in index.html, or written by the script for a trial. */
function atSwitch(hash) {
  const elements = new Map();
  const $ = (id) => elements.get(id) ?? elements.set(id, { innerHTML: '', textContent: '', value: '', addEventListener() {} }).get(id);
  start({ document: { getElementById: $ }, location: { hash, hostname: 'answers.example' } });
  return $('terms').innerHTML || read('index.html').match(/<span id="terms">([\s\S]*?)<\/span>\s*<\/label>/)[1];
}

// BH-027
// BH-070
test('both forms say at the switch, in both languages, what is stored and that the name and the address are not', () => {
  const german = 'Gespeichert: Nummer, Antworten, Uhrzeit. Name und Adresse nicht.', english = 'Stored: number, answers, time. Name and address are not.';
  for (const hash of ['', '#trial=WS-103']) {
    const lines = [...atSwitch(hash).matchAll(/<span[^>]*class="(?:terms|en)"[^>]*>([^<]*)<\/span>/g)].map((m) => plain(m[1]));
    assert.equal(lines.length, 6, 'one line more in each language, and the two that were there stay');
    assert.ok(lines.includes(german), lines.join(' | '));
    assert.ok(lines.includes(english), lines.join(' | '));
  }
});
