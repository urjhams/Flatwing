// What other agent sites may read: the city's facts about any Berlin address, and a rent beside the official table.
// Nothing about the visitor.
import { ADDRESS_FACTS } from "../agents/address_facts.js";
import { RENT_FACTS } from "../agents/rent_facts.js";

export function registerActions(actions) {
  actions.register({ ...ADDRESS_FACTS, availability: "bridge", callerOrigins: ["*"] });
  actions.register({ ...RENT_FACTS, availability: "bridge", callerOrigins: ["*"] });
}
