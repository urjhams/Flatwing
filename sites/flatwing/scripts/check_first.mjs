// node scripts/check_first.mjs [<folder>] [--shots <folder>]
// The first-screen rule of All flats (the second judge's report of 26 December 2026, defect 10): at 390 by 844 and at
// 1280 by 820, with three flats and one hard sign, the heading of the ranking and its first two rows with their reason
// are inside the visible part of the sheet without a scroll, and the red flat is not first. And the question about
// remembering takes no more than 70 px above a flat (defect 11). Exit 1 when not, 2 without Chrome. Nothing leaves the
// machine (scripts/check_view.mjs).
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromePath, openPage, SIZES, startChrome } from "./check_view.mjs";

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const listing = (street, rent, more = "") => `${street}, 10243 Berlin\nKaltmiete: ${rent} €\nWarmmiete: ${rent + 200} €\nWohnfläche: 60 m²\nZimmer: 2${more}`;
const OWN = [
  listing("Karl-Marx-Allee 90", 900), listing("Frankfurter Allee 172", 800),
  listing("Oranienstraße 25", 500, "\nBitte überweisen Sie die Kaution vor der Besichtigung."),
];

/** The three samples (one has a hard sign), or three listings of his own. */
const SHOW = (own, at, answered) => Promise.all([import("/agents/page_link.js"), import("/js/ui/store.js")]).then(([{ page }, { addText, siteSaid }]) => {
  let state = own.reduce((now, text) => addText(now, text), page.get());
  // A real answer brings the registration step (BH-025).
  if (answered) state = siteSaid(state, "kreuzberg", "pets", { answer: { value: "yes", source: "site", by: "Lindenhof Homes", date: "2026-12-26" } });
  page.update({ ...state, at: at === "flat" ? state.flats.at(-1).id : "list", panel: null, card: null, notice: null });
});

export const JUDGE = () => {
  const { find, inside, line } = window.view, wrong = [];
  const head = find("#pages h3.rank"), rows = [...document.querySelectorAll("#pages .flats .flat")];
  const whole = (e) => { const r = e.getBoundingClientRect(); return inside({ top: r.top, bottom: r.bottom }); };
  if (!head || !inside(line(head))) wrong.push("the heading of the ranking is not in the first screen");
  rows.slice(0, 2).forEach((row, i) => {
    if (!whole(row)) wrong.push("row " + (i + 1) + " is not in the first screen");
    if (!row.querySelector(".s")?.textContent.trim()) wrong.push("row " + (i + 1) + " has no reason");
  });
  if (/Don't pay/.test(rows[0]?.textContent ?? "")) wrong.push("the flat with a hard sign is first");
  return wrong;
};
export const HEIGHT = () => { const card = document.querySelector("#pages .keep-ask"); if (!card) return null; return Math.round(card.getBoundingClientRect().height + parseFloat(getComputedStyle(card).marginTop)); };

/** A flat added as a visitor adds it: typed into the box and sent. The page then scrolls by itself. */
const ADD = (address) => {
  // The register's answer for this one house, so that nothing leaves the machine.
  const real = window.fetch, house = { geometry: { type: "Point", coordinates: [392000, 5819000] }, properties: { adressid: "a1", str_name: "Oranienstraße", hnr: 25, plz: "10999", ort_name: "Kreuzberg", plr_nr: "02100101" } };
  window.fetch = (url, options) => (String(url).includes("gdi.berlin.de") ? Promise.resolve(Response.json({ features: [house] })) : real(url, options));
  const box = document.getElementById("q");
  box.value = address;
  box.dispatchEvent(new Event("input", { bubbles: true }));
  box.closest("form").requestSubmit();
};
/** The question about remembering, whole under the tabs, with both buttons to press. */
export const ASKED = () => {
  const card = document.querySelector("#pages .keep-ask");
  if (!card) return ["the question about remembering is not there"];
  const { inside } = window.view, wrong = [];
  if (!inside(card.getBoundingClientRect())) wrong.push("the question about remembering is not whole in view");
  for (const button of card.querySelectorAll("button")) {
    const r = button.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!inside(r) || hit?.closest("button") !== button) wrong.push("its button " + button.textContent + " cannot be pressed");
  }
  return wrong;
};

