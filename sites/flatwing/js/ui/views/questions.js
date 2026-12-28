// The questions about a flat: one row of buttons, in the lead's order (D-040). The open one stays open across flats.
const QUESTIONS = [["money", "Cost"], ["night", "Night noise"], ["sun", "Sun"], ["rooms", "Rooms"], ["work", "Way"], ["safety", "Safety"], ["food", "Groceries"], ["kids", "Kitas"], ["green", "Park"]];
/** open: the panel on the screen. The rent check stands in the Cost panel, so it is Cost that is selected. */
export const questionRow = (open) => `<div class="qrow" role="group" aria-label="Questions about this flat">${QUESTIONS.map(([id, name]) => `<button data-action="panel" data-id="${id}" aria-pressed="${id === (open === "rent" ? "money" : open)}">${name}</button>`).join("")}</div>`;
