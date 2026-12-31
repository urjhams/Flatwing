// Lane read: BH-177. readLink gets the directory's lines and fetches nothing.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "../../../../../scripts/waiting.mjs";

const DIRECTORY = JSON.parse(readFileSync(new URL("../../../data/directory.json", import.meta.url), "utf8"));

test("BH-177 a link to an owner's site with an agent is known, with its flat number", async (t) => {
  const { readLink } = await import("../../read_input.js");
  const fetch = t.mock.method(globalThis, "fetch", async () => { throw new Error("no site is fetched"); });
  const owner = DIRECTORY.find((line) => line.name === "Lindenhof Homes");
  for (const link of [`${owner.page}?flat=WS-101`, `https://${owner.domain}/?flat=WS-101`]) {
    const got = readLink(link, DIRECTORY);
    assert.equal(got.kind, "owner", link);
    assert.deepEqual(got.line, owner, link);
    assert.equal(got.ref, "WS-101", link);
  }
  assert.equal(readLink("https://www.immowelt.de/expose/123456", DIRECTORY).kind, "portal");
  assert.equal(readLink("https://example.org/?flat=WS-101", DIRECTORY).kind, "other");
  const guide = DIRECTORY.find((line) => line.kind === "guide");
  assert.notEqual(readLink(`${guide.page ?? `https://${guide.domain}/`}?flat=WS-101`, DIRECTORY).kind, "owner", "only a landlord's line is an owner");
  // A host that only looks like the owner's is not the owner.
  for (const host of new Set([owner.domain, new URL(owner.page).host])) {
    for (const link of [`https://${host}.evil.example/`, `https://evil-${host}/`, `https://www.${host}/`, `https://${host}@evil.example/`]) {
      assert.equal(readLink(`${link}?flat=WS-101`, DIRECTORY).kind, "other", link);
    }
  }
  assert.equal(fetch.mock.callCount(), 0);
});
