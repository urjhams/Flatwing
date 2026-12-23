// The list screen: (state) -> HTML. The behaviour is in ../../../flows/list.test.mjs.
import { DEMANDS } from "../../decide.js";
import { checkFlat, goesLast, openQuestions, ranking } from "../store.js";
import { registerForm, registerPanel } from "./after.js";
import { allView } from "./all.js";
import { tabs, undoButton } from "./flat.js";
import { esc, eur } from "./html.js";

// What an open question asks, the most telling first: [id, the question about a flat, what to check there].
const ASKS = [
  ["genuine", (name) => `Is ${name} really on offer?`, "Whether this flat is really on offer."],
  ["heating", (name) => `Is the house in ${name} heated?`, "Whether the house is heated."],
  ["side", (name) => `Which side does the bedroom face in ${name}?`, "Which side the bedroom faces."],
  ["rent", (name) => `What is the rent in ${name}?`, "What the rent is."],
];

const look = (flat) => `<button class="big" data-action="open" data-id="${flat.id}">Look at ${esc(flat.name)}</button>`;

/** The one thing to do next: the question that can still change the first place, or go and see it. */
function note(state, flatOf) {
  const [question] = openQuestions(state);
  if (question) {
    const flat = flatOf(question.flat);
    const [, ask] = ASKS.find(([id]) => question.asks.includes(id));
    return `<div class="note"><b>${ask(esc(flat.name))}</b><p>The answer could change which flat is in first place.</p>${look(flat)}</div>`;
  }
  const top = ranking(state).find((r) => !r.out && !goesLast(flatOf(r.id)));
  if (!top) return `<div class="note"><b>No flat is left</b><p>${state.flats.length ? "Every flat here is ruled out, or the company it names does not know it." : "Add a flat to compare."}</p></div>`;
  const flat = flatOf(top.id);
  const hard = checkFlat(flat);
  const check = [
    ...(hard?.level === "hard" ? [`${esc(hard.headline)}. Open the flat and read why.`] : []),
    "See the flat and meet the owner before you pay any money.",
    ...ASKS.filter(([id]) => flat.open.some((q) => q.id === id)).map(([, , there]) => there),
  ];
  return `<div class="note"><b>Go and see it: ${esc(flat.name)}</b><p>No open question can move it from first place. What to check there:</p><ul>${check.map((c) => `<li>${c}</li>`).join("")}</ul>${look(flat)}${registerForm(state)}</div>${registerPanel(state)}`;
}

const want = (state) => ([key, weight]) => `<button class="pill" data-action="want" data-id="${key}" aria-pressed="${weight > 0}">${DEMANDS[key].label}</button>`;

const row = (flat, place, out) => {
  const month = flat.facts.monthly_eur;
  const warn = checkFlat(flat)?.level === "hard" ? "Don't pay yet" : "";
  const sub = [warn, out ? "Ruled out" : flat.size ? `${esc(flat.size)} m²` : ""].filter(Boolean).join(", ");
  return `<button class="flat${out ? " out" : ""}" data-action="open" data-id="${flat.id}"><span class="no">${out ? "-" : place}</span><span><b>${esc(flat.name)}</b><span class="s">${sub}</span></span>${month ? `<span class="p">${eur(month.value)}<small>a month</small></span>` : ""}</button>`;
};

export function listView(state) {
  const flatOf = (id) => state.flats.find((f) => f.id === id);
  return `${tabs(state)}${note(state, flatOf)}${state.notice ? `<p class="say" role="status">${esc(state.notice)}</p>` : ""}
<div class="lead"><h2>What matters to you?</h2></div><div class="chips" role="group" aria-label="What matters to you">${Object.entries(state.wants).map(want(state)).join("")}</div>
<div class="flats">${ranking(state).map((r, i) => row(flatOf(r.id), i + 1, r.out)).join("")}</div>
${allView(state)}
<button class="lnk" data-action="home">Add a flat</button> ${undoButton(state)}
<details class="samples"><summary class="lnk">Samples</summary><p class="src">The sample listings, their rents and their sizes are invented. The city figures shown for them are real, from open data about real houses.</p></details>`;
}
