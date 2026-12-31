// One row of the box (BH-266): (row) -> HTML. What a row shows of the thing is text, never markup.
import { esc } from "./html.js";
import { icon } from "./icons.js";
import { aboutSite } from "./ladder.js";

const pick = (row, action, more, inside) => `<button type="button" class="lnk" data-action="${action}" data-id="${row.id}"${more}>${inside}</button>`;
// The pictures are painted into their canvases by dom.js: a view is only words.
function picks(row) {
  if (row.reading) return `<span class="picks">${pick(row, "stop", "", "Stop")}</span>`;
  const streets = (row.streets ?? []).map((street) => pick(row, "street", ` data-street="${esc(street)}"`, esc(street)));
  const pictures = row.plan || !row.pictures?.length ? [] : [
    ...row.pictures.map((_, n) => pick(row, "plan-pick", ` data-n="${n}" aria-label="Picture ${n + 1}"`, `<canvas data-pic="${n}" aria-hidden="true"></canvas>`)),
    pick(row, "plan-pick", "", "None of these"),
  ];
  const all = [...streets, ...pictures].join("");
  return all && `<span class="picks">${all}</span>`;
}

// BH-014: nothing is sent before "Send it".
const card = (row) => (row.ask ? `<p><b>Ask ${esc(row.owner.name)}?</b></p><p class="sent out">Flat number ${esc(row.ask.join(", "))}</p><p class="src">${esc(aboutSite(row.owner))}</p><p class="src">Only this is sent. Nothing is sent before you agree.</p><button type="button" class="big a" data-action="row-send" data-id="${row.id}">Send it</button><button type="button" class="big q" data-action="row-decline" data-id="${row.id}">Do not send</button>` : "");

export const rowView = (row) => `<div class="row" data-row="${row.id}"><p><b>${esc(row.label)}</b><span class="found">${esc(row.line)}</span>${picks(row)}</p><button type="button" class="ib" data-action="remove-row" data-id="${row.id}" aria-label="Remove ${esc(row.label)}">${icon("no")}</button></div>${card(row)}`;
