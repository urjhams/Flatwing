import { App } from "./page.js";
import { CHECK_UNIT, SLOTS, UNITS } from "./unit-data.js";

export function registerActions(actions) {
  actions.register(CHECK_UNIT);
  actions.register({
    name: "book_viewing",
    description: "Book a demo viewing of a flat. Call it only when the visitor asks, with a flat number and time from website_check_unit. The browser asks the visitor to confirm. Demo only: kept in this tab, nobody is told. Returns the booking, or ok false with a reason.",
    effect: "irreversible",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["ref", "slot"],
      properties: {
        ref: { type: "string", enum: Object.keys(UNITS), description: "The flat number." },
        slot: { type: "string", enum: SLOTS, description: "The viewing time." },
      },
    },
    execute: args => App.page.bookViewing(args),
  });
}
