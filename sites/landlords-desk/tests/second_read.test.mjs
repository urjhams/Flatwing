// What the second reader's corrections of 25 December 2026 must keep true.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkContact, getLandlordFacts } from "../desk.js";
import { companiesHtml, portalHtml } from "../page.js";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const data = JSON.parse(read("data/landlords.json"));
const [degewo, , gewobag, howoge, stadtUndLand, wbm] = data.companies;
const words = markup => markup.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const NO_EMAIL = "No e-mail address for flat seekers in what we read.";

// BH-050
test("the second read's corrected wording is pinned in the data file", () => {
  assert.equal(degewo.money_before_viewing[1].words, "It says not to sign preliminary contracts and not to transfer money. On finding a successor tenant, it asks not to pay unreasonable compensation for taking over a tenant's property or similar.");
  assert.equal(gewobag.third_party_hosts[3].host, "immoscout24.de");
  assert.equal(gewobag.warnings[0].words, "It says it can happen from time to time that criminals send fake e-mails or put letters in its design into letterboxes. Check where a button, link or your reply would go, make no payments and give out no personal data.");
  assert.equal(howoge.contact.email, null);
  assert.equal(howoge.warnings[0].words, "It says a fake site called howoge-immo asks for an advance 'processing fee' through PayPal. If you have paid, contact the police at once. Suspicious cases can also be reported to compliance@howoge.de.");
  assert.equal(howoge.warnings[1].words, "It says it has information that people in a housing estate are trying to offer and rent flats in its name, that you should never pay go-betweens, and that only HOWOGE staff let its flats.");
  assert.equal(howoge.applying[0].words, "With the enquiry button on the listing. Selection is random and automatic, there is no waiting list, and household net income has to be at least three times the total rent.");
  assert.equal(stadtUndLand.third_party_hosts[1].what_for, "a link in its website footer labelled PlanNet; what it is for is not stated there");
  assert.equal(stadtUndLand.commission[0].quote, "Leisten Sie daher bitte keine Zahlungen an solche Personen");
  assert.equal(stadtUndLand.commission[0].meaning, "So please make no payments to such persons");
  assert.equal(wbm.contact.email, null);
});

// BH-050
test("without an e-mail address the page says so, and an address at the company's domain is judged by its host", () => {
  const cards = companiesHtml().split("<article ").slice(1);
  for (const [at, company] of [[3, howoge], [5, wbm]]) {
    assert.ok(cards[at].includes(NO_EMAIL), company.name);
    assert.ok(!cards[at].includes("mailto:"), company.name);
  }
  for (const [value, company] of [["kundenzentrum@howoge.de", "howoge"], ["info@wbm.de", "wbm"]]) {
    assert.equal(checkContact({ company, value }).answer, "official", value);
  }
});

// BH-045
test("both spellings of the portal are named by each company that names it", () => {
  for (const company of ["gesobau", "gewobag", "howoge"]) {
    for (const host of ["immoscout24.de", "immobilienscout24.de"]) {
      for (const value of [host, "https://www." + host + "/expose/1"]) {
        const answer = checkContact({ company, value });
        assert.equal(answer.answer, "named_by_company", company + " " + value);
        assert.equal(answer.sources.length, 1, company + " " + value);
      }
    }
  }
  assert.equal(checkContact({ value: "immoscout24.de" }).companies.length, 3);
  assert.deepEqual(checkContact({ company: "degewo", value: "immoscout24.de" }).also_named_by, ["GESOBAU", "Gewobag", "HOWOGE"]);
  assert.equal(checkContact({ company: "gewobag", value: "immoscout24.com" }).answer, "not_listed");
});

// BH-050
test("the portal's statements are never given as a company's own", () => {
  const cards = companiesHtml();
  for (const claim of data.shared_portal.claims) {
    assert.ok(!cards.includes(claim.source), claim.source);
    for (const company of data.companies) {
      assert.ok(!JSON.stringify({ ...getLandlordFacts({ company: company.name }), shared_portal_says: null }).includes(claim.source), company.name);
    }
  }
  assert.doesNotMatch(portalHtml(), /<article/);
  assert.match(read("index.html"), /<div id="companies">(?:(?!id="portal")[^])*<\/section>[^]*id="portal"/);
  assert.doesNotMatch(JSON.stringify(data) + portalHtml(), /BBU/);
});

// BH-050
test("where HOWOGE and the portal differ on instalments, the page shows both with their sources and picks none", () => {
  const worth = portalHtml().split("Worth knowing")[1] ?? "";
  const [{ statements }] = data.worth_knowing;
  assert.deepEqual(statements.map(each => each.by), ["HOWOGE", data.shared_portal.name]);
  assert.equal(statements[0].source, howoge.money_before_viewing[1].source);
  assert.equal(statements[1].source, data.shared_portal.claims[1].source);
  for (const each of statements) {
    assert.equal(each.date, data.date);
    assert.ok(words(worth).includes(each.words.replaceAll("'", "&#39;")), each.words);
    assert.ok(worth.includes('href="' + each.source + '"'), each.source);
  }
});

// BH-050
test("the first block and the data file say a second reader compared every statement", () => {
  assert.deepEqual(data.second_read, { date: "2026-12-25", by: "an automated second reader", result: "11 statements corrected" });
  const header = read("index.html").split("</header>")[0];
  assert.match(header, /<p class="first">[^<]*<\/p>\s*<p class="small">A second automated reader compared every statement with its source page on 25 December 2026[.] Mistakes are still possible: follow the source link[.]<\/p>/);
});
