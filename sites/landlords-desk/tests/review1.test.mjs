// Round 1 of the review of the desk: an address that writes somewhere else is never called a company's own.
import test from "node:test";
import assert from "node:assert/strict";
import { checkContact } from "../desk.js";

const MANY = "A link that writes to more than one address cannot be judged.";
const check = value => checkContact({ company: "degewo", value });
const code = number => String.fromCharCode(number);
const TAB = code(9), NEWLINE = code(10), BACK = code(92);
const unreadable = value => {
  const answer = check(value);
  assert.equal(answer.answer, "unreadable", value);
  assert.equal(answer.host, null, value);
  return answer;
};

// BH-046
test("a mail link that writes to more than one address is not judged, and says why", () => {
  for (const value of [
    "mailto:info@degewo.de?to=scam@evil.example",
    "mailto:info@degewo.de?cc=scam@evil.example",
    "mailto:info@degewo.de?bcc=scam@evil.example",
    "mailto:scam@evil.example%2Cinfo@degewo.de",
    "mailto:scam@evil.example,info@degewo.de",
    "mailto:scam@evil.example;info@degewo.de",
    "mailto:scam%40evil.example,info@degewo.de",
    "MAILTO:info@degewo.de?BCC=scam@evil.example",
    "mailto:info@degewo.de?subject=x&to=scam%40evil.example",
    "mailto:info@degewo.de?%74o=scam@evil.example",
    "mailto:info@degewo.de?subject=x&amp;cc=scam@evil.example",
    "mailto:info@degewo.de?from=a",
  ]) assert.equal(unreadable(value).sentence, MANY, value);
});

// BH-046
test("an e-mail value with a second @, a separator or anything hidden is never official", () => {
  for (const value of [
    "scam@evil.example@degewo.de",
    "a@degewo.de@evil.example",
    "scam%40evil.example@degewo.de",
    "scam@evil.example%40degewo.de",
    "scam@evil.example%2Cinfo@degewo.de",
    "info@degewo.de?to=scam@evil.example",
    "info@degewo.de?bcc=scam%40evil.example",
    "info@degewo.de#scam@evil.example",
    "info@degewo.de/@evil.example",
    "info" + TAB + "@degewo.de",
    "info@degewo.de" + NEWLINE + "scam@evil.example",
    "mailto:info@degewo.de%09",
    "mailto:info@degewo.de?subject=a%0ABcc:scam",
    "mailto:info@degewo.de?subject=a%20b",
    "mailto:info@degewo.de?subject=100%25",
    "mailto:info@degewo.de?subject=%zz",
    "mailto:info@degewo.de??to=scam@evil.example",
    "mailto:info@degewo.de?subject=a?b",
    "mailto:info@degewo.de?body=scam@evil.example",
    "mailto:info@degewo.de?body=scam%40evil.example",
    "mailto:info@degewo.de#x",
    "mailto://info@degewo.de",
    "mailto:info@degewo.de%3Fto=scam",
    "info@degewo.de%2F.evil.example",
    code(0x456) + "nfo@degewo.de",
    "scam" + code(0xff20) + "evil.example@degewo.de",
    "@degewo.de",
    "info@degewo",
  ]) unreadable(value);
});

// BH-045
test("an ordinary address is read, and one that is encoded or has a subject or a body is not", () => {
  for (const value of ["info@degewo.de", "mailto:info@degewo.de"]) assert.equal(check(value).answer, "official", value);
  for (const value of ["info%40degewo.de", "mailto:info%40degewo.de", "mailto:info@degewo.de?subject=x&body=y", "mailto:info@degewo.de?Subject=x", "mailto:info@degewo.de?"]) {
    assert.match(unreadable(value).sentence, /^We could not read this[.] Paste one address only: /, value);
  }
});

// BH-046
test("a link that two readers would take to different places is never official", () => {
  for (const value of [
    "https://degewo.de" + BACK + "@evil.example",
    "degewo.de" + BACK + "@evil.example",
    "https://degewo.de" + BACK + "evil.example",
    "//scam@evil.example@degewo.de",
    "https://scam@evil.example@degewo.de",
    "https://evil.example,@degewo.de",
    "https://evil.example%2f@degewo.de",
    "https://evil.example%2f.degewo.de",
    "https://degewo%2ede",
    "https://degewo.de%2eevil.example",
    "https://degewo.de" + TAB + "@evil.example",
    "https://degewo.de /@evil.example",
    "https://evil.example" + NEWLINE + ".degewo.de",
    "https://degewo.de:evil.example",
  ]) unreadable(value);
});

// BH-046
test("a link to another host is read as that host, and with an @ or a backslash in it not at all", () => {
  for (const value of [
    "https://evil.example#degewo.de",
    "https://evil.example?degewo.de",
    "https://evil.example:00443/degewo.de",
  ]) {
    const answer = check(value);
    assert.equal(answer.answer, "not_listed", value);
    assert.equal(answer.host, "evil.example", value);
  }
  for (const value of [
    "https://www.degewo.de:000443@evil.example",
    "https://evil.example:000443/@degewo.de",
    "https://evil.example/a@degewo.de",
    "https://evil.example?@degewo.de",
    "//evil.example",
    "//evil.example/@degewo.de",
    "https://evil.example" + BACK + "@degewo.de",
    "//degewo.de", "https://degewo.de:000443/x#@evil.example", "https://degewo.de/a" + BACK + "b",
  ]) unreadable(value);
});
