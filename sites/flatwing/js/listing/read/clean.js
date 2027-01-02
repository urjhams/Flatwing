// Lane read: the cleaning of a text before it leaves the device (BH-171). Code only, no model.
import { thisFlat } from "../../read_input.js";

// A line that is a contact, a name or an advert goes whole.
const PRIVATE_LINE = /^\s*(?:(?:Ihre?|Your)\s+)?(?:Ansprechpartner(?:in)?|Kontakt|Contact|E-?Mail|Mail|Tel(?:efon)?|Mobil|Handy|Phone|Fax|Name|Anbieter(?:in)?|Vermieter(?:in)?|Landlord|Werbung|Anzeige|Advert(?:isement)?|Sponsored)\b\.?\s*:/i;
const GREETING = /^\s*(?:(?:Viele|Beste|Liebe|Herzliche|Freundliche|Mit (?:freundlichen|besten|herzlichen)) Grü(?:ß|ss)en?|MfG|(?:Kind|Best|Warm) regards|Best wishes)\b/i;
// Under a greeting stands the name: one to three words with capital letters and nothing else.
const NAME_ALONE = /^\s*(?:(?:Dr|Prof)\.\s+)*\p{Lu}[\p{L}.-]*(?:\s+\p{Lu}[\p{L}.-]*){0,2}\s*$/u;
const WITH_AT = /\S*@\S*/g;
// A phone number: it starts with + or 0 and has seven digits or more. ponytail: written with dots it is an area code or
// a country code and three digits or more after the first dot, so "01.02.2027" stays a date. Between two digits stand up to
// three of: a space (also a no-break one), / ( ) and a dash of any length, as in "030 - 123 45 67". "06/2027 – 12/2027" is a date.
const PHONE = /(?<![\d.,])(?:(?!\d{1,2}\/(?:19|20)\d\d(?!\d))(?:\+|0)\d(?:(?:[^\S\n]|[/()\u2010-\u2015-]){0,3}\d){5,}|\+\d{1,3}(?:\.\d{1,5})?\.\d{3,}(?:\.\d+)*|0[1-9]\d{1,4}\.\d{3,}(?:\.\d+)*)/g;
// A name inside a sentence, after one of the six words (D-086). Code cannot find a name that stands without one.
const NAMED = /(?<!\p{L})(Herrn?|Frau|Familie|Mrs|Mr|Ms)(?!\p{L})\.?(?:\s+(?:Dr|Prof)\.)*\s+\p{Lu}[\p{L}-]*(?:\s+\p{Lu}[\p{L}-]*)?/gu;

/** The description of the one flat, without names, contacts, adverts and other flats. Throws when the text is no text. */
export function clean(text) {
  if (typeof text !== "string") throw new TypeError("no text to clean");
  const lines = thisFlat(text).split("\n");
  const kept = [];
  for (let i = 0; i < lines.length; i++) {
    if (PRIVATE_LINE.test(lines[i])) continue;
    if (GREETING.test(lines[i])) { if (NAME_ALONE.test(lines[i + 1] ?? "")) i++; continue; }
    kept.push(lines[i].replace(WITH_AT, "").replace(PHONE, "").replace(NAMED, "$1"));
  }
  return kept.join("\n");
}

/** The second check: true while an email address or a phone number still stands in a text. */
export const hasContact = (text) => /@/.test(text) || new RegExp(PHONE.source).test(text);
