// The relay's limits: calls per address and day, and what Workers AI says when the free amount is gone.
// Sample addresses kept for documentation; the database is a stand-in for D1 on node:sqlite.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../src/worker.js';
import { ADDRESS_NEURONS, CALLS_A_DAY, DAY_NEURONS, INPUT_RATE, OUTPUT_RATE, TEMPLATE_TOKENS, EVERYBODY, worstNeurons } from '../src/limits.js';

const LIMIT = { timeout: 5000 };
const MODEL = '@cf/google/gemma-4-26b-a4b-it';
const NOW = Date.parse('2026-12-24T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const IP = '203.0.113.77';
const IP2 = '198.51.100.23';
const SAY = {
  address: 'You have used today\'s free questions from this connection. The rest of the page works without them. They are back tomorrow, or you can use your own AI key.',
  usedUp: 'The free assistant is used up for today. The rest of the page works without it. It is back tomorrow, or you can use your own AI key.',
  failed: 'The free assistant did not answer. Try again in a moment.',
  request: 'The relay could not read this request.',
};

function d1() {
  const sql = new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const statement = (query, args = []) => ({
    bind: (...next) => statement(query, next),
    first: async (column) => {
      const row = sql.prepare(query).get(...args);
      if (!row) return null;
      return column ? row[column] : { ...row };
    },
    run: async () => ({ success: true, meta: { changes: Number(sql.prepare(query).run(...args).changes) } }),
  });
  const rows = (table) => sql.prepare(`SELECT * FROM ${table}`).all().map((r) => ({ ...r }));
  return { prepare: (query) => statement(query), rows };
}

// chunks is what Workers AI streams before [DONE]; done: false leaves that closing line out.
function env(DB = d1(), failure, chunks = [], done = true) {
  const e = {
    DB,
    ran: 0,
    AI: {
      run: async () => {
        e.ran++;
        if (failure) throw failure;
        const lines = [...chunks.map((c) => JSON.stringify(c)), ...(done ? ['[DONE]'] : [])];
        return new Response(lines.map((l) => `data: ${l}\n\n`).join('')).body;
      },
    },
  };
  return e;
}

const usage = (record) => ({ response: '', usage: record });

const bodyOf = (content) => JSON.stringify({ model: MODEL, messages: [{ role: 'user', content }], stream: true });
const send = (e, ip, body, ctx) => worker.fetch(new Request('https://relay.example/v1/chat/completions', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip, Origin: 'https://flatwing.pages.dev' },
  body,
}), e, ctx);
const ask = (e, ip = IP, content = 'Hello') => send(e, ip, bodyOf(content));
// A body of exactly so many bytes, and one address for each number.
const sized = (bytes) => bodyOf('a'.repeat(bytes - bodyOf('').length));
const address = (i) => `10.0.${Math.floor(i / 256)}.${i % 256}`;
const addressRows = (e) => e.DB.rows('hits').filter((r) => r.who !== EVERYBODY);
const dayRow = (e) => e.DB.rows('hits').find((r) => r.who === EVERYBODY);

async function refusal(response, status, sentence) {
  assert.equal(response.status, status);
  assert.match(response.headers.get('Content-Type'), /^text\/plain/);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), '*');
  assert.equal(await response.text(), sentence);
}

async function useUp(e, ip, times = 60) {
  for (let i = 0; i < times; i++) assert.equal((await run(e, ip)).status, 200, `call ${i + 1}`);
}
// Every call reports a use of 1 neuron, so that only the count of calls can stop an address.
const cheap = () => env(d1(), undefined, [usage({ neurons: 1 })]);

// One call, its answer read to the end and the work left for waitUntil done.
async function run(e, ip = IP, body = bodyOf('Hello')) {
  const waits = [];
  const response = await send(e, ip, body, { waitUntil: (p) => waits.push(p) });
  const text = await response.text();
  await Promise.all(waits);
  return { status: response.status, text };
}
// The day's row as if so many neurons were already taken.
const dayAt = (e, neurons) => e.DB.prepare('INSERT INTO hits (day, who, n, neurons) VALUES (?, ?, 1, ?)')
  .bind(new Date().toISOString().slice(0, 10), EVERYBODY, neurons).run();

