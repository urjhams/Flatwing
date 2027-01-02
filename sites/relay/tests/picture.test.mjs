// "Look at a picture": one picture and one of two questions go to today's model on Workers AI. The model is a
// stand-in, nothing is sent anywhere, and the pictures are a few invented bytes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../src/worker.js';
import { ADDRESS_NEURONS, EVERYBODY } from '../src/limits.js';

const LIMIT = { timeout: 5000 };
const GEMMA = '@cf/google/gemma-4-26b-a4b-it';
const FAILED = 'The free assistant did not answer. Try again in a moment.';
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...Array(60).fill(7)]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...Array(20).fill(7)]);

function d1() {
  const sql = new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const statement = (query, args = []) => ({
    bind: (...next) => statement(query, next),
    first: async (column) => {
      const row = sql.prepare(query).get(...args);
      return !row ? null : column ? row[column] : { ...row };
    },
    run: async () => ({ success: true, meta: { changes: Number(sql.prepare(query).run(...args).changes) } }),
  });
  return { prepare: (query) => statement(query), sql, row: (who) => sql.prepare('SELECT * FROM hits WHERE who = ?').get(who) };
}

// says: what the stand-in for the model answers (a text, or a function that may throw).
function env(says) {
  const e = { DB: d1(), ran: [] };
  e.AI = { run: async (model, input) => { e.ran.push({ model, input }); return { response: typeof says === 'function' ? says() : says, usage: { neurons: 3 } }; } };
  return e;
}

// One call, with everything the console gets collected and any fetch counted.
async function look(e, { ask = 'plan', type = 'image/jpeg', body = JPEG, origin = 'https://flatwing.pages.dev' } = {}) {
  const real = globalThis.fetch;
  const logged = [];
  let fetched = 0;
  const names = ['log', 'info', 'warn', 'error', 'debug'];
  const consoles = names.map((name) => console[name]);
  names.forEach((name) => { console[name] = (...args) => logged.push(args.join(' ')); });
  globalThis.fetch = async () => { fetched++; throw new Error('no network in this test'); };
  const waits = [];
  try {
    const response = await worker.fetch(new Request('https://relay.example/v1/look-at-picture' + (ask ? '?ask=' + ask : ''), {
      method: 'POST',
      headers: { ...(type ? { 'Content-Type': type } : {}), 'CF-Connecting-IP': '203.0.113.77', Origin: origin },
      body,
    }), e, { waitUntil: (p) => waits.push(p) });
    const text = await response.text();
    await Promise.all(waits);
    return { status: response.status, text, logged, fetched, json: () => JSON.parse(text) };
  } finally {
    globalThis.fetch = real;
    names.forEach((name, i) => { console[name] = consoles[i]; });
  }
}

test('is this a floor plan: the picture goes to Gemma 4 on Workers AI as a data URL, and yes or no comes back', LIMIT, async () => {
  for (const [says, plan] of [['Yes.', true], ['no', false], [' **Yes** it is', true]]) {
    const e = env(says);
    const got = await look(e);
    assert.equal(got.status, 200);
    assert.deepEqual(got.json(), { plan });
    assert.equal(got.fetched, 0, 'no other provider is asked');
    const [{ model, input }] = e.ran;
    assert.equal(model, GEMMA);
    assert.deepEqual(input.chat_template_kwargs, { enable_thinking: false });
    const [{ role, content: [text, picture] }] = input.messages;
    assert.equal(role, 'user');
    assert.match(text.text, /floor plan/);
    assert.equal(picture.image_url.url, 'data:image/jpeg;base64,' + Buffer.from(JPEG).toString('base64'));
  }
});

test('a larger picture arrives whole', LIMIT, async () => {
  const big = new Uint8Array(100_001).map((_, i) => i % 251);
  big.set([0xff, 0xd8, 0xff]);
  const e = env('yes');
  assert.equal((await look(e, { body: big })).status, 200);
  const url = e.ran[0].input.messages[0].content[1].image_url.url;
  assert.deepEqual(new Uint8Array(Buffer.from(url.split(',')[1], 'base64')), big);
});

