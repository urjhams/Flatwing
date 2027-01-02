// Fix lane A (Quân's follow-up of 28 December, part A): the blocks of a panel stand 12 px apart, every panel closes with
// the same ×, and Escape closes the open panel and gives the focus back to the button that opened it.
// The real page in headless Chrome (scripts/check_view.mjs): sizes and the focus are the browser's, not a stand-in's.
// Nothing leaves the machine; the city does not answer, and the model says the words of this file.
import assert from "node:assert/strict";
import { after, afterEach, before, describe } from "node:test";
import test from "./browser_part_test.mjs";
import { fileURLToPath } from "node:url";
import { chromePath, openPage, startChrome } from "../scripts/check_view.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url)).replace(/\/$/, "");
const PLAN = fileURLToPath(new URL("../../../packages/plan-reader/fixtures/own_with_bar.png", import.meta.url));
const SIZES = { 390: [390, 844, true], 320: [320, 568, true], 1280: [1280, 800, false] };
const LIMIT = { timeout: 120_000 };
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const act = (action, id) => `[data-action="${action}"]${id == null ? "" : `[data-id="${id}"]`}`;

let chrome;
before(async () => {
  assert.ok(chromePath(), "Chrome is needed for these tests (CHROME names another place)");
  chrome = await startChrome();
});
after(() => chrome?.stop());
// openPage closes nothing: a tab for every visit of this file would pile up until Chrome stops answering.
afterEach(async () => {
  for (const browserContextId of (await chrome.send("Target.getBrowserContexts")).browserContextIds) await chrome.send("Target.disposeBrowserContext", { browserContextId });
});

/* ---- the visitor ---- */
async function visit(size = 390, { model = [] } = {}) {
  const page = await openPage(chrome, ROOT, { model: [...model] });
  const [width, height, mobile] = SIZES[size];
  await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
  await page.load();
  page.click = (selector, more) => page.press(selector, { wait: 700, ...more });
  return page;
}
const sample = async (page, id = "kreuzberg") => page.sample(id, 700);
/** A question's panel on a sample. Its offered questions open the owner's card, which has no × (BH-325, BH-326): the panel is reached from the rent check. */
async function askPanel(page) {
  await page.click(inRow("money"));
  await page.click(inRow("rent"));
  // BH-366: the short rent panel folds what comes after its verdict, the owner's button too
  await page.run(() => document.querySelectorAll("#pages .pan details:not([open])").forEach((d) => { d.open = true; }));
  await page.click(act("ask", "built"));
}
/** A listing without a size and without an address the city knows: no plan yet, and the field for the listed size. */
async function added(page) {
  await page.run(() => { const box = document.querySelector("#q"); box.value = "Cozy flat in a quiet street, 900 € warm, 3rd floor"; box.form.requestSubmit(); });
  await page.until(() => Boolean(window.view.find('[data-action="see-flat"]'))); // BH-280
  await sleep(1500); // the flight and the words read on the way draw the button anew
  await page.click(act("see-flat", "added-1"));
  await page.until(() => Boolean(document.querySelector('[data-action="open"][data-id="added-1"]') && document.querySelector('#pages [data-action="panel"]')));
  await page.still(700);
}
const rooms = async (page) => {
  await page.click(act("panel", "rooms"));
  await page.until(() => Boolean(document.querySelector("#planstep input[type=file]")), 30_000);
};
/** The visitor chooses a plan with a scale bar, so that no listed size is needed, says it is a scan and has it read. */
async function readPlan(page) {
  const { root } = await page.send("DOM.getDocument", { depth: -1, pierce: true });
  const { nodeId } = await page.send("DOM.querySelector", { nodeId: root.nodeId, selector: "#planstep input[type=file]" });
  await page.send("DOM.setFileInputFiles", { nodeId, files: [PLAN] });
  await page.until(() => Boolean(window.view.find(".ps-kinds button")), 30_000);
  await page.click(".ps-kinds button");
  await page.click("#planstep .ps-big.a"); // "Read the plan"
  await page.until(() => Boolean(window.view.find('#pages .edge [data-action="street"]')), 90_000);
  await page.still(700);
}

