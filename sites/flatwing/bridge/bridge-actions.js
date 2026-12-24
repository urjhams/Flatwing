// What other agent sites may read: the city's facts about any Berlin address. Nothing about the visitor.
import { ADDRESS_FACTS } from "../agents/address_facts.js";

export function registerActions(actions) {
  actions.register({ ...ADDRESS_FACTS, availability: "bridge", callerOrigins: ["*"] });
}
