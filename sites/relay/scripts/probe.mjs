// A hand check of a deployed relay. It makes three real model calls, so it is not part of the tests.
//   node sites/relay/scripts/probe.mjs <base url ending in /v1>
// It sends no key and prints none. The kit must lie next to the repository, or AGENTIC_WEB_KIT names it.
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MODEL = '@cf/google/gemma-4-26b-a4b-it';
const ORIGIN = 'https://flatwing.pages.dev'; // the relay answers only for its own pages
const WAIT = 60_000; // no call may take longer
const TOOL = {
  type: 'function',
  function: {
    name: 'check_unit',
    description: 'Look up whether a flat is still free.',
    parameters: { type: 'object', properties: { ref: { type: 'string' } }, required: ['ref'] },
  },
};

// Where the kit's own model client is.
export function kitFile(places) {
  if (!places) {
    places = [process.env.AGENTIC_WEB_KIT];
    for (let dir = import.meta.dirname; dir !== dirname(dir); dir = dirname(dir)) places.push(join(dir, 'agentic-web'));
  }
  const found = places.filter(Boolean).map((p) => join(p, 'skills/agentify-website/runtime/llm.js')).find(existsSync);
  if (!found) throw new Error('The challenge kit (agentic-web) was not found. Set AGENTIC_WEB_KIT.');
  return found;
}

export function baseUrl(given) {
  let url;
  try { url = new URL(given); } catch { /* said below */ }
  const base = url?.href.replace(/\/$/, '');
  if (!base?.endsWith('/v1') || url.username || url.password) throw new Error('Give the address of the relay, ending in /v1.');
  return base;
}

// The first and last chunk of a reply as it came, without the closing [DONE].
export function ends(text) {
  const lines = text.split('\n').filter((line) => line.trim() && line.trim() !== 'data: [DONE]');
  return [lines[0], lines.at(-1)].map((line) => (line ?? '').slice(0, 300));
}

export async function probe(base, log = console.log) {
  const { LlmClient } = await import(pathToFileURL(kitFile()).href);
  const client = new LlmClient({ baseUrl: base, publisherFunded: true });
  let ok = true;

  // Runs one call, keeps what came over the wire, and prints it with a verdict.
  async function check(name, run, verdict) {
    const real = globalThis.fetch;
    let response;
    let raw = '';
    globalThis.fetch = async (url, init) => {
      // the relay takes a POST only from a page of its own, so the probe says it is one
      response = await real(url, init?.method === 'POST' ? { ...init, headers: { ...init.headers, Origin: ORIGIN } } : init);
      raw = response.clone().text().catch(() => '');
      return response;
    };
    let value;
    let wrong;
    try {
      value = await run(AbortSignal.timeout(WAIT));
      wrong = verdict(response, await raw, value);
    } catch (error) {
      wrong = error.message;
    } finally {
      globalThis.fetch = real;
    }
    ok &&= !wrong;
    log(`\n${name}: ${response ? `${response.status} ${response.headers.get('Content-Type') ?? '(no content type)'}` : 'no answer'}`);
    const [first, last] = ends(await raw);
    if (first) log(`  first: ${first}\n  last: ${last}`);
    log(wrong ? `FAIL ${name}: ${wrong}` : `PASS ${name}`);
    return value;
  }

  const open = (response) => response.headers.get('Access-Control-Allow-Origin') === '*';
  const streamed = (response) => (open(response) && response.headers.get('Content-Type')?.startsWith('text/event-stream') ? '' : 'not an event stream with CORS');
  const refused = (response) => (!response.ok && open(response) && response.headers.get('Content-Type')?.startsWith('text/plain') ? '' : 'not a plain-text refusal with CORS');
  const chat = (messages, tools) => (signal) => client.chat({ model: MODEL, messages, tools, signal });

  await check('preflight', (signal) => fetch(`${base}/chat/completions`, { method: 'OPTIONS', signal }), (response) => {
    const allows = (header, word) => (response.headers.get(header) ?? '').toLowerCase().includes(word);
    return response.status === 204 && open(response) && allows('Access-Control-Allow-Methods', 'post')
      && allows('Access-Control-Allow-Headers', 'content-type') ? '' : 'a browser would not send the call';
  });

  await check('short answer', chat([{ role: 'user', content: 'Answer with one short sentence: what is a flat?' }]),
    (response, raw, got) => streamed(response) || (got.content.trim() ? '' : 'no text'));

  const question = [{ role: 'user', content: 'Is flat 12345 still free? Use the tool.' }];
  const first = await check('tool call', chat(question, [TOOL]), (response, raw, got) => {
    if (streamed(response)) return streamed(response);
    const call = got.toolCalls[0];
    if (call?.function.name !== TOOL.function.name) return 'no tool call';
    JSON.parse(call.function.arguments);
    return '';
  });

  const call = first?.toolCalls[0];
  await check('tool result', async (signal) => {
    if (!call) throw new Error('there is no tool call to answer');
    return chat([
      ...question,
      { role: 'assistant', content: first.content, tool_calls: first.toolCalls },
      ...first.toolCalls.map((c) => ({ role: 'tool', tool_call_id: c.id, name: c.function.name, content: '{"free":true,"sample":true}' })),
    ], [TOOL])(signal);
  }, (response, raw, got) => streamed(response) || (got.content.trim() ? '' : 'no text'));

  await check('wrong model', (signal) => fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'not-a-model', messages: question, stream: true }),
    signal,
  }), refused);

  await check('model list', (signal) => fetch(`${base}/models`, { signal }),
    (response) => (response.status === 404 ? refused(response) : 'the list must not be served'));

  return ok;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = (await probe(baseUrl(process.argv[2]))) ? 0 : 1;
}
