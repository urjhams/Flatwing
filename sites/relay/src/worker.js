// The relay: the visitors' model calls of our sites, answered on Workers AI without a key.
// It speaks what the kit's browser runtime speaks (OpenAI chat completions, always streamed). Every refusal
// is one plain sentence as text/plain, which the chat shows as written. The browser's Authorization header
// is never read, and nothing of a request is logged.

import { countCall, giveBack, reserve, reserveDollars, settle, settleDollars, usedNeurons, worstNeurons, EVERYBODY, OTARI_DAY_USD, TEMPLATE_TOKENS } from './limits.js';

const MODEL = '@cf/google/gemma-4-26b-a4b-it'; // the only model the relay answers for
const MAX_TOKENS = 700; // the relay's own cap on an answer; the browser's is ignored
const MAX_BYTES = 32_000; // twice the 16,000 characters a site's call may have (SPEC.md section 8)
const MAX_MESSAGES = 40;
const FIRST_CHUNK_MS = 20_000; // how long the model may take to start answering
const LISTING_MS = 5000; // how long a model may take to read a listing before the next one is asked
const LISTING_TOKENS = 700; // eleven facts, each with its quote
const MAX_LINES = 400;
const PICTURE_BYTES = 1_500_000; // one picture of "look at a picture"
// What a picture may cost as input. ponytail: our own margin, not a published figure: a picture of 977 x 766 px was
// measured at 253 tokens (spike/model/NOTES.md). What was really used takes its place once the model says it.
const PICTURE_TOKENS = 1500;
const PICTURE_MS = 20_000;
// The kinds of picture, each by the first bytes of its file: the header alone proves nothing.
const PICTURES = {
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  'image/webp': (b) => String.fromCharCode(...b.subarray(0, 4), ...b.subarray(8, 12)) === 'RIFFWEBP',
};
const AREA = /^\d{1,3}(?:[.,]\d{1,2})?$/; // a figure as a sheet prints it
// A room's name: letters first, at most 30 characters and two digits ("Zimmer 2"), so that no measure fits into it.
const ROOM = /^\p{L}(?!(?:.*\d){3})[\p{L}\d .\/()&-]{0,29}$/u;
// The two questions about a picture. `read` makes the whole answer of the relay from the model's text, or null: the
// shape has a yes or no, or names with their printed figure, and no place for a wall, a position or a measured size.
const ASKS = {
  plan: {
    prompt: 'Is this picture the floor plan of a flat: a drawing of its rooms and walls seen from above? A photo of a room, a map, an advert or an empty picture is not. Answer with one word: yes or no.',
    tokens: 8,
    read: (text) => { const said = /^\W*(yes|no)\b/i.exec(text)?.[1]; return said ? { plan: said.toLowerCase() === 'yes' } : null; },
  },
  table: {
    prompt: 'This picture is the sales sheet of a flat. Copy its table of rooms: for each row the name of the room and its area in square metres, the figure exactly as printed. Measure nothing and add nothing. Answer with JSON only: {"rooms":[{"name":"Bad","area":"4,70"}]}. Without such a table: {"rooms":[]}.',
    tokens: 500,
    read(text) {
      let rooms;
      try { ({ rooms } = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))); } catch { return null; }
      if (!Array.isArray(rooms)) return null;
      const row = ({ name, area } = {}) => ({ name: str(name)?.trim(), area: typeof area === 'number' ? String(area) : str(area)?.replace(/\s*(?:m²|m2|qm)$/i, '') });
      return { rooms: rooms.map((r) => row(r ?? {})).filter(({ name, area }) => ROOM.test(name ?? '') && AREA.test(area ?? '')).slice(0, 20) };
    },
  },
};
const OTARI_EU = 'https://eu.api.otari.ai/api/v1'; // for keys that start with otk_v1_eu_
const OTARI_US = 'https://api.otari.ai/api/v1';
// The pages that may call the relay from a browser, and this machine for work on them. This stops other websites'
// pages, not a script that sets the header itself; the daily limits are what holds against that.
const PAGES = [
  'https://flatwing.pages.dev',
  'https://flatwing-spike.pages.dev',
  'https://lindenhof-2zx.pages.dev',
  'https://answers-8o0.pages.dev',
  'https://spree-heat.pages.dev',
  'https://landlords-desk.pages.dev',
];
const THIS_MACHINE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const SAY = {
  address: "You have used today's free questions from this connection. The rest of the page works without them. They are back tomorrow, or you can use your own AI key.",
  usedUp: 'The free assistant is used up for today. The rest of the page works without it. It is back tomorrow, or you can use your own AI key.',
  model: 'This relay answers only for the model its sites name.',
  request: 'The relay could not read this request.',
  tooLong: 'This chat has grown too long for the free assistant. Start a new one.',
  tooLarge: 'This picture is too large for the free assistant.',
  failed: 'The free assistant did not answer. Try again in a moment.',
  origin: 'This relay answers only for the pages of its own project.',
  route: 'There is nothing at this address.',
};
// Workers AI: 3036, the free daily amount is used up; 3040, no capacity for the moment.
const USED_UP = /\b3036\b|daily free allocation/i;
const NO_CAPACITY = /\b3040\b|capacity temporarily/i;

