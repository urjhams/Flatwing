// What other agent sites may read: the two reads and nothing else. They write and keep nothing, and answer
// only from this site's own data file, so any site may call them.
import { READS } from "../desk.js";

export function registerActions(actions) {
  for (const read of READS) actions.register({ ...read, availability: "bridge", callerOrigins: ["*"] });
}