const clock = (t) => t.mock.timers.enable({ apis: ['Date'], now: NOW });

// BH-019
test('the 61st call of a day from one address is 429 and does not reach Workers AI', LIMIT, async (t) => {
  clock(t);
  const e = cheap();
  await useUp(e, IP);
  await refusal(await ask(e), 429, SAY.address);
  assert.equal(e.ran, 60);
  assert.equal((await ask(e, IP2)).status, 200, 'another address still passes');
});

test('the next UTC day passes again, and the old rows are gone', LIMIT, async (t) => {
  clock(t);
  const e = cheap();
  await useUp(e, IP);
  t.mock.timers.setTime(Date.parse('2026-12-24T23:59:59Z'));
  await refusal(await ask(e), 429, SAY.address);
  t.mock.timers.setTime(Date.parse('2026-12-25T00:00:00Z'));
  assert.equal((await ask(e)).status, 200);
  assert.deepEqual(addressRows(e).map((r) => [r.day, r.n]), [['2026-12-25', 1]]);
  assert.deepEqual(e.DB.rows('hits').map((r) => r.day), ['2026-12-25', '2026-12-25']);
  assert.deepEqual(e.DB.rows('salts').map((r) => r.day), ['2026-12-25']);
});

// BH-019. A home connection usually holds a whole /56, that is 256 networks of a /64.
test('IPv6 callers of one /56 share the 60 calls of one row, the next /56 has its own', LIMIT, async (t) => {
  clock(t);
  const e = cheap();
  const nets = ['2001:db8:1:200::1', '2001:0db8:0001:02ff:ffff:ffff:ffff:ffff', '2001:db8:1:2ab::7'];
  for (let i = 0; i < 60; i++) assert.equal((await run(e, nets[i % 3])).status, 200, `call ${i + 1}`);
  await refusal(await ask(e, '2001:db8:1:27f::1'), 429, SAY.address);
  assert.deepEqual(addressRows(e).map((r) => r.n), [61]);
  assert.equal((await ask(e, '2001:db8:1:300::1')).status, 200);
  assert.equal(addressRows(e).length, 2);
});

// BH-019
// A call of 32,000 bytes reserves 315 neurons; FIT of them fit the share of one address.
const BIG = 315, FIT = Math.floor(ADDRESS_NEURONS / BIG);
test('IPv6 callers of one /56 share the neurons of one row, the next /56 has its own', LIMIT, async (t) => {
  clock(t);
  const e = env(); // no usage: every reservation stays
  for (let i = 0; i < FIT; i++) assert.equal((await run(e, `2001:db8:1:2${String(i).padStart(2, '0')}::1`, sized(32_000))).status, 200, String(i));
  await refusal(await send(e, '2001:db8:1:2ff::1', sized(32_000)), 429, SAY.address);
  assert.deepEqual(addressRows(e).map((r) => r.neurons), [FIT * BIG]);
  assert.equal((await run(e, '2001:db8:1:300::1', sized(32_000))).status, 200);
});

test('IPv4 addresses written as IPv6 are counted one by one', LIMIT, async (t) => {
  clock(t);
  const e = cheap();
  await useUp(e, '::ffff:203.0.113.77');
  assert.equal((await ask(e, '::ffff:198.51.100.23')).status, 200);
});

test('only a salted hash of the address and a count are stored, and the salt changes with the day', LIMIT, async (t) => {
  clock(t);
  const e = env();
  await ask(e, IP, 'a private question');
  const [hit] = addressRows(e);
  assert.deepEqual(Object.keys(hit), ['day', 'who', 'n', 'neurons']);
  assert.match(hit.who, /^[0-9a-f]{64}$/);
  assert.doesNotMatch(JSON.stringify([e.DB.rows('hits'), e.DB.rows('salts')]), /203\.0\.113|private/);
  const other = env();
  await ask(other);
  assert.notEqual(addressRows(other)[0].who, hit.who, 'the hash has no salt');
  t.mock.timers.setTime(NOW + DAY);
  await ask(e);
  assert.notEqual(addressRows(e)[0].who, hit.who, 'the same hash on the next day');
});

