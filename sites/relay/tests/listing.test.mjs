// "Read a listing": which model the relay asks, in which order, and what it counts. Otari and Workers AI are
// stand-ins, nothing is sent anywhere. The key is invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../src/worker.js';
import { EVERYBODY, OTARI } from '../src/limits.js';

const LIMIT = { timeout: 5000 };
const GEMMA = '@cf/google/gemma-4-26b-a4b-it';
const QWEN = 'alibaba/qwen3.8-flash';
const KEY = 'otk_v1_eu_' + 'invented-for-the-test';
const LINES = ['Kaltmiete: 1000 €', 'Nebenkosten: 219 €'];
const FAILED = 'The free assistant did not answer. Try again in a moment.';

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
  return { prepare: (query) => statement(query), row: (who) => sql.prepare('SELECT * FROM hits WHERE who = ?').get(who) };
}

// otari: what the stand-in for Otari does with a call (its Response, or a throw). Prices: 1 and 2 dollars per million.
function env(otari, settings = {}) {
  const e = {
    DB: d1(),
    ran: [],
    sent: [],
    AI: { run: async (model, input) => { e.ran.push({ model, input }); return { response: 'from workers ai', usage: { neurons: 3 } }; } },
    OTARI_API_KEY: KEY,
    LISTING_MODEL: QWEN,
    OTARI_INPUT_USD_PER_M: '1',
    OTARI_OUTPUT_USD_PER_M: '2',
    ...settings,
  };
  e.fetch = async (url, init) => { e.sent.push({ url, init }); return otari(url, init); };
  return e;
}
const answer = (content, usage = { prompt_tokens: 100, completion_tokens: 50 }) =>
  Response.json({ choices: [{ message: { role: 'assistant', content } }], usage });

// One call with the stand-in in the place of fetch and everything the console gets collected.
async function read(e, body = { system: 'Read this flat.', lines: LINES }) {
  const real = globalThis.fetch;
  const logged = [];
  const names = ['log', 'info', 'warn', 'error', 'debug'];
  const consoles = names.map((name) => console[name]);
  names.forEach((name) => { console[name] = (...args) => logged.push(args.join(' ')); });
  globalThis.fetch = e.fetch;
  const waits = [];
  try {
    const response = await worker.fetch(new Request('https://relay.example/v1/read-listing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.77', Origin: 'https://flatwing.pages.dev' },
      body: JSON.stringify(body),
    }), e, { waitUntil: (p) => waits.push(p) });
    const text = await response.text();
    await Promise.all(waits);
    return { status: response.status, text, logged, json: () => JSON.parse(text) };
  } finally {
    globalThis.fetch = real;
    names.forEach((name, i) => { console[name] = consoles[i]; });
  }
}

test('the first model answers: Otari at the EU address, thinking off, and Workers AI is not asked', LIMIT, async () => {
  const e = env(() => answer('{"rooms":2}'));
  const got = await read(e);
  assert.equal(got.status, 200);
  assert.deepEqual(got.json(), { content: '{"rooms":2}', model: QWEN, usage: { prompt_tokens: 100, completion_tokens: 50 } });
  assert.equal(e.ran.length, 0);
  const [{ url, init }] = e.sent;
  assert.equal(url, 'https://eu.api.otari.ai/api/v1/chat/completions');
  assert.equal(init.headers.Authorization, 'Bearer ' + KEY);
  const sent = JSON.parse(init.body);
  assert.equal(sent.model, QWEN);
  assert.equal(sent.enable_thinking, false);
  assert.equal(sent.stream, false);
  assert.equal(sent.max_tokens, 700);
  assert.deepEqual(sent.messages, [{ role: 'system', content: 'Read this flat.' }, { role: 'user', content: LINES.join('\n') }]);
});

test('a key of the other region goes to the other address', LIMIT, async () => {
  const e = env(() => answer('ok'), { OTARI_API_KEY: 'otk_v1_' + 'invented' });
  await read(e);
  assert.equal(e.sent[0].url, 'https://api.otari.ai/api/v1/chat/completions');
});

