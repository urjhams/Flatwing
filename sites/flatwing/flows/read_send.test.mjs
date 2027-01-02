// F1's call of the free model (js/ui/read_send.js) on a stand-in fetch: no network.
import assert from "node:assert/strict";
import { test } from "node:test";
import { send } from "../js/ui/read_send.js";

const bytes = (...parts) => new ReadableStream({ start(out) { parts.forEach((part) => out.enqueue(new TextEncoder().encode(part))); out.close(); } });
const drain = async (pieces) => { const got = []; for await (const piece of pieces) got.push(piece); return got; };

test("the relay's stream gives its pieces, also over a cut line, and a refusal keeps its status", async (t) => {
  const chunk = (content) => `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}`;
  const replies = [{ ok: true, body: bytes(`${chunk("ab")}\n\ndata: {"choi`, `ces":[{"delta":{"content":"cd"}}]}\n\n`, "data: [DONE]\n\n") }, { ok: false, status: 429 }];
  t.mock.method(globalThis, "fetch", async (url) => (String(url).endsWith("agent-manifest.json") ? { json: async () => ({ llm_router: { base_url: "https://relay.example/v1" } }) } : replies.shift()));
  assert.deepEqual(await drain(send([])), ["ab", "cd"]);
  await assert.rejects(drain(send([])), { httpStatus: 429 });
});
