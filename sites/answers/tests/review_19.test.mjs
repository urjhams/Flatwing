// Review of pull request 19: the listing number is read once for a new card, and the card page asks again for a
// number that is none.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { start as ownerPage } from '../public/page.js';
import { start as cardPage } from '../public/card.js';

const LIMIT = { timeout: 5000 };

function dom(dataset = {}) {
  const elements = new Map();
  const element = () => {
    const listeners = {};
    return {
      disabled: false, checked: false, hidden: false, value: '', innerHTML: '', textContent: '', dataset,
      addEventListener: (type, fn) => (listeners[type] ??= []).push(fn),
      fire(type, target = this) { for (const fn of listeners[type] ?? []) fn({ target, preventDefault() {} }); },
    };
  };
  return (id) => elements.get(id) ?? elements.set(id, element()).get(id);
}
async function until(done, what) {
  const end = performance.now() + 2000;
  while (!done() && performance.now() < end) await nextTurn();
  assert.ok(done(), what);
}

// BH-072
test('a number typed while the card is being made changes neither the link nor the QR code', LIMIT, async () => {
  const $ = dom();
  let finish;
  const sent = [];
  ownerPage({ document: { getElementById: $ }, location: { hash: '' }, fetch: (path, init) => {
    sent.push(JSON.parse(init.body));
    return new Promise((resolve) => { finish = resolve; });
  } });
  const button = { dataset: { answer: 'cats:yes' }, setAttribute() {}, closest: () => button };
  $('listing').value = '160384221'; // a sample number
  $('share').checked = true;
  $('questions').fire('click', button);
  $('make').fire('click');
  $('listing').value = '99999999';
  finish(Response.json({ code: 'FW-2222', private_address: 'https://answers.example/#code=FW-2222&key=ab' }, { status: 201 }));
  await until(() => $('result').innerHTML, 'no done screen');
  assert.equal(sent[0].listing, '160384221');
  assert.ok($('result').innerHTML.includes('data-copy="https://answers.example/c/FW-2222#160384221"'));
  assert.doesNotMatch($('result').innerHTML, /99999999/);
});

// BH-071
test('an empty or malformed number keeps the form, says how to type it, and asks the server nothing', LIMIT, () => {
  for (const typed of ['', '   ', 'WS 103', '123', '<b>1</b>']) {
    const $ = dom({ code: 'FW-7K2M' });
    const paths = [];
    $('ask').hidden = true;
    cardPage({ document: { getElementById: $ }, location: { hash: '' }, fetch: async (path) => { paths.push(path); return Response.json({ known: false }); } });
    $('listing').value = typed;
    $('ask').fire('submit');
    assert.equal($('ask').hidden, false, typed);
    assert.equal($('agents').hidden, false, typed);
    assert.equal($('listing').value, typed);
    assert.equal($('result').hidden, false, typed);
    assert.match($('result').innerHTML, /Type the listing number as it stands in the listing, for example WS-103\./, typed);
    assert.deepEqual(paths, [], typed);
  }
});
