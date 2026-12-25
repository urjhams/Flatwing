// The relay against the contract of the kit's browser runtime: what the page sends, what it gets back,
// and what the kit's own LlmClient makes of it. Workers AI is a stand-in, nothing is sent anywhere.
// The kit must lie next to the repository (or AGENTIC_WEB_KIT names it), as for the sites' copy-runtime.mjs.
// Without it, the tests that need the kit's client are skipped and the others run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import worker from '../src/worker.js';
import { baseUrl, ends, kitFile, probe } from '../scripts/probe.mjs';

const LIMIT = { timeout: 5000 };

let kit = null;
try { kit = kitFile(); } catch { /* the tests that need it say so */ }
const { LlmClient } = kit ? await import(pathToFileURL(kit).href) : {};
const NEEDS_KIT = { ...LIMIT, skip: !kit && 'the challenge kit (agentic-web) was not found; set AGENTIC_WEB_KIT' };
const BASE = 'https://relay.example/v1';
const CHAT = BASE + '/chat/completions';
const MODEL = '@cf/google/gemma-4-26b-a4b-it';
const HELLO = [{ role: 'user', content: 'Hello' }];
const TOOLS = [{ type: 'function', function: { name: 'check_unit', description: 'Check a flat.', parameters: { type: 'object', properties: { ref: { type: 'string' } } } } }];
const SAY = {
  wrong: 'This relay answers only for the model its sites name.',
  bad: 'The relay could not read this request.',
  long: 'This chat has grown too long for the free assistant. Start a new one.',
  failed: 'The free assistant did not answer. Try again in a moment.',
};

// A database that counts nothing: the limits have their own tests.
const DB = { prepare: () => ({ bind() { return this; }, run: async () => ({ meta: { changes: 0 } }), first: async () => 1 }) };

// Server-sent events as bytes, cut every few bytes so that lines and letters are split.
function sse(chunks, size = 7) {
  const bytes = new TextEncoder().encode([...chunks.map((c) => JSON.stringify(c)), '[DONE]'].map((d) => `data: ${d}\n\n`).join(''));
  return new ReadableStream({
    start(out) {
      for (let i = 0; i < bytes.length; i += size) out.enqueue(bytes.slice(i, i + size));
      out.close();
    },
  });
}

function env(chunks = [], failure) {
  const calls = [];
  return {
    calls,
    DB,
    AI: {
      run: async (...args) => {
        calls.push(args);
        if (failure) throw failure;
        return sse(chunks);
      },
    },
  };
}

const PAGE = 'https://flatwing.pages.dev';
// What a browser does on its own: the page's origin goes with the call.
const fromPage = (url, init) => new Request(url, { ...init, headers: { Origin: PAGE, ...init?.headers } });
const post = (e, body, headers = {}) => worker.fetch(new Request(CHAT, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Origin: PAGE, ...headers },
  body: typeof body === 'string' ? body : JSON.stringify(body),
}), e);
const ask = (e, extra = {}, headers) => post(e, { model: MODEL, messages: HELLO, stream: true, ...extra }, headers);

async function refusal(response, status, sentence) {
  assert.equal(response.status, status);
  assert.match(response.headers.get('Content-Type'), /^text\/plain/);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), '*');
  const text = await response.text();
  assert.ok(text.length <= 300);
  if (sentence) assert.equal(text, sentence);
}

// The kit's client in publisher-funded mode, its requests answered by the Worker.
async function chat(t, e, options = {}) {
  t.mock.method(globalThis, 'fetch', (url, init) => worker.fetch(fromPage(url, init), e));
  const client = new LlmClient({ baseUrl: BASE, apiKey: 'visitor-key', publisherFunded: true });
  const deltas = [];
  const result = await client.chat({ model: MODEL, messages: HELLO, onContentDelta: (d) => deltas.push(d), ...options });
  return { ...result, deltas };
}

const chunk = (delta, finish = null) => ({ object: 'chat.completion.chunk', model: MODEL, choices: [{ index: 0, delta, finish_reason: finish }] });
const USAGE_ONLY = { response: '', usage: { prompt_tokens: 10, completion_tokens: 5 } };

