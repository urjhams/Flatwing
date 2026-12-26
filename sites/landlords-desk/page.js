// The desk's page: the six companies from the data file, and the field that checks an address.
// The check runs here in the page. Nothing typed into it is sent, stored or opened.
import data from "./data/landlords.json" with { type: "json" };
import { checkContact, DATE_WORDS, notFound, readHost, WRITES_TO_MANY } from "./desk.js";

const MARKS = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escape = text => String(text).replace(/[&<>"']/g, mark => MARKS[mark]);
const out = (url, words, kind = "") => `<a${kind} href="${escape(url)}" rel="noopener noreferrer">${escape(words)}</a>`;
const source = entry => out(entry.source ?? entry.url, `Source, read ${DATE_WORDS}`, ' class="source"');
const claim = entry => {
  const quote = entry.quote ? ` <span class="quote">In its words: <q lang="de">${escape(entry.quote)}</q> (${escape(entry.meaning)})</span>` : "";
  return `<p>${escape(entry.words)}${quote} ${source(entry)}</p>`;
};
const claims = list => list.length ? list.map(claim).join("") : `<p>${escape(notFound())}</p>`;
const hosts = list => `<ul>${list.map(each => `<li><strong>${escape(each.host)}</strong>: ${escape(each.what ?? each.what_for)}. ${source(each)}</li>`).join("")}</ul>`;

function companyHtml(company) {
  const { contact, flat_search: search } = company;
  const email = contact.email ? `<a href="mailto:${escape(contact.email)}">${escape(contact.email)}</a>` : "No e-mail address for flat seekers in what we read.";
  return `<article id="${company.id}" aria-labelledby="${company.id}-name">
<h3 id="${company.id}-name">${escape(company.name)}</h3>
<p class="actions">${out(search.url, "Official flat search", ' class="button"')} ${out(contact.page, "Contact page")}</p>
<p>${email} ${source(contact)}</p>
<h4>Commission</h4>${claims(company.commission)}
<h4>Money before a viewing</h4>${claims(company.money_before_viewing)}
<h4>What we found no statement for</h4><p>${escape(notFound(company.not_found.join("; ")))}</p>
<details><summary>Warnings, applying and its domains</summary>
<h4>Warnings</h4>${claims(company.warnings)}
<h4>Applying</h4>${claims(company.applying)}
<h4>Its own domains</h4>${hosts(company.domains)}
${company.third_party_hosts.length ? "<h4>Other sites it names</h4>" + hosts(company.third_party_hosts) : ""}
<h4>Flat search</h4><p>${source(search)}</p>
</details>
</article>`;
}

export const companiesHtml = () => data.companies.map(companyHtml).join("\n");
// Two sources that differ are shown side by side. The desk does not say which one holds.
const worthHtml = () => data.worth_knowing.map(point => `<div class="portal"><h3>Worth knowing</h3>
<h4>${escape(point.topic)}</h4>${point.statements.map(claim).join("")}</div>`).join("");
export const portalHtml = () => `<div class="portal"><h3>The shared portal ${escape(data.shared_portal.name)}</h3>
<p>${escape(data.shared_portal.note)}</p>${data.shared_portal.claims.map(claim).join("")}</div>${worthHtml()}`;

const list = new Intl.ListFormat("en-GB");
/** Only the website is named by the company, so a mail address there must not be headed as if it were. */
function namedHeading({ companies }, value) {
  const what = readHost(value)?.email ? "this website, not this mail address" : "this address";
  return companies.length === 1 ? `${companies[0]}'s own site names ${what}` : `The sites of ${list.format(companies)} name ${what}`;
}
// What each answer means for the person, never a verdict. The answer words themselves stay as the bridge gives them.
const HEADINGS = {
  official: ({ companies }) => `This is one of ${companies[0]}'s own addresses`,
  named_by_company: namedHeading,
  another_company: ({ companies, asked }) => `This address belongs to ${companies[0]}, not to ${asked}`,
  not_listed: () => "Ask the company before you reply",
  unreadable: ({ sentence }) => sentence === WRITES_TO_MANY ? "This link writes to more than one address" : "We could not read this address",
};

/** The checked value as text and whole: a cut one could hide the host at its end. */
const checkedHtml = value => value.trim() ? `<p class="value">You checked: <bdi>${escape(value.trim())}</bdi></p>` : "";

/** One answer of checkContact, in plain words with its sources, and the value it was asked about. */
export function answerHtml(answer, value = "") {
  const host = answer.host ? `<p class="host">Host read from it: <strong>${escape(answer.host)}</strong></p>` : "";
  const sources = answer.sources.map(each => out(each.url, each.company, ' class="source"')).join(" ");
  const contacts = answer.contact_pages.map(each => out(each.url, `${each.company} contact page`)).join(" ");
  return `<div class="answer ${escape(answer.answer)}"><h2>${escape(HEADINGS[answer.answer]?.(answer, value) ?? answer.answer)}</h2>${checkedHtml(value)}${host}<p>${escape(answer.sentence)}</p>
<p class="small">Read ${DATE_WORDS} from: ${sources}</p>
<p class="contacts">${contacts}</p></div>`;
}

export function mount(page) {
  const at = id => page.getElementById(id);
  at("companies").innerHTML = companiesHtml();
  at("portal").innerHTML = portalHtml();
  at("check").addEventListener("submit", event => {
    event.preventDefault();
    const value = at("value").value;
    at("answer").innerHTML = answerHtml(checkContact({ company: at("company").value, value }), value);
  });
}

if (typeof document !== "undefined") mount(document);
