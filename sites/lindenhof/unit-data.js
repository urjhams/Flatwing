// Lindenhof Homes is an invented company and these are sample values.
// The page and the bridge both import this module. It touches no page, so a test calls it directly.

// A Map, so that words such as "constructor" name no flat.
const UNITS = new Map([
  ["WS-101", { building: "LH-1", bedroom: "street", floor: 2, pets: "one cat is fine, ask us before you bring a dog", viewings: "Thursday 7 January 17:30, Saturday 9 January 11:00" }],
]);

/** One answer per flat number, in the order asked. An unknown or malformed number is simply not known. */
export function checkUnits({ refs }) {
  const as_of = new Date().toISOString().slice(0, 10);
  return {
    units: refs.map(ref => UNITS.has(ref) ? { ref, known: true, ...UNITS.get(ref), as_of } : { ref, known: false }),
  };
}
