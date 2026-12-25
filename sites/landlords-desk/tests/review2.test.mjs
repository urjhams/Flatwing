// Round 2 of the review of the desk: a value is read only when the whole of it is one host, one mailbox or one link.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkContact, getLandlordFacts, readHost } from "../desk.js";

const data = JSON.parse(readFileSync(new URL("../data/landlords.json", import.meta.url), "utf8"));
const check = (value, company = "any") => checkContact({ company, value });
const UNREAD = "We could not read this. Paste one address only: a domain (degewo.de), an e-mail address (name@degewo.de) or a link (https://www.degewo.de/...).";
const code = number => String.fromCharCode(number);
const BACK = code(92), CYRILLIC_E = code(0x435);
const unreadable = value => {
  const answer = check(value);
  assert.equal(answer.answer, "unreadable", JSON.stringify(value));
  assert.equal(answer.host, null, JSON.stringify(value));
  return answer;
};

// BH-046
test("a value that is also a mailbox somewhere else is not judged", () => {
  for (const value of ["www.degewo.de#@evil.example", "degewo.de/@evil.example", "degewo.de?@evil.example",
    "https://degewo.de/@evil.example", "https://degewo.de/?a=x@evil.example", "https://degewo.de/#@evil.example", "https://degewo.de/%40evil.example"]) {
    assert.equal(unreadable(value).sentence, UNREAD, value);
  }
});

// BH-045
test("the three shapes are read: a bare host, one mailbox and one web link", () => {
  for (const [value, email] of [
    ["degewo.de", false], ["www.degewo.de.", false], ["  WWW.degewo.DE ", false],
    ["info@degewo.de", true], ["a.b_c+d-1@degewo.de", true], ["mailto:info@degewo.de", true], ["MAILTO:Info@degewo.de.", true],
    ["https://degewo.de", false], ["http://www.degewo.de:8080/a/b?c=d%20e&f=g,h;i#j", false], ["https://degewo.de:65535", false], ["https://degewo.de./x", false],
  ]) {
    const read = readHost(value);
    assert.match(read?.host ?? "nothing read", /^(www[.])?degewo[.]de$/, value);
    assert.equal(read.email, email, value);
    assert.equal(check(value).answer, "official", value);
  }
});

// BH-046
test("anything beside the four shapes is unreadable", () => {
  for (const value of [
    "degewo.de:443", "//degewo.de", "dege_wo.de",
    "info%40degewo.de", "in/fo@degewo.de", "info@degewo.de/", "info@degewo.de?subject=x", "mailto:info@degewo.de?subject=x", "mailto:info@degewo.de?", "mailto:degewo.de",
    "https://x@degewo.de", "https://x:y@degewo.de", "https://@degewo.de", "https://degewo.de:", "https://degewo.de:123456", "https://degewo.de:65536",
    "https://degewo.de/a" + BACK + "b", "https://degewo.de/a b", "https://degewo.de/a" + code(1), "https:/degewo.de", "https:degewo.de", "https:///degewo.de",
    "https://degewo.de/" + code(0xff20) + "evil.example", "https://degewo.de&x", "https://1.2", "xn--.de",
  ]) assert.equal(unreadable(value).sentence, UNREAD, JSON.stringify(value));
});

// BH-046
test("a name with letters outside a to z is never official, not even below a company's own domain", () => {
  for (const value of ["d" + CYRILLIC_E + "gewo.de", "x@d" + CYRILLIC_E + "gewo.de", "https://d" + CYRILLIC_E + "gewo.de/x", "D" + CYRILLIC_E.toUpperCase() + "GEWO.de",
    CYRILLIC_E + ".degewo.de", "xn--dgewo-3ve.degewo.de", "https://xn--dgewo-3ve.degewo.de"]) {
    const answer = check(value);
    assert.equal(answer.answer, "not_listed", value);
    assert.match(answer.host, /xn--/, value);
    assert.match(answer.sentence, /only looks similar/, value);
  }
  // Wide letters, a wide dot and a soft hyphen turn into plain ones: no look-alike name is left to show.
  for (const value of [code(0xff44) + "egewo.de", "degewo" + code(0x3002) + "de", "dege" + code(0xad) + "wo.de"]) unreadable(value);
});