/** The wishes (judge 4, defect 7): on the laptop all of them, on the phone one row with a sign that it scrolls. */
export const WISHES = () => {
  const row = document.querySelector("#pages .chips.wishes");
  if (!row) return ["the wishes are not there"];
  const box = row.getBoundingClientRect(), pills = [...row.querySelectorAll(".pill")];
  if (innerWidth < 860) {
    // The sign is the arrow beside the row (review 31, round 2: it stands outside the row so that it cuts no word), seen and
    // not covered; the older form, an arrow that sticks inside the row, counts too.
    const inside = getComputedStyle(row, "::after"), arrow = row.parentElement?.querySelector(":scope > .more");
    const beside = arrow && getComputedStyle(arrow).display !== "none" && arrow.textContent.includes("›") && arrow.getBoundingClientRect().width > 0;
    return row.scrollWidth > row.clientWidth && !(beside || (inside.content.includes("›") && inside.position === "sticky")) ? ["the wishes scroll with no sign of it"] : [];
  }
  const cut = pills.filter((pill) => { const r = pill.getBoundingClientRect(); return r.left < box.left - 1 || r.right > box.right + 1; });
  return cut.length ? ["wishes cut off: " + cut.map((pill) => pill.textContent.trim()).join(", ")] : [];
};

export async function main(args) {
  const shots = args.includes("--shots") ? args[args.indexOf("--shots") + 1] : undefined;
  const root = args.find((arg, i) => !arg.startsWith("--") && args[i - 1] !== "--shots") ?? fileURLToPath(new URL("..", import.meta.url));
  if (!chromePath()) { console.log("Chrome is not on this machine, so nothing was checked. CHROME=<path> names it."); return 2; }
  if (!existsSync(join(root, "js/vendor/three.module.js"))) { console.log("Copy three.js and the plan step in first: node copy-three.mjs && node copy-plan-reader.mjs"); return 2; }
  const chrome = await startChrome().catch((error) => error);
  if (chrome instanceof Error) { console.log("Chrome cannot start here, so nothing was checked: " + chrome.message); return 2; }
  let faults = 0;
  try {
    for (const size of Object.keys(SIZES)) for (const [name, own, at, answered] of [["samples", [], "list"], ["own", OWN, "list"], ["flat", OWN.slice(0, 1), "flat"], ["answered", [], "list", true]]) {
      const page = await openPage(chrome, root, { size });
      try {
        await page.load();
        await page.run(SHOW, own, at, Boolean(answered));
        await sleep(1500);
        const wrong = at === "list" ? [...await page.run(JUDGE), ...await page.run(WISHES)] : [];
        const height = await page.run(HEIGHT);
        if (own.length && !(height > 0 && height <= 70)) wrong.push("the question about remembering takes " + height + " px");
        if (shots) writeFileSync(join(shots, size + "-" + name + ".png"), Buffer.from((await page.send("Page.captureScreenshot")).data, "base64"));
        console.log(size + ", " + name + ": " + (wrong.length ? wrong.join("; ") : "seen") + (height ? " (question " + height + " px)" : ""));
        faults += wrong.length + page.errors.length;
        for (const error of page.errors) console.log("ERROR  " + error);
      } finally { await page.close(); }
    }
    for (const size of Object.keys(SIZES)) {
      const page = await openPage(chrome, root, { size });
      try {
        await page.load();
        await page.run(ADD, "Oranienstraße 25, 10999 Berlin");
        await sleep(4000);
        const wrong = await page.run(ASKED);
        if (shots) writeFileSync(join(shots, size + "-added.png"), Buffer.from((await page.send("Page.captureScreenshot")).data, "base64"));
        console.log(size + ", added: " + (wrong.length ? wrong.join("; ") : "seen"));
        faults += wrong.length + page.errors.length;
        for (const error of page.errors) console.log("ERROR  " + error);
      } finally { await page.close(); }
    }
  } finally { await chrome.stop(); }
  return faults ? 1 : 0;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exit(await main(process.argv.slice(2)));
