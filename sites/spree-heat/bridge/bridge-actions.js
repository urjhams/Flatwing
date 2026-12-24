// What other agent sites may read. It returns only what Spree Heat says about the buildings it
// supplies, and takes only a building code, so any site may call it.
import { BUILDING_STATUS } from "../heat-data.js";

export function registerActions(actions) {
  actions.register({ ...BUILDING_STATUS, availability: "bridge", callerOrigins: ["*"] });
}
