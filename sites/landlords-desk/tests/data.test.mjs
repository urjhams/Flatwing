// Every claim on this desk comes from a page of the company itself, or from the shared portal named as such.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const data = JSON.parse(readFileSync(new URL("../data/landlords.json", import.meta.url), "utf8"));
const bare = host => host.replace(/^www[.]/, "");
const within = (host, base) => host === base || host.endsWith("." + base);
const CLAIMS = ["commission", "money_before_viewing", "warnings", "applying"];
const EM_DASH = String.fromCharCode(8212);

// BH-050
test("the desk holds the six city-owned companies and says who read them, and when", () => {
  assert.deepEqual(data.companies.map(company => company.name), ["degewo", "GESOBAU", "Gewobag", "HOWOGE", "STADT UND LAND", "WBM"]);
  assert.equal(data.date, "2026-12-25");
  assert.equal(data.who_checked, "read by an automated reader on 2026-12-25, not confirmed by the company");
});

// BH-050
test("every claim has a date and a source on one of that company's own hosts, or on the shared portal named so", () => {
  for (const company of data.companies) {
    const own = company.domains.map(domain => bare(domain.host));
    const entries = [...company.domains, ...company.third_party_hosts, company.flat_search, company.contact,
      ...CLAIMS.flatMap(key => company[key])];
    for (const entry of entries) {
      const where = company.name + " " + JSON.stringify(entry);
      assert.equal(entry.date, data.date, where);
      const url = new URL(entry.source);
      assert.equal(url.protocol, "https:", where);
      assert.ok(own.some(base => within(url.hostname, base)), where);
    }
    for (const url of [company.flat_search.url, company.contact.page]) {
      assert.ok(own.some(base => within(new URL(url).hostname, base)), company.name + " " + url);
    }
    if (company.contact.email) assert.ok(own.includes(company.contact.email.split("@")[1]), company.name);
  }
  for (const claim of data.shared_portal.claims) {
    assert.ok(within(new URL(claim.source).hostname, "inberlinwohnen.de"), claim.source);
    assert.equal(claim.date, data.date);
  }
  const perCompany = JSON.stringify(data.companies);
  for (const claim of data.shared_portal.claims) assert.ok(!perCompany.includes(claim.source) && !perCompany.includes(claim.words), claim.source);
  assert.match(data.shared_portal.note, /not a statement by any of the six/i);
});

// BH-050
test("one short German quote per company at most, each with an English meaning", () => {
  for (const company of data.companies) {
    const quoted = CLAIMS.flatMap(key => company[key]).filter(claim => claim.quote);
    assert.equal(quoted.length, 1, company.name);
    assert.ok(quoted[0].meaning && quoted[0].quote.split(" ").length < 15, company.name);
  }
});

// BH-050
test("where nothing was found the desk says so and fills no gap", () => {
  for (const company of data.companies) {
    assert.ok(company.not_found.includes("which e-mail domains it writes from"), company.name);
  }
  const wbm = data.companies.find(company => company.id === "wbm");
  assert.deepEqual([wbm.commission, wbm.money_before_viewing], [[], []]);
});

// BH-050
test("what was not verified stays out, and there is no phone number and no em dash", () => {
  const text = JSON.stringify(data);
  for (const host of ["gewobe.de", "immosuche.degewo.de", "blog.degewo.de", "gesobauwohnen.de"]) assert.ok(!text.includes(host), host);
  assert.ok(!text.includes(EM_DASH));
  assert.doesNotMatch(text, /[(]030[)]|030[ /][0-9]|[+]49/);
});
