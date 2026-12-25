// What the page's own assistant can do: the two reads.
import { READS } from "./desk.js";

export function registerActions(actions) {
  for (const read of READS) actions.register(read);
}