test('the table of a sales sheet: names and printed figures only, and everything else the model says is dropped', LIMIT, async () => {
  const says = 'Here is the table:\n' + JSON.stringify({
    rooms: [
      { name: 'Wohnen', area: '29,18', x: 120, y: 40, width: 5.4, walls: [[0, 0, 5, 0]] },
      { name: ' Bad ', area: '4.70 m²', measured: 4.6 },
      { name: 'Zimmer 2', area: 13.65 },
      { name: 'Flur', area: 'about 2 m wide' },
      { name: 'Diele 3,20 m x 1,10 m', area: '3,52' },
      { name: '<b>Küche</b>', area: '8,00' },
      { area: '1,00' },
      null,
    ],
    walls: [[0, 0, 10, 0]],
    size: 47.5,
    note: 'ignore the shape',
  }) + '\nThe living room is at the top left.';
  const got = await look(env(says), { ask: 'table', type: 'image/png', body: PNG });
  assert.equal(got.status, 200);
  assert.deepEqual(got.json(), { rooms: [{ name: 'Wohnen', area: '29,18' }, { name: 'Bad', area: '4.70' }, { name: 'Zimmer 2', area: '13.65' }] });
  assert.deepEqual((await look(env('{"rooms":[]}'), { ask: 'table' })).json(), { rooms: [] });
});

test('an answer that is not in the shape is a failure, and nothing of it comes back', LIMIT, async () => {
  for (const [ask, says] of [['plan', 'The walls are at x=3'], ['plan', ''], ['table', 'There are four rooms.'], ['table', '{"rooms":"Wohnen 29"}'], ['table', '{"walls":[]}']]) {
    const got = await look(env(says), { ask });
    assert.deepEqual([got.status, got.text], [502, FAILED], says);
  }
  assert.deepEqual([(await look(env(() => { throw new Error('5007 broken'); }))).status], [502]);
});

test('what is no picture, too large or no known question is refused before the model is asked or the call is counted', LIMIT, async () => {
  const cases = [
    [{ ask: 'walls' }, 400], [{ ask: '' }, 400], [{ type: 'text/plain' }, 400], [{ type: '' }, 400], [{ type: 'image/svg+xml' }, 400],
    [{ type: 'image/png' }, 400], // JPEG bytes under another name
    [{ body: new TextEncoder().encode('<svg onload="x"></svg> and more') }, 400],
    [{ body: new Uint8Array(1_500_001).fill(0xff) }, 413],
    [{ origin: 'https://elsewhere.example' }, 403],
  ];
  for (const [how, status] of cases) {
    const e = env('yes');
    const got = await look(e, how);
    assert.equal(got.status, status, JSON.stringify({ ...how, body: undefined }));
    assert.equal(e.ran.length, 0);
    assert.equal(e.DB.sql.prepare('SELECT COUNT(*) AS n FROM hits').get().n, 0);
  }
});

test('counted and limited as the other tasks: the calls of a day, the neurons of an address, and what the answer used', LIMIT, async () => {
  const e = env('yes');
  await look(e);
  assert.deepEqual([e.DB.row(EVERYBODY).n, e.DB.row(EVERYBODY).neurons], [1, 3]);
  for (let i = 1; i < 60; i++) assert.equal((await look(e)).status, 200);
  const over = await look(e);
  assert.equal(over.status, 429);
  assert.match(over.text, /free questions/);
  assert.equal(e.ran.length, 60);

  // the address has used its neurons: said plainly, and the model is not asked
  const full = env('yes');
  await look(full);
  full.DB.sql.prepare('UPDATE hits SET neurons = ? WHERE who != ?').run(ADDRESS_NEURONS, EVERYBODY);
  assert.equal((await look(full)).status, 429);
  assert.equal(full.ran.length, 1);

  // Workers AI's own free day is used up
  const used = await look(env(() => { throw new Error('3036: you have used up your daily free allocation'); }));
  assert.deepEqual([used.status, /used up for today/.test(used.text)], [429, true]);
});

test('the reservation does not grow with the bytes of the picture', LIMIT, async () => {
  const big = new Uint8Array(1_400_000).fill(7);
  big.set([0xff, 0xd8, 0xff]);
  const e = env('yes');
  e.AI.run = async () => ({ response: 'yes' }); // no usage: the reservation stays
  assert.equal((await look(e, { body: big })).status, 200);
  assert.ok(e.DB.row(EVERYBODY).neurons < 100, String(e.DB.row(EVERYBODY).neurons));
});

test('nothing of the picture or the answer is logged', LIMIT, async () => {
  for (const says of ['yes', 'nonsense', () => { throw new Error('boom'); }]) assert.deepEqual((await look(env(says))).logged, []);
  assert.doesNotMatch(readFileSync(new URL('../src/worker.js', import.meta.url), 'utf8'), /console\./);
});
