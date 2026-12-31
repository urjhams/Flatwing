// BH-209 to BH-211: the link per flat, no street, and the owner's own viewing window.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "../../../scripts/waiting.mjs";
import { UNITS } from "../unit-data.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const html = () => read("../index.html").replace(/<!--[^]*?-->/g, " ");

test("BH-209 a link with a flat number confirms that flat", async () => {
  const { flatPage } = await import("../flat-link.js");
  const known = flatPage("https://lindenhof.example/?flat=WS-101");
  assert.equal(known.ref, "WS-101");
  assert.equal(known.known, true);
  assert.match(known.text, /WS-101/);
});

test("BH-209 a link with an unknown number says so and shows no building", async () => {
  const { flatPage } = await import("../flat-link.js");
  const unknown = flatPage("https://lindenhof.example/?flat=WS-999");
  assert.equal(unknown.known, false);
  assert.match(unknown.text, /Lindenhof does not know this flat/);
  assert.equal(unknown.building, undefined);
  assert.doesNotMatch(JSON.stringify(unknown), /LH-\d/);
});

// Passes today: no street is there now. It stays as a guard, and BH-210 is not on the waiting list.
test("BH-210 no street and no house number for a flat at Lindenhof", () => {
  const line = JSON.parse(read("../../flatwing/data/directory.json")).find((one) => one.name === "Lindenhof Homes");
  assert.ok(line, "Lindenhof's line is in the directory");
  const words = [JSON.stringify([...UNITS]), JSON.stringify(line), html()].join("\n");
  assert.doesNotMatch(words, /(straße|strasse|str\.|weg|platz|allee|damm|gasse|ufer|chaussee)\s*\d/i);
  assert.doesNotMatch(words, /"(street|address|houseNumber)"\s*:/i);
});

test("BH-211 the viewing window asks for the name and one contact, and nothing typed there is sent", async () => {
  const form = html().match(/<form\b[^>]*\bid="booking"[^>]*>([^]*?)<\/form>/)?.[1];
  assert.ok(form, "the page has its viewing window");
  const fields = [...form.matchAll(/<(?:input|select|textarea)\b[^>]*>/g)].map(([tag]) => ({
    name: tag.match(/\bname="([^"]*)"/)?.[1], thing: tag.match(/\bdata-thing="([^"]*)"/)?.[1],
  }));
  const personal = fields.filter((field) => !["ref", "slot"].includes(field.name));
  assert.deepEqual(personal.map((field) => field.name).sort(), ["contact", "name"]);
  const { mayAsk } = await import("../../flatwing/js/tasks/stages.js");
  for (const { name, thing } of personal) assert.equal(mayAsk("viewing", thing).answer, "allowed", `${name}: ${thing}`);
  assert.match(html(), /Flatwing does not see what is typed (here|there)/);
  assert.match(html(), /data-own-address[^>]*>[^<]*lindenhof/i, "the window shows its own address line");

  // The booking, with a stand-in for every way out of the page.
  const sent = [], typed = { ref: "WS-101", slot: UNITS.get("WS-101").viewings.split(", ")[0], name: "Test Person", contact: "person@example.invalid" };
  const elements = Object.fromEntries(Object.entries(typed).map(([key, value]) => [key, { value }]));
  let submit;
  const window = { elements, addEventListener: (_, handler) => { submit = handler; }, reset() {} };
  const result = { textContent: "" };
  const set = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  set("document", { querySelector: (selector) => ({ "#booking": window, "#booking-result": result })[selector] ?? null });
  set("confirm", () => true);
  set("fetch", async (...request) => { sent.push(request); return new Response("{}"); });
  set("navigator", { sendBeacon: (...request) => sent.push(request) });
  set("XMLHttpRequest", class { open(...request) { sent.push(request); } send(body) { sent.push([body]); } setRequestHeader() {} });
  await import("../page.js");
  await submit({ preventDefault() {} });
  assert.match(result.textContent, /WS-101/, "premise: the viewing was booked");
  const out = JSON.stringify(sent);
  assert.ok(!out.includes(typed.name) && !out.includes(typed.contact) && !/flatwing/i.test(out), out);
});
