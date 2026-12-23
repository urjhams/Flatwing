import { CHECK_UNIT } from "./card-data.js";
import { App } from "./page.js";
import { QUESTIONS } from "./questions.js";

export function registerActions(actions) {
  actions.register(CHECK_UNIT);
  actions.register({
    name: "make_card",
    description: "Make an answer card for the visitor's own flat listing, from its number and fixed answer codes. Call it only when the visitor asks. The browser shows the consent text and the visitor decides there; never ask for consent in the chat. Returns the code and end date; the page shows the private delete address. Returns ok false with a reason when refused.",
    effect: "irreversible",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["listing", "answers"],
      properties: {
        listing: { type: "string", minLength: 4, maxLength: 20, description: "The listing number." },
        answers: {
          type: "object",
          additionalProperties: false,
          description: "Only the questions the visitor answered.",
          properties: Object.fromEntries(Object.entries(QUESTIONS).map(([key, [label, options]]) => [key, { type: "string", enum: Object.keys(options), description: label }])),
        },
      },
    },
    execute: (args) => App.page.makeCard(args),
  });
}
