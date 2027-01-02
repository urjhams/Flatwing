// Lane "L-folds", part "parts" (ORDER-PARTS.md C): "A browser test opens every panel in every state (sample, added flat,
// no plan, plan read, night) at 390x844, 320x568 and 1280x800. It fails when two controls that are not one group are
// closer than 8 px, when anything overlaps, when a control has less than 44 px to press, or when a panel closes with
// something other than the ×." And "Contrast at least 4.5 to 1 for text and 3 to 1 for the edge of a field."
// From part B: fields 48 px high, 17 px text, radius 16, a number right-aligned; a button has only the fill; no blue
// action text; selected is black; closed rows 48 px with one arrow; one amber button.
// One group is what stands in one [role=group], [role=radiogroup], .sw or .seg. A link inside a sentence is not a control.
// A screen added later (plan-page, furniture) joins PANELS or STATES.
// RED until the style sheets and controls use the parts of styles/parts.css. Headless Chrome, so run it outside a
// sandbox: without it every test is skipped and says why.
import { after, before } from "node:test";
import test, { atSize } from "./browser_part_test.mjs";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { chromePath, openPage, startChrome } from "../scripts/check_view.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const LIMIT = { timeout: 180_000 };
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const SIZES = [[390, 844], [320, 568], [1280, 800]];
const PANELS = ["night", "sun", "rooms", "work", "safety", "food", "kids", "green", "money", "rent", "offer", "ask"];
// invented listing
const LISTING = "Anbieter: degewo\nKaltmiete: 900 €\nWohnfläche: 60 m²\nZimmer: 2\nEtage: 3. OG\nFernwärme";
const STATES = [
  { name: "sample, plan read", added: false },
  { name: "added flat, no plan", added: true },
  { name: "added flat, plan read", added: true, plan: true },
  { name: "sample, night", added: false, night: true },
  { name: "added flat, night", added: true, night: true },
  { name: "sample with a hard sign", added: false, id: "karlshorst" },
  { name: "added flat, only the address", added: true, bare: true },
];

/** Puts the tour's address with its recorded figures and a listing into the page. Its id. */
const ADD = (listing, plan) => Promise.all([import("/agents/page_link.js"), import("/js/ui/store.js"), import("/js/ui/plan.js"), import("/js/world/sample_flat.js"), fetch("/recorded_address.json").then((r) => r.json())]).then(([{ page }, store, plans, sample, record]) => {
  let state = store.addText(page.get(), record.address.label.split(",")[0]);
  const id = state.waiting;
  state = store.learned(store.found(state, id, [record.address]), id, record.facts, false, new Date().toISOString().slice(0, 10));
  if (listing) state = store.addText(state, listing, { attach: id });
  if (plan) state = plans.takePlan(state, id, sample.KREUZBERG_FLAT);
  page.update({ ...state, keep: { ...state.keep, later: true } });
  return id;
});
const SHOW = (at, panel) => Promise.all([import("/agents/page_link.js"), import("/js/ui/store.js")]).then(([{ page }, store]) => {
  const state = { ...page.get(), at, card: null, notice: null, all: null, after: undefined, desk: null };
  state.keep = { ...state.keep, later: true };
  page.update(panel === "offer" || panel === "ask" ? store.openFit(state) : store.openPanel(state, panel));
});

/** What is wrong with the open panel, one line for each fault. With `where`, the same of another part of the page, without the
 *  rules of a panel (its colours and its ×). */
