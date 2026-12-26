// The other sites, asked from the page: one object of functions, so that tests pass stand-ins.
//   ask({ domain, refs, sentence }) -> the units of the site's check_unit answer (js/ladder.js)
//   card({ code, ref }) -> the answers site's check_unit answer for one answer card
//   register({ step, group, activity }) -> the registration guide's get_requirements answer (views/after.js)
//   contact({ company, value }) and facts({ company }) -> the landlords desk's check_contact and get_landlord_facts
// Each is a line of data/directory.json, asked by the one client js/peer.js. Neither asks for consent: the page shows
// its consent card before it calls this.
import { directory, isDate } from "../directory.js";
import { noteSent } from "../went_out.js";
import { askPeer } from "../peer.js";

const KINDS = { landlord: "a company's site", answers: "an answer card", guide: "the registration guide", desk: "the landlords desk" };

/** The read of the first line that fits. A site that is not listed is never opened (BH-038). */
async function read(test, name, args, flat) {
  const line = (await directory.list()).find(test);
  if (!line) throw new Error("this site is not on the checked list");
  // Recorded when the question leaves, whether or not an answer comes; not for a site that was down or does not share the read.
  return askPeer(line, name, args, () => noteSent(line.name, KINDS[line.kind], flat));
}

const shaped = (reply, fits) => {
  if (!fits) throw new Error("the answer has another shape");
  return reply;
};

const ask = async ({ domain, refs }) => {
  const reply = await read((line) => line.kind === "landlord" && line.domain === domain, "check_unit", { refs }, refs.join(", "));
  return shaped(reply, Array.isArray(reply?.units)).units.filter(Boolean);
};

const card = async ({ code, ref }) => {
  const reply = await read((line) => line.kind === "answers", "check_unit", { code, ref }, ref);
  return shaped(reply, reply?.ref === ref && (reply.other_listing === true || reply.known === false
    || (reply.known === true && reply.by === "card" && isDate(reply.as_of) && typeof reply.answers === "object" && reply.answers !== null)));
};

const texts = (list, key) => Array.isArray(list) && list.every((entry) => typeof entry?.[key] === "string");

const register = async ({ step, group, activity }) => {
  const reply = await read((line) => line.kind === "guide", "get_requirements", { step, group, activity });
  shaped(reply, reply?.ok === true && texts(reply.sources, "title") && reply.sources.length > 0
    && (reply.applies === false || (typeof reply.deadline?.text === "string" && texts(reply.documents, "en"))));
  return guideTexts(reply);
};

/** The other words of the guide's answer are texts too, or they are dropped: an object in a text's place can throw. */
const guideTexts = ({ why_not, documents, sources, ...reply }) => ({
  ...reply,
  ...(typeof why_not === "string" && { why_not }),
  ...(texts(documents, "en") && { documents: documents.map(({ en, de }) => ({ en, ...(typeof de === "string" && { de }) })) }),
  sources: sources.map(({ title, url }) => ({ title, url: web(url) ? url : "" })),
});

// The landlords desk (docs/agent/CONTRACTS.md): only its five answer words count, and only a web address stays a link.
const DESK_WORDS = ["official", "named_by_company", "another_company", "not_listed", "unreadable"];
const desk = (line) => line.kind === "desk";
const isText = (value) => typeof value === "string" && value.trim() !== "";
const web = (url) => typeof url === "string" && /^https?:\/\//i.test(url) && URL.canParse(url);
const day = (date) => (isDate(date) ? date.slice(0, 10) : null);
const items = (list) => (Array.isArray(list) ? list.filter((one) => one !== null && typeof one === "object") : []);
const unknownTo = (reply) => (reply?.known === false ? { known: false, companies: (Array.isArray(reply.companies) ? reply.companies : []).filter(isText) } : null);
/** peer.js left part of the answer out: the panel and the assistant say so. */
const cutOff = ({ shortened } = {}) => (shortened === true ? { shortened } : {});

const contact = async ({ company, value }) => {
  const reply = await read(desk, "check_contact", { company, value });
  return unknownTo(reply) ?? {
    ...cutOff(reply),
    ...shaped({ answer: reply?.answer, sentence: reply?.sentence }, DESK_WORDS.includes(reply?.answer) && isText(reply.sentence)),
    host: isText(reply.host) ? reply.host : null,
    sources: items(reply.sources).filter(({ url }) => web(url)).map(({ url, date }) => ({ url, date: day(date) })),
    contact_pages: items(reply.contact_pages).filter(({ url }) => web(url)).map(({ url }) => url),
  };
};

const ABOUT = { commission: "commission", money_before_viewing: "money before a viewing", warnings: "warnings", applying: "how to apply" };
const facts = async ({ company }) => {
  const reply = await read(desk, "get_landlord_facts", { company });
  return unknownTo(reply) ?? {
    ...cutOff(reply),
    ...shaped({ name: reply?.name }, reply?.known === true && isText(reply.name)),
    statements: Object.entries(ABOUT).flatMap(([key, about]) => items(reply[key]).filter(({ words, source }) => isText(words) && web(source)).map(({ words, source, date }) => ({ about, words, source, date: day(date) }))),
    flat_search: web(reply.flat_search?.url) ? { url: reply.flat_search.url, date: day(reply.flat_search.date) } : null,
    contact_page: web(reply.contact?.page) ? reply.contact.page : null,
  };
};

export const partners = { ask, card, register, contact, facts };
