// The actions of this site's own assistant: the same one read that other sites get. The runtime
// gives a page's own agents only local-only actions, which is the default without "availability".
import { CHECK_UNIT } from './bridge/bridge-actions.js';

export function registerActions(actions) {
  actions.register(CHECK_UNIT);
}
