// "Forget everything on this device" and what is kept there: (state) -> HTML, for the start screen and All flats. Apart from
// views/keep.js because the start screen's view takes nothing from the store. The behaviour is in ../../../flows/remember.test.mjs.
import { day } from "./html.js";

/** On the start screen and under All flats, always: what is kept, and the way to forget all of it. */
export function deviceView(state) {
  const { keep } = state;
  if (keep?.forget) return `<div class="device"><p role="alert">Forget everything? Your flats, wishes, answers and open questions go, the houses looked up here, and an AI key saved in this tab.</p><button class="pill" data-action="keep-forget-yes">Forget everything</button> <button class="pill" data-action="keep-forget-no">Keep</button></div>`;
  const how = !keep?.can ? "" : keep.since ? `<p>Your flats are remembered on this device since ${day(keep.since)}.</p>`
    : state.flats.some((f) => !f.sample && f.id !== state.waiting) ? `<p>Your flats are kept until you close this tab.</p>${keep.later ? `<button class="lnk" data-action="keep-yes">Remember my flats on this device</button> ` : ""}` : "";
  return `<div class="device">${how}<button class="lnk" data-action="keep-forget">Forget everything on this device</button></div>`;
}
