// The bar of the tour (../tour.js): Stop, one caption, a thin line that says how far it is, and at the end the way to the
// visitor's own address. The behaviour is in ../../../flows/tour.test.mjs.

/** Puts the bar first into the page, hidden: the keyboard reaches Stop before anything else. stop, start: what its buttons do. */
export function createBar(doc, { stop, start }) {
  const make = (tag, id, text) => Object.assign(doc.createElement(tag), { id, ...(text && { textContent: text }) });
  const element = make("div", "tour"), says = make("p", "tour-says"), line = make("i", "tour-line");
  const stopper = make("button", "tour-stop", "Stop"), starter = make("button", "tour-start", "Start with my address");
  element.setAttribute("aria-label", "Tour");
  element.setAttribute("role", "group");
  says.setAttribute("role", "status");
  line.setAttribute("aria-hidden", "true");
  stopper.addEventListener("click", stop);
  starter.addEventListener("click", start);
  element.append(stopper, says, starter, line);
  element.hidden = true;
  doc.body.prepend(element);
  const draw = (done, ms) => { line.style.setProperty("--done", String(done)); line.style.setProperty("--takes", `${ms}ms`); };
  /** Written only when it changes: a status is read out each time it is written. */
  const write = (text) => { if (says.textContent !== text) says.textContent = text; };
  const buttons = (over) => { stopper.hidden = over; starter.hidden = !over; };
  return {
    element,
    holds: (node) => element.contains(node),
    show() {
      buttons(false);
      draw(0, 0);
      element.hidden = false;
      stopper.focus({ preventScroll: true });
    },
    /** One caption. done: how far the tour is after it, 0 to 1. ms: how long the line takes to get there. */
    say(text, done, ms) {
      write(text);
      draw(done, ms);
    },
    end(text) {
      const held = doc.activeElement === stopper;
      write(text);
      draw(1, 300);
      buttons(true);
      if (held) starter.focus({ preventScroll: true });
    },
    hide() { element.hidden = true; },
  };
}
