// The page for owners as a browser starts it: it must send through the browser's own fetch.
// No network: fetch is a stand-in here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as nextTurn } from 'node:timers/promises';

// BH-027
test('in a browser the page sends the card with the browser\'s fetch and shows the code', async (t) => {
  const elements = new Map();
  const element = () => ({
    value: '', checked: false, disabled: false, hidden: false, innerHTML: '', listeners: {},
    addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); },
    fire(type, target = this) { for (const fn of this.listeners[type] ?? []) fn({ target }); },
  });
  const $ = (id) => elements.get(id) ?? elements.set(id, element()).get(id);
  const sent = [];
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    sent.push({ path, method: init.method, body: JSON.parse(init.body) });
    return Response.json({ code: 'FW-TEST', private_address: 'https://answers.example/#code=FW-TEST&key=ab' });
  });
  Object.assign(globalThis, { document: { getElementById: $ }, location: { hash: '' } });
  t.after(() => {
    delete globalThis.document;
    delete globalThis.location;
  });
  await import('../public/page.js?sends');

  $('listing').value = '160384221'; // a sample number
  $('share').checked = true;
  const button = { dataset: { answer: 'cats:yes' }, setAttribute() {}, closest: () => button };
  $('questions').fire('click', button);
  $('make').fire('click');
  for (const end = performance.now() + 2000; !$('result').innerHTML && performance.now() < end;) await nextTurn();

  assert.equal(sent.length, 1);
  assert.equal(sent[0].path, '/api/cards');
  assert.equal(sent[0].method, 'POST');
  assert.equal(sent[0].body.listing, '160384221');
  assert.deepEqual(sent[0].body.answers, { cats: 'yes' });
  assert.match($('result').innerHTML, /FW-TEST/);
});
