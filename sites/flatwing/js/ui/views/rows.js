// One row of the box (BH-266): (row) -> HTML. What a row shows of the thing is text, never markup.
import { esc } from "./html.js";
import { icon } from "./icons.js";

export const rowView = (row) => `<div class="row" data-row="${row.id}"><p><b>${esc(row.label)}</b><span class="found">${esc(row.line)}</span></p><button type="button" class="ib" data-action="remove-row" data-id="${row.id}" aria-label="Remove ${esc(row.label)}">${icon("no")}</button></div>`;
