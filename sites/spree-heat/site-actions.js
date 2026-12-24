// What the page's own assistant can do.
import { BUILDING_STATUS } from "./heat-data.js";

export function registerActions(actions) {
  actions.register(BUILDING_STATUS);
}
