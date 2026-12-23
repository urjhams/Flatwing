// What the page's own assistant can do.
import { bookViewing } from "./page.js";
import { CHECK_UNIT, UNITS } from "./unit-data.js";

export function registerActions(actions) {
  actions.register(CHECK_UNIT);
  actions.register({
    name: "book_viewing",
    description: "Book a demo viewing of a flat. Call it only when the visitor asks, with a flat number and a time from website_check_unit. The browser asks the visitor to confirm. Demo only: nothing is stored and nobody is told. Returns the booking, or ok false with a reason.",
    effect: "irreversible",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["ref", "slot"],
      properties: {
        ref: { type: "string", enum: [...UNITS.keys()], description: "The flat number." },
        slot: { type: "string", enum: [...UNITS.values()].flatMap(unit => unit.viewings.split(", ")), description: "The viewing time." },
      },
    },
    execute: bookViewing,
  });
}
