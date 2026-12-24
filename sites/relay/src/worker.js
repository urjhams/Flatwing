// The relay: the visitors' model calls of our sites, answered on Workers AI without a key.
// It speaks what the kit's browser runtime speaks (OpenAI chat completions, always streamed). Every refusal
// is one plain sentence as text/plain, which the chat shows as written. The browser's Authorization header
// is never read, and nothing of a request is logged.

import { overDay, overLimit } from './limits.js';

const MODEL = '@cf/google/gemma-4-26b-a4b-it'; // the only model the relay answers for
const MAX_TOKENS = 700; // the relay's own cap on an answer; the browser's is ignored
const MAX_BYTES = 32_000; // twice the 16,000 characters a site's call may have (SPEC.md section 8)
const MAX_MESSAGES = 40;
const SAY = {
  address: "You have used today's free questions from this connection. The rest of the page works without them. They are back tomorrow, or you can use your own AI key.",
  usedUp: 'The free assistant is used up for today. The rest of the page works without it. It is back tomorrow, or you can use your own AI key.',
  model: 'This relay answers only for the model its sites name.',
  request: 'The relay could not read this request.',
  failed: 'The free assistant did not answer. Try again in a moment.',
  route: 'There is nothing at this address.',
};
// Workers AI: 3036, the free daily amount is used up; 3040, no capacity.
const USED_UP = /\b(3036|3040)\b|daily free allocation|capacity temporarily/i;

const CORS = { 'Access-Control-Allow-Origin': '*' };
const refuse = (status, sentence) => new Response(sentence, {
  status,
  headers: { ...CORS, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
});

// The body as text with its size in bytes, or null when it is over the limit. No more than that is read.
async function bodyText(request) {
  const decoder = new TextDecoder();
  let text = '';
  let bytes = 0;
  for await (const part of request.body ?? []) {
    bytes += part.byteLength;
    if (bytes > MAX_BYTES) return null;
    text += decoder.decode(part, { stream: true });
  }
  return { text: text + decoder.decode(), bytes };
}

// Workers AI's stream as OpenAI chunks. Chunks with choices pass. The older shape { response, tool_calls }
// is converted. What holds neither (the closing usage chunk) is dropped.
function openAiStream(stream) {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let rest = '';
  let older = false;
  let calls = 0;
  const send = (out, data) => out.enqueue(encoder.encode(`data: ${data}\n\n`));
  const sendChoice = (out, delta, finish = null) =>
    send(out, JSON.stringify({ object: 'chat.completion.chunk', model: MODEL, choices: [{ index: 0, delta, finish_reason: finish }] }));

  function line(text, out) {
    if (!text.startsWith('data:')) return;
    const data = text.slice(5).trim();
    let chunk;
    try { chunk = JSON.parse(data); } catch { return; } // [DONE] too: ours is sent at the end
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
      if (older) sendChoice(out, {}, calls ? 'tool_calls' : 'stop');
      send(out, '[DONE]');
    },
  }));
}

async function chat(request, env) {
  const read = await bodyText(request);
  if (read === null) return refuse(413, SAY.request);
  let body;
  try { body = JSON.parse(read.text); } catch { return refuse(400, SAY.request); }
  const { model, messages, tools } = body ?? {};
  if (!Array.isArray(messages) || !messages.length || messages.length > MAX_MESSAGES) return refuse(400, SAY.request);
  if (model !== MODEL) return refuse(400, SAY.model);

  // A call that cannot be counted is not made.
  try {
    if (await overLimit(request, env.DB)) return refuse(429, SAY.address);
    if (await overDay(env.DB, read.bytes)) return refuse(429, SAY.usedUp);
  } catch {
    return refuse(503, SAY.failed);
  }

  const input = {
    messages,
    ...(Array.isArray(tools) && tools.length ? { tools, tool_choice: 'auto' } : {}),
    stream: true,
    max_completion_tokens: MAX_TOKENS, // Gemma 4's name for max_tokens
    chat_template_kwargs: { enable_thinking: false }, // thinking is billed as output
  };
  try {
    return new Response(openAiStream(await env.AI.run(MODEL, input)), {
      headers: { ...CORS, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' },
    });
  } catch (error) {
    return USED_UP.test(String(error?.message ?? error)) ? refuse(429, SAY.usedUp) : refuse(502, SAY.failed);
  }
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== '/v1/chat/completions') return refuse(404, SAY.route);
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: { ...CORS, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'content-type' },
      });
    }
    return request.method === 'POST' ? chat(request, env) : refuse(404, SAY.route);
  },
};
