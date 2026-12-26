// The running page, for the actions of agents. js/ui/dom.js connects it: the actions then read and change
// the same state as the buttons. null until a page is open.
export let page = null;

// The visitor's "Send it" on the consent card of the assistant (js/ui/assistant.js): it holds for one call of one
// action with the same arguments. An action without it sends nothing to a company (BH-014).
let approval = null;
const keyOf = (action, args) => JSON.stringify([action, Object.entries(args).sort(([a], [b]) => (a < b ? -1 : 1))]);
export const approve = (action, args, cards) => void (approval = { key: keyOf(action, args), cards });
/** The cards the visitor agreed to, or null. Any call uses the approval up. */
export function takeApproval(action, args) {
  const given = approval;
  approval = null;
  return given?.key === keyOf(action, args) ? given.cards : null;
}

/** An action whose result the page is told of, so that its figures may stand in the answer (js/rent_agent.js heardIn). */
export const reporting = (execute) => async (args = {}, context) => {
  const result = await execute(args, context);
  page?.gave?.(result, args);
  return result;
};

export function connect(running) {
  approval = null;
  page = running;
}