test('a database that fails or is missing refuses the call and nothing reaches Workers AI', LIMIT, async () => {
  const broken = { prepare: () => { throw new Error('D1_ERROR'); } };
  for (const DB of [broken, null]) {
    const e = env(DB);
    await refusal(await ask(e), 503, SAY.failed);
    assert.equal(e.ran, 0);
  }
});

// BH-019
test('Workers AI error 3036, the daily allocation, gives the used-up sentence', LIMIT, async () => {
  for (const message of [
    '3036: You have used up your daily free allocation of 10,000 neurons.',
    'AiError: you have used up your daily free allocation',
  ]) {
    await refusal(await ask(env(d1(), new Error(message))), 429, SAY.usedUp);
  }
});

test('Workers AI error 3040, no capacity for the moment, says to try again', LIMIT, async () => {
  for (const message of ['3040: Capacity temporarily exceeded, please try again.', 'InferenceUpstreamError: 3040', 'capacity temporarily exceeded']) {
    await refusal(await ask(env(d1(), new Error(message))), 503, SAY.failed);
  }
});

test('the real limits: 9,000 neurons and 240 calls a day, the published rates and 500 template tokens', LIMIT, () => {
  assert.equal(DAY_NEURONS, 9000);
  assert.equal(CALLS_A_DAY, 240);
  assert.equal(INPUT_RATE, 9091);
  assert.equal(OUTPUT_RATE, 27273);
  assert.equal(TEMPLATE_TOKENS, 500);
  assert.doesNotMatch(EVERYBODY, /^[0-9a-f]{64}$/);
});

// (32,000 + 500) * 9,091 + 700 * 27,273 = 314,548,600 millionths of a neuron.
test('the worst case of a call of 32,000 bytes is 315 neurons, of 16,000 bytes 170, and that is reserved', LIMIT, async (t) => {
  clock(t);
  assert.equal(worstNeurons(32_000, 700), 315);
  assert.equal(worstNeurons(16_000, 700), 170);
  const e = env();
  await (await send(e, IP, sized(32_000))).text();
  assert.equal(dayRow(e).neurons, 315);
});

// BH-019
test('call 241 of a day, each from another address, is 429 and does not reach Workers AI; the next day passes', LIMIT, async (t) => {
  clock(t);
  const e = env(d1(), undefined, [usage({ neurons: 1 })]);
  for (let i = 0; i < 240; i++) assert.equal((await run(e, address(i))).status, 200, `call ${i + 1}`);
  await refusal(await ask(e, address(240)), 429, SAY.usedUp);
  await refusal(await ask(e, address(241)), 429, SAY.usedUp);
  assert.equal(e.ran, 240);
  assert.deepEqual([dayRow(e).n, dayRow(e).neurons], [240, 240], 'a refused call is not counted');
  t.mock.timers.setTime(NOW + DAY);
  assert.equal((await run(e, address(240))).status, 200);
  assert.deepEqual([dayRow(e).day, dayRow(e).n, dayRow(e).neurons], ['2026-12-25', 1, 1]);
  assert.equal(e.DB.rows('hits').filter((r) => r.day !== '2026-12-25').length, 0, 'old days are gone');
});

// BH-019
test('reservations never pass 9,000 neurons a day; a refused call adds nothing; the next day starts at zero', LIMIT, async (t) => {
  clock(t);
  const e = env(); // no usage: every reservation stays
  for (let i = 0; i < 28; i++) assert.equal((await run(e, address(i), sized(32_000))).status, 200, `call ${i + 1}`);
  await refusal(await send(e, address(28), sized(32_000)), 429, SAY.usedUp);
  assert.equal(e.ran, 28);
  assert.deepEqual([dayRow(e).n, dayRow(e).neurons], [28, 28 * 315]);
  t.mock.timers.setTime(NOW + DAY);
  assert.equal((await run(e, address(28), sized(32_000))).status, 200);
  assert.equal(dayRow(e).neurons, 315);
});

test('a reservation that just fits passes, one neuron more does not', LIMIT, async (t) => {
  clock(t);
  for (const [before, status] of [[9000 - 315, 200], [9000 - 314, 429]]) {
    const e = env();
    await dayAt(e, before);
    assert.equal((await run(e, IP, sized(32_000))).status, status);
    assert.equal(dayRow(e).neurons, status === 200 ? 9000 : before);
  }
});