/* ---- what the visitor sees ---- */
/** The panels on the screen: their titles. */
const panels = (page) => page.run(() => [...document.querySelectorAll(".pan")].filter(window.view.seen).map((p) => p.querySelector("header b")?.textContent.trim() ?? p.id));
/** The space between each block of a panel and the next one, and between two blocks that stand side by side. */
const blocks = (page, selector) => page.run((selector) => {
  const panel = window.view.find(selector);
  if (!panel) return null;
  const name = (e) => e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + (e.className ? "." + String(e.className).trim().replace(/ +/g, ".") : "") + " '" + e.textContent.trim().slice(0, 24) + "'";
  const inner = panel.getBoundingClientRect(), rows = [], outside = [];
  for (const e of panel.children) {
    const box = e.getBoundingClientRect(), style = getComputedStyle(e);
    if (!box.height || style.position === "absolute" || style.position === "fixed" || style.visibility === "hidden") continue;
    if (box.left < inner.left - 1 || box.right > inner.right + 1) outside.push(name(e));
    const row = rows.at(-1);
    if (row && box.top < row.bottom - 1) {
      row.side.push(box.left - row.right);
      Object.assign(row, { bottom: Math.max(row.bottom, box.bottom), right: box.right });
    } else rows.push({ name: name(e), heading: /^H[34]$/.test(e.tagName), labels: e.matches("label, .lab"), top: box.top, bottom: box.bottom, right: box.right, side: [] });
  }
  return { outside, gaps: rows.slice(1).map((row, i) => ({ between: rows[i].name + "  ->  " + row.name, gap: Math.round((row.top - rows[i].bottom) * 10) / 10, heading: row.heading, labels: rows[i].labels })), side: rows.flatMap((row) => row.side) };
}, selector);
/** Every block is 12 px under the one before. A section heading may have up to 4 px more, never 12 on top of 12; a label may stand 8 px over its control. */
async function apart(page, where, selector = "#pages .pan") {
  const found = await blocks(page, selector);
  assert.ok(found, `${where}: the panel is on the screen`);
  assert.ok(found.gaps.length > 0, `${where}: it has more than one block`);
  const wrong = [
    ...found.gaps.filter(({ gap, heading, labels }) => gap < (labels ? 7.5 : 11) || gap > (heading ? 16.5 : 13)).map(({ between, gap }) => `${gap} px: ${between}`),
    ...found.side.filter((gap) => gap < 7.5).map((gap) => `${gap} px side by side`),
    ...found.outside.map((name) => `outside its panel: ${name}`),
  ];
  return wrong.map((line) => `${where}: ${line}`);
}
const none = (wrong) => assert.deepEqual(wrong, [], "\n" + wrong.join("\n"));
/** The space between the field for the listed size and the lowest control above it. */
const aboveField = (page) => page.run(() => {
  const field = window.view.find("#pages .pan [data-plan-size]"), label = field.closest("label");
  const top = Math.min(field.getBoundingClientRect().top, label.getBoundingClientRect().top);
  const above = [...field.closest(".pan").querySelectorAll("button, input, select, a")].filter((e) => e !== field && window.view.seen(e) && e.getBoundingClientRect().top < top);
  return top - Math.max(...above.map((e) => e.getBoundingClientRect().bottom));
});

/** The button of a question in the row (D-040); the rent check is a row of the Cost panel. */
const inRow = (id) => `${id === "rent" ? "#pages .pan" : "#pages .nine"} ${act("panel", id)}`;

/* ---- 1. one gap between the blocks of a panel ---- */
describe("the field for the listed size does not touch what stands above it", () => {
  // BH-006
  for (const size of [390, 320, 1280]) {
    // BH-081
    test(`at ${size}, under the street switch of a plan the visitor added`, LIMIT, async () => {
      const page = await visit(size);
      await added(page);
      await rooms(page);
      await readPlan(page);
      assert.ok((await aboveField(page)) >= 11, `the field is ${await aboveField(page)} px under Left, Right, Top, Bottom`);
      none(await apart(page, "floor plan, plan read"));
    });
  }
  // BH-006
  for (const size of [390, 320, 1280]) {
    // BH-081
    test(`at ${size}, without a plan, where it follows the upload step`, LIMIT, async () => {
      const page = await visit(size);
      await added(page);
      await rooms(page);
      assert.ok((await aboveField(page)) >= 11, `the field is ${await aboveField(page)} px under the upload step`);
      none(await apart(page, "floor plan, no plan"));
    });
  }
  // BH-006, BH-081
  test("by night as by day", LIMIT, async () => {
    const page = await visit(390);
    await added(page);
    await page.click(act("sky"), { scroll: null });
    await rooms(page);
    none(await apart(page, "floor plan by night, no plan"));
  });
});

describe("no two kinds of block of any panel can touch, and no gap is doubled", () => {
  // BH-006
  for (const size of [390, 1280]) {
    // BH-081
    test(`at ${size}: the floor plan of a sample, with and without its credit, and with the step for another picture`, LIMIT, async () => {
      const wrong = [];
      for (const id of ["kreuzberg", "marzahn"]) {
        const page = await visit(size);
        await sample(page, id);
        await rooms(page).catch(async () => {}); // a sample has its rooms: the step is hidden
        wrong.push(...(await apart(page, `${id}, floor plan`)));
        await page.click(act("picture"));
        wrong.push(...(await apart(page, `${id}, another picture`)));
      }
      none(wrong);
    });
  }
  // BH-005
  for (const size of [390, 1280]) {
    // BH-081
    test(`at ${size}: the panels of the city's figures and of the rent`, LIMIT, async () => {
      const page = await visit(size), wrong = [];
      await sample(page);
      for (const id of ["night", "sun", "work", "food", "kids", "safety", "green", "money", "rent"]) {
        await page.click(`${inRow(id)}`);
        wrong.push(...(await apart(page, id)));
      }
      none(wrong);
    });
  }
  // BH-022
  for (const size of [390, 1280]) {
    // BH-081
    test(`at ${size}: the questions to the owner, before and after the yes is refused`, LIMIT, async () => {
      const page = await visit(size), wrong = [];
      await sample(page);
      await page.click(act("offer"));
      wrong.push(...(await apart(page, "Really on offer?")));
      await page.click(act("open", "kreuzberg"), { scroll: null });
      await askPanel(page);
      wrong.push(...(await apart(page, "a consent card")));
      await page.click(act("decline"));
      wrong.push(...(await apart(page, "the card refused")));
      await page.click(act("list"), { scroll: null });
      await page.click(act("all", "pets"));
      wrong.push(...(await apart(page, "one question for all flats", "#asked")));
      await page.click(`#asked ${act("all-decline")}`).catch(() => {});
      if (await page.run(() => Boolean(window.view.find("#asked")))) wrong.push(...(await apart(page, "that question, refused", "#asked")));
      none(wrong);
    });
  }

  // As today, on the phone and on a wide screen.
  for (const [size, beside] of [[390, true], [320, true], [1280, false]]) {
    // BH-081
    test(`at ${size}: "Send it" and "Do not send" stand ${beside ? "side by side" : "one under the other"}, as today`, LIMIT, async () => {
      const page = await visit(size);
      await sample(page);
      await askPanel(page);
      const [send, decline, panel] = await page.run(() => ['.pan [data-action="send"]', '.pan [data-action="decline"]', "#pages .pan"].map((s) => window.view.find(s).getBoundingClientRect().toJSON()));
      assert.ok(send.height >= 44 && decline.height >= 44);
      if (beside) assert.ok(Math.abs(send.top - decline.top) < 1 && decline.left - send.right >= 7.5, "side by side");
      else {
        assert.ok(decline.top - send.bottom >= 7.5, "one under the other");
        assert.ok(send.width > panel.width - 40 && decline.width > panel.width - 40, "as wide as the panel");
      }
    });
  }
  // BH-081
  test("the upload step of a sample whose rooms are known stays hidden, as today", LIMIT, async () => {
    const page = await visit(390);
    await sample(page);
    await page.click(act("panel", "rooms"));
    await sleep(700); // fixed: the assertion is that nothing happens
    assert.equal(await page.run(() => window.view.seen(document.querySelector("#planstep"))), false);
  });
});

