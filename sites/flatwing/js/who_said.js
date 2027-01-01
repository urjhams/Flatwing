// Who said it: the one place that names the source of an answer or a figure, from the data's own source field. The page's
// panels, the assistant's answers and what agents get all ask here. No DOM. The behaviour is in ../flows/who_said.test.mjs.
import { ADDED } from "./cost.js";
import { day } from "./ui/views/html.js";
import { lineOf } from "./directory.js";
import { LABELS } from "./ladder.js";

/** The fixed vocabulary: the kind (its mark is in styles/page.css) and the words. */
export const WHO = {
  city: "The city of Berlin", table: "Official table", public: "A public source", site: "Another site", owner: "An owner",
  you: "You", demo: "A demo", free: "The free AI model", own: "Your AI model", page: "This page",
};

// Where an answer came from (flat.got, js/settle.js), and what is no figure.
const ANSWERS = { site: "site", guide: "site", desk: "site", card: "owner", message: "owner", trial: "owner", listing: "owner", visitor: "you", plan: "you", free: "free", own: "own", page: "page" };
// What this page works out itself from a source's raw data: distances and counts from the city's and OpenStreetMap's
// places. What the city published stands under its own name.
const MEASURED = /^Berlin (?:Kita register|school catchment)|layer (?:kita:kita|schulen:|gruenanlagen:)|OpenStreetMap/;
// from.ours: the caller says that this figure was worked out here, where the source's name cannot (the stops of the timetable).
const isOurs = (from) => from.value !== null && Boolean(from.ours || MEASURED.test(from.source ?? "")) && namedBy(from.source) !== "demo";
const OURS = /^(?:our own calculation|computed) from/i;
// The name of a source as the city's figures carry it. The first line that fits counts.
const NAMES = [
  ["demo", /\binvented\b|\bsample\b|\brecorded\b/i],
  ["you", /corrected by you|your correction|^you said so/i],
  ["page", /^This page: |^our own calculation from|^computed from|^added from the listing you pasted|^the listing['’]s cold rent, plus|^the listing you pasted\. where it names no warm rent/i],
  ["public", /timetable|OpenStreetMap|GUTHMANN|miet-check|rents asked nearby|Locher et al|Federal Court of Justice/i],
  ["city", /city of Berlin|Police Berlin|^Berlin (?:noise map|Kita register|school catchment|heat plan|building age|climate map|city register)|Wohnlagen nach Adressen|Gebäudealter/i],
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
  return isOurs(from) ? "page" : namedBy(source);
}
const namedBy = (source) => NAMES.find(([, name]) => name.test(source ?? ""))?.[0] ?? "public"; // a name nobody knows is never called the city's
/** The source is one that kindOf() knows: a test holds every source of the page to it. */
export const isNamed = ({ source }) => Object.hasOwn(ANSWERS, source) || NAMES.some(([, name]) => name.test(source ?? ""));

const longDay = (date) => (/^\d{4}-\d{2}-\d{2}/.test(date) ? day(date) : date);
/** A demo company says that it is one wherever its name stands. */
export const demoOf = (name) => (lineOf((line) => line.name === name)?.demo ? "demo company" : "");

/** An answer: how far it is trusted, who gave it and when, each once. */
function answerSays({ source, label, by, date }) {
  if (PLACED[by]) return "sample data, invented";
  const demo = source === "site" && !/\bdemo company\b/.test(label) && demoOf(by); // the tour's label says it already
  const repeats = by === "the owner, by message" && /^by message\b/.test(label); // reply.js: "An owner: by message" says both
  const who = source === "visitor" ? ["you said so"] : [label, repeats ? "" : demo ? `${by} (${demo})` : by];
  return [...new Set([...who, date ? longDay(date) : "date not known"])].filter(Boolean).join(", ");
}

/** Our own figure says from whose data it is: the source's own name carries that. */
function ourWords({ source, date, reason }) {
  const when = date ?? reason ?? "date not known";
  const then = source.includes(when) ? "" : `, ${when}`;
  if (OURS.test(source)) return `${source[0].toLowerCase()}${source.slice(1)}${then}`; // the source says it itself (sun.js, flats.js, site-actions.js)
  return `computed from ${source}${then}`; // a distance or a count
}

/** { kind, who, says }: the kind, its words, and what stands after them. says: words that take the place of the source's own. */
export function whoSaid(given, says) {
  const from = withSource(given);
  const kind = kindOf(from);
  // The city's own layers begin with its name, which stands before the line already.
  const plain = () => `${kind === "city" ? from.source.replace(/^City of Berlin, /, "") : from.source}, ${from.date ?? from.reason ?? "date not known"}`;
  // A sum of the listing's own lines (cost.js) has no day of its own: it says what it is, and that nobody checked it.
  const own = Object.hasOwn(ANSWERS, from.source) ? answerSays(from) : isOurs(from) || OURS.test(from.source ?? "") ? ourWords(from) : from.source === ADDED ? ADDED : plain();
  // BH-375: a day inside the words of a source is said in the page's one date style.
  return { kind, who: WHO[kind], says: (says ?? own).replace(/\b\d{4}-\d{2}-\d{2}\b/g, day) };
}
/** The same as one line of text. */
export const saidLine = (from, says) => { const { who, says: rest } = whoSaid(from, says); return `${who}: ${rest}`; };