test('of calls that arrive together only as many pass as fit', LIMIT, async (t) => {
  clock(t);
  const e = env();
  await dayAt(e, 9000 - 2 * 315);
  const answers = await Promise.all([0, 1, 2, 3, 4].map((i) => send(e, address(i), sized(32_000))));
  assert.deepEqual(answers.map((r) => r.status).sort(), [200, 200, 429, 429, 429]);
  assert.equal(e.ran, 2);
  assert.equal(dayRow(e).neurons, 9000);
});

test('a call that reports its neurons frees the difference, so that a later call fits', LIMIT, async (t) => {
  clock(t);
  const e = env(d1(), undefined, [usage({ neurons: 39.2, prompt_tokens: 1, completion_tokens: 1 })]);
  await dayAt(e, 9000 - 315 - 40);
  assert.equal((await run(e, IP, sized(32_000))).status, 200);
  assert.equal(dayRow(e).neurons, 9000 - 315, 'the 315 reserved became the 40 used');
  assert.equal((await run(e, IP2, sized(32_000))).status, 200);
});

test('usage without neurons is computed from the tokens at the published rates', LIMIT, async (t) => {
  clock(t);
  const e = env(d1(), undefined, [usage({ prompt_tokens: 1000, completion_tokens: 700 })]);
  await run(e);
  assert.equal(dayRow(e).neurons, 29); // 9,091,000 + 19,091,100 = 28.2 neurons, rounded up
});

test('usage in a chunk with choices counts too', LIMIT, async (t) => {
  clock(t);
  const e = env(d1(), undefined, [{ choices: [], usage: { neurons: 7 } }]);
  await run(e);
  assert.equal(dayRow(e).neurons, 7);
});

test('a use reported above the reservation is kept, and the next reservation sees it', LIMIT, async (t) => {
  clock(t);
  const e = env(d1(), undefined, [usage({ neurons: 9000 })]);
  await run(e);
  assert.equal(dayRow(e).neurons, 9000);
  await refusal(await ask(e, IP2), 429, SAY.usedUp);
  assert.equal(e.ran, 1);
});

test('without a usable usage record, or without the end of the answer, the reservation stays', LIMIT, async (t) => {
  clock(t);
  const cases = [
    [[]],
    [[{ response: 'Hi' }]],
    [[usage({})]],
    [[usage({ neurons: -5 })]],
    [[usage({ neurons: 'few' })]],
    [[usage({ prompt_tokens: 10 })]],
    [[usage({ neurons: 0 })]],
    [[usage({ prompt_tokens: 0, completion_tokens: 0 })]],
  ];
  for (const [chunks] of cases) {
    const e = env(d1(), undefined, chunks);
    await run(e, IP, sized(32_000));
    assert.equal(dayRow(e).neurons, 315, JSON.stringify(chunks));
  }
});

test('a cut answer, by an error event or without [DONE], keeps the reservation', LIMIT, async (t) => {
  clock(t);
  const said = [{ response: 'Hi' }, usage({ neurons: 1 })];
  for (const [chunks, done] of [[said, false], [[...said, { error: 'lost' }], true]]) {
    const e = env(d1(), undefined, chunks, done);
    await assert.rejects(run(e, IP, sized(32_000)), /did not finish/);
    assert.deepEqual([addressRows(e)[0].neurons, dayRow(e).neurons], [315, 315], JSON.stringify([chunks, done]));
  }
});

