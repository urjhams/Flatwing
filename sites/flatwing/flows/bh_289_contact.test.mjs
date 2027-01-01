// Waiting tests of the new start page (item 4). API: _preview-keep/phase/api-t5.md.
import assert from "node:assert/strict";
import { test } from "../../../scripts/waiting.mjs";
import { createState, addText, open, openAdd } from "../js/ui/store.js";
import { startView, FREE_OFFER, refusedView } from "../js/ui/views/start.js";
import { flatView } from "../js/ui/views/flat.js";
import { listView } from "../js/ui/views/list.js";
import { askForm } from "../js/ui/views/all.js";
import { addView } from "../js/ui/views/add.js";
import { write } from "../js/keep.js";
import { LISTING, words } from "./bh_26_page.mjs";

const CONTACT = /e-?mail|\bphone\b|telefon|your name|full name|first name|last name|type="(email|tel)"|autocomplete="(name|email|tel)/i;

test("BH-289 no view has a field for a name, an email or a phone number, and nothing kept holds one", async () => {
  const { putInBox } = await import("../js/ui/rows.js");
  const { rowView } = await import("../js/ui/views/rows.js");
  const { ownerAnswerView } = await import("../js/ui/views/owner_answer.js");
  const state = { ...addText(putInBox(createState(), LISTING), LISTING), at: null };
  const views = [
    startView(state), flatView(open(state, "kreuzberg")), listView({ ...state, at: "list" }), askForm(), addView(openAdd(open(state, "kreuzberg"))),
    FREE_OFFER, refusedView("Refused.", true), ...state.rows.map(rowView),
    ownerAnswerView({ ref: "WS-101", known: true, answer: "no", rule: "No.", question: "Which day?", by: "Lindenhof Homes", as_of: "2026-12-31" }),
  ];
  for (const html of views) {
    for (const field of html.match(/<(input|textarea|select)\b[^>]*>|<label\b[\s\S]*?<\/label>/g) ?? []) assert.doesNotMatch(field, CONTACT);
  }
  assert.doesNotMatch(JSON.stringify(write(state, { today: "2026-12-31" })), /"(e_?mail|phone|tel|contact|visitor_?name|your_?name)":/i);
});
