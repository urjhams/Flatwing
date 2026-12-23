// Booking a viewing. The form and the assistant's action call the same functions.
// It is a demo: nothing is sent or stored.
import { UNITS } from "./unit-data.js";

export function checkBooking({ ref, slot }) {
  const unit = UNITS.get(ref);
  if (!unit) return { ok: false, reason: `Lindenhof Homes does not manage ${ref}.` };
  if (!unit.viewings.split(", ").includes(slot)) return { ok: false, reason: `Viewings of ${ref} are ${unit.viewings}.` };
  return { ok: true };
}

export function bookViewing({ ref, slot }) {
  const check = checkBooking({ ref, slot });
  if (!check.ok) return check;
  document.querySelector("#booking-result").textContent = `Demo viewing booked: ${ref}, ${slot}. Nobody was told.`;
  return { ok: true, ref, slot, demo: true };
}

const form = document.querySelector("#booking");
form.addEventListener("submit", event => {
  event.preventDefault();
  const args = { ref: form.elements.ref.value, slot: form.elements.slot.value };
  if (!confirm(`This is a demo, nothing real happens. Book a viewing of ${args.ref}, ${args.slot}?`)) return;
  const result = bookViewing(args);
  if (!result.ok) document.querySelector("#booking-result").textContent = result.reason;
});
