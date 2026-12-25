// The two reads: what the desk knows about a company, and whether an address is one of theirs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkContact, getLandlordFacts, NAMES, UNOFFICIAL, NOT_LISTED } from "../desk.js";

const data = JSON.parse(readFileSync(new URL("../data/landlords.json", import.meta.url), "utf8"));
const check = (value, company) => checkContact(company === undefined ? { value } : { company, value });

// BH-050
test("the facts of a company come with sources, the unofficial sentence and its own flat search as next step", () => {
  const facts = getLandlordFacts({ company: "Stadt und Land" });
  assert.equal(facts.known, true);
  assert.equal(facts.name, "STADT UND LAND");
  assert.equal(facts.unofficial, "This desk is unofficial. It cannot know whether a flat exists or is free.");
  assert.equal(facts.unofficial, UNOFFICIAL);
  assert.equal(facts.next_step.url, "https://www.stadtundland.de/wohnungssuche");
  assert.equal(facts.date, "2026-12-25");
  assert.ok(facts.commission[0].source && facts.commission[0].date);
  assert.deepEqual(facts.money_before_viewing, []);
  assert.ok(facts.not_found.every(line => line.startsWith("We found no statement on its site, read on 25 December 2026")));
  assert.equal(getLandlordFacts({ company: "stadt-und-land" }).name, "STADT UND LAND");
});

// BH-050
test("an unknown company is not guessed", () => {
  for (const company of ["Vonovia", "constructor", "", undefined, 7, "x".repeat(5000)]) {
    assert.deepEqual(getLandlordFacts({ company }), { known: false, companies: NAMES, unofficial: UNOFFICIAL });
  }
  assert.deepEqual(check("degewo.de", "Vonovia"), { known: false, companies: NAMES, unofficial: UNOFFICIAL });
  assert.equal(NAMES.length, 6);
});

// BH-050
test("a caller that changes an answer changes nothing", () => {
  getLandlordFacts({ company: "degewo" }).domains[0].host = "evil.example";
  assert.equal(check("degewo.de").answer, "official");
});

// BH-045
test("every company's main host is official, for itself and for any of the six", () => {
  for (const company of data.companies) {
    const main = company.domains[0].host;
    const apex = main.replace(/^www[.]/, "");
    for (const value of [main, apex, "https://" + main + "/x?y=1", "info@" + apex, "portal." + apex]) {
      for (const asked of [company.id, "any", undefined]) {
        const answer = check(value, asked);
        assert.equal(answer.answer, "official", value);
        assert.deepEqual(answer.companies, [company.name], value);
      }
    }
  }
});

// BH-045
test("every host a company's site names is answered named_by_company, with what for", () => {
  for (const company of data.companies) {
    for (const third of company.third_party_hosts) {
      const answer = check("https://" + third.host + "/", company.name);
      assert.equal(answer.answer, "named_by_company", company.name + " " + third.host);
      assert.equal(answer.what_for, third.what_for);
      assert.ok(answer.sources.some(source => source.url === third.source), third.host);
    }
  }
  assert.equal(check("https://tenant.immomio.com/de/apply/1", "gesobau").answer, "named_by_company");
  assert.equal(check("immomio.com", "gesobau").answer, "not_listed");
  assert.equal(check("evil.tenant.immomio.com", "gesobau").answer, "not_listed");
  assert.equal(check("www.immobilienscout24.de", "howoge").answer, "named_by_company");
  assert.match(check("x@immobilienscout24.de", "howoge").sentence, /not this mail address/);
  const portal = check("inberlinwohnen.de");
  assert.equal(portal.answer, "named_by_company");
  assert.deepEqual(portal.companies, ["GESOBAU", "Gewobag", "HOWOGE", "STADT UND LAND", "WBM"]);
  const other = check("tenant.immomio.com", "degewo");
  assert.equal(other.answer, "not_listed");
  assert.deepEqual(other.also_named_by, ["GESOBAU"]);
});

// BH-045
test("a domain of another of the six is named", () => {
  const answer = check("https://www.howoge.de/x", "degewo");
  assert.equal(answer.answer, "another_company");
  assert.deepEqual(answer.companies, ["HOWOGE"]);
  assert.match(answer.sentence, /HOWOGE, not to degewo/);
  assert.equal(answer.contact_pages[0].company, "degewo");
});

