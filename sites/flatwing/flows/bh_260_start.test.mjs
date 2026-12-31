// Waiting tests of the new start page (item 4). API: _preview-keep/phase/api-t5.md.
import assert from "node:assert/strict";
import { test } from "../../../scripts/waiting.mjs";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createState, addText, startOver } from "../js/ui/store.js";
import { startView, BUILDERS } from "../js/ui/views/start.js";
import { action, buttons, LISTING, visit, words } from "./bh_26_page.mjs";

const SITE = new URL("../", import.meta.url);
const own = (n) => Array.from({ length: n }, (_, i) => LISTING.replace("Allee 90", `Allee ${90 + 2 * i}`)).reduce((s, text) => ({ ...addText(s, text), at: null }), createState());
/** index.html and every text file under these folders of the site. */
const pageFiles = (...dirs) => ["index.html", ...dirs.flatMap((dir) => readdirSync(new URL(`${dir}/`, SITE), { recursive: true }).filter((f) => /\.(js|mjs|json|html|css)$/.test(f)).map((f) => `${dir}/${f}`))];
const form = (html) => html.match(/<form id="ask-bar"[\s\S]*?<\/form>/)?.[0] ?? "";
const more = (html) => html.match(/<details id="more"[\s\S]*?<\/details>/)?.[0] ?? "";

