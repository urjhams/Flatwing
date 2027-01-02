// One row of the box (BH-266): (row) -> HTML. What a row shows of the thing is text, never markup.
import { esc } from "./html.js";
import { icon } from "./icons.js";

const pick = (row, action, more, inside) => `<button type="button" class="lnk" data-action="${action}" data-id="${row.id}"${more}>${inside}</button>`;
// The pictures are painted into their canvases by dom.js: a view is only words.
function picks(row) {
  if (row.reading) return `<span class="picks">${pick(row, "stop", "", "Stop")}</span>`;
  const streets = (row.streets ?? []).map((street) => pick(row, "street", ` data-street="${esc(street)}"`, esc(street)));
  const one = row.pictures?.length === 1;
  const pictures = row.plan || !row.pictures?.length ? [] : one ? [
    // one picture is shown, and the answers are Yes and No (BH-383)
    `<canvas data-pic="0" role="img" aria-label="Picture"></canvas>`,
    pick(row, "plan-pick", ` data-n="0"`, "Yes"),
    pick(row, "plan-pick", "", "No"),
  ] : [
    ...row.pictures.map((_, n) => pick(row, "plan-pick", ` data-n="${n}" aria-label="Picture ${n + 1}"`, `<canvas data-pic="${n}" aria-hidden="true"></canvas>`)),
    pick(row, "plan-pick", "", "None of these"),
  ];
  // No picture of the file looks like a plan: he can add one of his own.
  const own = row.noPlan && !row.plan && !row.pictures?.length ? [pick(row, "files", "", "Choose a picture")] : [];
  const all = [...streets, ...pictures, ...own].join("");
  return all && `<span class="picks">${all}</span>`;
}

// Nothing of a picture is sent before this button is pressed, and the line under it says where it goes.
const look = ({ look, reading, same }) => (look && !reading && !same?.only ? `<span class="picks"><button type="button" class="lnk" data-action="ai-look" data-id="${look.id}">Let AI look at ${look.n > 1 ? "these pictures" : "this picture"}</button></span><span class="found">${look.n > 1 ? `These ${look.n} pictures are` : "The picture is"} sent to an AI model at Cloudflare.</span>` : "");

// The row's own address box, once Search asked for it (BH-384).
const box = (row) => (row.needs && !row.address ? `<input type="text" data-address data-id="${row.id}" value="${esc(row.typed ?? "")}" aria-label="Address of ${esc(row.label)}" placeholder="Street and number, Berlin" autocomplete="street-address" enterkeyhint="search">` : "");
// BH-014: nothing is sent before "Send it".
const card = (row) => (row.ask ? `<p><b>Ask ${esc(row.owner.name)}?</b></p><p class="sent out">Flat number ${esc(row.ask.join(", "))}</p><p class="src">${esc(row.about)}</p><p class="src">Only this is sent. Nothing is sent before you agree.</p><button type="button" class="big a" data-action="row-send" data-id="${row.id}">Send it</button><button type="button" class="big q" data-action="row-decline" data-id="${row.id}">Do not send</button>` : "");

// "Are these the same flat?" (BH-389)
const same = (row) => (row.same ? `<span class="picks"><span>${esc(row.same.says)}</span>${pick(row, "same", ` data-yes="1"`, "Yes")}${pick(row, "same", ` data-yes="0"`, "No")}</span>` : "");

export const rowView = (row) => `<div class="row" data-row="${row.id}"><p><b>${esc(row.label)}</b>${row.same?.only ? "" : `<span class="found">${esc(row.line)}</span>${box(row)}`}${picks(row)}${look({ ...row, look: row.look && { ...row.look, id: row.id } })}${same(row)}</p><button type="button" class="ib" data-action="remove-row" data-id="${row.id}" aria-label="Remove ${esc(row.label)}">${icon("no")}</button></div>${card(row)}`;
