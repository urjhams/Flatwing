// The questions about a flat: one row of buttons, in the lead's order (D-040). The open one stays open across flats.
const QUESTIONS = [["money", "Cost"], ["night", "Night noise"], ["sun", "Sun"], ["rooms", "Rooms"], ["work", "Way"], ["safety", "Safety"], ["food", "Groceries"], ["kids", "Kitas"], ["green", "Park"]];
/** The question a panel answers, or null: the rent check is Cost's, an owner's panel ("ask", "offer") is none. */
export const questionOf = (panel) => {
  const id = panel === "rent" ? "money" : panel;
  return QUESTIONS.some(([one]) => one === id) ? id : null;
};
/** open: the panel on the screen. The rent check stands in the Cost panel, so it is Cost that is selected. */
export const questionRow = (open) => `<div class="qrow" role="group" aria-label="Questions about this flat">${QUESTIONS.map(([id, name]) => `<button data-action="panel" data-id="${id}" aria-pressed="${id === questionOf(open)}">${name}</button>`).join("")}</div>`;