const AUDIT = (where) => {
  // a tab that draws no frame leaves the panel's entry at opacity 0, and then nothing of it would be checked
  for (const a of document.getAnimations()) if (a.effect.getComputedTiming().iterations !== Infinity) a.finish();
  const wrong = [];
  const panels = [...document.querySelectorAll("#pages .pan")].filter((p) => p.querySelector(":scope > header") && p.checkVisibility());
  if (!where && panels.length !== 1) return [panels.length + " panels with a header are open"];
  if (where && !document.querySelector(where)) return ["nothing at " + where];
  const panel = where ? document.querySelector(where) : panels[0], seen = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width > 1 && e.getBoundingClientRect().height > 1;
  const name = (e) => e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + (e.className && typeof e.className === "string" ? "." + e.className.trim().split(/\s+/).join(".") : "") + " '" + (e.getAttribute("aria-label") ?? e.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 30) + "'";
  const inline = (e) => e.tagName === "A" && getComputedStyle(e).display === "inline" && e.parentElement.textContent.trim() !== e.textContent.trim();
  const controls = [...panel.querySelectorAll("button, [role=button], input:not([type=hidden]), select, textarea, summary, a[href]")].filter((e) => seen(e) && !inline(e) && !e.matches(".pc-handle"));
  const group = (e) => e.parentElement.closest("[role=group], [role=radiogroup], .sw, .seg, .bar"); // the question box carries its own buttons
  const box = (e) => e.getBoundingClientRect();
  const apart = (a, b) => [Math.max(a.left - b.right, b.left - a.right), Math.max(a.top - b.bottom, b.top - a.bottom)];

  // 8 px between two controls that are not one group, and no control on another
  // BH-369: All flats' ready questions stand beside the one box and stick there; what scrolls under that bar is not on it
  const bar = (e) => e.closest(".chips.asks");
  controls.forEach((a, i) => controls.slice(i + 1).forEach((b) => {
    if (a.contains(b) || b.contains(a) || bar(a) !== bar(b)) return;
    const [dx, dy] = apart(box(a), box(b)), gap = Math.max(dx, dy);
    if (gap < -0.5) wrong.push("overlap: " + name(a) + " and " + name(b));
    else if (gap < 7.5 && !(group(a) && group(a) === group(b))) wrong.push("closer than 8 px (" + gap.toFixed(1) + "): " + name(a) + " and " + name(b));
  }));

  // words on words, and words under a control
  const words = [], walk = document.createTreeWalker(panel, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) {
    const e = n.parentElement;
    if (!n.data.trim() || e.closest("svg, .vh, option, select, textarea") || !seen(e)) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    for (const all of range.getClientRects()) {
      let { left, right, top, bottom } = all; // only what is painted: an ellipsis cuts the rest off
      for (let x = e; x && x !== panel; x = x.parentElement) if (getComputedStyle(x).overflowX !== "visible") { const c = x.getBoundingClientRect(); left = Math.max(left, c.left); right = Math.min(right, c.right); }
      if (right - left > 1) words.push({ e, r: { left, right, top, bottom }, said: n.data.trim().slice(0, 30) });
    }
  }
  if (!words.length || !controls.length) wrong.push("nothing of the panel was seen: " + words.length + " words, " + controls.length + " controls");
  const on = (a, b) => { const [dx, dy] = apart(a, b); return dx < -1.5 && dy < -3.5; };
  if (where && where !== ".keep-ask") words.length = 0; // outside a panel only the controls: a clipped row's button may stand under an arrow
  words.forEach((a, i) => words.slice(i + 1).forEach((b) => { if (a.e !== b.e && on(a.r, b.r)) wrong.push("overlap: words '" + a.said + "' and '" + b.said + "'"); }));
  for (const c of controls) {
    const own = box(c), card = box(c.parentElement), covers = Math.abs(own.width - card.width) < 2 && Math.abs(own.height - card.height) < 2; // a button that is its whole card
    for (const w of words) if (!c.contains(w.e) && !(covers && c.parentElement.contains(w.e)) && on(own, w.r)) wrong.push("overlap: " + name(c) + " and words '" + w.said + "'");
  }

  // 44 px to press
  for (const e of controls) {
    e.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    const r = box(e), x = r.left + r.width / 2, y = r.top + r.height / 2, label = e.closest("label");
    const short = [[-21.5, 0], [21.5, 0], [0, -21.5], [0, 21.5]].filter(([dx, dy]) => { const hit = document.elementFromPoint(x + dx, y + dy); return !(hit && (e.contains(hit) || label?.contains(hit))); });
    if (short.length) wrong.push("less than 44 px to press (" + Math.round(r.width) + " x " + Math.round(r.height) + "): " + name(e));
  }

  // a card in a panel has radius 20, a button half its height
  for (const e of panel.querySelectorAll(".general, .stop, .heard > p.whole, .side > div, .news, .born, .fresh, .ns-consent")) if (seen(e) && getComputedStyle(e).borderTopLeftRadius !== "20px" && getComputedStyle(e).backgroundColor !== "rgba(0, 0, 0, 0)") wrong.push("a card with radius " + getComputedStyle(e).borderTopLeftRadius + ": " + name(e));
  for (const e of panel.querySelectorAll("button.big, button.pill, button.lnk, .ps-kinds button, .ps-big, .go, .ns-consent-actions button")) if (seen(e) && parseFloat(getComputedStyle(e).borderTopLeftRadius) < box(e).height / 2 - 0.5) wrong.push("a button whose radius is not half its height (" + getComputedStyle(e).borderTopLeftRadius + " of " + Math.round(box(e).height) + "): " + name(e));

  // the quoted request in the consent card is a box in a card: radius 8 (ruling 3)
  for (const e of panel.querySelectorAll(".ns-consent-req")) if (seen(e) && getComputedStyle(e).borderTopLeftRadius !== "8px") wrong.push("a request box with radius " + getComputedStyle(e).borderTopLeftRadius + ": " + name(e));
  // the lines of what the plan changes stand 12 px apart (ruling 5)
  for (const e of panel.querySelectorAll(".edge p + p")) {
    const gap = box(e).top - box(e.previousElementSibling).bottom;
    if (seen(e) && Math.abs(gap - 12) > 0.5) wrong.push("two lines " + gap.toFixed(1) + " px apart, not 12: " + name(e));
  }
  // the key line is a closed row, not a link (ruling 5)
  for (const e of panel.querySelectorAll("#key-line summary")) if (getComputedStyle(e).textDecorationLine !== "none") wrong.push("a closed row underlined like a link: " + name(e));
  // the words of "Listed size in m²" stand beside their field, 8 px or more from it
  for (const field of panel.querySelectorAll("[data-plan-size]")) {
    const label = field.closest("label"), range = document.createRange();
    range.setStart(label, 0);
    range.setEndBefore([...label.children].find((c) => c.contains(field)));
    const said = range.getBoundingClientRect(), gap = Math.max(...apart(said, box(field)));
    if (seen(field) && gap < 7.5) wrong.push("the words of the listed size stand " + gap.toFixed(1) + " px from the field");
  }

  // a label and its control: 8 px, past the line of help between them
  for (const label of panel.querySelectorAll(".lab")) {
    let next = label.nextElementSibling;
    while (next?.matches(".src")) next = next.nextElementSibling;
    if (!next?.matches("select, input, textarea, .sw, .floors") || !seen(label) || !seen(next)) continue;
    const gap = box(next).top - box(next.previousElementSibling).bottom;
    if (Math.abs(gap - 8) > 0.5) wrong.push("a label " + gap.toFixed(1) + " px from its control: " + name(label));
  }

  // 8 px above every segmented control and field, from the text that names it: .lab is above, this is a plain line or a label
  for (const e of panel.querySelectorAll(".sw, .floors, input:not([type=checkbox], [type=radio], [type=range], [type=file]), select, textarea")) {
    if (!seen(e)) continue;
    const label = e.closest("label");
    let words;
    if (label) {
      const range = document.createRange();
      range.setStart(label, 0);
      range.setEndBefore([...label.children].find((c) => c.contains(e)));
      words = [...range.getClientRects()].filter((r) => r.width > 1 && r.bottom <= box(e).top + 2);
    } else {
      let before = e.previousElementSibling;
      while (before?.matches(".src")) before = before.previousElementSibling;
      words = before?.matches("p, label") && seen(before) ? [box(e.previousElementSibling)] : [];
    }
    const gap = box(e).top - Math.max(...words.map((r) => r.bottom));
    if (words.length && gap < 7.5) wrong.push("the words above " + name(e) + " stand " + gap.toFixed(1) + " px from it");
  }

  // colours, as the browser paints them
  const pen = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const rgba = (colour) => { pen.clearRect(0, 0, 1, 1); pen.fillStyle = colour; pen.fillRect(0, 0, 1, 1); const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data; return [r, g, b, a / 255]; };
  const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
  const night = document.body.classList.contains("night"); // the sheet's own night: All flats and the start
  const sky = document.querySelector('meta[name="theme-color"]').content; // what stands behind the glass
  const ground = (e) => {
    // ponytail: the sheet is glass over the 3D; its sky colour stands for what is behind. A pixel check would be the next step.
    const layers = [];
    for (let x = e; x && x !== document.body; x = x.parentElement) layers.push(rgba(getComputedStyle(x).backgroundColor));
    return layers.reverse().reduce((under, top) => over(top, under), rgba(sky));
  };
  const light = (c) => [0.2126, 0.7152, 0.0722].reduce((sum, k, i) => { const v = c[i] / 255; return sum + k * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); }, 0);
  const ratio = (a, b) => { const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  // an amber card that holds a button is an amber control too (the wall cards of Night noise)
  const amber = [...document.querySelectorAll("#sheet *, #top *")].filter((e) => (e.matches("button") || e.querySelector("button")) && seen(e) && rgba(getComputedStyle(e).backgroundColor).join() === "255,181,46,1");
  if (amber.length > 1) wrong.push(amber.length + " amber controls: " + amber.map(name).join(", "));

  if (where) return [...new Set(wrong)];

  // two blocks of a panel: 12 px (8 under a label)
  const blocks = where ? [] : [...panel.children].filter((e) => e.getClientRects().length && box(e).height > 0.5);
  blocks.slice(1).forEach((b, i) => {
    const a = blocks[i], gap = box(b).top - box(a).bottom, want = a.matches(".lab") || (a.matches(".src") && a.previousElementSibling?.matches(".lab")) ? 8 : 12;
    if (gap > -1 && Math.abs(gap - want) > 0.5) wrong.push("two blocks " + gap.toFixed(1) + " px apart, not " + want + ": " + name(a) + " and " + name(b));
  });

  // outside a panel: apart and large enough to press
  if (where && where !== ".keep-ask") return [...new Set(wrong)];

  for (const { e, said } of where ? [] : words) {
    if (e.closest("[disabled], [style*='background']")) continue; // a line's badge has the line's own colour
    const bg = ground(e), k = ratio(over(rgba(getComputedStyle(e).color), bg), bg);
    if (k < 4.5) wrong.push("contrast " + k.toFixed(2) + ": '" + said + "' in " + name(e));
  }

  const link = rgba(getComputedStyle(document.body).getPropertyValue("--link"));
  for (const e of controls) {
    const s = getComputedStyle(e), r = box(e);
    if (e.matches("button")) {
      if (rgba(s.color).slice(0, 3).join() === link.slice(0, 3).join() && e.textContent.trim()) wrong.push("an action in blue text: " + name(e));
      if (parseFloat(s.borderTopWidth) > 0 && rgba(s.borderTopColor)[3] > 0 || /inset/.test(s.boxShadow)) wrong.push("a button with a line, which is a field's look: " + name(e));
      if (!night && e.getAttribute("aria-pressed") === "true" && group(e) && light(over(rgba(s.backgroundColor), ground(e.parentElement))) > 0.05) wrong.push("selected is not black: " + name(e));
    }
    if (e.matches("summary")) {
      // words drawn by the sheet ("What is kept?") are no arrow
      const arrows = ["::before", "::after"].filter((p) => !/^(none|normal|".*[A-Za-z].*")$/.test(getComputedStyle(e, p).content)).length + e.querySelectorAll("svg").length + (s.display === "list-item" && s.listStyleType !== "none" ? 1 : 0);
      if (r.height < 47.5) wrong.push("a closed row under 48 px (" + Math.round(r.height) + "): " + name(e));
      if (arrows !== 1) wrong.push("a closed row with " + arrows + " arrows: " + name(e));
      if (e.closest(".keep-ask") && s.textDecorationLine !== "none") wrong.push("a closed row underlined like a link: " + name(e));
    }
    if (e.matches("input:not([type=checkbox], [type=radio], [type=range], [type=file]), select, textarea")) {
      if (!e.matches("textarea") && Math.abs(r.height - 48) > 0.5) wrong.push("a field " + Math.round(r.height) + " px high: " + name(e));
      if (s.fontSize !== "17px") wrong.push("a field with " + s.fontSize + " text: " + name(e));
      if (s.borderTopLeftRadius !== "16px") wrong.push("a field with radius " + s.borderTopLeftRadius + ": " + name(e));
      const ring = parseFloat(s.borderTopWidth) > 0 ? s.borderTopColor : /inset/.test(s.boxShadow) ? s.boxShadow.match(/(?:rgba?|color|oklab|oklch)\([^)]*\)/)?.[0] : null;
      const around = ground(e.parentElement), k = ring ? ratio(over(rgba(ring), around), around) : 1;
      if (k < 3) wrong.push("a field's edge at " + k.toFixed(2) + " to 1: " + name(e));
      if (e.matches("[type=number], [inputmode=numeric], [inputmode=decimal]") && !["right", "end"].includes(s.textAlign)) wrong.push("a number that is not right-aligned: " + name(e));
      // "a number is right-aligned with its unit": where its label names one, the unit stands in the field
      const unit = /€|m²/.exec(e.closest("label")?.textContent.replace(/In the listing:[\s\S]*/, "").split(/Taken|You corrected|No line/)[0] ?? "")?.[0];
      if (unit && getComputedStyle(e.parentElement, "::after").content !== '"' + unit + '" / ""') wrong.push("a number without its unit " + unit + ": " + name(e));
      if (unit && box(e.parentElement).width - box(e).width > 1) wrong.push("a unit that stands outside its field: " + name(e));
    }
  }

  // a long figure shows whole in its field, the unit after it
  for (const e of panel.querySelectorAll(".unit input")) {
    const was = e.value;
    for (const figure of ["12000", "1085.5", "100.25"]) {
      e.value = figure;
      if (e.scrollWidth > e.clientWidth) wrong.push("a figure cut in its field: " + figure + " (" + e.scrollWidth + " in " + e.clientWidth + ") " + name(e));
    }
    e.value = was;
  }

  // closed by the × and by nothing else
  const x = [...panel.querySelectorAll(":scope > header > button.x")];
  if (x.length !== 1 || x[0].getAttribute("aria-label") !== "Close" || !x[0].querySelector("svg")) wrong.push("the header has no one × named Close");
  for (const e of controls) if (!x.includes(e) && /^(close|done|hide|cancel|×|x)$/i.test((e.getAttribute("aria-label") ?? e.textContent).trim())) wrong.push("closes with something other than the ×: " + name(e));
  panel.dataset.audited = "1";
  return [...new Set(wrong)];
};

