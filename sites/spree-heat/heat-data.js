// Spree Heat is an invented company and these are sample values.
// The page's assistant and the bridge both import this module. It touches no page, so a test calls it directly.

// A Map, so that words such as "constructor" name no building.
export const BUILDINGS = new Map([
  ["LH-1", { kind: "gas", heating: "running", since: null }],
  ["LH-7", { kind: "district heating", heating: "fault", since: "2026-12-22" }],
]);

/** A building code: letters, digits and hyphens. No space, so no sentence passes for one. */
const CODE = /^[A-Za-z0-9-]{1,20}$/;

/** Reads the building code from the request and nothing else. */
export function buildingStatus(request) {
  const building = request?.building;
  if (typeof building !== "string" || !CODE.test(building)) return { ok: false, reason: "Give one building code, such as LH-1." };
  const code = building.toUpperCase();
  const found = BUILDINGS.get(code);
  if (!found) return { building, known: false };
  return { building: code, known: true, ...found, by: "Spree Heat", as_of: new Date().toISOString().slice(0, 10) };
}

/** The read as both action modules register it. The bridge adds who else may call it. */
export const BUILDING_STATUS = {
  name: "building_status",
  description: "Read whether the heating works in one building that Spree Heat supplies: the kind of heating, running or fault, since when if there is a fault, and the date of the answer. known false means Spree Heat does not know that building. Changes nothing.",
  effect: "read",
  inputSchema: {
    type: "object",
    additionalProperties: false,
    required: ["building"],
    properties: {
      building: { type: "string", description: "One building code, such as LH-1." },
    },
  },
  execute: buildingStatus,
};
