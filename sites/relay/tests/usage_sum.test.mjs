// What one call used is the sum of the usage of all chunks of its answer, rounded up once at the end. Read off the
// relay's own two rows (the connection and the whole relay). Workers AI and D1 are stand-ins, nothing is sent.
//
// Two shapes of usage exist. Per chunk: each chunk holds its own part (the recorded stream below). Running total:
// each chunk holds everything so far. The lead's ruling tells them apart: a stream that repeats a prompt_tokens
// above 0 in more than one chunk and whose figures never fall is a running total, and its last figure is the total.
// In every other case, and in doubt, the parts are added: counting too much only ends a visitor's free day early.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../src/worker.js';
import { EVERYBODY } from '../src/limits.js';

const LIMIT = { timeout: 5000 };
const MODEL = '@cf/google/gemma-4-26b-a4b-it';
const RESERVED = 315; // what a body of 32,000 bytes reserves: the figure that stays when nothing can be counted
const SAY = {
  address: "You have used today's free questions from this connection. The rest of the page works without them. They are back tomorrow, or you can use your own AI key.",
  usedUp: 'The free assistant is used up for today. The rest of the page works without it. It is back tomorrow, or you can use your own AI key.',
};

// One raw answer stream of Flatwing's own relay, recorded on 28 December 2026 ("Say the two words: good night.").
// The first chunk holds the prompt, each later one its own completion token, the finishing chunk nothing.
const RECORDED = [
  String.raw`{"id":"fe3fcae9df4f4cce913beecf35ab616f","object":"chat.completion.chunk","created":1798417551,"model":"@cf/google/gemma-4-26b-a4b-it-external","choices":[{"index":0,"delta":{"reasoning_content":null,"role":"assistant","content":""},"logprobs":null,"finish_reason":null,"matched_stop":null}],"usage":{"prompt_tokens":21,"completion_tokens":0,"total_tokens":21,"prompt_tokens_details":{"cached_tokens":0},"neurons":0.19090908765792847},"p":"e4psobvhil7usnjxgitxirh128r47fbfsdpy61ix77hnt"}`,
  String.raw`{"id":"fe3fcae9df4f4cce913beecf35ab616f","object":"chat.completion.chunk","created":1798417551,"model":"@cf/google/gemma-4-26b-a4b-it-external","choices":[{"index":0,"delta":{"reasoning_content":null,"content":"Good"},"logprobs":null,"finish_reason":null,"matched_stop":null}],"usage":{"prompt_tokens":0,"completion_tokens":1,"total_tokens":1,"prompt_tokens_details":{"cached_tokens":0},"neurons":0.027272727340459824},"p":"tffv58f4zyxluz4jmses88izg38h"}`,
  String.raw`{"id":"fe3fcae9df4f4cce913beecf35ab616f","object":"chat.completion.chunk","created":1798417551,"model":"@cf/google/gemma-4-26b-a4b-it-external","choices":[{"index":0,"delta":{"reasoning_content":null,"content":" night"},"logprobs":null,"finish_reason":null,"matched_stop":null}],"usage":{"prompt_tokens":0,"completion_tokens":1,"total_tokens":1,"prompt_tokens_details":{"cached_tokens":0},"neurons":0.027272727340459824},"p":"50f83992lkhtfd46pn4smgxgxzu4sgdo9gforv8oshsda"}`,
  String.raw`{"id":"fe3fcae9df4f4cce913beecf35ab616f","object":"chat.completion.chunk","created":1798417551,"model":"@cf/google/gemma-4-26b-a4b-it-external","choices":[{"index":0,"delta":{"reasoning_content":null,"content":"."},"logprobs":null,"finish_reason":null,"matched_stop":null}],"usage":{"prompt_tokens":0,"completion_tokens":1,"total_tokens":1,"prompt_tokens_details":{"cached_tokens":0},"neurons":0.027272727340459824},"p":"69ayy45mv240gez40y17zx9bzt"}`,
  String.raw`{"id":"fe3fcae9df4f4cce913beecf35ab616f","object":"chat.completion.chunk","created":1798417551,"model":"@cf/google/gemma-4-26b-a4b-it-external","choices":[{"index":0,"delta":{"reasoning_content":null},"logprobs":null,"finish_reason":"stop","matched_stop":106}],"usage":{"prompt_tokens":0,"completion_tokens":0,"total_tokens":0,"prompt_tokens_details":{"cached_tokens":0},"neurons":0},"p":"by9hrm"}`,
  String.raw`{"id":"fe3fcae9df4f4cce913beecf35ab616f","object":"chat.completion.chunk","created":1798417551,"model":"@cf/google/gemma-4-26b-a4b-it-external","choices":[],"usage":{"prompt_tokens":0,"completion_tokens":1,"total_tokens":1,"prompt_tokens_details":{"cached_tokens":0},"neurons":0.027272727340459824},"p":"agt96vemxktr7o0djkoxhatugs41dkpsu7mb87tbdoox"}`,
];
const [FIRST, GOOD, , , STOP, CLOSING] = RECORDED.map((line) => JSON.parse(line));
const TOKEN = GOOD.usage.neurons; // one completion token, 0.027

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
  const rows = () => sql.prepare('SELECT * FROM hits').all().map((r) => ({ ...r }));
  return { prepare: (query) => statement(query), rows };
}

