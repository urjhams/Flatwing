// The company's flats and the one read over them. The page and the bridge both import this
// module. It touches no page, so it also works in the bridge's hidden frame.
export const UNITS = {
  "WS-101": { building: "LH-1", bedroom: "street", floor: 2, pets: "one cat is fine", viewings: "Tue and Thu 17:00" },
};
export const SLOTS = ["Tue 17:00", "Thu 17:00"];

// The runtime's schemas do not support "pattern", so the format is checked here.
const REF = /^[A-Z]{2}-[0-9]{3}$/;

/** Today as YYYY-MM-DD. This is the clock of the browser that runs it. */
function today() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, "0")).join("-");
}

export function checkUnits({ refs }) {
  if (!refs.every(ref => REF.test(ref))) {
    return { ok: false, field: "refs", reason: "Each flat number is two capital letters, a hyphen and three digits, such as WS-101." };
  }
  return {
    units: refs.map(ref => Object.hasOwn(UNITS, ref)
      ? { ref, known: true, ...UNITS[ref], as_of: today() }
      : { ref, known: false }),
  };
}

export const CHECK_UNIT = {
  name: "check_unit",
  description: "Read whether Lindenhof Homes manages each flat number, and for a flat it manages the building, bedroom side, floor, pet rule and viewing times. known false means it does not know that flat. Changes nothing. Call it before answering about any flat number.",
  effect: "read",
  inputSchema: {
    type: "object",
    additionalProperties: false,
    required: ["refs"],
    properties: {
      refs: {
        type: "array",
        minItems: 1,
        maxItems: 6,
        items: { type: "string", minLength: 6, maxLength: 6 },
        description: "One to six flat numbers the visitor gave, such as WS-101.",
      },
    },
  },
  execute: checkUnits,
};
