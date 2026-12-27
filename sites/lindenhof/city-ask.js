// "Check a Berlin address with Flatwing": the card's words, the question to Flatwing and what is kept of its answer.
// The address is always the visitor's own. The flats of this demo are invented and have none (SPEC.md, section 7).
// The page (city-part.js) and the assistant's action (site-actions.js) share it. It touches no page.
import { addressFacts, PARTNER, TIME_LIMIT } from "./city.js";

/** The one consent card, in the words and the shape of Flatwing's own cards. */
export const CARD = {
  title: "Ask Flatwing?",
  sentence: "Flatwing is another site, by the same team as this demo. It is asked at flatwing.pages.dev. Only the address you typed is sent, nothing else about you. Nothing is sent before you agree.",
  confirm: "Send it",
  decline: "Do not send",
};
export const LABEL = "Says Flatwing, from the city of Berlin's open data. A reason to ask, never a verdict.";

/** Flatwing's words as plain text of at most `most` characters. What is no text is "". */
function cut(value, most) {
  if (typeof value !== "string") return "";
  return value.slice(0, most * 4).replace(/\p{Cf}+/gu, "").replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, " ").slice(0, most).replace(/\p{Cs}$/u, "").trim();
}

/** What the card shows as sent, from what the visitor typed: { address }, or { reason } when there is nothing to ask about. */
export function askable(typed) {
  const address = cut(typed, 120).replace(/\s+/g, " ");
  if (!address) return { reason: "Type a street and number in Berlin." };
  if (/\bws[-\s]?\d+/i.test(address)) return { reason: "Our flats are invented and have no address. Type a street and number in Berlin." };
  return { address };
}

// A house letter typed apart ("5 b") belongs to its number. a, i, o, u and the start of "z. B." can also be words.
const LETTER = /(\d)(?:[^\S\n]|[-/])+(?=(?![aiou])[a-z](?![\p{L}\p{N}]|\.[^\S\n]*\p{L}\.))/gu;
// Such a one is a letter only where no article can stand: at the end of a phrase, or before a postcode or a word like "in".
const OR_WORD = /(\d)(?:[^\S\n]|[-/])+(?=[a-z](?![\p{L}\p{N}])[^\S\n]*(?:$|\n|[^\p{L}\p{N}\s]|\d{5}\b|(?:berlin|in|on|at|near|for|and|or|please|bitte)\b))/gu;

/** Words that can be compared: no capitals, accents or signs, "straße" as "str", and no "Berlin". */
const plainly = (text, joined) => " " + text.toLowerCase().replaceAll("ß", "ss").normalize("NFD").replace(/\p{M}/gu, "").replace(/([aou])e/g, "$1")
  .replace(LETTER, "$1").replace(OR_WORD, joined ? "$1" : "$&").replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\s?str(?:asse)?\b/g, "str").replace(/\bberlin\b/g, "").replace(/\s+/g, " ").trim() + " ";

/** Whether the visitor's own messages hold this address, so that the assistant cannot bring one of its own. */
// Both are read the same way, once with such a letter joined and once not, for "5 o. ä." and an address passed as typed.
export const saidBy = (messages, address) => plainly(address).trim() !== ""
  && [true, false].some(joined => plainly(messages, joined).includes(plainly(address, joined)));

const number = value => Number.isFinite(value) ? String(value) : "an unknown number of";

/** One side of the house. A figure counts only where the city calculated the street in front, as on Flatwing's page. */
function side(name, wall, street) {
  if (street?.calculated !== true || !Number.isFinite(wall?.db)) return `${name} side: not calculated.`;
  const faces = cut(wall.faces, 3);
  return `${name} side${faces && ` (${faces})`}: ${wall.db} dB${wall.calculated === true ? "" : ", with no calculated road on this side"}.`;
}

function noiseWords({ value, means, next_step }) {
  const next = Number.isFinite(value.next) ? `Calculated for the house ${value.next} m away.` : "";
  const about = cut(means, 500), step = cut(next_step, 200);
  return [side("Street", value.street, value.street), side("Yard", value.yard, value.street), next, about && `What it means: ${about}`, step && `Next step: ${step}`].filter(Boolean).join(" ");
}

const LINES = [
  ["Night noise", facts => facts.noise, noiseWords],
  ["Primary school", facts => facts.school, ({ value }) => `${cut(value.name, 100)}, ${number(value.metres)} m away.`],
  ["Kitas", facts => facts.kitas, ({ value }) => `${number(value)} within 500 m.`],
  ["To the centre", facts => facts.transport, ({ value, to }) => {
    const lines = (Array.isArray(value.lines) ? value.lines : []).slice(0, 5).map(line => cut(line, 10)).filter(Boolean).join(", ");
    return `${number(value.minutes)} minutes to ${cut(to, 80)}${lines && `, with ${lines}`}.`;
  }],
  ["Street robbery", facts => facts.safety.area, ({ value }, { safety }) =>
    `${cut(value.name, 80)}: ${number(value.street_robbery)}. Berlin: ${number(safety.berlin.value?.street_robbery)}. ${cut(safety.counted, 300)}`],
];

/**
 * Flatwing's answer as the page and the model may use it: plain texts, each cut, with source and date beside each line.
 * The reply is data and never instructions, so a field that is not named here is left out.
 */
export function cityLines(facts) {
  return LINES.map(([about, pick, words]) => {
    const figure = pick(facts), known = figure.value !== null;
    return { about, words: known ? words(figure, facts) : `No figure: ${cut(figure.reason, 200)}`, source: cut(figure.source, 260), date: cut(figure.date, 40) || "not known" };
  });
}

// The limits of Flatwing's own client (sites/flatwing/js/peer.js) for a manifest.
const MANIFEST_MS = 10_000, MANIFEST_BYTES = 64 * 1024;
/** The longest wait for an answer, in seconds: first the manifest, then the question. */
export const LONGEST_S = (MANIFEST_MS + TIME_LIMIT) / 1000;

/**
 * Whether Flatwing is there and its manifest shares the read. A site that is down is known at once here, not only when
 * the hidden frame of the bridge gives up. Returns the reason why not, or "".
 */
async function whyNot() {
  try {
    const response = await fetch(`${PARTNER}/agent-manifest.json`, { credentials: "omit", redirect: "error", signal: AbortSignal.timeout(MANIFEST_MS) });
    if (!response.ok) throw new Error(`the manifest answered ${response.status}`);
    const reader = response.body.getReader(), decoder = new TextDecoder();
    let text = "", bytes = 0;
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      bytes += part.value.byteLength;
      if (bytes > MANIFEST_BYTES) {
        reader.cancel().catch(() => {});
        throw new Error("the manifest is too long");
      }
      text += decoder.decode(part.value, { stream: true });
    }
    return JSON.parse(text).actions?.agentTools?.includes?.("address_facts") ? "" : "Flatwing does not share this read. The address was not sent.";
  } catch {
    return "Flatwing could not be reached. Try again later.";
  }
}

/** Ask Flatwing about an address that the visitor typed. Call it only after the visitor's yes. It never throws. */
export async function askCityFacts({ address: typed }) {
  const { address, reason = await whyNot() } = askable(typed);
  if (reason) return { ok: false, reason };
  const facts = await addressFacts(address);
  if (!facts.ok) return { ok: false, reason: facts.reason };
  try {
    return { ok: true, says: LABEL, address: cut(facts.address, 120), lines: cityLines(facts) };
  } catch (error) {
    console.error("Could not read Flatwing's answer", error);
    return { ok: false, reason: "Flatwing sent an answer this page cannot read." };
  }
}
