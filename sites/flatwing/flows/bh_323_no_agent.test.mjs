// BH-323: WS-103 gives F1, F4, F5, F6 and a pasted reply, and no request goes to any owner.
import assert from "node:assert/strict";
import { test } from "../../../scripts/waiting.mjs";
import { readFileSync } from "node:fs";
import { day, eur } from "../js/ui/views/html.js";
import { soon, visit, words } from "./bh_26_page.mjs";
import { byId, element, EXPECTED, items, models, NOW, realLanes } from "./owner_page.mjs";

const sites = JSON.parse(readFileSync(new URL("../data/directory.json", import.meta.url), "utf8"));
const OWNER_HOSTS = sites.filter((l) => l.kind === "landlord" || l.kind === "answers").flatMap((l) => [l.domain, new URL(l.page).host]);

test("BH-323 WS-103 gives F1, F4, F5, F6 and a pasted reply with no request to any owner", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: NOW });
  const TODAY = day("2026-12-31");
  const calls = [], used = models();
  const lanes = await realLanes(calls, used);
  const page = await visit(t, { lanes });
  const shown = () => page.byId("pages").innerHTML;
  const said = () => words(shown());
  const cards = () => words(element(page.all(), /<h3\b[^>]*>(?=Ask )/));
  const seen = [];
  const note = () => cards() && seen.push(cards());
  const paste = async (text) => {
    page.byId("reply").value = text;
    await page.press("read");
    await page.press("heard", "yes");
    note();
  };

  await page.press("samples");
  await page.search();
  await page.press("open", "marzahn");
  await soon();
  const claims = items(shown()).filter((li) => /data-result=/.test(li)).map(words);
  assert.ok(claims.some((c) => c.includes("Kaltmiete: 450 €")));
  for (const claim of claims) assert.match(claim, /fits|differs|ask|too early|not allowed|official range|rent limit|year built/i, claim);
  await page.click("rent-normal");
  assert.ok(said().includes(eur(450)));
  assert.ok(said().includes("official range"));
  note();

  assert.ok(words(byId(shown(), "register-here")).includes("not asked yet"));
  assert.ok(words(byId(shown(), "register-here")).includes("Wohnungsgeberbestätigung"));
  assert.ok(!words(byId(shown(), "viewing-check")).includes("Wohnungsgeberbestätigung"));
  const before = { ...used };
  await page.press("register-papers");
  await page.press("register-group", "non_eu");
  page.byId("move-in").value = "2027-02-01";
  note();
  assert.deepEqual(calls, [], "nothing before Send it");
  await page.click("consent-yes");
  await soon();
  assert.deepEqual(calls.map((c) => [c.kind, c.args]), [["guide", { step: "anmeldung", group: "non_eu", activity: "other" }]]);
  assert.deepEqual(used, before, "step 2 calls no model");
  for (const part of ["From the owner", "From you", "Last day to register: 15 Feb 2027", ...EXPECTED.ankommen_tool_recorded.answer.documents.map((d) => d.en)]) assert.ok(said().includes(part), part);

  await paste("Haustiere sind erlaubt.");
  const answered = words(byId(shown(), "owner-said"));
  for (const part of ["Pets", "from the owner's reply", TODAY]) assert.ok(answered.includes(part), part);
  assert.ok(!words(byId(shown(), "viewing-check")).includes("Pets allowed?"));
  await paste("Bitte schicken Sie vorab eine Kopie Ihres Personalausweises.");
  assert.ok(said().includes("Too early to ask"));
  assert.ok(said().includes("Not allowed at a viewing. The guidance names no later stage for it."));
  await paste("Ja, die Wohnungsgeberbestätigung unterschreibe ich.");
  for (const part of ["signs it", "from the owner's reply"]) assert.ok(words(byId(shown(), "register-here")).includes(part), part);
  assert.ok(said().slice(said().lastIndexOf("From the owner")).includes("signs it"));

  assert.ok(seen.length, "a card was shown");
  for (const title of seen) assert.equal(title, "Ask the Ankommen registration guide?");
  assert.deepEqual(calls.map((c) => c.kind), ["guide"], "the owner's site and the answers site are never called");
  for (const url of page.fetched) assert.ok(!OWNER_HOSTS.includes(new URL(url, "https://flatwing.example/").host), url);
});
