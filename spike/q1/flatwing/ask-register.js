// Asks the Ankommen registration guide, a site by another team, what a move needs.
import { ANKOMMEN } from "./partner-config.js";
import { askPartner } from "./partner.js";

const element = (tag, text) => {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
};

function check(reply) {
  if (reply?.ok !== true || !Array.isArray(reply.sources) || !reply.sources.length) throw new Error("The partner's answer has another shape.");
  if (reply.applies !== false && !(typeof reply.deadline?.text === "string" && Array.isArray(reply.documents))) throw new Error("The partner's answer lacks the deadline or the documents.");
}

export async function askRegister(group, activity) {
  const output = document.querySelector("#register");
  const result = await askPartner({
    partner: ANKOMMEN, action: "get_requirements", args: { step: "anmeldung", group, activity }, output, check,
  });
  if (!result.ok) return;
  const { reply } = result;
  const parts = [element("p", `Answer from the ${ANKOMMEN.name}, a site by another team.`)];
  if (reply.applies === false) {
    parts.push(element("p", String(reply.why_not)));
  } else {
    const documents = document.createElement("ul");
    documents.append(...reply.documents.map(doc => element("li", doc.de ? `${doc.en} (${doc.de})` : doc.en)));
    parts.push(element("p", `Deadline: ${reply.deadline.text}`), element("h3", "Documents to bring"), documents);
  }
  // The guide cites one law page several times, so the same title and link is listed once.
  const sources = new Map(reply.sources.map(source => [`${source.title} ${source.url}`, source]));
  const list = document.createElement("ul");
  for (const { title, url } of sources.values()) {
    const link = element("a", String(title));
    // Only a web address becomes a link: the reply is another site's data.
    if (/^https?:\/\//i.test(url)) link.href = url;
    const item = document.createElement("li");
    item.append(link);
    list.append(item);
  }
  parts.push(element("h3", "Sources"), list);
  if (typeof reply.checked === "string") parts.push(element("p", `The guide says it checked these sources on ${reply.checked}.`));
  output.replaceChildren(...parts);
}
