import { secondRead } from "../listing/read/second_reader.js";

// Who read a file, for its row. The two failures are the words of the flat page (read_listing.js, which does not give them out).
const READ = "Read by the AI model.";
const NO_ANSWER = "The AI model did not answer, so the listing is read in your browser.";
const USED_UP = "The free amount of the AI model is used up, so the listing is read in your browser.";

/** secondRead, and the sentence that says who read the file: none where nothing was sent. */
export async function whoRead(result, ask) {
  let who;
  const second = await secondRead(result, (...args) => {
    who = NO_ANSWER; // until it answers, also where it is too late
    return ask(...args).then((content) => { who = READ; return content; }, (error) => { if (error?.httpStatus === 429) who = USED_UP; throw error; });
  });
  return { second, who };
}

// F1's call of the free model (BH-264): the relay that agent-manifest.json names, streamed. No key goes with it.
const MODEL = "@cf/google/gemma-4-26b-a4b-it"; // the only model the relay answers for (sites/relay)
const MANIFEST = new URL("../../agent-manifest.json", import.meta.url).href;

/** The relay's task "read a listing" (sites/relay, POST /read-listing): the answer's text. The relay alone chooses the model. */
export async function askListing(system, lines, signal) {
  const { base_url } = (await (await fetch(MANIFEST, { signal })).json()).llm_router;
  const reply = await fetch(`${base_url}/read-listing`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ system, lines }), signal });
  if (!reply.ok) throw Object.assign(new Error("the model call failed"), { httpStatus: reply.status });
  return (await reply.json()).content;
}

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
