// The link per flat: lindenhof's page opened with ?flat=WS-101. It touches no page, so a test calls it directly.
import { UNITS } from "./unit-data.js";

/** What the page says for the flat of its address. No `flat` in the address gives null. */
export function flatPage(url) {
  const ref = new URL(url).searchParams.get("flat")?.slice(0, 20);
  if (!ref) return null;
  const unit = UNITS.get(ref);
  if (!unit) return { ref, known: false, text: "Lindenhof does not know this flat." };
  return { ref, known: true, text: `Lindenhof Homes manages flat ${ref}.`, building: unit.building };
}