test('a model outside the list gets a plain refusal with CORS, and Workers AI is never called', LIMIT, async () => {
  const e = env();
  await refusal(await ask(e, { model: '@cf/meta/llama-4-scout-17b-16e-instruct' }), 400, SAY.wrong);
  assert.equal(e.calls.length, 0);
});

test('the kit client reads the text and one tool call from the stream, and a usage-only last chunk does no harm', NEEDS_KIT, async (t) => {
  const e = env([
    chunk({ role: 'assistant', content: 'Grüße, ' }),
    chunk({ content: 'one moment.' }),
    chunk({ tool_calls: [{ index: 0, id: 'call_a', type: 'function', function: { name: 'check_unit', arguments: '{"ref":' } }] }),
    chunk({ tool_calls: [{ index: 0, function: { arguments: '"12345"}' } }] }),
    chunk({}, 'tool_calls'),
    USAGE_ONLY,
  ]);
  const got = await chat(t, e, { tools: TOOLS });
  assert.equal(got.content, 'Grüße, one moment.');
  assert.equal(got.deltas.join(''), got.content);
  assert.deepEqual(got.toolCalls, [{ id: 'call_a', type: 'function', function: { name: 'check_unit', arguments: '{"ref":"12345"}' } }]);
  assert.equal(got.finishReason, 'tool_calls');
});

test('the stream is event-stream with CORS, keeps only chunks with choices and ends with [DONE]', LIMIT, async () => {
  const response = await ask(env([chunk({ content: 'Hi' }, 'stop'), USAGE_ONLY]));
  assert.equal(response.status, 200);
  assert.match(response.headers.get('Content-Type'), /^text\/event-stream/);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), '*');
  const data = (await response.text()).split('\n').filter(Boolean);
  assert.equal(data.length, 2);
  assert.equal(JSON.parse(data[0].slice(5)).choices[0].delta.content, 'Hi');
  assert.equal(data[1], 'data: [DONE]');
});

test('the older Workers AI shape is turned into OpenAI chunks', NEEDS_KIT, async (t) => {
  const e = env([
    { response: 'Let me ' },
    { response: 'look.' },
    { tool_calls: [{ name: 'check_unit', arguments: { ref: '12345' } }] },
    { tool_calls: [{ id: 'own', function: { name: 'check_unit', arguments: '{"ref":"67890"}' } }] },
    USAGE_ONLY,
  ]);
  const got = await chat(t, e, { tools: TOOLS });
  assert.equal(got.content, 'Let me look.');
  assert.deepEqual(got.toolCalls.map((c) => c.function), [
    { name: 'check_unit', arguments: '{"ref":"12345"}' },
    { name: 'check_unit', arguments: '{"ref":"67890"}' },
  ]);
  assert.ok(got.toolCalls[0].id);
  assert.equal(got.toolCalls[1].id, 'own');
  assert.equal(got.finishReason, 'tool_calls');
});

test('an older-shape answer without a tool call finishes with stop', NEEDS_KIT, async (t) => {
  const got = await chat(t, env([{ response: 'Done.' }]));
  assert.equal(got.finishReason, 'stop');
});

test('Workers AI gets the relay\'s own cap and nothing of the browser\'s key, and nothing is logged', LIMIT, async (t) => {
  const logs = ['log', 'info', 'warn', 'error', 'debug'].map((name) => t.mock.method(console, name, () => {}));
  const e = env([chunk({ content: 'Hi' }, 'stop')]);
  const extra = { max_tokens: 99999, max_completion_tokens: 99999, tools: TOOLS, tool_choice: 'auto', temperature: 2 };
  await (await ask(e, extra, { Authorization: 'Bearer secret-key' })).text();
  const [model, input, ...rest] = e.calls[0];
  assert.equal(model, MODEL);
  assert.deepEqual(input, {
    messages: HELLO, tools: TOOLS, tool_choice: 'auto', stream: true,
    max_completion_tokens: 700, chat_template_kwargs: { enable_thinking: false },
  });
  assert.equal(rest.length, 0);
  await (await ask(env([], new Error('Hello went wrong')))).text();
  assert.equal(logs.reduce((n, l) => n + l.mock.callCount(), 0), 0);
});

