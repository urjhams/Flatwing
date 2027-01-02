// F1's call of the free model (BH-264): the relay that agent-manifest.json names, streamed. No key goes with it.
const MODEL = "@cf/google/gemma-4-26b-a4b-it"; // the only model the relay answers for (sites/relay)
const MANIFEST = new URL("../../agent-manifest.json", import.meta.url).href;

/** The `send` of modelOf (js/listing/read/model.js): the answer's text in pieces. A failed call throws with `httpStatus`. */
export async function* send(messages) {
  const { base_url } = (await (await fetch(MANIFEST)).json()).llm_router;
  const reply = await fetch(`${base_url}/chat/completions`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model: MODEL, stream: true, messages }) });
  if (!reply.ok) throw Object.assign(new Error("the model call failed"), { httpStatus: reply.status });
  const reader = reply.body.getReader(), decoder = new TextDecoder(); // Safari cannot loop over a stream itself
  try {
    for (let rest = "", done = false; !done;) {
      const step = await reader.read();
      done = step.done;
      const lines = (rest + decoder.decode(step.value, { stream: !done })).split("\n");
      rest = done ? "" : lines.pop();
      for (const line of lines) {
        const data = line.startsWith("data:") ? line.slice(5).trim() : "";
        const piece = data && data !== "[DONE]" && JSON.parse(data).choices?.[0]?.delta?.content;
        if (piece) yield piece;
      }
    }
  } finally {
    reader.cancel().catch(() => {});
  }
}
