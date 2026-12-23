import { askOwner } from "./ask-owner.js";
import { getComparison } from "./page.js";

export function registerActions(actions) {
  actions.register({
    name: "get_comparison",
    description: "Read the flats on this page and the link to Lindenhof Homes' own page. Changes nothing. Call it before answering about the flats here.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: getComparison,
  });
  actions.register({
    name: "ask_owner",
    description: "Ask Lindenhof Homes whether it knows one flat, and for a flat it knows the building, bedroom side, floor, pet rule and viewing times. Sends only the flat number. Call it only when the visitor wants to ask the company. The browser asks the visitor first. Returns the facts with their date, or ok false with a reason.",
    effect: "irreversible",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["ref"],
      properties: { ref: { type: "string", enum: ["WS-101", "WS-102"], description: "The flat number, from website_get_comparison." } },
    },
    // The runtime's dialog (DIALOGS in site.js) has asked by now, so askOwner does not ask twice.
    execute: ({ ref }) => askOwner(ref, { allowed: true }),
  });
}