test('OPTIONS answers the preflight', LIMIT, async () => {
  const response = await worker.fetch(new Request(CHAT, { method: 'OPTIONS' }), env());
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), '*');
  assert.equal(response.headers.get('Access-Control-Allow-Methods'), 'POST');
  assert.equal(response.headers.get('Access-Control-Allow-Headers'), 'content-type');
});

test('every other route is a plain 404 with CORS, the model list too', LIMIT, async () => {
  for (const [method, path] of [['GET', '/models'], ['OPTIONS', '/models'], ['GET', '/chat/completions'], ['POST', ''], ['POST', '/chat/completions/x']]) {
    await refusal(await worker.fetch(new Request(BASE + path, { method }), env()), 404);
  }
});

test('a body that cannot be used is refused before Workers AI is called', LIMIT, async () => {
  const e = env();
  const many = (n) => Array.from({ length: n }, () => HELLO[0]);
  for (const body of ['not json', '', 'null', '[]', { model: MODEL }, { model: MODEL, messages: 'Hello' }, { model: MODEL, messages: [] }]) {
    await refusal(await post(e, body), 400, SAY.bad);
  }
  assert.equal(e.calls.length, 0);
  assert.equal((await ask(e, { messages: many(40) })).status, 200);
});

test('a chat of more than 40 messages is a 413 that says to start a new one', LIMIT, async () => {
  const e = env();
  await refusal(await ask(e, { messages: Array(41).fill(HELLO[0]) }), 413, SAY.long);
  assert.equal(e.calls.length, 0);
});

test('a body over 32,000 bytes is refused with 413', LIMIT, async () => {
  const e = env();
  const body = (length) => {
    const empty = JSON.stringify({ model: MODEL, messages: [{ role: 'user', content: '' }] }).length;
    return JSON.stringify({ model: MODEL, messages: [{ role: 'user', content: 'a'.repeat(length - empty) }] });
  };
  await refusal(await post(e, body(32_001)), 413, SAY.long);
  assert.equal(e.calls.length, 0);
  assert.equal((await post(e, body(32_000))).status, 200);
});

test('a body under 32,000 characters but over 32,000 bytes is refused with 413', LIMIT, async () => {
  const e = env();
  const body = JSON.stringify({ model: MODEL, messages: [{ role: 'user', content: '€'.repeat(11_000) }] });
  assert.ok(body.length < 32_000);
  await refusal(await post(e, body), 413, SAY.long);
  assert.equal(e.calls.length, 0);
});

test('another Workers AI failure is a plain 502, without the provider\'s text', LIMIT, async () => {
  await refusal(await ask(env([], new Error('5007: No such model'))), 502, SAY.failed);
});

test('the kit client shows a refusal as written', NEEDS_KIT, async (t) => {
  await assert.rejects(chat(t, env([], new Error('boom'))), { message: SAY.failed });
});

// The probe the lead runs against a deployed relay, here against the Worker itself.
test('the probe finds the kit\'s client', NEEDS_KIT, () => {
  assert.match(kitFile(), /skills\/agentify-website\/runtime\/llm\.js$/);
});

test('the probe says how to name a missing kit, reads its address and picks the first and last chunk', LIMIT, () => {
  assert.throws(() => kitFile(['/nowhere']), /AGENTIC_WEB_KIT/);
  assert.equal(baseUrl('https://relay.example/v1/'), BASE);
  for (const bad of [undefined, '', 'relay.example/v1', 'https://relay.example', 'https://user:pass@relay.example/v1']) {
    assert.throws(() => baseUrl(bad), /ending in \/v1/, String(bad));
  }
  assert.deepEqual(ends('data: {"a":1}\n\ndata: {"b":2}\n\ndata: [DONE]\n\n'), ['data: {"a":1}', 'data: {"b":2}']);
  assert.deepEqual(ends('one plain sentence'), ['one plain sentence', 'one plain sentence']);
  assert.equal(ends('x'.repeat(1000))[0].length, 300);
});

