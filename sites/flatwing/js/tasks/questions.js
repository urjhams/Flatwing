import { notReady, readyDate } from "../read_input.js";

// The questions offered on a flat (BH-233, BH-243, BH-345). Its input is the reference, the listing's text and the
// claims, never a wish of the visitor. Not async: the flat's view calls it while it draws.
export const ASKS = {
  size: "What is the exact living area?", rooms: "How many rooms does the flat have?", floor: "Which floor is the flat on?",
  rent: "How is the cold rent worked out?", heating: "What kind of heating does the flat have?", "year built": "When was the building built?",
  balcony: "Does the flat have a balcony?", quiet: "How quiet is the flat at night?", sun: "How much sun does the flat get?",
  way: "How far is the next stop?", nearby: "What is near the house?", pets: "Are pets allowed?",
};
export const HEATING = "Does the heating work?";
export const GENUINE = "Really on offer?";
const READY = "Will the house be ready on that date?";
const WHY = { differs: "The data says something else.", ask: "The data cannot show it." };

const says = (claim) => `The listing says "${String(claim.quote).replace(/\s*\n\s*/g, " ")}".`;
/** A heating claim to ask that was held against the block's figure: the city knows only the block. */
const isHeating = (claim) => claim.kind === "heating" && claim.result === "ask" && Boolean(claim.source);

// ponytail: only claims give questions, and no claim is about the viewing, so a viewing time in the text needs no check here.
/** A house that is not ready yet gets one question (BH-392), with the listing's own words. */
function ready(text = "") {
  const date = readyDate(text);
  // An old house that is free from a later day is built already: the question is for new houses (addition 3, part G).
  if (!notReady(date) || +/Baujahr\s*:?\s*((?:19|20)\d\d)/i.exec(text)?.[1] < 2025) return [];
  const line = text.split("\n").find((one) => readyDate(one) === date) ?? "";
  return [{ question: READY, why: `The listing says "${line.trim()}".` }];
}

/** At most three, and the ready question. all: every open one, for the count. */
export function offeredQuestions({ text, claims = [], offer, all = false } = {}) {
  const open = claims.filter((claim) => claim?.quote && claim.kind !== "asks for" && claim.source !== "your wish" && WHY[claim.result]);
  const heat = open.find(isHeating);
  const entries = ["differs", "ask"].flatMap((result) => open.filter((claim) => claim.result === result && !isHeating(claim)))
    .map((claim) => ({ question: ASKS[claim.kind] ?? "Is this right?", why: `${says(claim)} ${WHY[claim.result]}` }))
    .filter((entry, at, all) => all.findIndex((one) => one.question === entry.question) === at);
  const signs = offer?.open ? offer.signs || 0 : 0;
  const genuine = offer?.open && {
    question: GENUINE, why: signs ? `Doesn't fit. ${signs} odd thing${signs === 1 ? "" : "s"}` : "A listing cannot show this about itself.", fact: "genuine",
  };
  const fromClaims = [
    ...entries.slice(0, all ? entries.length : 3 - (heat ? 1 : 0) - (genuine ? 1 : 0)),
    ...(heat ? [{ question: HEATING, why: `${says(heat)} The city's data knows only the block.` }] : []),
  ];
  return [...(genuine ? (signs ? [genuine, ...fromClaims] : [...fromClaims, genuine]) : fromClaims), ...ready(text)];
}
