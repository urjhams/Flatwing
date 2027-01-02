// BH-316: the whole expected table shows on the running page. Every value comes from fixtures/expected_table.json.
import assert from "node:assert/strict";
import { test } from "../../../scripts/waiting.mjs";
import { day, eur } from "../js/ui/views/html.js";
import { action, soon, visit, words } from "./bh_26_page.mjs";
import { byId, element, EXPECTED, items, models, NOW, realLanes } from "./owner_page.mjs";

const SAMPLES = { "WS-101": "kreuzberg", "WS-102": "karlshorst", "WS-103": "marzahn" };
const OWNER_KINDS = ["landlord", "answers"];

test("BH-316 the whole expected table shows on the running page", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: NOW });
  const TODAY = new Date(NOW).toISOString().slice(0, 10);
  const calls = [], used = models();
  const lanes = await realLanes(calls, used);
  const { TEXTS } = await import("../js/ui/samples.js");
  const page = await visit(t, { lanes });
  const shown = () => page.byId("pages").innerHTML;
  const said = () => words(shown());
  const has = (part, where = said(), why = "") => assert.ok(where.includes(part), `${why} ${part}`);
  const lacks = (part, where = said(), why = "") => assert.ok(!where.includes(part), `${why} ${part}`);
  const toOwner = (from) => calls.slice(from).filter((c) => OWNER_KINDS.includes(c.kind));
  const yes = async () => (await page.click("consent-yes"), await soon());
  const lines = (ref, f) => EXPECTED.samples[ref][f].filter((l) => l.status !== "open");
  const claimAt = (quote) => items(shown()).find((li) => /data-result=/.test(li) && words(li).includes(quote)) ?? "";
  const paste = async (text) => {
    page.byId("reply").value = text;
    await page.press("read");
    await page.press("heard", "yes");
  };

  await page.press("samples");
  await page.search();

  for (const [ref, id] of Object.entries(SAMPLES)) {
    const sample = EXPECTED.samples[ref];
    for (const text of sample.text_holds) has(text, TEXTS[ref], ref);
    if (ref === "WS-101") assert.ok(TEXTS[ref].split("\n").includes(sample.text_holds[0]), "a line of its own");
    const first = calls.length;
    await page.press("open", id);
    await soon();

    // F1: the claim's exact words with its result word and its source.
    for (const { expect: e } of lines(ref, "F1")) {
      const entry = claimAt(e.quote);
      assert.ok(entry, `${ref} ${e.quote}`);
      has(e.page_says ?? e.result, words(entry), ref);
      if (e.kind === "rent") lacks("differs", words(entry), ref);
      for (const part of e.source_holds ?? (e.source ? [e.source] : [])) has(part, words(entry), ref);
      if (e.page_no_green_sign) assert.doesNotMatch(entry, /data-tone="good"/, ref);
      if (e.page_no_praise) assert.doesNotMatch(words(entry), /\b(good|fair|cheap|great)\b/i, ref);
    }

    // F4, before any paste.
    for (const { expect: e } of lines(ref, "F4").filter((l) => !l.expect.text)) {
      if (e.lines) {
        has("Too early to ask");
        const found = items(shown()).filter((li) => /data-early/.test(li));
        assert.equal(found.length, e.lines_count, ref);
        for (const line of e.lines) for (const part of [line.quote, line.says, line.file, String(line.page)]) has(part, words(found[0]), ref);
        for (const part of e.note_holds ?? []) has(part, said(), ref);
        if (e.noPraise) lacks("Go and see it", said(), ref);
      } else assert.doesNotMatch(shown(), /Too early to ask|data-early/, ref);
    }

    // F2.
    for (const { expect: e } of lines(ref, "F2")) {
      if (e.section_says) {
        assert.doesNotMatch(shown(), /id="ask-owner"/);
        has(e.section_says);
        const list = words(byId(shown(), "viewing-check"));
        has(e.list_title, list, ref);
        // The fixture says "See it"; on a flat with no agent the entry reads "When can I see it?" (BH-327).
        for (const part of e.list_holds) has(part.toLowerCase(), list.toLowerCase(), ref);
        assert.match(shown(), /id="reply"/);
      } else if (!e.asked_with) continue; // the pasted reply comes last
      else {
        const before = calls.length, asked = used.owner;
        if (e.offered) {
          const offer = items(byId(shown(), "offered")).find((li) => words(li).includes(e.offered.question)) ?? "";
          assert.ok(offer, `${ref} offers ${e.offered.question}`);
          for (const part of e.offered.why_holds) has(part, words(offer), ref);
          const dataset = Object.fromEntries([...offer.matchAll(/data-([\w-]+)="([^"]*)"/g)].map(([, k, v]) => [k, words(v)]));
          const button = { dataset, closest: (s) => (s === "[data-action]" ? button : null) };
          await page.fire("click", { target: button });
        } else {
          page.byId("owner-question").value = e.asked_with.question;
          await page.fire("submit", { target: page.byId("ask-owner"), preventDefault() {} });
        }
        assert.deepEqual(toOwner(before), [], "nothing before Send it");
        await yes();
        assert.deepEqual(toOwner(before).map((c) => [c.args.ref, c.args.question]), [[e.asked_with.ref, e.asked_with.question]]);
        if (e.spree_heat_got) assert.deepEqual(calls.slice(before).filter((c) => c.kind === "heat").map((c) => c.args), e.spree_heat_got);
        if (e.page_says) has(e.page_says, said(), ref);
        if (e.answer?.rule) has(e.answer.rule, said(), ref);
        if (e.answer?.answer) assert.match(said(), new RegExp(e.answer.answer === "yes if" ? "yes,? if" : `\\b${e.answer.answer}\\b`, "i"), ref);
        if (e.answer?.onward) has(e.answer.onward.by, said(), ref);
        for (const part of e.statement_holds ?? []) has(part, said(), ref);
        for (const part of [e.answer?.condition, e.answer?.by, e.answer?.as_of && day(TODAY)]) if (part) has(part, said(), ref);
        if (e.model_calls === 0) assert.equal(used.owner, asked, `${ref}: no model at the owner`);
      }
    }

    // F3: a button exactly at the claims with button: true.
    const f3 = lines(ref, "F3");
    assert.equal(action(shown(), "clear-up").length, f3.filter((l) => l.expect.button).length, `${ref} buttons`);
    for (const { expect: e } of f3.filter((l) => l.expect.button)) {
      assert.equal(action(claimAt(e.evidence.quote), "clear-up").length, 1, e.evidence.quote);
      const before = calls.length, asked = used.owner;
      await page.click("clear-up");
      assert.deepEqual(toOwner(before), [], "nothing before Send it");
      await yes();
      const [{ args }] = toOwner(before);
      for (const [key, value] of Object.entries(e.evidence)) assert.equal(args.claim[key], value, key);
      for (const part of e.evidence_data_holds ?? []) has(part, args.claim.data, ref);
      if (e.model_calls === 0) assert.equal(used.owner, asked, `${ref}: no model at the owner`);
      const both = words(element(shown(), /<section\b[^>]*data-statements/));
      if (e.page_says) {
        has(e.page_says, said(), ref);
        assert.equal(both, "", "no second statement");
      } else {
        for (const part of [e.evidence.quote, ...e.owner_statement_holds, e.owner.by, day(TODAY)]) has(part, both, ref);
        has(e.which_fits.replace(/^the /, ""), words(element(shown(), /<p\b[^>]*class="fits"/)), ref);
      }
    }

    // F5.
    for (const { expect: e } of lines(ref, "F5")) {
      if (e.button_pressed) {
        await page.press("register-papers");
        const before = calls.length;
        const group = { "not an EU citizen": "non_eu" }[e.button_pressed];
        await page.press("register-group", group);
        assert.equal(calls.length, before, "nothing before Send it");
        await yes();
        assert.deepEqual(calls.slice(before).map((c) => [c.kind, c.args.group, c.args.activity]), [["guide", e.sent_to_ankommen.group, e.sent_to_ankommen.activity]]);
        const list = said();
        const owner = list.lastIndexOf("From the owner"), you = list.indexOf("From you", owner);
        assert.ok(owner >= 0 && you > owner, "two groups");
        const fromOwner = list.slice(owner, you), fromYou = list.slice(you);
        has(e.owner_state, fromOwner, ref);
        for (const part of e.owner_state_holds ?? []) has(part === "TODAY" ? day(TODAY) : part, fromOwner, ref);
        for (const paper of e.from_the_owner) has(paper, fromOwner, ref);
        for (const paper of e.from_you) has(paper, fromYou, ref);
        has(e.deadline_text, fromYou, ref);
        has(day(e.checked), fromYou, ref);
        for (const url of e.sources_hold) has(url, shown(), ref);
        if (e.last_day === null) lacks("Last day to register", said(), ref);
      } else {
        const button = byId(shown(), "register-here");
        has(e.button ?? "Can I register here?", words(button), ref);
        // The table puts the question into "Check at the viewing". Lead ruling of 2 January, for Quân to confirm: it
        // stands once, under this entry, and the list does not repeat it.
        for (const part of e.list_holds ?? []) has(part, words(button), ref);
        for (const part of e.list_holds ?? []) lacks(part, words(byId(shown(), "viewing-check")), ref);
        if (e.sent_to_owner_keys) {
          const before = calls.length;
          await page.click("register-owner");
          await yes();
          const [{ args }] = toOwner(before);
          assert.deepEqual(Object.keys(args).filter((k) => k !== "domain").sort(), e.sent_to_owner_keys);
          for (const part of e.question_holds) has(part, args.question, ref);
          if (e.owner.rule) has(e.owner.rule, said(), ref);
          if (e.page_says) has(e.page_says, said(), ref);
        }
      }
    }

    // F6: the bar, the two figures of the official range, the position word, and "not known" for GUTHMANN.
    await page.click("rent-normal");
    const [bar, guthmann] = lines(ref, "F6").map((l) => l.expect);
    const marks = said();
    has(eur(bar.bar.eur_month), marks, ref);
    for (const mark of bar.marks) for (const part of [mark.name, String(mark.from), eur(mark.to), mark.source, mark.position]) has(part, marks, ref);
    has(bar.page_says, marks, ref);
    has(guthmann.marks_1.name, marks, ref);
    assert.match(marks, /not known/i, ref);
    lacks("differs", words(claimAt(lines(ref, "F1")[0].expect.quote)), ref);
    if (bar.page_no_green_sign) assert.ok(!items(shown()).some((li) => words(li).includes("official range") && li.includes('data-tone="good"')), ref);

    // On WS-103 the pasted reply is the last step.
    for (const { expect: e } of lines(ref, "F2").filter((l) => l.expect.text)) {
      assert.equal(e.text, sample.pasted_reply.text);
      await paste(e.text);
      const answered = words(byId(shown(), "owner-said"));
      for (const part of e.answer_holds) has(part === "TODAY" ? day(TODAY) : part, answered, ref);
      const list = words(byId(shown(), "viewing-check"));
      for (const part of e.list_no_longer_holds) lacks(part, list, ref);
      for (const part of e.list_still_holds) has(part, list, ref);
      for (const { expect: early } of lines(ref, "F4").filter((l) => l.expect.lines)) {
        has("Too early to ask");
        for (const line of early.lines) for (const part of [line.quote, line.says, line.file, String(line.page)]) has(part, said(), ref);
        if (early.noPraise) lacks("Go and see it", said(), ref);
      }
    }
    if (ref === "WS-103") assert.deepEqual(toOwner(first), [], "no request reaches any owner");
  }
});
