// The speed tests of js/fit.js, in a file of their own (moved unchanged from fit.test.mjs).
import test from "node:test";
import assert from "node:assert/strict";
import { bestPair, bestTime, finishes } from "./timing.mjs";
import { readFileSync } from "node:fs";
import { checkListing } from "../js/fit.js";

const ws102 = readFileSync(new URL("./fixtures/listings/ws-102.txt", import.meta.url), "utf8");
const check = (text, more = {}) => checkListing({ text, ...more });

// Speed. The check runs in the page, so a pasted text must not freeze the tab. Growth is measured, not seconds: a quadratic
// read takes about 16 times as long for 4 times the text, a linear one about 4 times.

const long = (unit, length = 200000) => unit.repeat(Math.ceil(length / unit.length)).slice(0, length);
const HANG = 5000; // ms, generous: only a hang reaches it

for (const [name, unit] of [
  ["'1' on every line", "1\n"],
  ["'warmmiete' on every line", "warmmiete\n"],
  ["one long line without a space", "wohnung,hell,ruhig,"],
  ["'1.' repeated", "1."],
  ["ordinary listing text repeated", ws102 + "\n"],
]) {
  test(`speed: reading grows with the length, not with its square: ${name}`, () => {
    const [small, big] = [long(unit, 50000), long(unit)];
    const [best50, best200] = bestPair(check, small, big, HANG);
    assert.ok(best200 < HANG, `200,000 characters took ${Math.round(best200)} ms`);
    // Below 5 ms the clock measures noise, not growth.
    const ratio = best200 / Math.max(best50, 5);
    assert.ok(ratio < 8, `4 times the text took ${ratio.toFixed(1)} times as long: ${Math.round(best50)} ms, then ${Math.round(best200)} ms`);
  });
}

for (const [name, make] of [
  ["a long run of dots, then a letter", (n) => ".".repeat(n - 1) + "a"],
  ["a long run of dots", (n) => ".".repeat(n)],
  ["a long run of question marks", (n) => "?".repeat(n)],
  ["a long run of commas", (n) => ",".repeat(n)],
]) {
  test(`speed: reading grows with the length, not with its square: ${name}`, () => {
    const [small, big] = [make(50000), make(200000)];
    const read = (text) => assert.doesNotThrow(() => finishes("read({ text })", { read: checkListing, text }, HANG), `${text.length} characters did not finish in ${HANG} ms`);
    const [best50, best200] = bestPair(read, small, big);
    // Below 5 ms the clock measures noise, not growth.
    const ratio = best200 / Math.max(best50, 5);
    assert.ok(ratio < 8, `4 times the text took ${ratio.toFixed(1)} times as long: ${Math.round(best50)} ms, then ${Math.round(best200)} ms`);
  });
}

test("R2 200,000 characters without full stops do not hang", () => {
  const slow = [
    ["German prose with commas", long("die Wohnung ist hell und ruhig, ")],
    ["'keys send ' repeated", long("keys send ")],
    ["'wer ' repeated", long("wer ")],
    ["blank lines with a space", long(" \n")],
    ["50,000 newlines", "\n".repeat(50000)],
    ["lowercase chat lines", long("yes still free\n")],
  ].flatMap(([name, text]) => {
    const ms = Math.round(bestTime(() => check(text), HANG));
    return ms < HANG ? [] : [name + ": " + ms + " ms"];
  });
  assert.deepEqual(slow, []);
});
