// What a person reads on the desk, and what the field "Is this address theirs?" does.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkContact, NOT_LISTED } from "../desk.js";
import { escape, companiesHtml, portalHtml, answerHtml, mount } from "../page.js";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const data = JSON.parse(read("data/landlords.json"));
const html = read("index.html");
const words = markup => markup.replace(/<!--[^]*?-->|<(script|style)\b[^]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const links = markup => [...markup.matchAll(/<a\b[^>]*>/g)].map(match => match[0]);

// BH-050
test("the title and the first line say unofficial", () => {
  assert.match(html, /<title>Berlin landlords desk [(]unofficial[)]<\/title>/);
  assert.match(html, /<h1>Berlin landlords desk [(]unofficial[)]<\/h1>\s*<p class="first">Unofficial[.] Not run by the city or by any of these companies[.] Read from their own public pages on 25 December 2026[.]<\/p>/);
});

// BH-050
test("the page says what the desk cannot do, gives agents both reads and links the manifest", () => {
  const text = words(html);
  for (const part of ["What this desk cannot do", "cannot know whether a flat exists or is free", "not legal advice",
    "a reason to ask, not a verdict", "For agents", "get_landlord_facts", "check_contact", "is not sent anywhere"]) assert.ok(text.includes(part), part);
  assert.ok(html.includes('href="agent-manifest.json"'));
  assert.ok(!html.includes(String.fromCharCode(8212)) && !html.includes("&mdash;"));
});

// BH-022
test("the field has a label, never travels in an address, and its answer is announced", () => {
  assert.match(html, /<label for="value">Is this address theirs[?]<\/label>/);
  assert.match(html, /<input id="value"(?![^>]*\bname=)/);
  assert.match(html, /<div id="answer" role="status"/);
  assert.match(html, /<option value="any">any of the six<\/option>/);
  for (const company of data.companies) assert.ok(html.includes('<option value="' + company.id + '">' + company.name + "</option>"), company.name);
  assert.ok(!/<form\b[^>]*\saction=/.test(html));
});

// BH-050
test("without a script the page still links each company's own flat search", () => {
  for (const company of data.companies) assert.ok(html.includes('href="' + company.flat_search.url + '"'), company.name);
});

// BH-050
test("each company shows its flat search, contact, money claims, quote, sources, dates and what was not found", () => {
  const all = companiesHtml();
  const cards = all.split("<article ").slice(1);
  assert.equal(cards.length, 6);
  for (const [at, company] of data.companies.entries()) {
    const card = cards[at];
    const text = words(card);
    assert.ok(card.includes('href="' + company.flat_search.url + '"'), company.name);
    assert.ok(card.includes('href="' + company.contact.page + '"'), company.name);
    for (const claim of [...company.commission, ...company.money_before_viewing, ...company.warnings, ...company.applying]) {
      assert.ok(card.includes('href="' + claim.source + '"'), claim.source);
      assert.ok(text.includes(escape(claim.words)), claim.words);
      if (claim.quote) assert.ok(card.includes('<q lang="de">' + claim.quote + "</q>") && text.includes(claim.meaning), claim.quote);
    }
    for (const what of company.not_found) assert.ok(text.includes(what), what);
    assert.match(text, /25 December 2026/);
  }
  assert.match(words(cards[5]), /Commission We found no statement on its site, read on 25 December 2026[.]/);
});

// BH-050
test("the shared portal is shown as the portal's words, not a company's", () => {
  const text = words(portalHtml());
  assert.match(text, /The shared portal inberlinwohnen[.]de/);
  for (const claim of data.shared_portal.claims) assert.ok(!words(companiesHtml()).includes(claim.words), claim.words);
  assert.match(text, /not a statement by any of the six/);
});

// BH-048
test("every outside link is closed to its opener", () => {
  const all = [...links(html), ...links(companiesHtml()), ...links(portalHtml()), ...links(answerHtml(checkContact({ value: "howoge.de" })))];
  const outside = all.filter(link => link.includes('href="http'));
  assert.ok(outside.length > 40);
  for (const link of outside) assert.ok(link.includes('rel="noopener noreferrer"'), link);
});

// BH-048
test("an answer is shown in plain words with its sources, and typed text cannot become markup", () => {
  const shown = answerHtml(checkContact({ value: "https://evil.example/degewo.de" }));
  assert.match(words(shown), /Ask the company before you reply/);
  assert.ok(words(shown).includes(escape(NOT_LISTED)));
  assert.ok(words(shown).includes("evil.example"));
  assert.ok(shown.includes('href="' + data.companies[0].domains[0].source + '"'));
  assert.ok(shown.includes('href="' + data.companies[0].contact.page + '"'));
  assert.match(words(answerHtml(checkContact({ value: "<img src=x>" }))), /We could not read this address/);
  assert.equal(escape('<a href="x">&\''), "&lt;a href=&quot;x&quot;&gt;&amp;&#39;");
  assert.match(words(answerHtml(checkContact({ company: "degewo", value: "howoge.de" }))), /This address belongs to HOWOGE, not to degewo/);
  assert.match(words(answerHtml(checkContact({ value: "wbm.de" }))), /This is one of WBM&#39;s own addresses/);
  assert.match(words(answerHtml(checkContact({ value: "tenant.immomio.com" }))), /GESOBAU&#39;s own site names this address/);
});

// BH-048
test("mount fills the companies and answers the form without sending anything", () => {
  const listeners = {};
  const elements = Object.fromEntries(["companies", "portal", "check", "value", "company", "answer"].map(id =>
    [id, { id, innerHTML: "", value: "", addEventListener: (type, listener) => { listeners[id + " " + type] = listener; } }]));
  mount({ getElementById: id => elements[id] });
  assert.equal(elements.companies.innerHTML, companiesHtml());
  assert.equal(elements.portal.innerHTML, portalHtml());
  elements.value.value = "info@gewobag.de";
  elements.company.value = "gewobag";
  let stopped = false;
  listeners["check submit"]({ preventDefault: () => { stopped = true; } });
  assert.ok(stopped);
  assert.equal(elements.answer.innerHTML, answerHtml(checkContact({ company: "gewobag", value: "info@gewobag.de" }), "info@gewobag.de"));
});

// BH-023
test("light and dark, and no motion when the visitor asks for less", () => {
  const css = read("styles.css");
  assert.match(css, /prefers-color-scheme: dark/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /#agent-app [{][^}]*background: #ffffff/, "the runtime's dark header text stays readable in the dark scheme");
});

// BH-048
test("_headers gives the page a strict policy with no inline script, and lets every site read the agent files", () => {
  const headers = read("_headers");
  for (const path of ["/", "/index.html"]) {
    const rule = headers.split("\n" + path + "\n")[1]?.split("\n")[0] ?? "";
    for (const part of ["Content-Security-Policy: default-src 'self'", "script-src 'self';", "object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-src 'self';"]) assert.ok(rule.includes(part), path + " " + part);
    assert.ok(!rule.includes("pages.dev"), "this site calls no other site");
  }
  for (const file of ["/agent-manifest.json", "/landlords_desk.network.json", "/links.json", "/agent-mcp.json", "/.well-known/nsdeploy.json", "/.well-known/nsdeploy-agent.json", "/data/landlords.json"]) {
    assert.ok(headers.includes(file + "\n  Access-Control-Allow-Origin: *"), file);
  }
  assert.ok(headers.includes("/runtime/sandbox-worker.js\n  Content-Security-Policy: default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'"));
  assert.doesNotMatch(headers, /x-frame-options/i);
  const others = headers.split(/\n(?=\/)/).slice(1).filter(rule => !/^\/(index[.]html|[*])?\n/.test(rule)).join("\n");
  assert.ok(others.includes("sandbox-worker.js"));
  assert.doesNotMatch(others, /frame-ancestors/i);
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)|\son[a-z]+=|\sstyle=/);
});