let chrome, cannot = "Chrome is not on this machine";
before(async () => {
  if (!chromePath()) return;
  chrome = await startChrome().catch((error) => { cannot = "Chrome cannot start here: " + error.message; });
}, { timeout: 60_000 });
after(async () => { await chrome?.stop(); });

// a review round walks two sizes; 320 x 568 runs with the whole set
for (const [width, height] of SIZES) atSize(width === 320, () => {
  for (const state of STATES) {
    test(width + " x " + height + ", " + state.name + ": every panel holds the rules of the parts", LIMIT, async (t) => {
      if (!chrome) return void t.skip(cannot);
      const page = await openPage(chrome, ROOT, { size: width < 860 ? "390" : "1280", less: true });
      t.after(() => page.close());
      await page.send("Emulation.setTouchEmulationEnabled", { enabled: width < 860 });
      await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 860 });
      await page.load();
      await page.still(500);
      const id = state.added ? await page.run(ADD, state.bare ? null : LISTING, Boolean(state.plan)) : state.id ?? "kreuzberg";
      const faults = [];
      for (const panel of PANELS) {
        await page.run(SHOW, id, panel);
        await sleep(400);
        if (panel === "ask" && !state.bare) { // a bare address has nothing to ask by
          // a sample's owner has an agent: "Really on offer?" holds its card (BH-325), so a question's panel is reached from the rent check
          if (!state.added) { await page.run(SHOW, id, "rent"); await sleep(400); }
          // BH-366: a short panel folds what comes after its verdict, the owner's button too
          await page.run(() => document.querySelectorAll("#pages .pan details:not([open])").forEach((d) => { d.open = true; }));
          await page.press('#pages [data-action="ask"]', { wait: 500 }).catch((error) => faults.push("ask: " + error.message));
        }
        // the sheet at its full height, so that the whole panel can be pressed
        if (width < 860) {
          await page.run(() => document.querySelector("#grab").focus());
          for (const type of ["rawKeyDown", "keyUp"]) await page.send("Input.dispatchKeyEvent", { type, key: "ArrowUp", code: "ArrowUp", windowsVirtualKeyCode: 38 });
          await page.still(500);
        }
        // "night" is the light button pressed: the sky behind the glass is dark. The other states stay as the question opens them.
        const dark = () => page.run(() => document.querySelector('meta[name="theme-color"]').content === "#050a1f");
        if (state.night && !(await dark())) {
          await page.run(() => document.querySelector('[data-action="sky"]').click());
          await page.still(500);
        }
        if (state.night) assert.ok(await dark(), panel + ": the sky is at night");
        for (const fault of await page.run(AUDIT)) faults.push(panel + ": " + fault);
        // and once more with its closed rows open
        const opened = await page.run(() => [...document.querySelectorAll("#pages .pan details:not([open])")].map((d) => (d.open = true)).length);
        if (opened) {
          await sleep(300);
          for (const fault of await page.run(AUDIT)) faults.push(panel + ", rows open: " + fault);
        }
        const stays = await page.run(() => {
          const x = document.querySelector('.pan[data-audited] > header > button.x');
          x?.click();
          return Boolean(x);
        });
        await sleep(300);
        if (stays && (await page.run(() => Boolean(document.querySelector(".pan[data-audited]"))))) faults.push(panel + ": the × does not close it");
      }
      assert.deepEqual(page.errors, [], "no script errors");
      assert.equal(faults.length, 0, faults.length + " faults:\n" + faults.join("\n"));
    });
  }
});

