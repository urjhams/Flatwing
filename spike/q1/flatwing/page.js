import { askOwner } from "./ask-owner.js";
import { PARTNER } from "./partner-config.js";
import { askRegister } from "./ask-register.js";
import { askCard } from "./ask-card.js";

const FLATS = [
  { ref: "WS-101", district: "Kreuzberg", listing_names: "Lindenhof Homes" },
  { ref: "WS-102", district: "Karlshorst", listing_names: "Lindenhof Homes" },
  { ref: "WS-103", district: "Marzahn", listing_names: "a private owner" },
];

/** A small fixed state for the read action. */
export function getComparison() {
  return { flats: FLATS.map(flat => ({ ...flat })), lindenhof_page: new URL("./", PARTNER.network).href, note: "Sample listings, invented." };
}

for (const { ref, district, listing_names } of FLATS) {
  const item = document.createElement("li");
  item.textContent = `${ref}, ${district}. The listing names ${listing_names}.`;
  document.querySelector("#flats").append(item);
}
document.querySelector("#lindenhof-link").href = getComparison().lindenhof_page;
for (const button of document.querySelectorAll("button[data-ref]")) {
  button.addEventListener("click", () => askOwner(button.dataset.ref));
}
document.querySelector("#register-form").addEventListener("submit", event => {
  event.preventDefault();
  const { group, activity } = event.target.elements;
  askRegister(group.value, activity.value);
});
document.querySelector("#card-form").addEventListener("submit", event => {
  event.preventDefault();
  const { code, listing } = event.target.elements;
  askCard(code.value, listing.value);
});
