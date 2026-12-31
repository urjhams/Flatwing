// Waiting tests of the new start page (item 4). API: _preview-keep/phase/api-t5.md.
import assert from "node:assert/strict";
import { test } from "../../../scripts/waiting.mjs";
import { readFileSync } from "node:fs";
import { answer, createState, removeFlat, addText, listed, open, openAsk, startOver, undo } from "../js/ui/store.js";
import { startView } from "../js/ui/views/start.js";
import { flatView } from "../js/ui/views/flat.js";
import { listView } from "../js/ui/views/list.js";
import { ladderView } from "../js/ui/views/ladder.js";
import { allView } from "../js/ui/views/all.js";
import { settle } from "../js/settle.js";
import { action, buttons, LISTING, words } from "./bh_26_page.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const MESSAGE = /copy|Sehr geehrte|Guten Tag|Hallo|Viele Grüße|Ask the owner with this message/i;

test("BH-273 Answer as the owner yourself stands next to an owner's answer, and in the README", async () => {
  const { ownerAnswerView } = await import("../js/ui/views/owner_answer.js");
  const html = ownerAnswerView({ ref: "WS-101", known: true, answer: "yes", rule: "One cat is fine.", by: "Lindenhof Homes", as_of: "2026-12-31" });
  assert.deepEqual(action(html, "trial").map((b) => b.text), ["Answer as the owner yourself"]);
  const readme = read("../../README.md").replace(/\*\*/g, "");
  assert.ok(readme.includes("Answer as the owner yourself"));
  assert.match(readme, /^1\. .*Try three samples, then Search/m);
});

test("BH-274 no German message and no copy button for an owner, in a flat and in All flats, and no write tool", () => {
  const flat = open(createState(), "kreuzberg");
  const noAgent = openAsk(flat, { fact: "side" });
  const silent = openAsk(flat, { fact: "side", said: "Lindenhof Homes did not answer. Nothing changed." });
  for (const state of [noAgent, silent]) {
    const html = ladderView(state, state.flats.find((f) => f.id === "kreuzberg"));
    assert.doesNotMatch(words(html), MESSAGE);
    assert.doesNotMatch(html, /data-action="copy"/);
    assert.match(html, /<textarea id="reply"/, "a pasted reply is still read");
  }
  const all = allView({ ...createState(), at: "list", all: { fact: "side", fixed: true, cards: [], notes: [], sending: [] } });
  assert.ok(all, "premise: All flats shows the question");
  assert.doesNotMatch(words(all), /copy|by message|Message for/i);
  assert.doesNotMatch(all, /data-action="all-copy"/);
  for (const file of ["agents/site-actions.js", "agents/rent-actions.js", "agent-manifest.json", "flatwing.hocon"]) assert.doesNotMatch(read(file), /write_message["'`]|["'`]write_message/, `${file} names no write tool`);
});

test("BH-275 an open question stands under Check at the viewing until an answer comes, with nothing to send", () => {
  const list = (state) => flatView(state).match(/<section id="viewing-check"[\s\S]*?<\/section>/)?.[0] ?? "";
  const state = open(createState(), "kreuzberg");
  const before = list(state);
  assert.ok(words(before).startsWith("Check at the viewing"));
  assert.match(before, /data-fact="pets"/);
  assert.doesNotMatch(before, /<a\b|<button\b/);
  assert.doesNotMatch(words(before), MESSAGE);
  const answered = settle(state, { flat: "kreuzberg", fact: "pets", value: "yes", source: "site", by: "Lindenhof Homes", date: "2026-12-31" });
  assert.doesNotMatch(list(answered), /data-fact="pets"/);
});

test("BH-276 Start over is a small link at the end of All flats, with Undo, and leaves the AI key", (t) => {
  const kept = new Map([["nsweb-key", "invented"]]);
  const before = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) } });
  t.after(() => (before ? Object.defineProperty(globalThis, "sessionStorage", before) : delete globalThis.sessionStorage));
  const state = { ...addText(createState(), LISTING), at: "list" };
  const html = listView(state);
  const links = action(html, "restart");
  assert.deepEqual(links.map((b) => b.text), ["Start over"]);
  assert.match(links[0].attrs, /class="lnk"/);
  const last = buttons(html).filter((b) => !/forget|keep|"undo"/i.test(b.attrs)).at(-1);
  assert.equal(last.text, "Start over", "the last button of All flats, before what the device keeps");
  assert.doesNotMatch(startView({ ...state, at: null }), /data-action="restart"/);
  const cleared = startOver(state);
  assert.equal(kept.get("nsweb-key"), "invented");
  assert.equal(action(listView({ ...cleared, at: "list" }), "undo").length, 1);
  assert.deepEqual(listed(undo(cleared)).map((f) => f.id), listed(state).map((f) => f.id));
});

const won = () => answer(removeFlat(removeFlat(createState(), "karlshorst"), "marzahn"), "kreuzberg", { genuine: "yes", heating: "yes" }, "test");

test("BH-025 Go and see it shows the list Check at the viewing, and no second list", () => {
  const state = { ...won(), at: "list" };
  for (const html of [listView(state), flatView(open(state, "kreuzberg"))]) {
    assert.equal(words(html).split("Check at the viewing").length, 2, "the title, once");
    assert.doesNotMatch(words(html), /What to check there/);
    assert.match(words(html), /Pets allowed\?/, "the flat's open question stands in it");
  }
  assert.match(words(listView(state)), /Go and see it/);
});

test("BH-021 the way to the registration guide is step 2 of Can I register here?, and the old button is gone", () => {
  const state = { ...won(), at: "list" }, list = listView(state);
  assert.match(words(list), /Go and see it/, "premise");
  assert.doesNotMatch(list, /data-action="register"/);
  assert.doesNotMatch(words(list), /What do I need to register there\?|Moving in\?/);
  assert.match(flatView(open(state, "kreuzberg")), /data-action="register-papers"/);
});