/** A page with one added flat, as `then` leaves it, and what AUDIT finds at `where`. */
function outside(title, where, set) {
  for (const [width, height] of SIZES) {
    test(width + " x " + height + ", " + title, LIMIT, async (t) => {
      if (!chrome) return void t.skip(cannot);
      const page = await openPage(chrome, ROOT, { size: width < 860 ? "390" : "1280", less: true });
      t.after(() => page.close());
      await page.send("Emulation.setTouchEmulationEnabled", { enabled: width < 860 });
      await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 860 });
      await page.load();
      await page.still(500);
      if (where === "#land") await page.run(() => document.querySelectorAll("#land details").forEach((d) => { d.open = d.id === "more"; }));
      if (set) {
        await page.run(set, await page.run(ADD, LISTING, false));
        await page.still(600);
      }
      // the sheet at its full height, so that the whole page can be pressed
      if (width < 860 && set) {
        await page.run(() => document.querySelector("#grab").focus());
        for (const type of ["rawKeyDown", "keyUp"]) await page.send("Input.dispatchKeyEvent", { type, key: "ArrowUp", code: "ArrowUp", windowsVirtualKeyCode: 38 });
        await page.still(500);
      }
      const faults = await page.run(AUDIT, where);
      assert.deepEqual(page.errors, [], "no script errors");
      assert.equal(faults.length, 0, faults.length + " faults:\n" + faults.join("\n"));
    });
  }
}
/** The added flat's page, or All flats, with no panel; the keep card is asked where `later` is false. */
const PAGE = (at, later) => import("/agents/page_link.js").then(({ page }) => {
  const state = { ...page.get(), at, panel: null, card: null, notice: null, all: null, after: undefined, desk: null };
  state.keep = { ...state.keep, later };
  page.update(state);
});
const KEEP_CARD = (id) => import("/agents/page_link.js").then(({ page }) => {
  page.update({ ...page.get(), at: id, panel: null, card: null, notice: null, keep: { ...page.get().keep, later: false, since: null } });
});