const from = (e, origin) => worker.fetch(new Request(CHAT, {
  method: 'POST',
  headers: origin === undefined ? {} : { Origin: origin },
  body: JSON.stringify({ model: MODEL, messages: HELLO, stream: true }),
}), e);

test('a POST from a page of this project, or from this machine, is answered', LIMIT, async () => {
  for (const origin of [
    PAGE, 'https://flatwing-spike.pages.dev', 'https://lindenhof-2zx.pages.dev', 'https://answers-8o0.pages.dev',
    'https://spree-heat.pages.dev', 'https://landlords-desk.pages.dev', 'http://localhost', 'http://localhost:8788', 'http://127.0.0.1', 'http://127.0.0.1:5173',
  ]) {
    assert.equal((await from(env(), origin)).status, 200, origin);
  }
});

test('a POST from another website or without an origin is a plain 403, and nothing is counted or called', LIMIT, async () => {
  const untouched = { prepare: () => { throw new Error('the database was asked'); } };
  for (const origin of [
    undefined, '', 'null', 'https://example.com', 'http://flatwing.pages.dev', 'https://flatwing.pages.dev.example.com',
    'https://other.flatwing.pages.dev', 'https://landlords-desk.pages.dev.example.com', 'https://x.landlords-desk.pages.dev', 'https://localhost', 'http://localhost.example.com', 'http://127.0.0.1.example.com',
    'http://localhost:8788/x',
  ]) {
    const e = { ...env(), DB: untouched };
    await refusal(await from(e, origin), 403, 'This relay answers only for the pages of its own project.');
    assert.equal(e.calls.length, 0);
  }
});

// Only the keys the kit's runtime sends reach Workers AI.
const CALL = { id: 'call_a', type: 'function', function: { name: 'check_unit', arguments: '{"ref":"12345"}' } };
const AFTER_A_TOOL = [
  { role: 'system', content: 'Be short.' },
  { role: 'user', content: [{ type: 'text', text: 'Is 12345 free?' }] },
  { role: 'assistant', content: null, tool_calls: [CALL] },
  { role: 'tool', tool_call_id: 'call_a', name: 'check_unit', content: '{"free":true}' },
];

test('an extra key of a message, a part, a tool call or a tool never reaches Workers AI', LIMIT, async () => {
  const extra = { extra: 'x'.repeat(50), image_url: { url: 'data:image/png;base64,AAAA' } };
  const [system, user, assistant, tool] = AFTER_A_TOOL;
  const messages = [
    { ...system, ...extra },
    { ...user, content: [{ ...user.content[0], ...extra }] },
    { ...assistant, ...extra, tool_calls: [{ ...CALL, ...extra, index: 0, function: { ...CALL.function, ...extra } }] },
    { ...tool, ...extra },
  ];
  const tools = [{ ...TOOLS[0], ...extra, function: { ...TOOLS[0].function, ...extra, strict: true } }];
  const e = env([chunk({ content: 'Yes.' }, 'stop')]);
  await (await ask(e, { messages, tools })).text();
  assert.deepEqual(e.calls[0][1].messages, AFTER_A_TOOL);
  assert.deepEqual(e.calls[0][1].tools, TOOLS);
});

test('a value that should be text and is not is dropped, so that nothing hides inside it', LIMIT, async () => {
  const deep = { deep: 'x' };
  const e = env([chunk({ content: 'Yes.' }, 'stop')]);
  const messages = [
    { role: deep, content: 'a', name: deep, tool_call_id: deep, tool_calls: 'no list' },
    { role: 'assistant', content: null, tool_calls: [null, { id: deep, type: deep, function: { name: deep, arguments: deep } }] },
  ];
  await (await ask(e, { messages, tools: [null, { type: deep, function: { name: deep, description: deep } }] })).text();
  assert.deepEqual(e.calls[0][1].messages, [{ content: 'a' }, { role: 'assistant', content: null, tool_calls: [{ function: {} }, { function: {} }] }]);
  assert.deepEqual(e.calls[0][1].tools, [{ function: {} }, { function: {} }]);
});