// Each chunk is an object, or the text of a data line as Workers AI wrote it.
const events = (chunks, done = true) => [...chunks.map((c) => (typeof c === 'string' ? c : JSON.stringify(c))), ...(done ? ['[DONE]'] : [])]
  .map((data) => `data: ${data}\n\n`).join('');

function relay(chunks = [], done = true) {
  const e = { DB: d1(), AI: {} };
  e.AI.run = async () => new Response(events(chunks, done)).body;
  return e;
}

const bodyOf = (content) => JSON.stringify({ model: MODEL, messages: [{ role: 'user', content }], stream: true });
const BODY = bodyOf('a'.repeat(32_000 - bodyOf('').length));

// One call, its answer read to the end and the correction of its reservation done.
async function call(e, ip = '203.0.113.77', body = BODY) {
  const waits = [];
  const response = await worker.fetch(new Request('https://relay.example/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip, Origin: 'https://flatwing.pages.dev' },
    body,
  }), e, { waitUntil: (p) => waits.push(p) });
  const text = await response.text();
  await Promise.all(waits);
  return { status: response.status, text };
}

// What the two rows hold: [the connection, the whole relay].
const held = (e) => {
  const rows = e.DB.rows();
  return [rows.find((r) => r.who !== EVERYBODY).neurons, rows.find((r) => r.who === EVERYBODY).neurons];
};
async function counted(chunks) {
  const e = relay(chunks);
  assert.equal((await call(e)).status, 200);
  const [mine, all] = held(e);
  assert.equal(mine, all, 'the connection and the whole relay count the same');
  return mine;
}

// A chunk of the recorded kind with its own usage.
const part = (usage, like = GOOD) => ({ ...like, usage });
// An answer as the relay streams it, per chunk: the prompt, so many tokens, the finishing chunk, the closing one.
const perChunk = (prompt, tokens) => [
  part({ prompt_tokens: prompt, completion_tokens: 0, neurons: prompt * 9091 / 1e6 }, FIRST),
  ...Array(tokens - 1).fill(GOOD), STOP, CLOSING,
];
const tokensOnly = (chunks) => chunks.map(({ usage: { neurons, ...usage }, ...chunk }) => ({ ...chunk, usage }));

// BH-019. 0.19 + 4 x 0.027 = 0.3 neurons: 1. Rounding each chunk up would give 5.
test('the recorded stream as it is counts 1 neuron, rounded up once, and reaches the visitor unchanged', LIMIT, async () => {
  const e = relay(RECORDED);
  const got = await call(e);
  assert.deepEqual(held(e), [1, 1]);
  assert.equal(got.text, events(RECORDED));
});

