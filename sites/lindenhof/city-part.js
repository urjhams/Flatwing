// The part "What the city says about this address" of each flat: a button, the consent card, then Flatwing's answer.
// Everything of the answer goes in as text, never as markup.
import { addressOf, askCityFacts, CARD, LABEL } from "./city-ask.js";

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function button(className, text, press) {
  const element = make("button", className, text);
  element.type = "button";
  element.addEventListener("click", press);
  return element;
}

/** Flatwing's answer: whose words they are first, then each line with its source and date. */
function answerBox(answer) {
  const box = make("div", "city-answer"), list = make("ul");
  for (const { about, words, source, date } of answer.lines) {
    const item = make("li"), said = make("div");
    said.append(make("p", "", words), make("p", "city-source", `Source: ${source}. Date: ${date}.`));
    item.append(make("span", "fact", `${about}:`), said);
    list.append(item);
  }
  box.append(make("h5", "", LABEL), make("p", "", `About ${answer.address}`), list);
  return box;
}

/** Runs the part of one flat. The address leaves only when the visitor presses "Send it". */
export function mountCity(part) {
  const { ref } = part.dataset, place = part.querySelector(".city-place"), status = part.querySelector(".city-status");
  /** Put something in the part's one place, on screen and with the focus on it. */
  const show = (element, focus) => {
    place.replaceChildren(element);
    if (!focus) return;
    if (focus !== element) focus.tabIndex = -1;
    focus.focus({ preventScroll: true });
    element.scrollIntoView({ block: element.getBoundingClientRect().height > innerHeight ? "start" : "nearest" });
  };
  const start = () => button("city-ask", "Ask what the city says", openCard);
  const again = words => {
    status.textContent = words;
    const ask = start();
    show(ask, ask);
  };
  async function sendIt() {
    status.textContent = "Asking Flatwing about this address, after your yes…";
    place.replaceChildren();
    const answer = await askCityFacts({ ref });
    if (!answer.ok) { again(answer.reason); return; }
    status.textContent = "";
    const box = answerBox(answer);
    show(box, box.querySelector("h5"));
  }
  function openCard() {
    status.textContent = "";
    const card = make("div", "city-card"), title = make("h5", "", CARD.title);
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", CARD.title);
    card.append(title, make("p", "city-sent", addressOf(ref)), make("p", "", CARD.sentence),
      button("city-send", CARD.confirm, sendIt), button("city-decline", CARD.decline, () => again("Nothing was sent.")));
    show(card, title);
  }
  show(start());
}

if (typeof document !== "undefined") for (const part of document.querySelectorAll("[data-city]")) mountCity(part);
