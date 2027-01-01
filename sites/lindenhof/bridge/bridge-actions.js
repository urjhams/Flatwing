// What other agent sites may read. check_unit returns only what Lindenhof says about its own flats,
// so any site may call it. The owner's two answers (owner-share.js) are for the pages it names.
import { ownerReads } from "../owner-share.js";
import { CHECK_UNIT } from "../unit-data.js";

export function registerActions(actions) {
  actions.register({ ...CHECK_UNIT, availability: "bridge", callerOrigins: ["*"] });
  for (const read of ownerReads()) actions.register(read);
}
