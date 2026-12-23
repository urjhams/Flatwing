import { checkUnits, SLOTS, UNITS } from "./unit-data.js";

/** The page's operations. The form and the assistant's actions call the same ones. */
class LindenhofPage {
  // Demo only: in memory, gone on reload.
  bookings = [];

  checkBooking({ ref, slot }) {
    if (!Object.hasOwn(UNITS, ref)) return { ok: false, field: "ref", reason: `Lindenhof Homes does not know ${ref}.` };
    if (!SLOTS.includes(slot)) return { ok: false, field: "slot", reason: `Viewings are ${UNITS[ref].viewings}.` };
    if (this.bookings.some(b => b.ref === ref && b.slot === slot)) return { ok: false, field: "slot", reason: "You already booked this viewing." };
    return { ok: true };
  }

  bookViewing({ ref, slot }) {
    const check = this.checkBooking({ ref, slot });
    if (!check.ok) return check;
    this.bookings.push({ ref, slot });
    document.querySelector("#booking-result").textContent = `Demo viewing booked: ${ref}, ${slot}.`;
    return { ok: true, ref, slot, demo: true };
  }

  render() {
    for (const { ref, building, bedroom, floor, pets, viewings, as_of } of checkUnits({ refs: Object.keys(UNITS) }).units) {
      const item = document.createElement("li");
      item.textContent = `${ref}: building ${building}, floor ${floor}, bedroom to the ${bedroom}, pets: ${pets}, viewings: ${viewings}. As of ${as_of}.`;
      document.querySelector("#flats").append(item);
    }
    const form = document.querySelector("#booking");
    form.elements.ref.append(...Object.keys(UNITS).map(ref => new Option(ref)));
    form.elements.slot.append(...SLOTS.map(slot => new Option(slot)));
    form.addEventListener("submit", event => {
      event.preventDefault();
      const args = { ref: form.elements.ref.value, slot: form.elements.slot.value };
      if (!confirm(`Book a demo viewing of ${args.ref}, ${args.slot}?`)) return;
      const result = this.bookViewing(args);
      if (!result.ok) document.querySelector("#booking-result").textContent = result.reason;
    });
  }
}

export class App {
  static page = new LindenhofPage();
}
App.page.render();