const CORS = { 'Access-Control-Allow-Origin': '*' };
const refuse = (status, sentence) => new Response(sentence, {
  status,
  headers: { ...CORS, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
});

// The body as bytes, or null when it is over `most`. No more than that is read.
async function bodyBytes(request, most) {
  const parts = [];
  let bytes = 0;
  for await (const part of request.body ?? []) {
    bytes += part.byteLength;
    if (bytes > most) return null;
    parts.push(part);
  }
  const all = new Uint8Array(bytes);
  let at = 0;
  for (const part of parts) { all.set(part, at); at += part.byteLength; }
  return all;
}

// The body as text, or null when it is over the limit in bytes. No more than that is read.
async function bodyText(request) {
  const decoder = new TextDecoder();
  let text = '';
  let bytes = 0;
  for await (const part of request.body ?? []) {
    bytes += part.byteLength;
    if (bytes > MAX_BYTES) return null;
    text += decoder.decode(part, { stream: true });
  }
  return text + decoder.decode();
}

// A message is text only. A picture costs tokens by its size in pixels, not by its bytes, so no reservation
// could hold it.
const textOnly = ({ content } = {}) => content == null || typeof content === 'string'
  || (Array.isArray(content) && content.every((part) => part?.type === 'text' && typeof part.text === 'string'));

// What goes to Workers AI is rebuilt from the keys the kit's runtime sends and the model needs, and nothing else
// (the kit's runtime/llm.js and runner.js). A key that is not there stays away.
const only = (object) => Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined));
const str = (value) => (typeof value === 'string' ? value : undefined);
const toolCall = ({ id, type, function: fn } = {}) =>
  only({ id: str(id), type: str(type), function: only({ name: str(fn?.name), arguments: str(fn?.arguments) }) });
const sentMessage = ({ role, content, tool_calls, tool_call_id, name } = {}) => only({
  role: str(role),
  content: Array.isArray(content) ? content.map(({ text }) => ({ type: 'text', text })) : content,
  tool_calls: Array.isArray(tool_calls) ? tool_calls.map((call) => toolCall(call ?? {})) : undefined,
  tool_call_id: str(tool_call_id),
  name: str(name),
});
// The parameters are a JSON schema of the site's own shape and pass as they are.
const sentTool = ({ type, function: fn } = {}) =>
  only({ type: str(type), function: only({ name: str(fn?.name), description: str(fn?.description), parameters: fn?.parameters }) });

const TOO_LATE = new Error('the model did not start in time');

// The model's stream once its first chunk is there. Throws TOO_LATE when that takes over FIRST_CHUNK_MS and gives
// the stream up. A stream that has started runs on.
async function started(pending) {
  let reader;
  const first = pending.then((stream) => {
    reader = stream.getReader();
    return reader.read();
  });
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => reject(TOO_LATE), FIRST_CHUNK_MS); });
  let head;
  try {
    head = await Promise.race([first, late]);
  } catch (error) {
    if (error === TOO_LATE) pending.then(() => reader.cancel()).catch(() => {});
    throw error;
  } finally {
    clearTimeout(timer);
  }
  return new ReadableStream({
    start(out) { return head.done ? out.close() : out.enqueue(head.value); },
    async pull(out) {
      const { value, done } = await reader.read();
      return done ? out.close() : out.enqueue(value);
    },
    cancel: (reason) => reader.cancel(reason),
  });
}