const OPEN = "#pages .page:not(.l,.r)";
/** A consent card as the assistant leaves it in its panel (capsule_cases_test.mjs). No model runs. */
const CONSENT = (panel = null) => Promise.all([import("/agents/page_link.js"), import("/js/ui/assistant.js")]).then(async ([{ page }, { AssistantMount }]) => {
  page.update({ ...page.get(), at: "kreuzberg", panel });
  // the kit's own sheet, as the runtime puts it into the page when it mounts
  const [js, { PRESENTATION_CSS }] = await Promise.all([fetch("/runtime/ui.js").then((r) => r.text()), import("/runtime/cruse-render.js")]);
  document.head.appendChild(document.createElement("style")).textContent = PRESENTATION_CSS + js.match(/const BASE_CSS = PRESENTATION_CSS \+ `([\s\S]*?)`;/)[1];
  const one = AssistantMount.answers.begin("Is there a lift?"), node = document.createElement("div");
  node.className = "ns-msg ns-consent";
  node.innerHTML = '<div class="ns-consent-title">Contact Lindenhof Homes on your behalf?</div><div class="ns-consent-req">Is there a lift?</div><div class="ns-consent-actions"><button data-d="allow">Allow</button><button class="ghost" data-d="decline">Cancel</button></div>';
  one.host.append(node);
  one.words = null;
  AssistantMount.answers.paint();
  AssistantMount.answers.rest();
});
const SHEET = (at) => import("/agents/page_link.js").then(({ page }) => {
  const state = { ...page.get(), at, panel: null, card: null, notice: null, all: null, after: undefined, desk: null };
  state.keep = { ...state.keep, later: true };
  page.update(state);
});
const GUIDE = `async () => { await (${SHEET})("list"); await new Promise((done) => setTimeout(done, 600)); for (const d of document.querySelectorAll("#pages details.guide")) d.open = true; }`;
const FOOT = `(id) => (${SHEET})(id)`, SAMPLE = `() => (${SHEET})("kreuzberg")`, ALL = `() => (${SHEET})("list")`;