/* ---- 2 and 3. one × ---- */
/** The close button of a panel as it is drawn and pressed. */
const cross = (page, panel) => page.run((panel) => {
  const header = window.view.find(panel + " header") ?? document.querySelector(panel + " header"), x = header?.querySelector("button.x"), svg = x?.querySelector("svg");
  const size = (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; };
  return {
    closers: header ? header.querySelectorAll('button[data-action]').length : 0,
    label: x?.getAttribute("aria-label"), words: x?.textContent.trim(), says: [...(header?.querySelectorAll("button") ?? [])].map((b) => b.textContent.trim()).join(""),
    press: x && size(x), drawn: svg && size(svg), svg: svg?.outerHTML.replace(/\s+/g, " "),
  };
}, panel);
function isCross(found, where) {
  assert.equal(found.says, "", `${where}: no word such as "Close" as a button`);
  assert.equal(found.closers, 1, `${where}: one way to close in the header`);
  assert.equal(found.label, "Close", `${where}: a button of class x, named Close`);
  assert.deepEqual(found.press, [44, 44], `${where}: 44 by 44 px to press`);
  assert.ok(found.svg, `${where}: a drawn cross`);
}

describe("the floor plan panel closes with the × of the other panels", () => {
  // BH-006
  for (const size of [390, 320, 1280]) {
    // BH-081
    test(`at ${size}, of a sample`, LIMIT, async () => {
      const page = await visit(size);
      await sample(page);
      await page.click(act("panel", "rooms"));
      isCross(await cross(page, "#pages .pan"), "floor plan");
      await page.click("#pages .pan header button");
      assert.deepEqual(await panels(page), [], "it closes the panel, as the word did");
    });
  }
  // BH-006, BH-081
  test("of an added flat without a plan, and with one, by day and by night", LIMIT, async () => {
    const page = await visit(390);
    await added(page);
    await rooms(page);
    isCross(await cross(page, "#pages .pan"), "no plan");
    await readPlan(page);
    isCross(await cross(page, "#pages .pan"), "plan read");
    await page.click(act("sky"), { scroll: null });
    isCross(await cross(page, "#pages .pan"), "plan read, night");
    await page.click("#pages .pan header .x");
    assert.deepEqual(await panels(page), []);
  });
});

describe("there is one drawing of the ×", () => {
  // BH-081
  test("the city's panels, the questions, the form that adds a flat and the assistant's panel draw the same cross, at one size", LIMIT, async () => {
    const page = await visit(390);
    await sample(page);
    const found = {};
    const look = async (name, selector = "#pages .pan") => {
      found[name] = await cross(page, selector);      isCross(found[name], name);
    };
    for (const id of ["night", "money", "rent"]) {
      await page.click(`${inRow(id)}`);
      await look(id);
    }
    await page.click(act("offer"));
    await look("really on offer");
    await page.click("#pages .pan header .x");
    await askPanel(page);
    await look("a question");
    await page.click("#pages .pan header .x");
    assert.deepEqual(await panels(page), [], "each × closes its panel, as today");
    await page.click(act("add-flat"), { scroll: null });
    await look("the form", "#pages .add");
    await page.click("#pages .add header .x");
    await page.click(act("list"), { scroll: null });
    await page.click(act("all", "pets"));
    await look("all flats", "#asked");

    const { svg, drawn } = found.night;
    // The assistant's panel is in index.html and hidden here: its drawing is compared as markup.
    found["the assistant"] = { svg: (await cross(page, "#assistant")).svg, drawn };
    const others = Object.entries(found).filter(([, one]) => one.svg !== svg || String(one.drawn) !== String(drawn)).map(([name]) => name);
    assert.deepEqual(others, [], "these draw another cross, or at another size, than the night noise panel");
  });
  // BH-081
  test("the floor plan's × is that same drawing", LIMIT, async () => {
    const page = await visit(390);
    await sample(page);
    await page.click(act("panel", "night"));
    const night = await cross(page, "#pages .pan");
    await page.click(`#pages .nine ${act("panel", "rooms")}`);
    const plan = await cross(page, "#pages .pan");
    isCross(plan, "floor plan");
    assert.deepEqual([plan.svg, plan.drawn], [night.svg, night.drawn]);
  });
});

