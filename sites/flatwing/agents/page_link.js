// The running page, for the actions of agents. js/ui/dom.js connects it: the actions then read and change
// the same state as the buttons. null until a page is open.
export let page = null;
export const connect = (running) => (page = running);