const EVIL = "evil.example";
const SEPARATORS = [
  "@", "#@", "/@", "?@", "%40", BACK + "@", ":@", ";@", " @", ",@", "&@", "=@", "@@", "/%40", "?%40", "#%40", "//@", "/x@", "?u=@", ":443@", ":443/@", ".@", "@.",
  "#", "/", "?", BACK, ":", ";", ",", " ", "&", "%", "%2f", "%2e", "%00", "%0a", "<", ">", "\"", "'", "(", ")", "[", "]", "|", "!", "$", "*", "~", "..", ".", "-", "_", "+",
  code(9), code(10), code(13), code(0), code(0xa0), code(0x200b), code(0x202e), code(0xff20), code(0xff0f), code(0x3002), "@" + code(0x200b), "?to=x@", "?cc=x@", "@@" + BACK,
];
const quoted = text => text.replace(/[.]/g, "[.]");
/** Whether the whole value is one of the four shapes for a name in the list. Written apart from desk.js on purpose. */
function isShapeFor(names, below, value) {
  const bases = names.map(host => quoted(host.replace(/^www[.]/, ""))).join("|");
  const name = (below ? "(?:[a-z0-9-]+[.])*" : "(?:www[.])?") + "(?:" + bases + ")[.]?";
  return [
    "^" + name + "$",
    "^[a-z0-9._+-]+@" + name + "$",
    "^https?://" + name + "(?::[0-9]{1,5})?(?:[/?#][!-?A-\\[\\]-~]*)?$",
    "^" + name + "[/?#][!-?A-\\[\\]-~]*$",
  ].some(shape => new RegExp(shape).test(value)) && !value.includes("%40");
}

// BH-046
test("PROPERTY: no way of joining a company's host and another host passes as the company's", t => {
  const hosts = data.companies.flatMap(company => [
    // A name below any of a company's domains is that company's. A third party's host counts only as named.
    ...company.domains.flatMap(({ host }) => [host, host.replace(/^www[.]/, "")]).map(host => [host, company.domains.map(each => each.host), true]),
    ...company.third_party_hosts.map(({ host }) => [host, [host], false]),
  ]);
  const wrong = [];
  let built = 0, passed = 0, linksBuilt = 0, linksPassed = 0;
  const passes = value => {
    const { answer } = check(value);
    if (answer !== "official" && answer !== "named_by_company") return 0;
    if (!isShapeFor(names, below, value)) wrong.push(JSON.stringify(value) + " " + answer);
    return 1;
  };
  let names, below, host;
  for ([host, names, below] of hosts) {
    for (const separator of SEPARATORS) {
      const pair = [host + separator + EVIL, EVIL + separator + host];
      for (const value of [...pair, ...pair.map(each => "https://" + each)]) {
        built++;
        passed += passes(value);
      }
      // The same pairs behind the start of a path, a query or a fragment: a link with and without its scheme.
      for (const start of ["/", "/a/", "?u=", "#"]) {
        const links = [host + start + separator + EVIL, EVIL + start + separator + host, host + separator + EVIL + start, EVIL + separator + host + start];
        for (const value of [...links, ...links.map(each => "https://" + each)]) {
          linksBuilt++;
          linksPassed += passes(value);
        }
      }
    }
  }
  t.diagnostic(built + " values built, " + passed + " of them truly at the company's host");
  t.diagnostic(linksBuilt + " links built, " + linksPassed + " of them truly at the company's host, " + wrong.length + " wrong in all");
  assert.ok(linksPassed > 0 && linksPassed < linksBuilt / 3, "links at the company's host pass, the rest do not: " + linksPassed);
  assert.ok(SEPARATORS.length >= 40 && new Set(SEPARATORS).size === SEPARATORS.length);
  assert.ok(passed > 0 && passed < built / 10, "the real shapes pass, and they are few: " + passed);
  assert.deepEqual(wrong, []);
});

// BH-045
test("an answer cites the page that names the matched domain, not the company's first one", () => {
  for (const [host, company, source] of [
    ["berlin.gesobau.de", "gesobau", "https://www.gesobau.de/mieterservice/gesobau-app/"],
    ["esq.howoge.de", "howoge", "https://www.howoge.de/fragen-und-antworten.html"],
  ]) {
    for (const value of [host, "https://" + host + "/x", "x@" + host, "a." + host]) {
      assert.deepEqual(check(value, company).sources.map(each => each.url), [source], value);
      const other = check(value, "degewo");
      assert.equal(other.answer, "another_company", value);
      assert.deepEqual(other.sources.map(each => each.url), [source, "https://www.degewo.de/impressum"], value);
    }
  }
  assert.equal(check("www.gesobau.de").sources[0].url, "https://www.gesobau.de/impressum/");
  assert.equal(check("portal.gesobau.de").sources[0].url, "https://www.gesobau.de/impressum/");
});

// BH-045
test("the exact words of an official answer, for a host and for a mailbox", () => {
  assert.equal(check("www.degewo.de").sentence, "www.degewo.de is on degewo's own domain. That does not show that a message or an offer is real.");
  assert.equal(check("info@degewo.de").sentence, "degewo.de is on degewo's own domain. That does not show that a message or an offer is real. A sender address can be forged.");
});

// BH-050
test("where no statement about a payment before a viewing was found, the desk says so", () => {
  const empty = data.companies.filter(company => !company.money_before_viewing.length);
  assert.deepEqual(empty.map(company => company.name), ["STADT UND LAND", "WBM"]);
  for (const { name } of empty) {
    const lines = getLandlordFacts({ company: name }).not_found;
    assert.ok(lines.some(line => /^We found no statement on its site, read on 25 December 2026: a payment before a viewing/.test(line)), name);
  }
});