// Workers AI's stream as OpenAI chunks. Chunks with choices pass. The older shape { response, tool_calls }
// is converted. What holds neither (the closing usage chunk) is dropped. On an error event, or an end without
// [DONE], the stream breaks. An answer that ended with [DONE] and said what it used gives onUsed the neurons of
// all its chunks.
function openAiStream(stream, onUsed) {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let rest = '';
  let older = false;
  let calls = 0;
  const usage = [];
  let done = false;
  // Thrown into the stream, it breaks the answer: the visitor's chat then shows a failure, not a cut answer.
  const cut = () => new Error('the model did not finish its answer');
  const send = (out, data) => out.enqueue(encoder.encode(`data: ${data}\n\n`));
  const sendChoice = (out, delta, finish = null) =>
    send(out, JSON.stringify({ object: 'chat.completion.chunk', model: MODEL, choices: [{ index: 0, delta, finish_reason: finish }] }));

  function line(text, out) {
    if (/^event:\s*error\s*$/.test(text)) throw cut();
    if (!text.startsWith('data:')) return;
    const data = text.slice(5).trim();
    if (data === '[DONE]') done = true; // ours is sent at the end
    let chunk;
    try { chunk = JSON.parse(data); } catch { return; }
    if (chunk?.error || chunk?.errors?.length) throw cut();
    if (chunk?.usage) usage.push(chunk.usage);
    if (chunk?.choices) return send(out, data);
    const delta = {};
    if (typeof chunk?.response === 'string' && chunk.response) delta.content = chunk.response;
    if (chunk?.tool_calls?.length) {
      delta.tool_calls = chunk.tool_calls.map((call) => {
        const { name, arguments: args = {} } = call.function ?? call;
        return {
          index: calls++,
          id: call.id ?? 'call_' + crypto.randomUUID(),
          type: 'function',
          function: { name, arguments: typeof args === 'string' ? args : JSON.stringify(args) },
        };
      });
    }
    if (!delta.content && !delta.tool_calls) return;
    older = true;
    sendChoice(out, delta);
  }

  return stream.pipeThrough(new TransformStream({
    transform(bytes, out) {
      const lines = (rest + decoder.decode(bytes, { stream: true })).split('\n');
      rest = lines.pop();
      for (const text of lines) line(text, out);
    },
    flush(out) {
      line(rest + decoder.decode(), out);
      if (!done) throw cut();
      if (older) sendChoice(out, {}, calls ? 'tool_calls' : 'stop');
      send(out, '[DONE]');
      const used = usedNeurons(usage);
      if (used !== null) onUsed(used);
    },
  }));
}

async function chat(request, env, ctx) {
  const origin = request.headers.get('Origin') ?? '';
  if (!PAGES.includes(origin) && !THIS_MACHINE.test(origin)) return refuse(403, SAY.origin);
  const read = await bodyText(request);
  if (read === null) return refuse(413, SAY.tooLong);
  let body;
  try { body = JSON.parse(read); } catch { return refuse(400, SAY.request); }
  const { model, messages, tools } = body ?? {};
  if (!Array.isArray(messages) || !messages.length) return refuse(400, SAY.request);
  if (messages.length > MAX_MESSAGES) return refuse(413, SAY.tooLong);
  if (!messages.every((message) => textOnly(message ?? {}))) return refuse(400, SAY.request);
  if (model !== MODEL) return refuse(400, SAY.model);

  const input = {
    messages: messages.map((message) => sentMessage(message ?? {})),
    ...(Array.isArray(tools) && tools.length ? { tools: tools.map((tool) => sentTool(tool ?? {})), tool_choice: 'auto' } : {}),
    stream: true,
    max_completion_tokens: MAX_TOKENS, // Gemma 4's name for max_tokens
    chat_template_kwargs: { enable_thinking: false }, // thinking is billed as output
  };
  // The reservation is for what is really sent. It can be longer than the body: 1e20 is written out in full.
  const worst = worstNeurons(new TextEncoder().encode(JSON.stringify(input)).length, MAX_TOKENS);

  // A call that cannot be counted is not made.
  let call;
  let full;
  try {
    call = await countCall(request, env.DB);
    if (call === null) return refuse(429, SAY.address);
    full = await reserve(env.DB, call, worst);
  } catch {
    return refuse(503, SAY.failed);
  }
  if (full) return refuse(429, full === 'address' ? SAY.address : SAY.usedUp);

  // Without a figure for what was used, the reservation stays: it only errs to the safe side.
  // A correction does not hold the answer, and one that fails leaves the reservation.
  const later = (done) => ctx?.waitUntil(done.catch(() => {}));
  const correct = (used) => later(settle(env.DB, call, worst, used));
  let ran = false; // true once Workers AI has taken the call and given its stream
  try {
    const pending = env.AI.run(MODEL, input).then((stream) => {
      ran = true;
      return stream;
    });
    return new Response(openAiStream(await started(pending), correct), {
      headers: { ...CORS, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' },
    });
  } catch (error) {
    if (error === TOO_LATE) return refuse(504, SAY.failed);
    const why = String(error?.message ?? error);
    const usedUp = USED_UP.test(why);
    const busy = NO_CAPACITY.test(why);
    // Refused before it ran: the call used nothing, so it takes nothing of the day and is not counted.
    if (!ran && (usedUp || busy)) later(giveBack(env.DB, call, worst));
    if (usedUp) return refuse(429, SAY.usedUp);
    return refuse(busy ? 503 : 502, SAY.failed);
  }
}

// A model's answer within `ms`, else TOO_LATE. giveUp ends the call where it can be ended.
async function inTime(pending, giveUp, ms = LISTING_MS) {
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => { giveUp?.(); reject(TOO_LATE); }, ms); });
  try { return await Promise.race([pending, late]); } finally { clearTimeout(timer); }
}