test('the kit client\'s request after a tool call reaches Workers AI as it was written', NEEDS_KIT, async (t) => {
  const e = env([chunk({ content: 'Yes.' }, 'stop')]);
  await chat(t, e, { messages: AFTER_A_TOOL, tools: TOOLS });
  assert.deepEqual(e.calls[0][1].messages, AFTER_A_TOOL);
  assert.deepEqual(e.calls[0][1].tools, TOOLS);
});

// A real timer, taken before any test mocks the clock: no wait below can last for ever.
const realTimeout = setTimeout;
const soon = (promise) => Promise.race([
  promise,
  new Promise((_, reject) => realTimeout(() => reject(new Error('still waiting')), 1000).unref()),
]);
const turn = () => new Promise((resolve) => setImmediate(resolve));

// A model whose stream the test feeds by hand.
function byHand() {
  const model = { cancelled: false };
  model.stream = new ReadableStream({
    start(out) { model.out = out; },
    cancel() { model.cancelled = true; },
  });
  model.say = (text) => model.out.enqueue(new TextEncoder().encode(text));
  return model;
}

// Asks the relay with a mocked clock and waits until the model has been called, so that the relay's timer is set
// before the clock is moved. The answer comes wrapped: returned bare, it would be waited for here.
async function askModel(t, run) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let called;
  const calls = new Promise((resolve) => { called = resolve; });
  const answer = ask({ DB, AI: { run: (...args) => { called(); return run(...args); } } });
  await soon(calls);
  return { answer };
}
const waiting = async (promise) => {
  let done = false;
  promise.then(() => { done = true; });
  for (let i = 0; i < 5; i++) await turn();
  return !done;
};

test('a model that gives nothing within 20 seconds is a plain 504', LIMIT, async (t) => {
  const { answer } = await askModel(t, () => new Promise(() => {}));
  t.mock.timers.tick(19_999);
  assert.equal(await waiting(answer), true, 'given up too early');
  t.mock.timers.tick(1);
  await refusal(await soon(answer), 504, SAY.failed);
});

test('a stream without a first chunk within 20 seconds is a plain 504, and the stream is given up', LIMIT, async (t) => {
  const model = byHand();
  const { answer } = await askModel(t, async () => model.stream);
  t.mock.timers.tick(20_000);
  await refusal(await soon(answer), 504, SAY.failed);
  await turn();
  assert.equal(model.cancelled, true);
});

test('a stream that has started runs on past 20 seconds', LIMIT, async (t) => {
  const model = byHand();
  const { answer } = await askModel(t, async () => model.stream);
  model.say(`data: ${JSON.stringify(chunk({ content: 'Still ' }))}\n\n`);
  const response = await soon(answer);
  assert.equal(response.status, 200);
  t.mock.timers.tick(60_000);
  model.say(`data: ${JSON.stringify(chunk({ content: 'here.' }, 'stop'))}\n\ndata: [DONE]\n\n`);
  model.out.close();
  const text = await soon(response.text());
  assert.match(text, /Still /);
  assert.match(text, /here\./);
});

test('a visitor who stops reading stops the model\'s stream', LIMIT, async () => {
  const model = byHand();
  model.say(`data: ${JSON.stringify(chunk({ content: 'Hi' }))}\n\n`);
  const response = await soon(ask({ DB, AI: { run: async () => model.stream } }));
  await soon(response.body.cancel());
  await turn();
  assert.equal(model.cancelled, true);
});