// BH-019. The calls of the live walk of 28 December: 17.75 and 27.91 neurons, their last figure 0.027 or 0.
test('a call counts the usage of all its chunks, not of the last one', LIMIT, async () => {
  assert.equal(await counted(perChunk(1779, 59)), 18, '1,779 prompt tokens, 17.75 neurons');
  assert.equal(await counted(perChunk(2743, 110)), 28, '2,743 prompt tokens, 27.91 neurons');
  assert.equal(await counted(perChunk(1779, 59).slice(0, -1)), 18, 'the last figure is 0: the finishing chunk ends it');
  assert.equal(await counted([...RECORDED.slice(0, 1), ...Array(700).fill(RECORDED[1]), ...RECORDED.slice(4)]), 20, 'the recorded chunks, 700 tokens long');
  assert.equal(await counted([part({ neurons: 16.2 }), part({ neurons: 16.2 })]), 33, '32.4, not 34: rounded once');
});

// BH-019
test('chunks that give tokens and no neurons are summed and priced once by the formula of the relay', LIMIT, async () => {
  assert.equal(await counted(tokensOnly(RECORDED.map((line) => JSON.parse(line)))), 1, '21 and 4 tokens');
  assert.equal(await counted(tokensOnly(perChunk(1779, 59))), 18, '16.17 + 1.58');
  assert.equal(await counted(tokensOnly(perChunk(1779, 701))), 36, '16.17 + 700 x 0.027 = 35.3, not one neuron a chunk');
  const older = (usage) => ({ response: 'a', usage });
  assert.equal(await counted([older({ prompt_tokens: 1000, completion_tokens: 0 }), older({ prompt_tokens: 0, completion_tokens: 700 })]), 29);
  assert.equal(await counted([part({ neurons: 17.2 }), part({ prompt_tokens: 0, completion_tokens: 100 })]), 20, 'some with neurons, some without: 17.2 + 2.73');
});

// BH-019. In doubt the larger reading counts.
test('parts are added when nothing shows a running total', LIMIT, async () => {
  assert.equal(await counted([part({ prompt_tokens: 1000, completion_tokens: 0, neurons: 20 }), part({ prompt_tokens: 1000, completion_tokens: 0, neurons: 3 })]), 23, 'a repeated prompt, but the figures fall');
  assert.equal(await counted([part({ neurons: 5 }), part({ neurons: 6 }), part({ neurons: 7 })]), 18, 'rising figures without a repeated prompt');
  assert.equal(await counted([part({ prompt_tokens: 1000, neurons: 9 }), part({ prompt_tokens: 0, neurons: 9 }), part({ prompt_tokens: 0, neurons: 9 })]), 27, 'one prompt only');
});

// As today: a provider that repeats the total so far in every chunk.
test('a running total in every chunk counts its last figure, not the sum of them', LIMIT, async () => {
  const soFar = (k) => ({ prompt_tokens: 1779, completion_tokens: k, neurons: (1779 * 9091 + k * 27273) / 1e6 });
  const running = Array.from({ length: 40 }, (_, k) => part(soFar(k + 1)));
  assert.equal(await counted(running), 18, '17.26');
  assert.equal(await counted([...running, part(soFar(40), STOP), part(soFar(40), CLOSING)]), 18, 'repeated at the end');
  assert.equal(await counted(tokensOnly(running)), 18, 'tokens only');
  assert.equal(await counted([part(soFar(0), FIRST), part(soFar(400), CLOSING)]), 28, '27.08, two figures');
});

// As today: the older shape, one closing chunk with the totals of the whole answer and no usage before it.
test('one closing usage chunk with the totals is counted once', LIMIT, async () => {
  const said = [{ response: 'Good ' }, { response: 'night.' }];
  const closing = (usage) => [...said, { response: '', usage }];
  assert.equal(await counted(closing({ neurons: 39.2, prompt_tokens: 1000, completion_tokens: 700 })), 40);
  assert.equal(await counted(closing({ prompt_tokens: 1000, completion_tokens: 700 })), 29);
  assert.equal(await counted(closing({ neurons: 0, prompt_tokens: 1000, completion_tokens: 700 })), 29, 'a 0 beside tokens: the tokens say it');
  const { usage, ...plain } = GOOD;
  assert.equal(await counted([plain, plain, part({ neurons: 17.75 }, CLOSING)]), 18);
});