const dollars = (text, otherwise) => { const n = parseFloat(text); return n >= 0 ? n : otherwise; };
const answerOf = (out) => str(out?.choices?.[0]?.message?.content) ?? str(out?.response);

// One call to Otari: { content, usage }, content missing when it was not made, failed, had no credit or was too slow.
// Why is never passed on: an error's text is not ours. The key goes into the Authorization header and nowhere else.
// Without both prices (dollars per million tokens, from Otari's /models list) a call could not be counted, so it is not made.
async function askOtari(env, later, day, model, messages) {
  try {
    const key = env.OTARI_API_KEY;
    const inPrice = dollars(env.OTARI_INPUT_USD_PER_M, null);
    const outPrice = dollars(env.OTARI_OUTPUT_USD_PER_M, null);
    if (typeof key !== 'string' || !key || inPrice === null || outPrice === null) return {};
    let extra = { enable_thinking: false }; // thinking is on by default in qwen3.8-flash and is billed
    if (env.OTARI_EXTRA) extra = JSON.parse(env.OTARI_EXTRA);
    const body = JSON.stringify({ ...extra, model, messages, max_tokens: LISTING_TOKENS, stream: false });
    // Dollars per million tokens times tokens is millionths of a dollar. A token holds at least one byte.
    const cost = (input, output) => Math.ceil(input * inPrice + output * outPrice);
    const worst = cost(new TextEncoder().encode(body).length + TEMPLATE_TOKENS, LISTING_TOKENS);
    if (!await reserveDollars(env.DB, day, worst, dollars(env.OTARI_DAY_USD, OTARI_DAY_USD) * 1e6)) return {};
    const stop = new AbortController();
    const out = await inTime(fetch((key.startsWith('otk_v1_eu_') ? OTARI_EU : OTARI_US) + '/chat/completions', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body,
      signal: stop.signal,
    }).then((response) => (response.ok ? response.json() : null)), () => stop.abort());
    // Without a figure for what was used, the reservation stays.
    const { prompt_tokens: input, completion_tokens: output } = out?.usage ?? {};
    if (Number.isFinite(input) && Number.isFinite(output)) later(settleDollars(env.DB, day, worst, cost(input, output)));
    return { content: answerOf(out), usage: out?.usage };
  } catch {
    return {};
  }
}

// One call to Workers AI: the answer's text, null when it failed or was too slow, or whose limit is full.
// ponytail: reserved at Gemma 4's rates and never given back. Another Workers AI model needs its rates in limits.js.
// `inputTokens`: the most the input can cost where its bytes do not say it (a picture).
async function askWorkersAi(env, later, call, model, messages, { tokens = LISTING_TOKENS, ms = LISTING_MS, inputTokens } = {}) {
  const input = { messages, max_completion_tokens: tokens, chat_template_kwargs: { enable_thinking: false } };
  const worst = worstNeurons(inputTokens ?? new TextEncoder().encode(JSON.stringify(input)).length, tokens);
  const full = await reserve(env.DB, call, worst);
  if (full) return { full };
  try {
    const out = await inTime(env.AI.run(model, input), undefined, ms);
    const used = usedNeurons([out?.usage]);
    if (used !== null) later(settle(env.DB, call, worst, used));
    return { content: answerOf(out) ?? null, usage: out?.usage };
  } catch (error) {
    // Workers AI's own free day is used up: said as that, not as a failure
    return { content: null, full: USED_UP.test(String(error?.message ?? error)) ? EVERYBODY : undefined };
  }
}

