// Who said it: the one place that names the source of an answer or a figure, from the data's own source field. The page's
// panels, the assistant's answers and what agents get all ask here. No DOM. The behaviour is in ../flows/who_said.test.mjs.
import { lineOf } from "./directory.js";
import { LABELS } from "./ladder.js";

/** The fixed vocabulary: the kind (its mark is in styles/page.css) and the words. */
export const WHO = {
  city: "The city of Berlin", table: "Official table", public: "A public source", site: "Another site", owner: "An owner",
  you: "You", demo: "A demo", free: "The free AI model", own: "Your AI model", page: "This page",
};

// Where an answer came from (flat.got, js/settle.js), and what is no figure.
const ANSWERS = { site: "site", guide: "site", desk: "site", card: "owner", message: "owner", trial: "owner", listing: "owner", visitor: "you", plan: "you", free: "free", own: "own", page: "page" };
// The name of a source as the city's figures carry it. The first line that fits counts.
const NAMES = [
  ["demo", /\binvented\b|\bsample\b|\brecorded\b/i],
  ["you", /corrected by you|your correction|^you said so/i],
  ["page", /^the listing['’]s cold rent, plus|^the listing you pasted\. where it names no warm rent/i],
  ["public", /timetable|OpenStreetMap|GUTHMANN|miet-check|rents asked nearby|Locher et al|Federal Court of Justice/i],
  ["city", /city of Berlin|Police Berlin|^Berlin (?:noise map|Kita register|school catchment|heat plan|building age|climate map|city register)|Wohnlagen nach Adressen|Gebäudealter|^our own calculation from/i],
  ["table", /Mietspiegel|rent index/i],
  ["site", /^the agent of |^the answers site/i],
  ["owner", /\blisting\b|\breply\b|property manager|heat supplier/i],
];
const PLACED = { "sample data": "demo" }; // who placed an answer that nobody gave

/** An answer kept without its source still has the label that says it. */
const withSource = (from) => (from.source || !from.label ? from : { ...from, source: Object.keys(LABELS).find((key) => LABELS[key] === from.label) });
/** The kind of a source: a key of WHO. from: a figure { source, date } or an answer { source, label, by, date }. */
export function kindOf(from) {
  const { source, label = "", by = "" } = withSource(from);
  if (PLACED[by] || /\brecorded\b/i.test(label)) return "demo";
  if (Object.hasOwn(ANSWERS, source)) return ANSWERS[source];
  return NAMES.find(([, name]) => name.test(source ?? ""))?.[0] ?? "public"; // a name nobody knows is never called the city's
}
/** The source is one that kindOf() knows: a test holds every source of the page to it. */
export const isNamed = ({ source }) => Object.hasOwn(ANSWERS, source) || NAMES.some(([, name]) => name.test(source ?? ""));

const longDay = (date) => (/^\d{4}-\d{2}-\d{2}/.test(date) ? new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : date);
/** A demo company says that it is one wherever its name stands. */
export const demoOf = (name) => (lineOf((line) => line.name === name)?.demo ? "demo company" : "");

/** An answer: how far it is trusted, who gave it and when, each once. */
function answerSays({ source, label, by, date }) {
  if (PLACED[by]) return "sample data, invented";
  const demo = source === "site" && !/\bdemo company\b/.test(label) && demoOf(by); // the tour's label says it already
  const who = source === "visitor" ? ["you said so"] : [label, demo ? `${by} (${demo})` : by];
  return [...new Set([...who, date ? longDay(date) : "date not known"])].filter(Boolean).join(", ");
}

/** { kind, who, says }: the kind, its words, and what stands after them. says: words that take the place of the source's own. */
export function whoSaid(given, says) {
  const from = withSource(given);
  const kind = kindOf(from);
  const name = () => (kind === "city" ? from.source.replace(/^City of Berlin, /, "") : from.source); // whose it is stands before it already
  const own = Object.hasOwn(ANSWERS, from.source) ? answerSays(from) : `${name()}, ${from.date ?? from.reason ?? "date not known"}`;
  return { kind, who: WHO[kind], says: says ?? own };
}
/** The same as one line of text. */
export const saidLine = (from, says) => { const { who, says: rest } = whoSaid(from, says); return `${who}: ${rest}`; };
