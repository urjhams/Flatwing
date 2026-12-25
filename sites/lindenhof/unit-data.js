// Lindenhof Homes is an invented company and these are sample values.
// The page and the bridge both import this module. It touches no page, so a test calls it directly.

// A Map, so that words such as "constructor" name no flat.
export const UNITS = new Map([
  ["WS-101", { building: "LH-1", bedroom: "street", floor: 2, pets: "one cat is fine, ask us before you bring a dog", viewings: "Thursday 7 January 17:30, Saturday 9 January 11:00", built: 1895 }], // built: demo data, in the years of the block
]);

/**
 * The address that the city is asked about for a flat. The flat is invented and the house is real, so the page says beside it
 * that the address is only lent for the demo. It stands apart from UNITS: check_unit tells no other site an address.
 */
export const DEMO_ADDRESSES = new Map([["WS-101", "Oranienstraße 25, 10999 Berlin"]]);

/** One answer per flat number, in the order asked. An unknown or malformed number is simply not known. */
export function checkUnits({ refs }) {
  const as_of = new Date().toISOString().slice(0, 10);
  return {
    units: refs.map(ref => UNITS.has(ref) ? { ref, known: true, ...UNITS.get(ref), as_of } : { ref, known: false }),
  };
}

/** The read as both action modules register it. The bridge adds who else may call it. */
export const CHECK_UNIT = {
  name: "check_unit",
  description: "Read whether Lindenhof Homes manages each flat number, and for a flat it manages the building, bedroom side, floor, pet rule, viewing times and year built. known false means it does not know that flat. Changes nothing. Call it once with all the flat numbers, before answering about any of them.",
  effect: "read",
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
};
