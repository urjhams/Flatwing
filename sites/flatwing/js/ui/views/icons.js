// The icons of the flat screen: the paths of prototype/icons.js that the page uses (the site cannot import from prototype/).
const P = {
  play: "M8 5.5v13l11-6.5z",
  trash: "M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13",
  chat: "M4 5h16v11H11l-5 4v-4H4z",
  moon: "M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5",
  train: "M7 4h10a2 2 0 0 1 2 2v9a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V6a2 2 0 0 1 2-2zM5 11h14M9 14.5h.01M15 14.5h.01M8 21l1.5-3M16 21l-1.5-3",
  cart: "M3 4h2.5l2 11h10l2-8H6.5M9 19.5h.01M16 19.5h.01",
  child: "M12 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM12 8v7M7 11h10M9 21l3-6 3 6",
  shield: "M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z",
  house: "M4 11l8-7 8 7v9H4zM10 20v-6h4v6",
  bed: "M3 18v-7M3 14h18v4M21 14v-1a3 3 0 0 0-3-3h-7v4M7 11.500h.01",
  paw: "M12 12c-3 0-5 3-5 5.200 0 1.600 1.200 2.300 2.500 2.300 1 0 1.600-.5 2.500-.5s1.500.5 2.500.5c1.300 0 2.500-.7 2.500-2.300C17 15 15 12 12 12zM6 9.500v1M9.500 5.500v1.500M14.500 5.500v1.500M18 9.500v1",
  cal: "M5 6h14v14H5zM5 10h14M9 4v3M15 4v3",
  tree: "M12 21v-7M12 14c-4 0-6-2-6-5a6 6 0 0 1 12 0c0 3-2 5-6 5z",
  coins: "M4 7c0-1.700 3.600-3 8-3s8 1.300 8 3-3.600 3-8 3-8-1.300-8-3zM4 7v5c0 1.700 3.600 3 8 3s8-1.300 8-3V7M4 12v5c0 1.700 3.600 3 8 3s8-1.300 8-3v-5",
  plan: "M4 4h16v16H4zM4 12h7M11 4v5M11 15v5M15 12h5",
  sliders: "M4 8h10M18 8h2M16 6v4M4 16h2M10 16h10M8 14v4",
  up: "M12 19V5M6 11l6-6 6 6",
  range: "M3 9v6M21 9v6M3 12h18M14 6v12",
  flame: "M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 1-3-1-5 1-9z",
};
// The one cross: every panel closes with it (the × of the night panel), and a hard sign stands behind it.
const CROSS = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>`;
export const icon = (name) => name === "no" ? CROSS : `<svg width="23" height="23" viewBox="0 0 24 24" fill="${name === "play" ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[name]}"/></svg>`;
