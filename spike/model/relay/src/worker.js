// Throwaway spike relay: OpenAI-format chat completions in front of the Workers AI binding.
// The caller's Authorization header is never read or forwarded.
const MODELS = [
  '@cf/google/gemma-4-26b-a4b-it',
  '@cf/meta/llama-4-scout-17b-16e-instruct',
  '@cf/qwen/qwen3.8-27b',
  '@cf/mistralai/mistral-small-3.1-24b-instruct',
];
const MAX_TOKENS = 700;
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'content-type, authorization',
};
const json = (body, status = 200) => Response.json(body, { status, headers: CORS });
const fail = (status, message, code) => json({ error: { message, type: 'relay_error', code } }, status);

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (new URL(request.url).pathname !== '/v1/chat/completions') return fail(404, 'not found', 'not_found');
    if (request.method !== 'POST') return fail(405, 'use POST', 'method_not_allowed');
    let b;
    try { b = await request.json(); } catch { return fail(400, 'body is not JSON', 'bad_json'); }
    if (!MODELS.includes(b?.model)) return fail(400, 'model not allowed', 'model_not_allowed');
    if (!Array.isArray(b.messages) || !b.messages.length) return fail(400, 'messages required', 'bad_request');

    const input = { messages: b.messages };
    if (b.tools) input.tools = b.tools;
    if (b.tool_choice) input.tool_choice = b.tool_choice;
    // Gemma 4 and Qwen reason by default, which is billed as output.
    if (/gemma-4|qwen/.test(b.model)) {
      input.max_completion_tokens = MAX_TOKENS;
      input.chat_template_kwargs = { enable_thinking: false };
    } else input.max_tokens = MAX_TOKENS;

    try {
      if (b.stream) {
        input.stream = true;
        input.stream_options = { include_usage: true };
        const stream = await env.AI.run(b.model, input);
        return new Response(stream, { headers: { ...CORS, 'content-type': 'text/event-stream', 'cache-control': 'no-cache' } });
      }
      return json(toOpenAI(await env.AI.run(b.model, input), b.model));
    } catch (e) {
      const message = String(e?.message ?? e).slice(0, 300);
      if (/3036|daily free allocation/i.test(message)) return fail(429, message, 'allowance_used_up');
      if (/3040|capacity temporarily|rate limit/i.test(message)) return fail(429, message, 'busy');
      return fail(502, message, 'model_error');
    }
  },
};

// Some models answer the binding in the older { response, tool_calls, usage } shape.
function toOpenAI(r, model) {
  if (r?.choices) return r;
  const calls = (r?.tool_calls ?? []).map((c, i) => {
    const f = c.function ?? c;
    const args = typeof f.arguments === 'string' ? f.arguments : JSON.stringify(f.arguments ?? {});
    return { id: c.id ?? 'call_' + i, type: 'function', function: { name: f.name, arguments: args } };
  });
  const content = r?.response == null || typeof r.response === 'string' ? r?.response ?? null : JSON.stringify(r.response);
  return {
    object: 'chat.completion', model,
    choices: [{ index: 0, message: { role: 'assistant', content, ...(calls.length ? { tool_calls: calls } : {}) },
      finish_reason: calls.length ? 'tool_calls' : 'stop' }],
    usage: r?.usage ?? null,
  };
}
