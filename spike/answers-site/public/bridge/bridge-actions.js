// What other agent sites may read: one card, only for someone who already has its code
// and listing number. Any site may call it.
import { CHECK_UNIT } from "../card-data.js";

export function registerActions(actions) {
  actions.register({ ...CHECK_UNIT, availability: "bridge", callerOrigins: ["*"] });
}