// As today: an answer that broke is not counted, its reservation stays.
test('a stream that breaks before [DONE] keeps the reservation', LIMIT, async () => {
  for (const [chunks, done] of [[RECORDED, false], [perChunk(1779, 59), false], [[...RECORDED, { error: 'lost' }], true]]) {
    const e = relay(chunks, done);
    await assert.rejects(call(e), /did not finish/);
    assert.deepEqual(held(e), [RESERVED, RESERVED]);
  }
  const e = relay();
  let sent = false;
  e.AI.run = async () => new ReadableStream({
    pull(out) {
      if (sent) return out.error(new Error('lost'));
      sent = true;
      out.enqueue(new TextEncoder().encode(events(RECORDED, false)));
    },
  });
  await assert.rejects(call(e));
  assert.deepEqual(held(e), [RESERVED, RESERVED]);
});

// As today.
test('a stream without any usage keeps the reservation', LIMIT, async () => {
  const bare = RECORDED.map((line) => { const { usage, ...chunk } = JSON.parse(line); return chunk; });
  for (const chunks of [[], bare, [{ response: 'Hi' }], [part({}), part({})], [STOP, STOP],
    [part({ prompt_tokens: 0, completion_tokens: 0, neurons: 0 })], [part({ neurons: -5 }), part({ neurons: 'few' })]]) {
    assert.equal(await counted(chunks), RESERVED, JSON.stringify(chunks).slice(0, 200));
  }
});

// BH-019
test('figures that are negative, not finite or not numbers are ignored and never subtract', LIMIT, async () => {
  const good = [part({ neurons: 16.2 }), part({ neurons: 1.5 })]; // 17.7: 18
  const tooBig = '{"choices":[],"usage":{"neurons":1e999,"prompt_tokens":1e999,"completion_tokens":1e999}}'; // read as Infinity
  const bad = [
    part({ neurons: -100 }), part({ neurons: 'few' }), part({ neurons: '500' }), part({ neurons: null }), tooBig,
    part({ prompt_tokens: -100000, completion_tokens: -100000 }), part({ prompt_tokens: '100000', completion_tokens: '100000' }),
    part(null), part('much'),
  ];
  for (const one of bad) {
    const name = typeof one === 'string' ? one : JSON.stringify(one.usage);
    assert.equal(await counted([good[0], one, good[1]]), 18, `between: ${name}`);
    assert.equal(await counted([...good, one]), 18, `at the end: ${name}`);
  }
  assert.equal(await counted([...good, ...bad]), 18, 'all of them');
  assert.equal(await counted([part({ neurons: -100, prompt_tokens: 0, completion_tokens: 1000 }), part({ neurons: 5 })]), 33, 'a bad figure beside good tokens: the tokens count, 27.3 + 5');
});

// BH-019. Each call below really uses 100 neurons in 20 chunks of 5, and reserves about 25.
const HEAVY = Array(20).fill(part({ neurons: 5 }));
const HELLO = bodyOf('Hello');

test('a connection is stopped at its 2,500 neurons of real use, and earlier calls stay counted', LIMIT, async () => {
  const e = relay(HEAVY);
  for (let i = 1; i <= 25; i++) {
    assert.equal((await call(e, '203.0.113.77', HELLO)).status, 200, `call ${i}`);
    assert.deepEqual(held(e), [100 * i, 100 * i]);
  }
  assert.deepEqual(await call(e, '203.0.113.77', HELLO), { status: 429, text: SAY.address });
});

test('all visitors are stopped at 9,000 neurons of real use', LIMIT, async () => {
  const e = relay(HEAVY);
  const from = (i) => `10.0.0.${Math.floor(i / 20)}`;
  for (let i = 0; i < 90; i++) assert.equal((await call(e, from(i), HELLO)).status, 200, `call ${i + 1}`);
  assert.deepEqual(await call(e, from(90), HELLO), { status: 429, text: SAY.usedUp });
});