// BH-046
test("a stranger's tricks do not pass as a company's address", () => {
  const backslash = String.fromCharCode(92);
  // A host that is read is not listed. With null the value has more than one reading, so it is unreadable.
  const traps = [
    ["https://degewo.de@evil.example", null],
    ["degewo.de@evil.example", "evil.example"],
    ["degewo.de@evil.example/login", null],
    ["https://evil.example" + backslash + "@degewo.de", null],
    ["evil.example" + backslash + "@degewo.de", null],
    ["evil.example/@degewo.de", null],
    ["https://evil.example/?u=https://degewo.de", "evil.example"],
    ["https://evil.example#@degewo.de", null],
    ["mailto:info@degewo.de.evil.example", "degewo.de.evil.example"],
    ["degewo.de.evil.example", "degewo.de.evil.example"],
    ["notdegewo.de", "notdegewo.de"],
    ["degewo.de-wohnen.example", "degewo.de-wohnen.example"],
    ["howoge-immo.de", "howoge-immo.de"],
  ];
  for (const [value, host] of traps) {
    const answer = check(value, "degewo");
    assert.equal(answer.answer, host ? "not_listed" : "unreadable", value);
    assert.equal(answer.host, host, value);
    if (host) assert.ok(answer.sentence.startsWith(NOT_LISTED), value);
  }
});

// BH-049
test("the exact not listed sentence", () => {
  assert.equal(NOT_LISTED, "This address is not on the company's own pages that we read. That is a reason to ask the company through its official contact page, not proof of anything.");
  assert.equal(check("evil.example").sentence, NOT_LISTED);
});

// BH-046
test("look-alike letters only look similar", () => {
  // The second letter of the first two is a Cyrillic one.
  for (const value of ["https://dеgewo.de", "info@dеgewo.de", "xn--dgewo-3ve.de", "www.xn--howge-9ve.de"]) {
    const answer = check(value);
    assert.equal(answer.answer, "not_listed", value);
    assert.match(answer.host, /xn--/, value);
    assert.match(answer.sentence, /only looks similar/, value);
  }
});

// BH-045
test("capitals, a trailing dot, a port and a path do not change the host", () => {
  for (const value of ["HTTPS://WWW.DEGEWO.DE:443/Immosuche", "degewo.de.", "Info@DeGeWo.de", "  https://www.degewo.de/immosuche  ", "mailto:info@degewo.de"]) {
    assert.equal(check(value, "degewo").answer, "official", value);
  }
  assert.equal(check("  www.degewo.de/immosuche  ", "degewo").answer, "official");
  assert.equal(check("mailto:info@degewo.de?subject=x", "degewo").answer, "unreadable");
});

// BH-046
test("what is no address is unreadable", () => {
  for (const value of ["", "degewo", "hello there.de", "javascript:alert(1)", "javascript://degewo.de/%0aalert(1)", "ftp://degewo.de",
    "data:text/html,degewo.de", "degewo.de..", ".degewo.de", "a..degewo.de", "info@", "info@degewo%2ede", "x@evil.example,y@degewo.de", "<y@degewo.de>",
    "info@degewo.de:25", "dege" + String.fromCharCode(8203) + "wo.de", "https://", "[::1]", undefined, null, 5, {}, ["degewo.de"]]) {
    const answer = check(value);
    assert.equal(answer.answer, "unreadable", String(value).slice(0, 60));
    assert.equal(answer.host, null);
  }
  assert.equal(check("https://degewo.de/" + "a".repeat(282)).answer, "official", "300 characters are read");
  assert.equal(check("https://degewo.de/" + "a".repeat(283)).answer, "unreadable", "301 are not");
});

// BH-050
test("every answer carries sources, the date, the contact pages and the unofficial sentence, and stays short", () => {
  const long = "a.".repeat(140) + "example";
  for (const value of ["degewo.de", "tenant.immomio.com", "inberlinwohnen.de", long, "nonsense"]) {
    for (const company of [undefined, "degewo", "gesobau"]) {
      const answer = check(value, company);
      assert.equal(answer.date, "2026-12-25");
      assert.equal(answer.unofficial, UNOFFICIAL);
      assert.ok(answer.sources.length && answer.sources.every(source => source.url.startsWith("https://") && source.date));
      assert.ok(answer.contact_pages.length && answer.contact_pages.every(page => page.url.startsWith("https://")));
      assert.ok(JSON.stringify(answer).length < 6000, value);
      assert.ok(!JSON.stringify(answer).includes(String.fromCharCode(8212)));
      assert.doesNotMatch(JSON.stringify(answer), /<[a-z]/);
    }
  }
  for (const name of NAMES) assert.ok(JSON.stringify(getLandlordFacts({ company: name })).length < 12000, name);
});

// BH-048
test("a check never fetches or opens what it was given", t => {
  let calls = 0;
  const real = globalThis.fetch;
  globalThis.fetch = () => { calls++; throw new Error("no"); };
  t.after(() => { globalThis.fetch = real; });
  check("https://evil.example/x");
  getLandlordFacts({ company: "wbm" });
  assert.equal(calls, 0);
  const source = readFileSync(new URL("../desk.js", import.meta.url), "utf8");
  for (const way of ["fetch(", "XMLHttpRequest", "WebSocket", "sendBeacon", "window.open", "localStorage", "document."]) assert.ok(!source.includes(way), way);
});
