// The second judge's report (2026-12-26), defect 8: after the owner makes a card on a phone, the page stayed scrolled
// down, so the QR code was seen but not the code and not "Back to Flatwing". No network: fetch is a stand-in here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { start } from '../public/page.js';

/** The page with one answer given, and the card made. result records where the page looks and where the keyboard is. */
async function made(hash, listing) {
  const elements = new Map(), did = [];
  const heading = { focus: (how) => did.push(['focus', heading.tabIndex, how]) };
  const element = () => ({
    value: '', checked: false, disabled: false, hidden: false, innerHTML: '', textContent: '', listeners: {},
    addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); },
    fire(type, target = this) { for (const fn of this.listeners[type] ?? []) fn({ target }); },
  });
  const $ = (id) => elements.get(id) ?? elements.set(id, element()).get(id);
  const result = $('result');
  result.querySelector = (selector) => (selector === 'h2' && result.innerHTML.includes('<h2') ? heading : null);
  result.scrollIntoView = (how) => did.push(['scroll', how, $('form').hidden]);
  start({
    document: { getElementById: $ }, location: { hash, hostname: 'answers.example' },
    fetch: async () => Response.json({ code: 'FW-TEST', private_address: 'https://answers.example/#code=FW-TEST&key=ab' }),
  });
  if (listing) $('listing').value = listing;
  $('share').checked = true;
  const button = { dataset: { answer: 'heat:no' }, setAttribute() {}, closest: () => button };
  $('questions').fire('click', button);
  $('make').fire('click');
  for (const end = performance.now() + 2000; !$('result').innerHTML && performance.now() < end;) await nextTurn();
  await nextTurn();
  return { html: result.innerHTML, did };
}

// BH-027
test('a card that was made is read from its heading: the page goes there and so does the keyboard', async () => {
  for (const [hash, listing] of [['#trial=WS-103', ''], ['#trial=WS-101', ''], ['', '160384221']]) {
    const { html, did } = await made(hash, listing);
    assert.match(html, /<h2/, hash);
    assert.deepEqual(did, [['focus', -1, { preventScroll: true }], ['scroll', { block: 'start' }, true]], hash || 'the normal form');
  }
});

test('the heading, the code and the way back stand before the QR code, and the heading shows no focus box', async () => {
  const { html } = await made('#trial=WS-103');
  const at = ['Your trial card is ready', 'class="code"', 'Back to Flatwing', '<svg'].map((part) => html.indexOf(part));
  assert.ok(at.every((place, i) => place >= 0 && (i === 0 || place > at[i - 1])), at.join(' '));
  assert.match(readFileSync(new URL('../public/page.css', import.meta.url), 'utf8'), /h2\[tabindex="-1"\]\{outline:none\}/);
});
