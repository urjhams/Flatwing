// Round 3 of the review of the desk: an unknown path, a link without a scheme, a value that is too long, and headings
// that say what an answer means for the person.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { checkContact, readHost } from "../desk.js";
import { answerHtml } from "../page.js";

const at = path => new URL("../" + path, import.meta.url);
const read = path => readFileSync(at(path), "utf8");
const check = (value, company = "any") => checkContact({ company, value });
const code = number => String.fromCharCode(number);
const BACK = code(92);
const UNREAD = "We could not read this. Paste one address only: a domain (degewo.de), an e-mail address (name@degewo.de) or a link (https://www.degewo.de/...).";
const TOO_LONG = "This is longer than 300 characters. Paste only the domain, the e-mail address or the start of the link up to the first slash.";
const MANY = "A link that writes to more than one address cannot be judged.";

/** The Content-Security-Policy a path gets, merged as Cloudflare Pages does: every matching rule in file order, a rule's "!" first, and a header set twice joined with a comma. */
function policyOf(path) {
  const rules = [];
  for (const line of read("_headers").split("\n")) {
    if (!line.trim() || line.startsWith("#")) continue;
    if (line.startsWith("/")) rules.push({ path: line.trim(), lines: [] });
    else rules.at(-1).lines.push(line.trim());
  }
  let policy = null;
  for (const rule of rules) {
    const matches = rule.path.endsWith("*") ? path.startsWith(rule.path.slice(0, -1)) : path === rule.path;
    if (!matches) continue;
    if (rule.lines.includes("! Content-Security-Policy")) policy = null;
    const set = rule.lines.find(line => line.startsWith("Content-Security-Policy: "))?.slice("Content-Security-Policy: ".length);
    if (set) policy = policy === null ? set : policy + ", " + set;
  }
  return policy;
}

