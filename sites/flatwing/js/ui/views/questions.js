// The nine questions about a flat, in the lead's order (D-040), as their tiles (BH-084). The open one stays open across flats.
import { figureText, overMark, roomCount, unnamed } from "./city.js";
import { pictureOf } from "./capsule.js";

const QUESTIONS = [["money", "Cost"], ["night", "Night noise"], ["sun", "Sun"], ["rooms", "Rooms"], ["work", "Way"], ["safety", "Safety"], ["food", "Groceries"], ["kids", "Kitas"], ["green", "Park"]];
/** The question a panel answers, or null: the rent check is Cost's, an owner's panel ("ask", "offer") is none. */
export const questionOf = (panel) => {
  const id = panel === "rent" ? "money" : panel;
  return QUESTIONS.some(([one]) => one === id) ? id : null;
};

/**
 * Nine tiles of name, value and small picture, three in a row. The open question's panel stands directly under the row
 * of its tile. open: the panel on the screen (the rent check is Cost's). plan: the flat's floor plan, for Rooms.
 */
export function tilesView(flat, open, plan, panel) {
  const at = QUESTIONS.findIndex(([id]) => id === questionOf(open));
  const tiles = QUESTIONS.map(([id, name], i) => {
    const value = id !== "rooms" ? figureText(flat, id) : !plan ? "Add plan" : unnamed(plan) ? `${plan.rooms.length} spaces` : String(roomCount(plan) ?? "See plan");
    // The tile hides its picture as a whole.
    const picture = pictureOf(flat, id).replaceAll(' aria-hidden="true"', "");
    return `<button data-action="panel" data-id="${id}"${overMark(flat, id)} aria-pressed="${i === at}"><span>${name}</span><b>${value}</b><i class="pic" aria-hidden="true">${picture}</i></button>`;
  });
  if (at >= 0 && panel) tiles.splice(at - (at % 3) + 3, 0, panel);
  return `<div class="nine" role="group" aria-label="Questions about this flat">${tiles.join("")}</div>`;
}