outside("the card that asks to remember: one closed row", ".keep-ask", KEEP_CARD);
outside("the card that asks to remember, its row open", ".keep-ask", `async (id) => { await (${KEEP_CARD})(id); await new Promise((done) => setTimeout(done, 600)); document.querySelector(".keep-ask details").open = true; }`);
outside("the start screen: controls apart and 44 px", "#land", null);
outside("the page of a sample, to its foot: controls apart and 44 px", OPEN, SAMPLE);
outside("the page of an added flat, to its foot: controls apart and 44 px", OPEN, FOOT);
outside("All flats: controls apart and 44 px", OPEN, ALL);
outside("a consent card waits: one amber button, controls apart and 44 px", OPEN, `() => (${CONSENT})()`);
// One amber per screen, and it is "Allow": a panel's main button steps back to black while the card waits
for (const [width, height] of [[1280, 800], [820, 1180]]) {
  test(width + " x " + height + ", a consent card waits with the Rent check open: one amber button", LIMIT, async (t) => {
    if (!chrome) return void t.skip(cannot);
    const page = await openPage(chrome, ROOT, { size: width < 860 ? "390" : "1280", less: true });
    t.after(() => page.close());
    await page.send("Emulation.setTouchEmulationEnabled", { enabled: width < 860 });
    await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 860 });
    await page.load();
    await page.still(500);
    await page.run(CONSENT, "rent");
    await page.still(600);
    assert.equal(await page.run(() => Boolean(document.querySelector("#pages .pan .big.a") && document.querySelector('[data-d="allow"]')?.checkVisibility())), true, "the panel's main button and Allow are both there");
    const faults = await page.run(AUDIT, OPEN);
    assert.deepEqual(page.errors, [], "no script errors");
    assert.deepEqual(faults.filter((f) => /amber/.test(f)), []);
  });
}
outside("All flats with the guide unfolded: a label 8 px from its select", OPEN, GUIDE);

