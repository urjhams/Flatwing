// What other agent sites may read. It returns only what Lindenhof says about its own flats,
// so any site may call it.
import { checkUnits } from "../unit-data.js";

export function registerActions(actions) {
  actions.register({
    name: "check_unit",
    description: "Read whether Lindenhof Homes manages each flat number, and for a flat it manages the building, bedroom side, floor, pet rule and viewing times. known false means it does not know that flat. Changes nothing. Call it once with all the flat numbers, before answering about any of them.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["refs"],
      properties: {
        refs: {
          type: "array",
          minItems: 1,
          maxItems: 8,
          items: { type: "string" },
          description: "One to eight flat numbers the visitor gave, such as WS-101.",
        },
      },
    },
    execute: checkUnits,
  });
}
