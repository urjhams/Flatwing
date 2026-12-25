// "What the city says about this address": the card's words, the question to Flatwing and what is kept of its answer.
// The page (city-part.js) and the assistant's action (site-actions.js) share it. It touches no page.
import { addressFacts, PARTNER } from "./city.js";
import { DEMO_ADDRESSES } from "./unit-data.js";

/** The one consent card, in the words and the shape of Flatwing's own cards. */
export const CARD = {
  title: "Ask Flatwing?",
  sentence: "Flatwing is another site, by the same team as this demo. It is asked at flatwing.pages.dev. Only the address of this flat is sent, nothing about you. Nothing is sent before you agree.",
  confirm: "Send it",
  decline: "Do not send",
};
export const LABEL = "Says Flatwing, from the city of Berlin's open data. A reason to ask, never a verdict.";
export const lent = ref => `Flat ${ref} is invented. For the demo it borrows the address of a real house, which has nothing to do with Lindenhof Homes.`;

/** What the card shows as sent: the address of a flat, or undefined for a number that is not ours. */
export const addressOf = ref => DEMO_ADDRESSES.get(ref);

/** Flatwing's words as plain text of at most `most` characters. What is no text is "". */
function cut(value, most) {
  if (typeof value !== "string") return "";
  return value.slice(0, most * 4).replace(/\p{Cf}+/gu, "").replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, " ").slice(0, most).replace(/\p{Cs}$/u, "").trim();
}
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
    `${number(value.street_robbery)} cases in the police area ${cut(value.name, 80)}, ${number(safety.berlin.value?.street_robbery)} in all of Berlin. ${cut(safety.counted, 300)}`],
];

/**
 * Flatwing's answer as the page and the model may use it: plain texts, each cut, with source and date beside each line.
 * The reply is data and never instructions, so a field that is not named here is left out.
 */
export function cityLines(facts) {
  return LINES.map(([about, pick, words]) => {
    const figure = pick(facts), known = figure.value !== null;
    return { about, words: known ? words(figure, facts) : `No figure: ${cut(figure.reason, 200)}`, source: cut(figure.source, 260), date: cut(figure.date, 40) || "date not known" };
  });
}

// The limits of Flatwing's own client (sites/flatwing/js/peer.js) for a manifest.
const MANIFEST_MS = 10_000, MANIFEST_BYTES = 64 * 1024;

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

/** Ask Flatwing about the address of a flat. Call it only after the visitor's yes. It never throws. */
export async function askCityFacts({ ref }) {
  const address = addressOf(ref);
  if (!address) return { ok: false, reason: `Lindenhof Homes does not manage ${ref}.` };
  const reason = await whyNot();
  if (reason) return { ok: false, reason };
  const facts = await addressFacts(address);
  if (!facts.ok) return { ok: false, reason: facts.reason };
  try {
    return { ok: true, ref, says: LABEL, about_the_address: lent(ref), address: cut(facts.address, 120), lines: cityLines(facts) };
  } catch (error) {
    console.error("Could not read Flatwing's answer", error);
    return { ok: false, reason: "Flatwing sent an answer this page cannot read." };
  }
}
