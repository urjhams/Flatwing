// Waiting for an owner's agent (BH-357, BH-359, BH-361): who is asked now, and a clock along the edge that is full when
// the wait is over (BH-013). wait = { by, state: "asking" | "answered" | "silent", steps, since }. styles/capsule.css.
import { OWNER_WAIT_MS } from "../ask_owner.js";
import { esc } from "./html.js";

/** A redraw starts a CSS animation again, so the delay says how far it has come. */
export function clockView({ state, since }) {
  const gone = Date.now() - (since ?? Date.now());
  if (state === "silent") return "";
  // answered: full and green, and gone after 2 s and the 1 s fade
  return state === "answered" ? `<i class="clock done" aria-hidden="true" style="animation-delay:${2000 - gone}ms"></i>`
    : `<i class="clock" aria-hidden="true" style="animation-duration:${OWNER_WAIT_MS}ms;animation-delay:-${gone}ms"></i>`;
}

export function waitingView(wait) {
  const { by, state, steps } = wait;
  let at = 0;
  const step = (name) => {
    const i = at++;
    const now = state === "answered" || i === 0 ? "done" : i === 1 ? (state === "silent" ? "silent" : "now") : "next";
    return `<li data-step="${now}">${esc(name)}</li>`;
  };
  const line = steps.map((one) => (Array.isArray(one) ? `<li class="frame"><ul>${one.map(step).join("")}</ul></li>` : step(one))).join("");
  const title = state === "asking" ? `${esc(by)}'s agent is answering` : state === "answered" ? `${esc(by)} answered` : "";
  return `<div class="pan waiting">${clockView(wait)}${title ? `<p role="status"><b>${title}</b></p>` : ""}<ol class="steps">${line}</ol>${state === "asking" ? `<button type="button" class="lnk" data-action="stop-waiting">Stop waiting</button>` : ""}</div>`;
}
