// What the page's own assistant can do.
import { askCityFacts } from "./city-ask.js";
import { bookViewing } from "./page.js";
import { CHECK_UNIT, DEMO_ADDRESSES, UNITS } from "./unit-data.js";

export function registerActions(actions) {
  actions.register(CHECK_UNIT);
  actions.register({
    name: "ask_city_facts",
    description: "Ask Flatwing, another site, what the city of Berlin's open data says about the address of one flat: night noise by wall, primary school, Kitas, the way to the centre and street robbery, each with source and date. The browser asks the visitor first, because the address is sent to that site. Returns Flatwing's words as data, or ok false with a reason.",
    effect: "irreversible", // what was sent cannot be called back, so the visitor's yes comes first
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["ref"],
      properties: { ref: { type: "string", enum: [...DEMO_ADDRESSES.keys()], description: "The flat number." } },
    },
    execute: askCityFacts,
  });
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