test('a stream that breaks after its usage record keeps the reservation', LIMIT, async (t) => {
  clock(t);
  const e = env();
  let sent = false;
  e.AI.run = async () => new ReadableStream({
    pull(out) {
      if (sent) return out.error(new Error('lost'));
      sent = true;
      out.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(usage({ neurons: 1 }))}\n\n`));
    },
  });
  await assert.rejects(run(e, IP, sized(32_000)));
  assert.equal(dayRow(e).neurons, 315);
});

test('a failed model call keeps its reservation', LIMIT, async (t) => {
  clock(t);
  const e = env(d1(), new Error('boom'));
  assert.equal((await send(e, IP, sized(32_000))).status, 502);
  assert.deepEqual([addressRows(e)[0].neurons, dayRow(e).neurons], [315, 315]);
});

const counts = (e) => [addressRows(e)[0].n, addressRows(e)[0].neurons, dayRow(e).n, dayRow(e).neurons];

// BH-019. Workers AI refused before it ran: nothing was used, so nothing stays reserved and no call is counted.
for (const [code, message, status, sentence] of [
  ['3040', '3040: Capacity temporarily exceeded, please try again.', 503, SAY.failed],
  ['3036', '3036: You have used up your daily free allocation of 10,000 neurons.', 429, SAY.usedUp],
]) {
  test(`twelve calls refused with ${code} leave both rows without neurons and calls, and the thirteenth is answered`, LIMIT, async (t) => {
    clock(t);
    const e = env(d1(), new Error(message));
    const answer = env().AI.run;
    for (let i = 0; i < 12; i++) await refusal(await send(e, IP, sized(5_000)), status, sentence);
    assert.deepEqual(counts(e), [0, 0, 0, 0]);
    e.AI.run = answer;
    assert.equal((await run(e, IP, sized(5_000))).status, 200);
    assert.deepEqual([addressRows(e)[0].n, dayRow(e).n], [1, 1]);
  });
}

// BH-019
test('a refused call gives back only its own reservation and does not count among the 60', LIMIT, async (t) => {
  clock(t);
  const e = cheap();
  const answer = e.AI.run;
  await useUp(e, IP, 59);
  e.AI.run = async () => { throw new Error('3040: no capacity'); };
  for (let i = 0; i < 5; i++) await refusal(await ask(e), 503, SAY.failed);
  assert.deepEqual(counts(e), [59, 59, 59, 59]);
  e.AI.run = answer;
  assert.equal((await run(e)).status, 200);
  await refusal(await ask(e), 429, SAY.address);
});

test('a stream that fails before its first chunk keeps the reservation, whatever its error says', LIMIT, async (t) => {
  clock(t);
  const e = env();
  e.AI.run = async () => new ReadableStream({ start: (out) => out.error(new Error('3040: lost')) });
  await refusal(await send(e, IP, sized(32_000)), 503, SAY.failed);
  assert.deepEqual(counts(e), [1, 315, 1, 315]);
});

test('giving a refused call back does not hold the refusal, and one that fails keeps the reservation', LIMIT, async (t) => {
  clock(t);
  for (const update of [() => new Promise(() => {}), async () => { throw new Error('D1_ERROR'); }]) {
    const DB = d1();
    const slow = { ...DB, prepare: (query) => (/who IN/.test(query) ? { bind: () => ({ run: update }) } : DB.prepare(query)) };
    const e = env(slow, new Error('3040'));
    const waits = [];
    await refusal(await send(e, IP, sized(32_000), { waitUntil: (p) => waits.push(p) }), 503, SAY.failed);
    assert.equal(waits.length, 1, 'the correction is handed to waitUntil');
    assert.equal(dayRow({ DB }).neurons, 315);
  }
});

test('the correction does not hold the answer open, and one that fails keeps the reservation', LIMIT, async (t) => {
  clock(t);
  for (const update of [() => new Promise(() => {}), async () => { throw new Error('D1_ERROR'); }]) {
    const DB = d1();
    const slow = { ...DB, prepare: (query) => (/who IN/.test(query) ? { bind: () => ({ run: update }) } : DB.prepare(query)) };
    const e = env(slow, undefined, [usage({ neurons: 1 })]);
    const waits = [];
    const response = await send(e, IP, sized(32_000), { waitUntil: (p) => waits.push(p) });
    assert.match(await response.text(), /\[DONE\]/);
    assert.equal(waits.length, 1, 'the correction is handed to waitUntil');
    assert.equal(dayRow({ DB }).neurons, 315);
  }
});

test('a call that gets no answer in time keeps its reservation', LIMIT, async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: NOW });
  const e = env();
  let called;
  const calls = new Promise((resolve) => { called = resolve; });
  e.AI.run = () => { called(); return new Promise(() => {}); };
  const answer = send(e, IP, sized(32_000));
  await calls;
  await new Promise((resolve) => setImmediate(resolve));
  t.mock.timers.tick(20_000);
  assert.equal((await answer).status, 504);
  assert.deepEqual([addressRows(e)[0].neurons, dayRow(e).neurons], [315, 315]);
});

// A correction belongs to the day of its reservation. The first call of a new day deletes that row, so the
// correction is then gone. It never changes the new day.
test('a call reserved before midnight and finished after it leaves the new day unchanged', LIMIT, async (t) => {
  clock(t);
  t.mock.timers.setTime(Date.parse('2026-12-24T23:59:59Z'));
  const e = env(d1(), undefined, [usage({ neurons: 1 })]);
  const waits = [];
  const before = await send(e, IP, sized(32_000), { waitUntil: (p) => waits.push(p) });
  t.mock.timers.setTime(Date.parse('2026-12-25T00:00:00Z'));
  await send(e, IP, sized(32_000)); // opens the new day; its answer is not read, so its 315 stay
  await before.text();
  await Promise.all(waits);
  assert.deepEqual(e.DB.rows('hits').map((r) => [r.day, r.neurons]), [['2026-12-25', 315], ['2026-12-25', 315]]);
});

test('a call finished after midnight, before any call of the new day, corrects the rows of its own day', LIMIT, async (t) => {
  clock(t);
  t.mock.timers.setTime(Date.parse('2026-12-24T23:59:59Z'));
  const e = env(d1(), undefined, [usage({ neurons: 1 })]);
  const waits = [];
  const before = await send(e, IP, sized(32_000), { waitUntil: (p) => waits.push(p) });
  t.mock.timers.setTime(Date.parse('2026-12-25T00:00:00Z'));
  await before.text();
  await Promise.all(waits);
  assert.deepEqual(e.DB.rows('hits').map((r) => [r.day, r.neurons]), [['2026-12-24', 1], ['2026-12-24', 1]]);
});

// BH-019. The reservation counts bytes, not characters: a euro sign is one character and three bytes.
test('text of more than one byte per character is reserved by its bytes', LIMIT, async (t) => {
  clock(t);
  const e = env();
  assert.equal((await run(e, IP, bodyOf('€'.repeat(10_000)))).status, 200);
  assert.ok(dayRow(e).neurons >= worstNeurons(30_000, 700), String(dayRow(e).neurons));
});

// Numbers such as 1e20 are written out in full in what Workers AI gets: that longer text is reserved.
test('what Workers AI gets is reserved when it is longer than the body', LIMIT, async (t) => {
  clock(t);
  const e = env();
  const body = `{"model":"${MODEL}","messages":[{"role":"user","content":"x"}],"tools":[{"type":"function","function":{"name":"a","parameters":{"enum":[${Array(1000).fill('1e20').join()}]}}}]}`;
  await run(e, IP, body);
  assert.ok(dayRow(e).neurons >= worstNeurons(21_000, 700), String(dayRow(e).neurons));
});

test('what the relay does not pass on to Workers AI is not reserved', LIMIT, async (t) => {
  clock(t);
  const e = env();
  const body = JSON.stringify({ model: MODEL, messages: [{ role: 'user', content: 'x', extra: 'a'.repeat(30_000) }] });
  await run(e, IP, body);
  assert.ok(dayRow(e).neurons <= worstNeurons(200, 700), String(dayRow(e).neurons));
});

// A picture costs tokens by its size in pixels, not by its bytes, so no reservation could hold it.
test('a message that is not text is refused before anything is reserved', LIMIT, async (t) => {
  clock(t);
  const e = env();
  const part = { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } };
  for (const content of [[part], [{ type: 'text', text: 'a' }, part], [null], { url: 'x' }, 5]) {
    await refusal(await send(e, IP, JSON.stringify({ model: MODEL, messages: [{ role: 'user', content }] })), 400, SAY.request);
  }
  assert.equal(e.ran, 0);
  assert.equal(e.DB.rows('hits').length, 0);
  for (const content of ['a', [{ type: 'text', text: 'a' }], null]) {
    assert.equal((await send(e, IP, JSON.stringify({ model: MODEL, messages: [{ role: 'assistant', content }] }))).status, 200);
  }
});

test('calls over the limit of their address take nothing from the day of everybody', LIMIT, async (t) => {
  clock(t);
  const e = cheap();
  await useUp(e, IP);
  for (let i = 0; i < 5; i++) await refusal(await ask(e), 429, SAY.address);
  assert.equal(dayRow(e).n, 60);
  assert.equal((await ask(e, IP2)).status, 200);
});

test('a database that fails only at the reservation of the whole day refuses the call', LIMIT, async (t) => {
  clock(t);
  const DB = d1();
  const e = env({ ...DB, prepare: (query) => {
    if (/n < \?/.test(query)) throw new Error('D1_ERROR'); // only the whole relay's statement
    return DB.prepare(query);
  } });
  await refusal(await ask(e), 503, SAY.failed);
  assert.equal(e.ran, 0);
  assert.equal(addressRows(e)[0].neurons, 0, 'nothing stays reserved for a call that was not made');
});

// BH-019
test('one address cannot reserve more than its share of neurons, with calls that fail, abort or report nothing', LIMIT, async (t) => {
  clock(t);
  assert.equal(ADDRESS_NEURONS, 2500); // the builder's decision of 26 December 2026 (docs/agent/MODEL_BUDGET.md, option B)
  assert.ok(ADDRESS_NEURONS * 3 <= DAY_NEURONS, 'three addresses fit the free day');
  const e = env();
  const answer = e.AI.run;
  const failing = async () => { throw new Error('boom'); };
  const fail = async (body) => { e.AI.run = failing; assert.equal((await send(e, IP, body)).status, 502); };
  const abort = async (body) => { e.AI.run = answer; await (await send(e, IP, body)).body.cancel(); };
  const silent = async (body) => { e.AI.run = answer; assert.equal((await run(e, IP, body)).status, 200); };
  for (let i = 0; i < FIT; i++) await (i % 2 ? abort : fail)(sized(32_000));
  await refusal(await send(e, IP, sized(32_000)), 429, SAY.address); // FIT times 315 are reserved, 315 more do not fit
  await silent(sized(16_000));
  let small = 0;
  for (e.AI.run = answer; small < 60; small++) {
    const response = await send(e, IP, bodyOf('Hello'));
    if (response.status !== 200) { await refusal(response, 429, SAY.address); break; }
    await response.text();
  }
  assert.ok(small > 0 && small < 60, `${small} small calls passed`);
  const [mine] = addressRows(e);
  assert.ok(mine.neurons > ADDRESS_NEURONS - 30 && mine.neurons <= ADDRESS_NEURONS, String(mine.neurons)); // the small calls fill what is left: less than one of them stays free
  assert.equal(dayRow(e).neurons, mine.neurons, 'the whole relay holds no more than this address');
  assert.equal((await run(e, IP2)).status, 200, 'another address still gets its answer');
});

test('an address reservation that just fits passes, one neuron more does not', LIMIT, async (t) => {
  clock(t);
  for (const [used, status] of [[ADDRESS_NEURONS - BIG, 200], [ADDRESS_NEURONS - BIG + 1, 429]]) {
    const e = env(d1(), undefined, [usage({ neurons: used })]);
    await run(e);
    assert.equal((await run(e, IP, sized(32_000))).status, status, String(used));
  }
});

test('of calls of one address that arrive together only as many pass as fit its share', LIMIT, async (t) => {
  clock(t);
  const e = env();
  const answers = await Promise.all(Array.from({ length: FIT + 3 }, () => send(e, IP, sized(32_000))));
  assert.deepEqual(answers.map((r) => r.status).sort(), [...Array(FIT).fill(200), 429, 429, 429]);
  assert.equal(addressRows(e)[0].neurons, FIT * BIG);
});

test('a reported use is corrected down on the address row and on the row of the whole relay', LIMIT, async (t) => {
  clock(t);
  const e = env(d1(), undefined, [usage({ neurons: 40 })]);
  for (let i = 0; i < 5; i++) assert.equal((await run(e, IP, sized(32_000))).status, 200);
  assert.deepEqual([addressRows(e)[0].neurons, dayRow(e).neurons], [200, 200]);
});

test('a call that the whole relay refuses leaves nothing reserved on the address', LIMIT, async (t) => {
  clock(t);
  const e = env();
  await dayAt(e, 9000);
  await refusal(await ask(e), 429, SAY.usedUp);
  assert.equal(addressRows(e)[0].neurons, 0);
});