test("BH-260 the start page shows headline, line, box, reading line, samples and More, and the old things are gone", () => {
  const html = startView(createState(), { modelReads: false });
  const inOrder = ["Flatwing", "Drop in the flats you saved.", "I fly to each building, check what the listing says, and ask what only the owner knows.", 'id="q"', "The listing is read in your browser.", "Try three samples", 'id="more"'];
  let from = 0;
  for (const part of inOrder) {
    const at = html.indexOf(part, from);
    assert.ok(at >= 0, `${part} stands after what is before it`);
    from = at + part.length;
  }
  assert.match(words(html), /No listing at hand\? Try three samples/);
  const later = startView(startOver(own(1)), { modelReads: false });
  for (const page of [html, later]) {
    for (const gone of ["One of these windows is yours.", "Show me in 30 seconds", "Try it as the owner", "Start over"]) assert.ok(!words(page).includes(gone), `"${gone}" is gone`);
    assert.doesNotMatch(page, /data-id="(kreuzberg|karlshorst|marzahn)"|data-action="(tour|restart|trial)"/);
  }
  const js = readdirSync(new URL("js/", SITE), { recursive: true }).filter((f) => f.endsWith(".js"));
  for (const file of js) assert.doesNotMatch(readFileSync(new URL(`js/${file}`, SITE), "utf8"), /(from\s*|import\s*\(\s*)["'][^"']*\/tour\.js["']/, `js/${file} loads no tour`);
  assert.ok(!existsSync(new URL("data/baked/tour.json", SITE)), "tour.json is gone");
  assert.ok(existsSync(new URL("flows/fixtures/recorded_address.json", SITE)), "the recorded address lives on as a fixture");
  for (const file of pageFiles("js", "agents")) assert.doesNotMatch(readFileSync(new URL(file, SITE), "utf8"), /tour\.json|recorded_address/, file);
});

test("BH-261 the box has a label and a button for each width, the placeholder and Search", () => {
  // BH-257: without libtiff's licence no label names a photo.
  const pictures = existsSync(new URL("licences/readers/libtiff.txt", SITE));
  const box = form(startView(createState()));
  const marked = (width) => [...box.matchAll(new RegExp(`<(\\w+)[^>]*class="[^"]*\\b${width}\\b[^"]*"[^>]*>([\\s\\S]*?)</\\1>`, "g"))].map((m) => words(m[2]));
  assert.ok(marked("wide").includes("Drop PDFs here, or paste a link, the text or an address"), "laptop label");
  assert.ok(marked("narrow").includes("Paste a link, the text or an address"), "phone label");
  assert.ok(marked("wide").includes("Choose files"), "laptop button");
  assert.ok(marked("narrow").includes(pictures ? "PDF or photo" : "PDF"), "phone button");
  assert.match(box, /<textarea\b[^>]*placeholder="One or several"/);
  assert.ok(buttons(box).some((b) => b.text === "Search"), "Search stands inside the box");
});

test("BH-262 a file dropped on the page outside the box becomes a row", async (t) => {
  const page = await visit(t);
  assert.doesNotMatch(page.byId("land").innerHTML, /data-row=/, "premise: no row");
  let stopped = false;
  const file = { name: "expose.pdf", type: "application/pdf", size: 8, arrayBuffer: async () => new ArrayBuffer(8) };
  const event = { target: page.body, dataTransfer: { files: [file], types: ["Files"] }, preventDefault: () => (stopped = true) };
  await page.fire("dragover", event);
  await page.fire("drop", event);
  assert.equal(page.byId("land").innerHTML.match(/data-row=/g)?.length, 1, "one row");
  assert.ok(stopped, "the browser does not open the file itself");
});

test("BH-263 a browser that holds flats gets one row Continue with your flats, the samples do not count", () => {
  const row = (state) => action(startView(state), "list").filter((b) => b.text.startsWith("Continue"));
  assert.deepEqual(row(own(3)).map((b) => b.text), ["Continue with your 3 flats"]);
  assert.deepEqual(row(own(1)).map((b) => b.text), ["Continue with your 1 flat"]);
  assert.doesNotMatch(words(startView(createState())), /Continue with/);
});

test("BH-264 the line about the AI model says what is really sent", async () => {
  const off = words(startView(createState(), { modelReads: false }));
  const on = words(startView(createState(), { modelReads: true }));
  const sent = "An AI model reads the text of the listing. Contact details are taken out first.";
  assert.ok(off.includes("The listing is read in your browser.") && !off.includes("An AI model reads"));
  assert.ok(on.includes(sent) && !on.includes("The listing is read in your browser."));
  assert.ok(!on.includes("Names, emails and phone numbers"));
  const { MODEL_READS } = await import("../js/listing/read/read_listing.js");
  assert.equal(words(startView(createState())), MODEL_READS ? on : off, "the default is the one switch");
  for (const file of pageFiles("js/ui", "agents")) assert.doesNotMatch(readFileSync(new URL(file, SITE), "utf8"), /modelReads\s*:/, `${file} sets no value by hand`);
});

test("BH-265 More holds the key, Clear my data and the builders link, and nothing else", () => {
  const html = more(startView(own(1)));
  assert.ok(html, "there is More");
  assert.match(words(html.match(/<summary[\s\S]*?<\/summary>/)[0]), /^More\b/);
  assert.equal(html.match(/<details/g).length, 1, "no second fold");
  assert.match(html, /data-agent-check="key"/);
  assert.match(words(html), /own AI key/i);
  assert.equal(buttons(html).length, 2, "Save and Clear");
  assert.ok(buttons(html).some((b) => b.text === "Clear my data on this device"));
  assert.equal(html.match(/<a\b/g)?.length, 1);
  assert.ok(html.includes(`href="${BUILDERS.url}"`));
});

test("BH-277 the organisers' marks and ids stand on the box, on Search and in More", () => {
  const html = startView(createState());
  assert.match(html, /<textarea\b(?=[^>]*id="q")(?=[^>]*data-agent-check="input")/);
  const go = buttons(html).find((b) => /id="go"/.test(b.attrs));
  assert.ok(go, "#go");
  assert.match(go.attrs, /data-agent-check="send"/);
  assert.equal(go.text, "Search");
  assert.match(words(more(html).match(/<summary[\s\S]*?<\/summary>/)?.[0] ?? ""), /settings/);
  assert.match(more(html), /data-agent-check="key"/);
  assert.match(more(html), /data-agent-check="key-save"/);
  assert.doesNotMatch(more(html), /data-agent-check="start"/, "a mark start is never hidden in More");
});