/* ---- 3. Escape ---- */
async function escape(page) {
  for (const type of ["rawKeyDown", "keyUp"]) await page.send("Input.dispatchKeyEvent", { type, key: "Escape", code: "Escape", windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
  await page.still(700);
}
const focus = (page, selector) => page.run((selector) => { const e = window.view.find(selector); e?.focus(); return Boolean(e) && document.activeElement === e; }, selector);
const holds = (page, selector) => page.run((selector) => Boolean(document.activeElement?.matches(selector)), selector);
const held = (page) => page.run(() => document.activeElement?.outerHTML.slice(0, 120));
/** Escape closed what was open, and the keyboard is on the button that opened it. */
async function closedTo(page, opener) {
  assert.deepEqual(await panels(page), [], "Escape closes the panel");
  assert.ok(await holds(page, opener), `the focus is on ${opener}, not on ${await held(page)}`);
}
/** Where in the panel, or outside every field, the keyboard may be when Escape is pressed. */
const FROM = {
  "as the press left it": async () => {},
  "on the button that closes it": (page) => focus(page, ".pan header button"),
  "nowhere": (page) => page.run(() => document.activeElement.blur()),
};

describe("Escape closes the open panel and the focus goes back to the button that opened it", () => {
  for (const [from, put] of Object.entries(FROM)) {
    // BH-081
    test(`the floor plan, a tile's panel and the rent check, the keyboard ${from}`, LIMIT, async () => {
      const page = await visit(390);
      await sample(page);
      for (const id of ["rooms", "night", "money", "rent"]) {
        const tile = inRow(id);
        if (id === "rent") await page.click(inRow("money"));
        await page.click(tile);
        assert.equal((await panels(page)).length, 1, id);
        await put(page);
        await escape(page);
        await closedTo(page, id === "rent" ? inRow("money") : tile); // the rent row went with the Cost panel
      }
    });
  }
  // BH-081
  test("on a wide screen too, and after another tile was pressed it goes to that one", LIMIT, async () => {
    const page = await visit(1280);
    await sample(page);
    await page.click(`.nine ${act("panel", "night")}`);
    await page.click(`.nine ${act("panel", "food")}`);
    await escape(page);
    await closedTo(page, act("panel", "food"));
  });
  // BH-081
  test("after a button inside the panel was pressed", LIMIT, async () => {
    const page = await visit(390);
    await sample(page);
    await page.click(`.nine ${act("panel", "rooms")}`);
    await page.click(act("street", "top"));
    await escape(page);
    await closedTo(page, act("panel", "rooms"));
  });
  // BH-081
  test("the floor plan of an added flat: from the empty field for the listed size, and from the upload step", LIMIT, async () => {
    const page = await visit(390);
    await added(page);
    for (const inside of [".pan [data-plan-size]", "#planstep button"]) {
      await rooms(page);
      assert.ok(await focus(page, inside), inside);
      await escape(page);
      await closedTo(page, act("panel", "rooms"));
    }
  });
  // BH-081
  test("\"Really on offer?\", whose button comes back with the flat's page", LIMIT, async () => {
    const page = await visit(390);
    await sample(page);
    await page.click(act("offer"));
    await escape(page);
    await closedTo(page, act("offer"));
  });
  // BH-081
  test("a question to the owner, once no consent card waits, also from its empty field for the reply", LIMIT, async () => {
    const page = await visit(390);
    await sample(page);
    await askPanel(page);
    await page.click(act("decline"));
    await page.run(() => { document.querySelector("#reply").closest("details") && (document.querySelector("#reply").closest("details").open = true); });
    assert.ok(await focus(page, "#reply"));
    await escape(page);
    await closedTo(page, ".lead"); // the button that opened it was in the rent check, which this panel replaced
  });
  // BH-081
  test("the answers to one question for all flats, once it is refused", LIMIT, async () => {
    const page = await visit(390);
    await sample(page);
    await page.click(act("list"), { scroll: null });
    await page.click(act("all", "pets"));
    await page.click(`#asked ${act("all-decline")}`);
    await sleep(700); // fixed: the assertion is that nothing happens
    assert.ok(await page.run(() => Boolean(window.view.find("#asked"))), "premise: the panel stays after the no");
    await focus(page, "#asked header .x");
    await escape(page);
    assert.equal(await page.run(() => Boolean(window.view.find("#asked"))), false, "Escape closes the panel");
    assert.ok(await holds(page, act("all", "pets")), `the focus is on the question's button, not on ${await held(page)}`);
  });
  // A typed question is opened by "Ask all flats", also when its words are one of the offered questions.
  for (const [kind, words] of [["its own words", "is there a lift?"], ["the words of an offered question", "Are pets allowed?"]]) {
    for (const send of ["press", "Enter"]) {
      // BH-026, BH-081
      test(`the answers to a typed question, ${kind}, sent by ${send}: "Ask all flats" has the focus`, LIMIT, async () => {
        const page = await visit(390);
        await sample(page);
        await page.click(act("list"), { scroll: null });
        await focus(page, "#q");
        await page.send("Input.insertText", { text: words });
        // The one box sends words of the visitor's own to the assistant: the chip asks them of all flats (BH-369).
        const own = words !== "Are pets allowed?";
        if (send === "press") await page.click('[data-action="all"]:not([data-id])');
        else {
          if (own) await focus(page, '#pages [data-action="all"]:not([data-id])');
          // A button takes Enter as a press only with the character it types.
          await page.send("Input.dispatchKeyEvent", own ? { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" } : { type: "rawKeyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
          await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
        }
        await page.until(() => Boolean(window.view.find("#asked")));
        await page.still(700);
        // An offered question brings its consent card, where Escape does nothing: the card is refused first.
        while (await page.run(() => Boolean(window.view.find('#asked [data-action="all-decline"]')))) await page.click('#asked [data-action="all-decline"]');
        await focus(page, "#asked header .x");
        await escape(page);
        assert.equal(await page.run(() => Boolean(window.view.find("#asked"))), false, "Escape closes the panel");
        assert.ok(await holds(page, '[data-action="all"]:not([data-id])'), `the focus is on "Ask all flats", not on ${await held(page)}`);
      });
    }
  }
  // BH-081
  test("the assistant's panel", LIMIT, async () => {
    const page = await visit(390, { model: [{ text: "Sample words." }] });
    await sample(page);
    await page.run(() => { const box = document.querySelector("#q"); box.value = "Would you say this street suits a light sleeper?"; box.dispatchEvent(new Event("input", { bubbles: true })); });
    await page.click("#go", { scroll: null });
    if (await page.run(() => Boolean(document.querySelector("#go.say")))) await page.click("#go", { scroll: null });
    await page.until(() => Boolean(window.view.find("#assistant") && /Sample words/.test(document.querySelector("#assistant").textContent)), 60_000);
    assert.ok(await focus(page, "#assistant header .x"));
    await escape(page);
    assert.equal(await page.run(() => Boolean(window.view.find("#assistant"))), false, "Escape closes the assistant's panel");
    assert.ok(await page.run(() => Boolean(document.activeElement?.closest("#sheet"))), `the focus stays in the sheet, not on ${await held(page)}`);
  });
  // BH-081
  test("a panel that no button opened (a card's address): the focus goes to the panel's place in the page", LIMIT, async () => {
    const page = await visit(390);
    await page.run(() => { location.hash = "#card=FW-7K2M"; });
    await page.until(() => Boolean(window.view.find('.pan [data-action="card-decline"]')));
    await page.still(700);
    await page.click(act("card-decline"));
    await focus(page, ".pan header .x");
    await escape(page);
    assert.deepEqual(await panels(page), [], "Escape closes the panel");
    assert.ok(await page.run(() => Boolean(document.activeElement?.closest("#pages"))), `the focus is in the flat's page, not on ${await held(page)}`);
  });
});

// The assistant's panel has no button of its own: a question sent from the box opens it, so the box is what opened it.
describe("the assistant's panel gives the focus back to the question box", () => {
  const OWN = "Would you say this street suits a light sleeper?"; // for the model
  const PAGES = "Which is quietest?"; // the page answers it itself
  /** The words are in the box; `send` is "Enter" or a press on the box's button, twice where the free line comes first. */
  async function ask(page, words, send) {
    await focus(page, "#q");
    await page.send("Input.insertText", { text: words });
    for (let i = 0; i < 2 && !(await page.run(() => Boolean(window.view.find("#assistant")))); i++) {
      if (send === "press") await page.click("#go", { scroll: null });
      else {
        await focus(page, "#q");
        await page.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
        await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
        await page.still(700);
      }
    }
    await page.until(() => Boolean(window.view.find("#assistant")), 60_000);
    await page.still(700);
  }
  const shuts = {
    "Escape from its ×": async (page) => { assert.ok(await focus(page, "#assistant header .x")); await escape(page); },
    "Escape with the keyboard nowhere": async (page) => { await page.run(() => document.activeElement.blur()); await escape(page); },
  };
  // BH-014
  for (const [how, shut] of Object.entries(shuts)) {
    for (const [from, words, send, start] of [["sent by the button", OWN, "press", "flat"], ["sent by Enter", OWN, "Enter", "flat"], ["answered by the page", PAGES, "Enter", "flat"], ["asked on the start screen", OWN, "press", "land"]]) {
      // BH-081
      test(`${how}, the question ${from}`, LIMIT, async () => {
        const page = await visit(390, { model: [{ text: "Sample words." }] });
        if (start === "flat") await sample(page);
        await ask(page, words, send);
        await shut(page);
        assert.equal(await page.run(() => Boolean(window.view.find("#assistant"))), false, "the panel closes");
        assert.ok(await holds(page, "#q"), `the focus is on the question box, not on ${await held(page)}`);
      });
    }
  }
  // A pointer press keeps the keyboard down on a touch phone: the focus goes to the open tab, as before, not into the box.
  const presses = {
    "a press on its ×": (page) => page.click("#assistant header .x", { scroll: null }),
    "a tap on its ×": async (page) => {
      await page.send("Emulation.setTouchEmulationEnabled", { enabled: true });
      const { x, y } = await page.run(() => { const r = window.view.find("#assistant header .x").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await page.still(700);
    },
  };
  // BH-014
  for (const [how, shut] of Object.entries(presses)) {
    for (const [from, words, start] of [["asked at a flat", OWN, "flat"], ["asked on the start screen", OWN, "land"], ["answered by the page", PAGES, "flat"]]) {
      // BH-081
      test(`${how}, the question ${from}: the open tab has the focus, not the box`, LIMIT, async () => {
        const page = await visit(390, { model: [{ text: "Sample words." }] });
        if (start === "flat") await sample(page);
        await ask(page, words, "press");
        await shut(page);
        assert.equal(await page.run(() => Boolean(window.view.find("#assistant"))), false, "the panel closes");
        assert.ok(await holds(page, '.tabs [aria-current="true"]'), `the focus is on the open tab, not on ${await held(page)}`);
      });
    }
  }
  for (const [key, code, text] of [["Enter", 13, "\r"], [" ", 32, " "]]) {
    // BH-014, BH-081
    test(`${key === " " ? "Space" : key} on its ×: the question box has the focus`, LIMIT, async () => {
      const page = await visit(390, { model: [{ text: "Sample words." }] });
      await sample(page);
      await ask(page, OWN, "press");
      assert.ok(await focus(page, "#assistant header .x"));
      await page.send("Input.dispatchKeyEvent", { type: "keyDown", key, code: key === " " ? "Space" : key, windowsVirtualKeyCode: code, text });
      await page.send("Input.dispatchKeyEvent", { type: "keyUp", key, code: key === " " ? "Space" : key, windowsVirtualKeyCode: code });
      await page.still(700);
      assert.ok(await holds(page, "#q"), `the focus is on the question box, not on ${await held(page)}`);
    });
  }
});

// "Check now?" goes while its panel is open and is drawn again once it is shut: it is what opened the panel.
describe("Escape on \"Your open questions\" gives the focus back to \"Check now?\"", () => {
  // BH-062
  for (const size of [390, 1280]) {
    // BH-081
    test(`at ${size}`, LIMIT, async () => {
      const page = await visit(size);
      await added(page);
      await page.click(act("keep-yes"));
      await page.run(() => {
        const key = Object.keys(localStorage).find((k) => JSON.parse(localStorage[k])?.flats), entry = JSON.parse(localStorage[key]);
        entry.put = [{ flat: entry.flats[0].id, fact: "pets", to: { kind: "message" }, date: new Date().toISOString().slice(0, 10) }];
        entry.at = "list";
        localStorage[key] = JSON.stringify(entry);
      });
      await page.load();
      await page.until(() => Boolean(window.view.find('[data-action="keep-check"]')));
      await page.click(act("keep-check"));
      assert.deepEqual(await panels(page), ["Your open questions"], "premise");
      assert.ok(await focus(page, "#check header .x"));
      await escape(page);
      await closedTo(page, act("keep-check"));
    });
  }
});

/* ---- what Escape does today, and keeps doing ---- */
// Guards of today's behaviour: these pass without the change, and so do the three "as today" layout cases and the
// hidden upload step above. They hold what the change must not move.
describe("Escape keeps what it does today", () => {
  for (const typed of ["", "is there a lift?"]) {
    // BH-081
    test(`in the question box ${typed ? "with words in it" : "while it is empty"}: the panel stays, and so do the words`, LIMIT, async () => {
      const page = await visit(390);
      await sample(page);
      await page.click(`.nine ${act("panel", "money")}`);
      await focus(page, "#q");
      await page.run((typed) => { document.querySelector("#q").value = typed; }, typed);
      await escape(page);
      await sleep(700); // fixed: the assertion is that nothing happens
      assert.deepEqual(await panels(page), ["Monthly cost"]);
      assert.equal(await page.run(() => document.querySelector("#q").value), typed);
      assert.ok(await holds(page, "#q"));
    });
  }
  for (const typed of ["72", "7", "about 60"]) {
    // BH-081
    test(`in the field for the listed size that holds "${typed}": the panel and the words stay`, LIMIT, async () => {
      const page = await visit(390);
      await added(page);
      await rooms(page);
      await focus(page, ".pan [data-plan-size]");
      await page.send("Input.insertText", { text: typed });
      await escape(page);
      await sleep(700); // fixed: the assertion is that nothing happens
      assert.deepEqual(await panels(page), ["Floor plan"]);
      assert.equal(await page.run(() => document.querySelector("[data-plan-size]").value), typed);
      assert.ok(await holds(page, "[data-plan-size]"));
    });
  }
  // BH-081
  test("in the field for the owner's reply that holds words: the panel and the words stay", LIMIT, async () => {
    const page = await visit(390);
    await sample(page);
    await askPanel(page);
    await page.click(act("decline"));
    await page.run(() => { const fold = document.querySelector("#reply").closest("details"); if (fold) fold.open = true; });
    await focus(page, "#reply");
    await page.send("Input.insertText", { text: "Yes, a small cat is fine." });
    await escape(page);
    await sleep(700); // fixed: the assertion is that nothing happens
    assert.equal((await panels(page)).length, 1);
    assert.equal(await page.run(() => document.querySelector("#reply").value), "Yes, a small cat is fine.");
  });
  const CARDS = {
    "its heading, where the page puts the keyboard": null,
    "Send it": '.pan [data-action="send"]',
    "Do not send": '.pan [data-action="decline"]',
    "the × of its panel": ".pan header .x",
  };
  for (const [name, where] of Object.entries(CARDS)) {
    // BH-081
    test(`on a consent card, the keyboard on ${name}: the card stays and nothing is sent`, LIMIT, async () => {
      const page = await visit(390);
      await sample(page);
      await askPanel(page);
      if (where) await focus(page, where);
      else assert.ok(await holds(page, "[data-card]"), "premise");
      const sent = page.outside.length;
      await escape(page);
      await sleep(700); // fixed: the assertion is that nothing happens
      assert.ok(await page.run(() => Boolean(window.view.find('.pan [data-action="send"]') && window.view.find('.pan [data-action="decline"]'))), "the card stays");
      assert.equal(page.outside.length, sent, "nothing is asked");
    });
  }
  // BH-081
  test("on the consent card of one question for all flats: it stays", LIMIT, async () => {
    const page = await visit(390);
    await sample(page);
    await page.click(act("list"), { scroll: null });
    await page.click(act("all", "pets"));
    await escape(page);
    await sleep(700); // fixed: the assertion is that nothing happens
    assert.ok(await page.run(() => Boolean(window.view.find('#asked [data-action="all-send"]'))));
  });
  for (const typed of ["", "Karl-Marx"]) {
    // BH-081
    test(`in the form that adds a flat${typed ? ", with words in its field" : ""}: the form closes, the panel behind it stays and the focus is on the plus`, LIMIT, async () => {
      const page = await visit(390);
      await sample(page);
      await page.click(`.nine ${act("panel", "money")}`);
      await page.click(act("add-flat"), { scroll: null });
      await focus(page, "#add-text");
      if (typed) await page.send("Input.insertText", { text: typed });
      await escape(page);
      await sleep(700); // fixed: the assertion is that nothing happens
      assert.equal(await page.run(() => Boolean(window.view.find("#pages .add"))), false);
      assert.deepEqual(await panels(page), ["Monthly cost"]);
      assert.ok(await holds(page, act("add-flat")));
    });
  }
  // BH-081
  test("with no panel open: the page and the focus stay", LIMIT, async () => {
    const page = await visit(390);
    await sample(page);
    const tile = `.nine ${act("panel", "night")}`;
    await focus(page, tile);
    const before = await page.run(() => document.querySelector("#pages").innerHTML);
    await escape(page);
    await sleep(700); // fixed: the assertion is that nothing happens
    assert.equal(await page.run(() => document.querySelector("#pages").innerHTML), before);
    assert.ok(await holds(page, act("panel", "night")));
  });
});

// A card of the kit that waits stands in the assistant's panel, and the panel's × answers it with a no (Answers.close).
// Escape must not give that no. The markup is the runtime's own (runtime/ui.js); each press on the card is written down.
describe("Escape on a card of the kit that waits in the assistant's panel", () => {
  const CARDS = {
    "a partner's consent card": {
      html: '<div class="ns-msg bot ns-consent"><div class="ns-consent-title" tabindex="-1">Contact <b>A partner</b> on your behalf?</div><div class="ns-consent-actions"><button data-d="allow">Allow</button><button data-d="always">Always allow</button><button data-d="decline" class="ghost">Decline</button></div></div>',
      from: ["#assistant .ns-consent-title", '#assistant [data-d="allow"]', '#assistant [data-d="decline"]', "#assistant header .x", null],
      answered: ".ns-consent-actions",
    },
    "the card for a partner's own window": {
      html: '<div class="ns-msg bot ns-consent ns-action-window"><div class="ns-consent-title">A partner will open its own window.</div><div class="ns-consent-actions"><button data-d="open">Open A partner</button><button data-d="cancel" class="ghost">Cancel</button></div></div>',
      from: ['#assistant [data-d="open"]', "#assistant header .x", null],
      answered: ".ns-consent-actions",
    },
    "the card that asks for a missing link": {
      html: '<div class="ns-msg bot ns-linker"><div class="ns-linker-title">Link a partner</div><form class="ns-linker-form"><input type="url" required aria-label="Target nsDeploy site URL"><button type="button">Link</button><button type="button" class="ghost">Cancel</button></form></div>',
      from: ["#assistant .ns-linker input", "#assistant .ns-linker .ghost", "#assistant header .x", null],
      answered: ".ns-linker-form", // the kit keeps the form and writes its last words into it
    },
  };
  /** The assistant's panel is open with an answer, and the card stands in it. */
  async function withCard(size, html) {
    const page = await visit(size, { model: [{ text: "Sample words." }] });
    await sample(page);
    await page.run(() => { const box = document.querySelector("#q"); box.value = "Would you say this street suits a light sleeper?"; box.dispatchEvent(new Event("input", { bubbles: true })); });
    await page.click("#go", { scroll: null });
    if (await page.run(() => Boolean(document.querySelector("#go.say")))) await page.click("#go", { scroll: null });
    await page.until(() => Boolean(window.view.find("#assistant") && /Sample words/.test(document.querySelector("#assistant").textContent)), 60_000);
    await page.run((html) => {
      document.querySelector("#ai-answer").insertAdjacentHTML("beforeend", html);
      window.pressed = [];
      document.querySelector("#assistant").addEventListener("click", (e) => { const b = e.target.closest(".ns-consent button, .ns-linker button"); if (b) window.pressed.push(b.textContent); });
    }, html);
    return page;
  }
  for (const [name, { html, from, answered }] of Object.entries(CARDS)) {
    for (const size of [390, 1280]) {
      // BH-014, BH-081
      test(`at ${size}, ${name}: it stays, nothing on it is pressed and the panel stays`, LIMIT, async () => {
        const page = await withCard(size, html);
        for (const where of from) {
          if (where) assert.ok(await focus(page, where), where);
          else await page.run(() => document.activeElement.blur());
          await escape(page);
          await sleep(700); // fixed: the assertion is that nothing happens
          assert.deepEqual(await page.run(() => window.pressed), [], `pressed, from ${where}`);
          assert.ok(await page.run(() => Boolean(window.view.find("#assistant"))), `the panel stays, from ${where}`);
        }
      });
    }
    // BH-081
    test(`${name}, once it is answered: Escape closes the panel again`, LIMIT, async () => {
      const page = await withCard(390, html);
      await page.run((answered) => { document.querySelector(`#assistant ${answered}`).innerHTML = '<div class="ns-consent-done">Declined</div>'; }, answered);
      if (answered === ".ns-consent-actions") await page.run(() => { const a = document.querySelector("#assistant .ns-consent-actions"); a.outerHTML = a.innerHTML; });
      assert.ok(await focus(page, "#assistant header .x"));
      await escape(page);
      assert.equal(await page.run(() => Boolean(window.view.find("#assistant"))), false);
    });
  }
});

/* ---- 4. the findings of review round 1 ---- */
/** An added flat with one open question put to the owner, so that "Check now?" opens the open questions. */
async function openQuestions(page) {
  await added(page);
  await page.click(act("keep-yes"));
  await page.run(() => {
    const key = Object.keys(localStorage).find((k) => JSON.parse(localStorage[k])?.flats), entry = JSON.parse(localStorage[key]);
    entry.put = [{ flat: entry.flats[0].id, fact: "pets", to: { kind: "message" }, date: new Date().toISOString().slice(0, 10) }];
    entry.at = "list";
    localStorage[key] = JSON.stringify(entry);
  });
  await page.load();
  await page.until(() => Boolean(window.view.find('[data-action="keep-check"]')));
  await page.click(act("keep-check"));
}
async function assistant(page) {
  await sample(page);
  await page.run(() => { const box = document.querySelector("#q"); box.value = "Would you say this street suits a light sleeper?"; box.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.click("#go", { scroll: null });
  if (await page.run(() => Boolean(document.querySelector("#go.say")))) await page.click("#go", { scroll: null });
  await page.until(() => Boolean(window.view.find("#assistant") && /Sample words/.test(document.querySelector("#assistant").textContent)), 60_000);
}

describe("the form that adds a flat, the assistant's panel and the open questions have the panel's gap", () => {
  for (const size of [390, 320, 1280]) {
    // BH-081
    test(`at ${size}: the form that adds a flat`, LIMIT, async () => {
      const page = await visit(size);
      await sample(page);
      await page.click(act("add-flat"), { scroll: null });
      none(await apart(page, "the form that adds a flat", "#pages .add"));
    });
    // Guards: these two pass without a change.
    // BH-081
    test(`at ${size}: the assistant's panel`, LIMIT, async () => {
      const page = await visit(size, { model: [{ text: "Sample words." }] });
      await assistant(page);
      none(await apart(page, "the assistant's panel", "#assistant"));
    });
    // BH-081
    test(`at ${size}: the open questions`, LIMIT, async () => {
      const page = await visit(size);
      await openQuestions(page);
      none(await apart(page, "your open questions", "#check"));
    });
  }
});

describe("the flats of one question for all flats add no space of their own at either end", () => {
  for (const size of [390, 320, 1280]) {
    // BH-081
    test(`at ${size}`, LIMIT, async () => {
      const page = await visit(size);
      await sample(page);
      await page.click(act("list"), { scroll: null });
      await page.click(act("all", "pets"));
      const space = () => page.run(() => {
        const all = window.view.find("#asked .all3"), lanes = all.querySelectorAll(".lane");
        const inside = (lane) => [...lane.children].map((e) => e.getBoundingClientRect()).filter((box) => box.height);
        return [
          Math.min(...inside(lanes[0]).map((box) => box.top)) - all.previousElementSibling.getBoundingClientRect().bottom,
          // Where nothing follows the flats (no message to copy any more, BH-326), the panel's own padding is all that stands under them: counted as the 12 of a following block.
          (all.nextElementSibling ? all.nextElementSibling.getBoundingClientRect().top : all.parentElement.getBoundingClientRect().bottom - parseFloat(getComputedStyle(all.parentElement).paddingBottom) + 12)
            - Math.max(...inside(lanes[lanes.length - 1]).map((box) => box.bottom)),
        ].map(Math.round);
      });
      for (const when of ["asked", "refused"]) {
        if (when === "refused") await page.click(`#asked ${act("all-decline")}`);
        const [over, under] = await space();
        assert.ok(over >= 11 && over <= 13 && under >= 11 && under <= 13, `${when}: ${over} px over the first flat, ${under} px under the last`);
      }
    });
  }
});

describe("a closed text row of a question has its words in the middle of its height", () => {
  for (const size of [390, 320, 1280]) {
    // BH-081
    test(`at ${size}`, LIMIT, async () => {
      const page = await visit(size);
      await sample(page);
      await askPanel(page);
      const off = () => page.run(() => [...document.querySelectorAll(".pan summary.lnk")].filter(window.view.seen).map((row) => {
        const words = document.createRange();
        words.selectNodeContents(row);
        const box = row.getBoundingClientRect(), text = words.getBoundingClientRect();
        return { row: row.textContent, height: box.height, off: Math.round(Math.abs(text.top + text.bottom - box.top - box.bottom) / 2) };
      }));
      for (const when of ["the consent card", "the card refused"]) {
        if (when === "the card refused") await page.click(act("decline"));
        const rows = await off();
        assert.ok(rows.length, `${when}: it has a closed row`);
        assert.deepEqual(rows.filter((row) => row.off > 2 || row.height < 44), [], when);
      }
    });
  }
});

// The owner's card (BH-325) has no × of its own. Escape from there must not press the × of another panel, and so answer a
// waiting card of the kit with a no. ("Moving in?", which this case used before, is gone from All flats: BH-314.)
describe("Escape in a panel without a ×", () => {
  for (const size of [390, 1280]) {
    // BH-081
    test(`at ${size}, while a card waits in the assistant's panel: nothing is pressed`, LIMIT, async () => {
      const page = await visit(size, { model: [{ text: "Sample words." }] });
      await sample(page);
      await page.click(act("register-owner"));
      await page.until(() => Boolean(window.view.find("#ask-card")));
      await page.run(() => {
        const panel = document.querySelector("#assistant");
        panel.hidden = false;
        document.querySelector("#ai-answer").innerHTML = '<div class="ns-msg bot ns-consent"><div class="ns-consent-actions"><button data-d="allow">Allow</button><button data-d="decline">Decline</button></div></div>';
        window.pressed = 0;
        panel.querySelector("header .x").addEventListener("click", () => window.pressed++);
      });
      assert.ok(await page.run(() => Boolean(window.view.find("#assistant header .x"))), "premise: the card's panel is on the screen");
      assert.ok(await focus(page, '#ask-card [data-action="consent-no"]'));
      await escape(page);
      await sleep(700); // fixed: the assertion is that nothing happens
      assert.equal(await page.run(() => window.pressed), 0, "the × of the card's panel is not pressed");
      assert.ok(await holds(page, '[data-action="consent-no"]'), "the focus stays");
    });
  }
});