// The quoted line of the listing was cut with an ellipsis, so the rent could not be checked against it.
// BH-040
for (const [width, height, line] of [[320, 568, "Kaltmiete: 1085,50 €"], [390, 844, "Kaltmiete (zzgl. NK): 1.085,50 €"]]) {
  test(width + " x " + height + ", Really on offer?: each quoted line of the listing is whole", LIMIT, async (t) => {
    if (!chrome) return void t.skip(cannot);
    const page = await openPage(chrome, ROOT, { size: "390", less: true });
    t.after(() => page.close());
    await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: true });
    await page.load();
    await page.still(500);
    await page.run(SHOW, await page.run(ADD, LISTING.replace("Kaltmiete: 900 €", line), false), "offer");
    await page.still(600);
    const read = await page.run(() => [...document.querySelectorAll("#pages .size .read")].map((e) => {
      e.scrollIntoView({ block: "center", behavior: "instant" });
      const r = e.getBoundingClientRect();
      return { said: e.textContent, width: r.width, cut: e.scrollWidth > e.clientWidth || r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight };
    }));
    assert.ok(read.some((r) => r.said === line && r.width > 0), "the rent's line is quoted: " + JSON.stringify(read));
    assert.deepEqual(read.filter((r) => r.cut), []);
  });
}

// The map's two labels lay on each other and under the round button after their side padding and the buttons grew.
// BH-120
test("390 x 844, Really on offer? on Karlshorst, the sheet full: the map's labels cross neither each other nor a round button", LIMIT, async (t) => {
  if (!chrome) return void t.skip(cannot);
  const page = await openPage(chrome, ROOT, { size: "390", less: true });
  t.after(() => page.close());
  await page.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await page.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await page.load();
  await page.still(500);
  await page.run(SHOW, "karlshorst", "offer");
  await sleep(400);
  await page.run(() => document.querySelector("#grab").focus());
  for (const type of ["rawKeyDown", "keyUp"]) await page.send("Input.dispatchKeyEvent", { type, key: "ArrowUp", code: "ArrowUp", windowsVirtualKeyCode: 38 });
  await sleep(2500); // the camera comes to rest and the labels with it
  const seen = await page.run(() => {
    const box = (e) => { const r = e.getBoundingClientRect(); return { said: e.textContent || e.getAttribute("aria-label"), left: r.left, right: r.right, top: r.top, bottom: r.bottom }; };
    const tags = [...document.querySelectorAll(".tag")].filter((e) => e.checkVisibility() && getComputedStyle(e).opacity > 0).map(box);
    const rounds = [...document.querySelectorAll("#top .round")].filter((e) => e.checkVisibility()).map(box);
    const cross = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    return { tags, crossed: tags.flatMap((a, i) => [...tags.slice(i + 1), ...rounds].filter((b) => cross(a, b)).map((b) => [a, b])) };
  });
  assert.equal(seen.tags.length, 2, "two labels on the map: " + JSON.stringify(seen.tags));
  assert.deepEqual(page.errors, [], "no script errors");
  assert.deepEqual(seen.crossed, []);
});

// The small "dB" takes its card's colour with its figure: under less motion it faded a step late, dark on black (BH-120).
// BH-120
test("1280 x 800, Night noise, the second wall card pressed: each dB has the colour of its figure", LIMIT, async (t) => {
  if (!chrome) return void t.skip(cannot);
  const page = await openPage(chrome, ROOT, { size: "1280", less: true });
  t.after(() => page.close());
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await page.load();
  await page.still(500);
  await page.run(SHOW, "kreuzberg", "night");
  await page.still(600);
  const seen = await page.run(async () => {
    const cards = document.querySelectorAll("#pages .pan .side .wall button"), off = [];
    cards[1].click();
    // every frame of the change, not only its end
    for (let frame = 0; frame < 12; frame++) {
      for (const small of document.querySelectorAll("#pages .pan .side b small")) {
        const unit = getComputedStyle(small).color, figure = getComputedStyle(small.parentElement).color;
        if (unit !== figure) off.push("frame " + frame + ": dB " + unit + ", figure " + figure);
      }
      await new Promise((done) => requestAnimationFrame(done));
    }
    return { cards: cards.length, off };
  });
  assert.equal(seen.cards, 2, "two wall cards");
  assert.deepEqual(page.errors, [], "no script errors");
  assert.deepEqual(seen.off, []);
});

/** The start page with its rows: three are the samples, five add a portal link and a typed address. */
const ROWS = (count) => Promise.all([import("/agents/page_link.js"), import("/js/ui/rows.js")]).then(([{ page }, rows]) => {
  let state = count >= 3 ? rows.addSamples(page.get()) : page.get();
  if (count === 5) state = rows.putInBox(state, "https://www.immowelt.de/expose/2ab3c4d");
  if (count === 1 || count === 5) state = rows.putInBox(state, "Karl-Marx-Allee 90, 10243 Berlin");
  page.update(state);
});
/** What the audit of a part outside a panel does not look at: the size of the text. */
const TEXT = () => {
  const wrong = [], walk = document.createTreeWalker(document.querySelector("#land"), NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) {
    const e = n.parentElement;
    if (n.data.trim() && !e.closest("svg, .vh") && e.checkVisibility() && parseFloat(getComputedStyle(e).fontSize) < 14) wrong.push("text of " + getComputedStyle(e).fontSize + ": " + n.data.trim().slice(0, 30));
  }
  for (const e of document.querySelectorAll("#land textarea, #land input:not([type=file])")) if (e.checkVisibility() && getComputedStyle(e).fontSize !== "17px") wrong.push("a field with " + getComputedStyle(e).fontSize + " text: #" + e.id);
  return wrong;
};