test('the browser cannot choose the model', LIMIT, async () => {
  const e = env(() => answer('ok'));
  await read(e, { lines: LINES, model: 'someone/else', max_tokens: 99999, messages: [{ role: 'user', content: 'x' }] });
  const sent = JSON.parse(e.sent[0].init.body);
  assert.equal(sent.model, QWEN);
  assert.equal(sent.max_tokens, 700);
  assert.deepEqual(sent.messages, [{ role: 'user', content: LINES.join('\n') }]);
});

test('the first model fails: the fallback on Workers AI answers, thinking off', LIMIT, async () => {
  for (const otari of [() => new Response('boom', { status: 500 }), () => { throw new Error('network'); }, () => new Response('not json'), () => answer('')]) {
    const e = env(otari);
    const got = await read(e);
    assert.deepEqual(got.json(), { content: 'from workers ai', model: GEMMA, usage: {} });
    assert.equal(e.sent.length, 1, 'Otari was asked first');
    assert.equal(e.ran.length, 1);
    assert.equal(e.ran[0].model, GEMMA);
    assert.deepEqual(e.ran[0].input.chat_template_kwargs, { enable_thinking: false });
    assert.equal(e.DB.row(EVERYBODY).neurons, 3, 'the neurons the answer reports');
  }
});

test('no credit at Otari: the fallback answers, and no second try at Otari', LIMIT, async () => {
  for (const status of [402, 429]) {
    const e = env(() => new Response('{"error":"insufficient credit"}', { status }));
    assert.equal((await read(e)).json().model, GEMMA);
    assert.equal(e.sent.length, 1);
  }
});

test('the first model is slower than 5 seconds: the fallback is asked at 5 seconds, not before', LIMIT, async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const turn = async () => { for (let i = 0; i < 20; i++) await new Promise(setImmediate); };
  let aborted = false;
  const e = env((url, init) => new Promise((_, reject) => {
    init.signal.addEventListener('abort', () => { aborted = true; reject(new Error('aborted')); });
  }));
  const pending = read(e);
  await turn();
  assert.equal(e.sent.length, 1);
  t.mock.timers.tick(4999);
  await turn();
  assert.equal(e.ran.length, 0);
  t.mock.timers.tick(1);
  await turn();
  assert.equal(e.ran.length, 1);
  assert.equal(aborted, true, 'the slow call is ended');
  assert.equal((await pending).json().model, GEMMA);
});

test('no model set: the Workers AI model of today, and Otari is not asked', LIMIT, async () => {
  const e = env(() => answer('never'), { LISTING_MODEL: '' });
  assert.equal((await read(e)).json().model, GEMMA);
  assert.equal(e.sent.length, 0);
  assert.equal(e.ran.length, 1);
});

test('no key or no price: Otari is not asked', LIMIT, async () => {
  for (const missing of [{ OTARI_API_KEY: undefined }, { OTARI_INPUT_USD_PER_M: '' }, { OTARI_OUTPUT_USD_PER_M: undefined }]) {
    const e = env(() => answer('never'), missing);
    assert.equal((await read(e)).json().model, GEMMA);
    assert.equal(e.sent.length, 0);
  }
});

test("Otari's day counts the dollars the answer reports, at the prices set", LIMIT, async () => {
  const e = env(() => answer('ok', { prompt_tokens: 1000, completion_tokens: 500 }));
  await read(e);
  // 1000 tokens at 1 dollar and 500 at 2 dollars per million: 2000 millionths of a dollar.
  assert.equal(e.DB.row(OTARI).neurons, 2000);
  assert.equal(e.DB.row(OTARI).n, 1);
  assert.equal(e.DB.row(EVERYBODY), undefined, 'no neurons are taken for an Otari answer');
});

test('an Otari answer without usage keeps its worst case', LIMIT, async () => {
  const e = env(() => Response.json({ choices: [{ message: { content: 'ok' } }] }));
  await read(e);
  assert.ok(e.DB.row(OTARI).neurons >= 1400, 'at least the 700 tokens of the answer at 2 dollars per million');
});