// Workers AI says it stopped early, or just stops: the answer is cut and must not look complete. Every stream
// below has sent its first piece of text before that.
const FIRST = `data: ${JSON.stringify(chunk({ content: 'Half an ' }))}\n\n`;
const LAST = 'data: [DONE]\n\n';
const cutBy = (tail) => ({
  DB,
  AI: {
    run: async () => new ReadableStream({
      start(out) {
        out.enqueue(new TextEncoder().encode(FIRST));
        if (tail) out.enqueue(new TextEncoder().encode(tail));
        out.close();
      },
    }),
  },
});

const ERROR_EVENTS = [
  'data: {"error":{"message":"lost"}}\n\n',
  'data: {"errors":[{"code":3040}]}\n\n',
  'event: error\ndata: lost\n\n',
];

test('an error event of Workers AI after the first chunk breaks the stream', LIMIT, async () => {
  for (const event of ERROR_EVENTS) {
    await assert.rejects(soon((await ask(cutBy(event + LAST))).text()), /did not finish/, event);
  }
  assert.match(await soon((await ask(cutBy('data: {"error":null,"errors":[]}\n\n' + LAST))).text()), /\[DONE\]/, 'no error in it');
});

test('the kit client reports a failure for an error event after the first chunk', NEEDS_KIT, async (t) => {
  for (const event of ERROR_EVENTS) await assert.rejects(soon(chat(t, cutBy(event + LAST))), event);
});

test('a stream that ends without [DONE] after its first chunk breaks', LIMIT, async () => {
  await assert.rejects(soon((await ask(cutBy())).text()), /did not finish/);
});

test('the kit client reports a failure for a stream that ends without [DONE]', NEEDS_KIT, async (t) => {
  await assert.rejects(soon(chat(t, cutBy())));
});

// A stand-in model that asks for the tool when one is offered and not yet answered.
function obliging(broken) {
  return {
    DB,
    AI: {
      run: async (model, { messages, tools }) => {
        if (broken) throw new Error('boom');
        const call = tools && !messages.some((m) => m.role === 'tool');
        return sse([call
          ? chunk({ tool_calls: [{ index: 0, id: 'call_a', type: 'function', function: { name: tools[0].function.name, arguments: '{"ref":"12345"}' } }] }, 'tool_calls')
          : chunk({ content: 'Fine.' }, 'stop'), USAGE_ONLY]);
      },
    },
  };
}

// The recorder stands where the network is: it sees what the probe really sends.
async function runProbe(t, e) {
  const sent = [];
  t.mock.method(globalThis, 'fetch', (url, init) => {
    sent.push(new Headers(init?.headers));
    // No origin is added here: the probe has to send it itself.
    return worker.fetch(new Request(url, init), e);
  });
  const lines = [];
  const ok = await probe(BASE, (line) => lines.push(line));
  return { ok, sent, lines, verdicts: lines.filter((l) => /^(PASS|FAIL) /.test(l)) };
}

test('the probe passes all six calls against the Worker and sends no key', NEEDS_KIT, async (t) => {
  const { ok, sent, lines, verdicts } = await runProbe(t, obliging());
  assert.deepEqual(verdicts.map((l) => l.split(':')[0]), ['PASS preflight', 'PASS short answer', 'PASS tool call', 'PASS tool result', 'PASS wrong model', 'PASS model list']);
  assert.equal(ok, true);
  assert.equal(sent.length, 6);
  assert.ok(sent.every((h) => !h.has('Authorization')));
  // the three model calls and the wrong model are POSTs, sent as the product page
  assert.deepEqual(sent.map((h) => h.get('Origin')).filter(Boolean), [PAGE, PAGE, PAGE, PAGE]);
  assert.ok(lines.some((l) => l.includes('200 text/event-stream')));
  assert.ok(lines.some((l) => l.includes('\n  last: data: ')));
});

test('the probe fails the model calls when Workers AI does', NEEDS_KIT, async (t) => {
  const { ok, lines, verdicts } = await runProbe(t, obliging(true));
  assert.equal(ok, false);
  assert.deepEqual(verdicts.map((l) => l.split(' ')[0]), ['PASS', 'FAIL', 'FAIL', 'FAIL', 'PASS', 'PASS']);
  assert.ok(lines.some((l) => l.includes(SAY.failed)));
});
