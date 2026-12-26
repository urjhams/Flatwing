// Every question that really left the page in this visit, after the visitor's "Send it": to whom (the name the consent
// card showed), what kind of site, and for which flat where one is known. The page's own line about what was sent is
// made from this record alone, never from the model's words (ui/turn.js). Nothing takes an entry out while the page is open.
export const wentOut = [];
export const noteSent = (name, kind, flat = null) => void wentOut.push({ name, kind, flat });
