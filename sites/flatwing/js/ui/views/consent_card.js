// The card in front of everything that is sent to another site: ({ to: { name, domain }, sends }) -> HTML (BH-325, BH-329).
import { lineOf } from "../../directory.js";
import { GROUPS } from "../../tasks/register.js";
import { day, esc, linked } from "./html.js";

const value = (key, v) => {
  if (key === "ref") return `Flat ${v}`;
  if (key === "group") return GROUPS.find((g) => g.value === v)?.label ?? v;
  if (key === "activity") return `Job: ${v} (not asked)`;
  return v;
};
const lines = ([key, v]) => (key === "claim" ? [esc(v.quote), esc(v.data), [v.source && linked(v.source), v.date && day(v.date)].filter(Boolean).join(", ")] : [esc(value(key, v))]);

export function consentCardView({ to, sends }) {
  const line = lineOf((one) => one.domain === to.domain);
  const guide = to.domain.startsWith("ankommen");
  const title = guide ? `Ask the ${to.name}?` : sends.claim ? "Ask the owner which is right?" : "Ask the owner's agent?";
  // BH-325: who is asked. Ankommen is no owner and keeps its one line.
  const who = guide ? `<p class="who">${esc(to.name)} · ${esc(to.domain)}</p>`
    : `<div><p class="who">${esc(to.name)}, the owner. Its own agent answers.</p><p class="site">${esc(to.domain)}${line?.demo ? ", a demo company" : ""}</p></div>`;
  const details = line ? [new URL(line.page).host, line.checked_by, day(line.date)] : [];
  return `<h3>${esc(title)}</h3>${who}<div class="sent out">${Object.entries(sends).filter(([key]) => key !== "domain").flatMap(lines).filter(Boolean).map((one) => `<p>${one}</p>`).join("")}</div><p class="exact">Exactly this is sent.</p><button type="button" class="big a" data-action="consent-yes">Send it</button><button type="button" class="big q" data-action="consent-no">Do not send</button><details><summary>Details</summary><p>${details.map(esc).join(", ")}</p></details>`;
}