// BH-278
for (const [width, height] of SIZES) atSize(width === 320, () => {
  for (const rows of [0, 1, 5]) {
    test(width + " x " + height + ", the start page with " + rows + " rows: the page's own parts", LIMIT, async (t) => {
      if (!chrome) return void t.skip(cannot);
      const page = await openPage(chrome, ROOT, { size: width < 860 ? "390" : "1280", less: true });
      t.after(() => page.close());
      await page.send("Emulation.setTouchEmulationEnabled", { enabled: width < 860 });
      await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 860 });
      await page.load();
      await sleep(500);
      await page.run(ROWS, rows);
      await sleep(400);
      assert.equal(await page.run(() => document.querySelectorAll("#land .row").length), rows);
      const faults = [...await page.run(AUDIT, "#land"), ...await page.run(TEXT)];
      await page.run(() => { document.querySelector("#more").open = true; });
      faults.push(...[...await page.run(AUDIT, "#land"), ...await page.run(TEXT)].map((f) => "More open: " + f));
      assert.deepEqual(page.errors, [], "no script errors");
      assert.equal(faults.length, 0, faults.length + " faults:\n" + faults.join("\n"));
    });
  }
});

// BH-374: All flats with nine flats, one of them with a long name and a long address; a tap on a pin; no small or cut text.
const NINE = (long) => Promise.all([import("/agents/page_link.js"), import("/js/ui/store.js")]).then(([{ page }, store]) => {
  const streets = ["Karl-Marx-Allee 90", "Frankfurter Allee 172", "Oranienstraße 25", "Warschauer Straße 33", "Boxhagener Straße 18", "Turmstraße 5", "Müllerstraße 12", "Sonnenallee 40"];
  const state = [...streets, long].reduce((now, street, i) => store.addText(now, `${street}, 10243 Berlin\nKaltmiete: ${600 + 50 * i} €\nWohnfläche: 60 m²\nZimmer: 2`), page.get());
  const own = state.flats.filter((f) => !f.sample);
  page.update({ ...state, waiting: null, at: "list", panel: null, card: null, notice: null, keep: { ...state.keep, later: true },
    flats: state.flats.map((f) => (f.sample ? f : { ...f, address: { label: `${f.name}, 10243 Berlin`, at: [392000 + own.indexOf(f) * 900, 5819000 + (own.indexOf(f) % 3) * 1500] } })) });
  return own.length;
});
const SMALL_AND_CUT = () => {
  const wrong = [], seen = (e) => e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().width > 1;
  for (const e of document.querySelectorAll("#strip *, #pages *, #dock *")) {
    if (!seen(e) || e.closest("svg, .vh") || ![...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())) continue;
    const style = getComputedStyle(e), words = e.textContent.trim().slice(0, 40);
    if (parseFloat(style.fontSize) < 14) wrong.push("under 14 px: " + words);
    if (style.textOverflow === "ellipsis" && e.scrollWidth > e.clientWidth + 1 && !e.closest("#strip")) wrong.push("cut: " + words);
  }
  const labels = [...document.querySelectorAll("#pages .citymap .lbl:not(.inpin)")].filter(seen).map((e) => e.getBoundingClientRect());
  labels.forEach((a, i) => labels.slice(i + 1).forEach((b) => {
    if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) wrong.push("two map labels overlap");
  }));
  return wrong;
};
for (const size of ["390", "1280"]) {
  test(`BH-374 ${size}: All flats with nine flats, a tap on a pin brings its flat page, and its panel closes with the cross`, LIMIT, async (t) => {
    if (!chrome) return void t.skip(cannot);
    const page = await openPage(chrome, ROOT, { size, less: true });
    t.after(() => page.close());
    await page.load();
    assert.equal(await page.run(NINE, "Bürgermeister-Reuter-Siedlungsgenossenschaftsstraße 117"), 9);
    await sleep(900);
    assert.deepEqual(await page.run(SMALL_AND_CUT), []);
    const id = await page.run(() => document.querySelector("#pages .citymap .pin").dataset.id);
    await page.press(`#pages .citymap .pin[data-id="${id}"]`, { wait: 1500 });
    assert.equal(await page.run(() => document.querySelector("#pages .nine") !== null), true, "the flat page");
    assert.deepEqual(await page.run(SMALL_AND_CUT), []);
    await page.press('#pages .nine [data-id="night"]', { wait: 1000 });
    await page.press("#pages .nine .pan header .x", { wait: 1000 });
    assert.equal(await page.run(() => document.querySelectorAll("#pages .nine .pan").length), 0, "closed by its cross");
    assert.deepEqual(page.errors, []);
  });
}
