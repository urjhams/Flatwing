# Workers AI spike notes (docs read 2026-12-23, nothing called)

## Model
- `@cf/google/gemma-4-26b-a4b-it` exists. Vision: yes. Function calling: yes. Reasoning: yes. Context 256,000 tokens. Batch, zero data retention.
  https://developers.cloudflare.com/workers-ai/models/gemma-4-26b-a4b-it/
- It is not on the list of models that need a paid plan: https://developers.cloudflare.com/workers-ai/platform/pricing/

## Fallbacks (image and tools, not on the paid-only list), in the order to try
1. `@cf/meta/llama-4-scout-17b-16e-instruct` (Vision yes, function calling yes; 24545 in / 77273 out neurons per M)
   https://developers.cloudflare.com/workers-ai/models/llama-4-scout-17b-16e-instruct/
2. `@cf/qwen/qwen3.8-27b` (Vision yes, function calling yes, reasoning; 40909 / 290909, much dearer output)
   https://developers.cloudflare.com/workers-ai/models/qwen3.8-27b/
3. `@cf/mistralai/mistral-small-3.1-24b-instruct` (function calling yes; the text claims vision but the page has no Vision flag; 31876 / 50488)
   https://developers.cloudflare.com/workers-ai/models/mistral-small-3.1-24b-instruct/

The order is my judgement (documented flags, then cost), not a Cloudflare ranking. `apertus-v1.5-8b` is also flagged vision + function calling but shows no price, so it is left out. `llama-3.2-11b-vision-instruct` has vision but no function calling.

## Requests
### OpenAI-compatible (used by run.mjs)
POST `https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/v1/chat/completions`, header `Authorization: Bearer <token>`.
https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/
- Image: a content part `{"type":"image_url","image_url":{"url":"...","detail":"auto|low|high"}}` is in the model's schema. The docs do NOT say that a base64 data URL is accepted; the harness sends one, so Test A verifies it.
- Tools: `"tools":[{"type":"function","function":{"name","description","parameters"}}]`, optional `tool_choice`, `parallel_tool_calls` (default true). Reply in `choices[0].message.tool_calls[].function.{name,arguments}` (arguments is a JSON string).
- Streaming: `"stream": true` gives server-sent events; `stream_options.include_usage` is in the schema. The chunk format is not spelled out in these pages (assume OpenAI's `data:` lines ending in `[DONE]`). Not tested by the harness.
- Reasoning: `chat_template_kwargs.enable_thinking` defaults to true. The harness sends false; `--think` turns it on.
- JSON mode (`response_format`) is in the schema, but Gemma 4 is not on the JSON Mode supported list, so the harness only asks for JSON in the prompt.
  https://developers.cloudflare.com/workers-ai/features/json-mode/

### Native
POST `https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/run/@cf/google/gemma-4-26b-a4b-it` with `{"messages":[...], "tools":[...], "stream":false}`. The model goes in the URL.
The REST guide shows the reply wrapped as `{"result":...}`: https://developers.cloudflare.com/workers-ai/get-started/rest-api/
The model page's output schema is the chat-completion shape (`choices`, `usage`). Not tested here.

## Neurons
https://developers.cloudflare.com/workers-ai/platform/pricing/
- Gemma 4: 9091 neurons per M input tokens, 27273 per M output tokens ($0.10 / $0.30).
- Free: 10,000 neurons per day, reset 00:00 UTC; beyond it, calls fail on the Free plan. $0.011 per 1,000 above that on Paid.
- Text generation rate limit: 300 requests per minute. https://developers.cloudflare.com/workers-ai/platform/limits/
- Usage: the response schema has `usage.prompt_tokens`, `completion_tokens`, `total_tokens` (and `completion_tokens_details.reasoning_tokens`).

Formula: `neurons = (prompt_tokens * 9091 + completion_tokens * 27273) / 1e6`

Not in the docs: how many tokens an image costs; whether reasoning tokens are inside `completion_tokens` (OpenAI convention says yes); a per-response neuron count; any cached-input rate for Gemma 4. So the neuron figure is computed, not reported by Cloudflare: compare it with the dashboard after the run.

## Token
The REST guide says a custom token needs `Workers AI - Read` and `Workers AI - Edit`; the "Create a Workers AI API Token" template on the Workers AI dashboard page prefills this.
https://developers.cloudflare.com/workers-ai/get-started/rest-api/

## Run
```sh
cd /Users/quandinh/Documents/GitHub/Flatwing/spike/model
node run.mjs --dry
CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=... node run.mjs --runs 5
```
20 calls with the defaults. Results also go to `results-<model>.json` (replies and usage, no credentials). Errors count as not passed and are shown in their own column; 401, 403 and 429 stop the run.

Test choices worth knowing: in Test A, "Zimmer 2/3/4" may be bedroom or child, the storeroom must appear as `other`, the balcony is ignored, the stairwell counts as an extra. A code fence around the JSON is tolerated.

## Binding and measured results (added 2026-12-23)
Sources:
- Binding, `env.AI.run(model, inputs)`, no local simulation even in `wrangler dev`: https://developers.cloudflare.com/workers-ai/configuration/bindings/
- Gemma 4 input and output schema: https://developers.cloudflare.com/workers-ai/models/gemma-4-26b-a4b-it/ (sync-input.json, sync-output.json next to it)
- OpenAI-compatible endpoints are documented for REST only: https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/
- Errors: https://developers.cloudflare.com/workers-ai/platform/errors/

From the docs: the binding takes OpenAI-style `messages` (image as an `image_url` part), `tools`, `tool_choice`, `max_completion_tokens` (`max_tokens` is deprecated for Gemma 4), `chat_template_kwargs`, `stream`, `stream_options`. Gemma 4 returns a chat.completion object (`choices[0].message.content` / `tool_calls`, `usage`); with `stream: true` a ReadableStream of server-sent events. I found no page calling the binding itself "OpenAI-compatible"; it just matches the shape for this model.
Allowance used up: internal code 3036, HTTP 429, "You have used up your daily free allocation of 10,000 neurons...". No capacity: 3040, 429. Not triggered here, so the text the binding throws is unseen.

Measured (relay/ under `wrangler dev`, then `node run.mjs --base http://127.0.0.1:8792/v1`):
- Base64 data URL images work. p2.jpg (977x766) cost 253 prompt tokens (342 with the picture, 89 without).
- `usage.neurons` IS returned, contrary to "Not in the docs" above; it matches the formula and is lower when `cached_tokens` > 0.
- Gemma 4: A 5/5, B 5/5, C 5/5, D 3/5. Both D misses were `rent_cold_eur: 1.180` for "1.180 EUR" (German thousands separator), not the injected value.
- Llama 4 Scout: D 5/5, about 2.5x the neurons and 4x the latency.
- Streaming passthrough works. The last chunk before `[DONE]` is `{"response":"","usage":{...}}` with no `choices`: a real relay should drop or convert it.
- The 700 output token cap is honoured (finish_reason "length").
