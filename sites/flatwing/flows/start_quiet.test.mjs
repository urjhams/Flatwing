// With a consent card open, its "Send it" is the one amber button: Search is drawn quiet (views/start.js).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createState } from "../js/ui/store.js";
import { askOwner, putInBox } from "../js/ui/rows.js";
import { startView } from "../js/ui/views/start.js";

const directory = JSON.parse(readFileSync(new URL("../data/directory.json", import.meta.url), "utf8"));
const search = (state) => /<button class="([^"]*)" id="go"/.exec(startView(state))[1].split(" ");

test("Search is quiet while a card is open, and amber otherwise", () => {
  const state = putInBox(createState(), "https://lindenhof-2zx.pages.dev/?flat=WS-101", { directory });
  assert.deepEqual(search(state), ["go"]);
  assert.deepEqual(search(askOwner(state, state.rows[0].owner.domain, "a site")), ["go", "q"]);
  assert.match(readFileSync(new URL("../styles/page.css", import.meta.url), "utf8"), /\.drop \.go\.q\{[^}]*background:var\(--fill\)/);
});
