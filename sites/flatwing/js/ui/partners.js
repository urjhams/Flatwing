// The other sites, asked from the page: one object of functions, so that tests pass stand-ins.
//   ask({ domain, refs, sentence }) -> the units of the site's check_unit answer (js/ladder.js)
//   card({ code, ref }) -> the answers site's check_unit answer for one answer card
//   register({ step, group, activity }) -> the registration guide's get_requirements answer (views/after.js)
// Each is a line of data/directory.json, asked by the one client js/peer.js. Neither asks for consent: the page shows
// its consent card before it calls this.
import { directory, isDate } from "../directory.js";
import { askPeer } from "../peer.js";

/** The read of the first line that fits. A site that is not listed is never opened (BH-038). */
async function read(test, name, args) {
  const line = (await directory.list()).find(test);
  if (!line) throw new Error("this site is not on the checked list");
  return askPeer(line, name, args);
}

const shaped = (reply, fits) => {
  if (!fits) throw new Error("the answer has another shape");
  return reply;
};

const ask = async ({ domain, refs }) => {
  const reply = await read((line) => line.kind === "landlord" && line.domain === domain, "check_unit", { refs });
  return shaped(reply, Array.isArray(reply?.units)).units.filter(Boolean);
};

const card = async ({ code, ref }) => {
  const reply = await read((line) => line.kind === "answers", "check_unit", { code, ref });
  return shaped(reply, reply?.ref === ref && (reply.other_listing === true || reply.known === false
    || (reply.known === true && reply.by === "card" && isDate(reply.as_of) && typeof reply.answers === "object" && reply.answers !== null)));
};

const texts = (list, key) => Array.isArray(list) && list.every((entry) => typeof entry?.[key] === "string");

const register = async ({ step, group, activity }) => {
  const reply = await read((line) => line.kind === "guide", "get_requirements", { step, group, activity });
  return shaped(reply, reply?.ok === true && texts(reply.sources, "title") && reply.sources.length > 0
    && (reply.applies === false || (typeof reply.deadline?.text === "string" && texts(reply.documents, "en"))));
};

export const partners = { ask, card, register };