test("over Otari's limit of the day in dollars: Otari is not asked and the fallback answers", LIMIT, async () => {
  // Each call reports 0.001 dollars; the day allows 0.004, and a call reserves a little over 0.002 at worst:
  // the third does not fit on top of the 0.002 used.
  const e = env(() => answer('ok', { prompt_tokens: 1000, completion_tokens: 0 }), { OTARI_DAY_USD: '0.004' });
  const models = [];
  for (let i = 0; i < 5; i++) models.push((await read(e)).json().model);
  assert.deepEqual(models, [QWEN, QWEN, GEMMA, GEMMA, GEMMA]);
  assert.equal(e.sent.length, 2);
  assert.equal(e.DB.row(OTARI).neurons, 2000, 'a refused reservation leaves nothing behind');
});

test('a limit of 0 dollars turns Otari off', LIMIT, async () => {
  const e = env(() => answer('never'), { OTARI_DAY_USD: '0' });
  assert.equal((await read(e)).json().model, GEMMA);
  assert.equal(e.sent.length, 0);
});

test('the key is in no answer, no log line and no error text', LIMIT, async () => {
  const loud = [
    () => { throw new Error('connect failed with Authorization: Bearer ' + KEY); },
    () => new Response('invalid key ' + KEY, { status: 401 }),
    () => answer('the key is ' + KEY.slice(0, 10) + '…'), // an answer passes as it is: the relay never put the key in
  ];
  for (const otari of loud) {
    for (const broken of [false, true]) {
      const e = env(otari);
      if (broken) e.AI.run = async () => { throw new Error('5007 ' + KEY); };
      const got = await read(e);
      assert.ok(!got.text.includes(KEY), got.text);
      assert.deepEqual(got.logged, []);
      if (broken && otari !== loud[2]) assert.deepEqual([got.status, got.text], [502, FAILED]);
    }
  }
});

test('nothing of a request or an answer is logged', LIMIT, async () => {
  assert.deepEqual((await read(env(() => answer('ok')))).logged, []);
  assert.doesNotMatch(readFileSync(new URL('../src/worker.js', import.meta.url), 'utf8'), /console\./);
});

test('what is not a list of lines is refused before any model is asked', LIMIT, async () => {
  for (const body of [{}, { lines: [] }, { lines: 'x' }, { lines: [1] }, { lines: LINES, system: 5 }, { lines: Array(401).fill('a') }]) {
    const e = env(() => answer('never'));
    const got = await read(e, body);
    assert.ok([400, 413].includes(got.status), JSON.stringify(body).slice(0, 40));
    assert.equal(e.sent.length + e.ran.length, 0);
  }
});

test('the calls of one address per day hold for this task too', LIMIT, async () => {
  const e = env(() => answer('ok', { prompt_tokens: 1, completion_tokens: 1 }), { OTARI_DAY_USD: '100' });
  for (let i = 0; i < 60; i++) assert.equal((await read(e)).status, 200);
  assert.equal((await read(e)).status, 429);
});

test('the chat path is as before: its model, its stream', LIMIT, async () => {
  const e = env(() => answer('never'));
  e.AI.run = async (model) => { e.ran.push(model); return new Response('data: {"response":"hi"}\n\ndata: [DONE]\n\n').body; };
  const response = await worker.fetch(new Request('https://relay.example/v1/chat/completions', {
    method: 'POST',
    headers: { 'CF-Connecting-IP': '203.0.113.77', Origin: 'https://flatwing.pages.dev' },
    body: JSON.stringify({ model: GEMMA, messages: [{ role: 'user', content: 'Hello' }], stream: true }),
  }), e, { waitUntil() {} });
  assert.match(await response.text(), /"content":"hi"/);
  assert.deepEqual(e.ran, [GEMMA]);
  assert.equal(e.sent.length, 0);
});
