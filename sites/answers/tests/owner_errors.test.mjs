// The owner's page when the request fails, and while one is running.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { start } from '../public/page.js';

// Just enough of a page. fetch is the stand-in each test gives.
function open(fetch, hash = '') {
  const elements = new Map();
  const element = () => ({
    value: '', checked: false, disabled: false, hidden: false, innerHTML: '', textContent: '', listeners: {},
    addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); },
    fire(type, target = this) { for (const fn of this.listeners[type] ?? []) fn({ target }); },
  });
  const $ = (id) => elements.get(id) ?? elements.set(id, element()).get(id);
  start({ document: { getElementById: $ }, location: { hash }, fetch });
  const button = { dataset: { answer: 'cats:yes' }, setAttribute() {}, closest: () => button };
  $('listing').value = '160384221'; // a sample number
  $('share').checked = true;
  $('questions').fire('click', button);
  return $;
}
const OWN = '#code=FW-2222&key=ab';
const answering = (status) => async () => Response.json({ error: 'x' }, { status });
const offline = async () => { throw new TypeError('fetch failed'); };

// BH-027
for (const [name, fetch, message] of [
  ['429', answering(429), /zu viele Karten/],
  ['404', answering(404), /keine Karte mehr/],
  ['another error', answering(500), /nicht geklappt/],
  ['no network', offline, /nicht geklappt/],
]) {
  for (const [what, id, hash] of [['making', 'make', ''], ['changing', 'make', OWN], ['deleting', 'delete', OWN]]) {
    test(`${what} a card with ${name}: the page says so and the button works again`, async () => {
      const $ = open(fetch, hash);
      $(id).fire('click');
      for (const end = performance.now() + 2000; !$('result').innerHTML && performance.now() < end;) await nextTurn();
      await nextTurn();
      assert.match($('result').innerHTML, message);
      assert.equal($('result').hidden, false);
      assert.equal($(id).disabled, false);
      assert.notEqual($('form').hidden, true, 'the form stays for another try');
    });
  }
}

// BH-027
test('only the question stands between the title and the button; the explanation follows it', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const [above, below] = html.split('id="make"');
  assert.deepEqual([...above.matchAll(/<p\b[^>]*>/g)].map((m) => m[0]), ['<p class="en" lang="en">', '<p id="edit" hidden>']);
  for (const words of [/Für Ihr Wohnungsinserat/, /Die Karte gilt 30 Tage/, /Ihr Name und Ihre Adresse/, /private Adresse/]) {
    assert.match(below, words);
  }
});

test('the delete button is off while a request runs, so a second tap sends nothing', async () => {
  let calls = 0;
  let finish;
  const $ = open(() => { calls++; return new Promise((resolve) => { finish = resolve; }); }, OWN);
  $('delete').fire('click');
  assert.equal($('delete').disabled, true);
  $('delete').fire('click');
  assert.equal(calls, 1);
  finish(Response.json({ deleted: true }));
  for (const end = performance.now() + 2000; !$('result').innerHTML && performance.now() < end;) await nextTurn();
  await nextTurn();
  assert.match($('result').innerHTML, /gelöscht/);
  assert.equal($('delete').disabled, false);
});

test('the owner page sends the card as JSON', () => {
  let type;
  const $ = open(async (path, init) => { type = init.headers['Content-Type']; return Response.json({}, { status: 500 }); });
  $('make').fire('click');
  assert.equal(type, 'application/json');
});