/** The site's own HTML files. The kit's runtime is copied in and holds none. */
const pages = () => readdirSync(at("."), { recursive: true }).map(file => "/" + file)
  .filter(file => file.endsWith(".html") && !/\/(node_modules|runtime)\//.test(file)).sort();
/** Cloudflare Pages serves x.html as /x too, and index.html as the folder. */
const pathsOf = file => [file, file.replace(/index[.]html$/, "").replace(/[.]html$/, "")];

test("an unknown path gets a page of its own: no script, and a link to the start", () => {
  assert.ok(existsSync(at("404.html")));
  const html = read("404.html");
  assert.match(html, /This page does not exist[.]/);
  assert.match(html, /<a href="\/">/);
  assert.doesNotMatch(html, /<script|\son[a-z]+=|javascript:|<(?:iframe|img|link)\b|https?:/i);
  assert.ok(!html.includes(code(8212)));
});

// BH-048
test("every page of the site refuses to be framed, except the bridge page", () => {
  assert.deepEqual(pages(), ["/404.html", "/bridge/action-bridge.html", "/index.html"]);
  for (const file of pages()) {
    for (const path of pathsOf(file)) {
      const policy = policyOf(path);
      if (file === "/bridge/action-bridge.html") assert.equal(policy, null, path);
      else assert.match(policy, /frame-ancestors 'none'/, path);
    }
  }
});

// BH-048
test("a path nobody named gets the strict policy, and no path gets two policies joined", () => {
  for (const path of ["/x", "/x/y.html", "/404", "/bridge/", "/bridge/other.html", "/bridge/action-bridge-2", "/index"]) {
    assert.equal(policyOf(path), "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'", path);
  }
  for (const path of ["/", "/index.html", "/runtime/sandbox-worker.js"]) assert.ok(!policyOf(path).includes(","), path);
  assert.match(policyOf("/"), /^default-src 'self'; script-src 'self';/);
  assert.equal(policyOf("/runtime/sandbox-worker.js"), "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'");
});

// BH-045
test("a link without a scheme is read as the web link it stands for", () => {
  for (const [value, host] of [
    ["www.degewo.de/immosuche", "www.degewo.de"], ["howoge.de/immobiliensuche", "howoge.de"], ["  WWW.HOWOGE.DE/A?b=c%20d&e#f ", "www.howoge.de"],
    ["degewo.de/", "degewo.de"], ["degewo.de?x", "degewo.de"], ["degewo.de#x", "degewo.de"], ["degewo.de./x", "degewo.de"],
  ]) {
    assert.deepEqual(readHost(value), { host, foreign: false, email: false }, value);
    assert.equal(check(value).answer, "official", value);
    assert.deepEqual(check(value), check("https://" + value.trim()), value);
  }
  assert.equal(check("evil.example/degewo.de").host, "evil.example");
  assert.equal(check("degewo.de.evil.example/degewo.de").answer, "not_listed");
  assert.equal(check("d" + code(0x435) + "gewo.de/x").answer, "not_listed");
  assert.equal(check("tenant.immomio.com/de/apply/1", "gesobau").answer, "named_by_company");
});

// BH-046
test("a link without a scheme is refused with an @, a %40, a port, a backslash, a space or a broken host", () => {
  for (const value of ["degewo.de/@evil.example", "degewo.de/%40evil.example", "degewo.de?to=x@evil.example", "degewo.de#%40", "x@degewo.de/", "evil.example%40degewo.de/",
    "degewo.de:443/x", "degewo.de" + BACK + "x", "degewo.de/a" + BACK + "b", "degewo.de/a b", "degewo.de/a" + code(9) + "b", "degewo.de/a" + code(0xff20) + "b",
    "//degewo.de/x", "/degewo.de", "degewo/x", "degewo.de../x", ".degewo.de/x", "1.2/x", "ftp:degewo.de/x", "javascript:degewo.de/x"]) {
    const answer = check(value);
    assert.deepEqual([answer.answer, answer.host, answer.sentence], ["unreadable", null, UNREAD], JSON.stringify(value));
  }
});

// BH-047
test("a value over 300 characters is told so, and a shorter one that cannot be read is told what to paste", () => {
  const link = "https://degewo.de/";
  assert.equal(check(link + "a".repeat(300 - link.length)).answer, "official");
  for (const value of [link + "a".repeat(301 - link.length), "degewo.de/" + "a".repeat(291), "mailto:a@degewo.de?cc=" + "b".repeat(300)]) {
    const answer = check(value);
    assert.deepEqual([answer.answer, answer.host, answer.sentence], ["unreadable", null, TOO_LONG]);
  }
  for (const value of ["", "hello", undefined, 5]) assert.equal(check(value).sentence, UNREAD);
});

const heading = (value, company) => /<h2>(.*?)<\/h2>/.exec(answerHtml(check(value, company), value))[1].replaceAll("&#39;", "'");

// BH-045
test("the heading over a company's address says whose it is, and the caution stays under it", () => {
  assert.equal(heading("info@degewo.de"), "This is one of degewo's own addresses");
  assert.match(answerHtml(check("info@degewo.de")), /That does not show that a message or an offer is real[.] A sender address can be forged[.]/);
  assert.equal(heading("tenant.immomio.com"), "GESOBAU's own site names this address");
  assert.equal(heading("inberlinwohnen.de"), "The sites of GESOBAU, Gewobag, HOWOGE, STADT UND LAND and WBM name this address");
  assert.equal(heading("howoge.de", "degewo"), "This address belongs to HOWOGE, not to degewo");
});

// BH-045
test("a mail address at a website that a company names is not headed as named itself", () => {
  assert.equal(heading("x@tenant.immomio.com"), "GESOBAU's own site names this website, not this mail address");
  assert.equal(heading("mailto:x@inberlinwohnen.de", "wbm"), "WBM's own site names this website, not this mail address");
});

// BH-049
test("the heading over an address that is not listed says what to do, not a verdict", () => {
  assert.equal(heading("evil.example"), "Ask the company before you reply");
});

// BH-046
test("a mail link to more than one address has a heading of its own", () => {
  assert.equal(heading("hello"), "We could not read this address");
  assert.equal(heading("a".repeat(301)), "We could not read this address");
  assert.equal(check("mailto:info@degewo.de?bcc=x@evil.example").sentence, MANY);
  assert.equal(heading("mailto:info@degewo.de?bcc=x@evil.example"), "This link writes to more than one address");
});
