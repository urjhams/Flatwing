/** Every provider that can get these lines (sites/relay, task "read a listing"). Otari is added here on the day the
 *  relay's LISTING_MODEL names one of its models. */
export const PROVIDERS = ["Cloudflare Workers AI"];

// Who read a file, for its row. The two failures are the words of the flat page (read_listing.js, which does not give them out).
const READ = "Read by the AI model.";
const NO_ANSWER = "The AI model did not answer, so the listing is read in your browser.";
const USED_UP = "The free amount of the AI model is used up, so the listing is read in your browser.";

/** secondRead, and the sentence that says who read the file: none where nothing was sent. */
export async function whoRead(result, ask) {
  let who;
  // Loaded for the first file: it brings the street register with it, which the page does not start with.
  const { secondRead } = await import("../listing/read/second_reader.js");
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

const LONG_SIDE = 1568; // px of the picture that is sent
/** A picture of a row, { data, width, height }, as a JPEG on white. */
async function jpegOf({ data, width, height }) {
  const whole = new OffscreenCanvas(width, height);
  whole.getContext("2d").putImageData(new ImageData(data, width, height), 0, 0);
  const f = Math.min(1, LONG_SIDE / Math.max(width, height));
  const context = new OffscreenCanvas(Math.round(width * f), Math.round(height * f)).getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, context.canvas.width, context.canvas.height);
  context.drawImage(whole, 0, 0, context.canvas.width, context.canvas.height);
  return context.canvas.convertToBlob({ type: "image/jpeg", quality: 0.85 });
}

/** The relay's task "look at a picture" (sites/relay, POST /look-at-picture): one picture and one question, "plan" or "table". Called only after the tap on "Let AI look at this picture". */
export async function askPicture(ask, picture, encode = jpegOf) {
  const body = await encode(picture);
  const { base_url } = (await (await fetch(MANIFEST)).json()).llm_router;
  const reply = await fetch(`${base_url}/look-at-picture?ask=${ask}`, { method: "POST", headers: { "Content-Type": "image/jpeg" }, body });
  if (!reply.ok) throw Object.assign(new Error("the model call failed"), { httpStatus: reply.status });
  return reply.json();
}

const LOOK_FAILED = "The AI model did not answer. Nothing was changed.";
const LOOK_USED_UP = "The free amount of the AI model is used up for today. Nothing was changed.";
// The shape of the relay's answer, checked once more here: a name and the figure as printed, and nothing else.
const AI_ROOM = ({ name, area } = {}) => typeof name === "string" && /^\p{L}(?!(?:.*\d){3})[\p{L}\d .\/()&-]{0,29}$/u.test(name) && typeof area === "string" && /^\d{1,3}(?:[.,]\d{1,2})?$/.test(area);

/** What the model said about a row's pictures (rows.js lookOf), for lookedRow: { yes: [which pictures are a floor plan] },
 *  { rooms: [{ name, area }] } or { failed: the sentence }. Whatever else an answer holds is dropped here. */
export async function lookAt({ ask, pictures }, send = askPicture) {
  try {
    const said = [];
    for (const picture of pictures) said.push(await send(ask, picture)); // one at a time: each is a call of the day
    if (ask === "plan") return { yes: said.flatMap((answer, n) => (answer?.plan === true ? [n] : [])) };
    if (!Array.isArray(said[0]?.rooms)) return { failed: LOOK_FAILED };
    return { rooms: said[0].rooms.filter((room) => AI_ROOM(room ?? {})).slice(0, 20).map(({ name, area }) => ({ name, area })) };
  } catch (error) {
    return { failed: error?.httpStatus === 429 ? LOOK_USED_UP : LOOK_FAILED };
  }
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
