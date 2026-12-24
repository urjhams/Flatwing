// The samples as they are after their sample plans are taken away: the bedroom question is open. For the tests that
// are about a flat in that state.
import { FLATS } from "../js/flats.js";
import { takePlan } from "../js/ui/plan.js";

// A question that is taken back goes to the front. Here it goes back to the place flats.js gives it, after "genuine".
const ORDER = ["rent", "genuine", "side", "heating"];
const inOrder = (flat) => ({ ...flat, open: [...flat.open].sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id)) });
export const taken = (flats) => flats.reduce((state, flat) => takePlan(state, flat.id, null), { flats, history: [] }).flats.map(inOrder);
/** For a whole test file: from here on every new state and every "Start over" begins with the plans taken away. */
export const takeAllPlans = () => FLATS.splice(0, FLATS.length, ...taken(FLATS));
