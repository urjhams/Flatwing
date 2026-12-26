// The part "Check a Berlin address with Flatwing": the visitor types an address, then the consent card, then Flatwing's
// answer. It belongs to no flat: the flats here are invented, and the address is a real one.
// Everything of the answer goes in as text, never as markup.
import { askable, askCityFacts, CARD, LABEL, LONGEST_S } from "./city-ask.js";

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
  box.append(make("h3", "", LABEL), make("p", "", `About ${answer.address}`), list);
  return box;
}

/** Runs the part. The address leaves only when the visitor presses "Send it". */
export function mountCity(part) {
  const form = part.querySelector("form"), box = part.querySelector("input");
  const place = part.querySelector(".city-place"), status = part.querySelector(".city-status");
  let turn = 0; // an answer that comes after a newer question is dropped
  /** Put something in the part's one place, on screen and with the focus on its title. */
  const show = (element, title) => {
    place.replaceChildren(element);
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
    element.scrollIntoView({ block: element.getBoundingClientRect().height > innerHeight ? "start" : "nearest" });
  };
  const again = words => {
    status.textContent = words;
    place.replaceChildren();
    box.focus();
  };
  async function sendIt(address) {
    const mine = turn;
    status.textContent = `Asking Flatwing, after your yes, for night noise, the primary school, Kitas, the way to the centre and street robbery at this address. This takes at most ${LONGEST_S} seconds…`;
    place.replaceChildren();
    const answer = await askCityFacts({ address });
    if (mine !== turn) return;
    if (!answer.ok) { again(answer.reason); return; }
    status.textContent = "";
    const shown = answerBox(answer);
    show(shown, shown.querySelector("h3"));
  }
  form.addEventListener("submit", event => {
    event.preventDefault();
    turn += 1;
    const { address, reason } = askable(box.value);
    if (reason) { again(reason); return; }
    status.textContent = "";
    const card = make("div", "city-card"), title = make("h3", "", CARD.title);
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", CARD.title);
    card.append(title, make("p", "city-sent", address), make("p", "", CARD.sentence),
      button("city-send", CARD.confirm, () => sendIt(address)), button("city-decline", CARD.decline, () => again("Nothing was sent.")));
    show(card, title);
  });
}

if (typeof document !== "undefined") for (const part of document.querySelectorAll("[data-city]")) mountCity(part);
