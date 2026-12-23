// What other agent sites may read. It returns only what the public page shows, so any
// site may call it.
import { CHECK_UNIT } from "../unit-data.js";

export function registerActions(actions) {
  actions.register({ ...CHECK_UNIT, availability: "bridge", callerOrigins: ["*"] });
}