// "Read a listing": the lines of one listing go to a model, its answer comes back as { content, model }.
// The relay alone chooses the model: the setting LISTING_MODEL first (a name with a slash is Otari's, one that
// starts with @cf/ is Workers AI's, none is today's model), then today's model on Workers AI.
async function listing(request, env, ctx) {
  const origin = request.headers.get('Origin') ?? '';
  if (!PAGES.includes(origin) && !THIS_MACHINE.test(origin)) return refuse(403, SAY.origin);
  const read = await bodyText(request);
  if (read === null) return refuse(413, SAY.tooLong);
  let body;
  try { body = JSON.parse(read); } catch { return refuse(400, SAY.request); }
  const { system, lines } = body ?? {};
  if (!Array.isArray(lines) || !lines.length || !lines.every((line) => typeof line === 'string')) return refuse(400, SAY.request);
  if (system !== undefined && typeof system !== 'string') return refuse(400, SAY.request);
  if (lines.length > MAX_LINES) return refuse(413, SAY.tooLong);
  const messages = [...(system ? [{ role: 'system', content: system }] : []), { role: 'user', content: lines.join('\n') }];

  const later = (done) => ctx?.waitUntil(done.catch(() => {}));
  let full;
  try {
    const call = await countCall(request, env.DB);
    if (call === null) return refuse(429, SAY.address);
    for (const model of new Set([str(env.LISTING_MODEL) || MODEL, MODEL])) {
      let content;
      let usage;
      if (model.startsWith('@cf/')) ({ content, usage, full } = await askWorkersAi(env, later, call, model, messages));
      else ({ content, usage } = await askOtari(env, later, call.day, model, messages));
      if (content) {
        // the tokens the call used go back too: the eval counts its cost from them
        const used = { prompt_tokens: usage?.prompt_tokens, completion_tokens: usage?.completion_tokens };
        return new Response(JSON.stringify({ content, model, usage: used }), {
          headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        });
      }
    }
  } catch {
    return refuse(503, SAY.failed);
  }
  if (full) return refuse(429, full === 'address' ? SAY.address : SAY.usedUp);
  return refuse(502, SAY.failed);
}

// "Look at a picture": one picture as the body, its kind in Content-Type, and one of two questions, ?ask=plan or
// ?ask=table. Today's model on Workers AI only. The answer is { plan: true or false } or { rooms: [{ name, area }] }
// and nothing else of what the model said. Counted and limited as every call; nothing of the picture or the answer is logged.
async function picture(request, env, ctx) {
  const origin = request.headers.get('Origin') ?? '';
  if (!PAGES.includes(origin) && !THIS_MACHINE.test(origin)) return refuse(403, SAY.origin);
  const ask = ASKS[new URL(request.url).searchParams.get('ask')];
  const type = (request.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase();
  if (!ask || !Object.hasOwn(PICTURES, type)) return refuse(400, SAY.request);
  const bytes = await bodyBytes(request, PICTURE_BYTES);
  if (bytes === null) return refuse(413, SAY.tooLarge);
  if (bytes.length < 12 || !PICTURES[type](bytes)) return refuse(400, SAY.request);
  let base64 = '';
  for (let i = 0; i < bytes.length; i += 0x6000) base64 += btoa(String.fromCharCode(...bytes.subarray(i, i + 0x6000))); // whole groups of three bytes
  const messages = [{ role: 'user', content: [{ type: 'text', text: ask.prompt }, { type: 'image_url', image_url: { url: `data:${type};base64,${base64}` } }] }];

  const later = (done) => ctx?.waitUntil(done.catch(() => {}));
  let content;
  let full;
  try {
    const call = await countCall(request, env.DB);
    if (call === null) return refuse(429, SAY.address);
    ({ content, full } = await askWorkersAi(env, later, call, MODEL, messages, { tokens: ask.tokens, ms: PICTURE_MS, inputTokens: ask.prompt.length + PICTURE_TOKENS }));
  } catch {
    return refuse(503, SAY.failed);
  }
  if (full) return refuse(429, full === 'address' ? SAY.address : SAY.usedUp);
  const answer = content ? ask.read(content) : null;
  if (!answer) return refuse(502, SAY.failed);
  return new Response(JSON.stringify(answer), { headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}

const ROUTES = { '/v1/chat/completions': chat, '/v1/read-listing': listing, '/v1/look-at-picture': picture };

export default {
  async fetch(request, env, ctx) {
    const route = ROUTES[new URL(request.url).pathname];
    if (!route) return refuse(404, SAY.route);
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: { ...CORS, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'content-type' },
      });
    }
    return request.method === 'POST' ? route(request, env, ctx) : refuse(404, SAY.route);
  },
};
