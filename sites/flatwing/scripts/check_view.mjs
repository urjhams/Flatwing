// node scripts/check_view.mjs [<folder>] [--size 390|1280] [--only <words>] [--motion full|less]
// The check that what a visitor presses comes into view (the judge's report of 2026-12-25). It opens the real page in headless
// Chrome at 390 by 844 and 1280 by 820, with and without "less motion", presses every control with data-action by a real
// mouse press, and measures 400 ms later where the first line of what opened stands: inside the visible part of the
// scrolling sheet, not under the tab strip, the question box or the bar of the tour. Exit 1 when one is not, 2 without Chrome.
// Nothing leaves the machine: the files come from <folder> (the staged site, or this site after its copy-*.mjs), the city's
// figures from data/baked/tour.json, and the other sites answer with words of this file.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const SITE = "https://flatwing.test/";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".hocon": "text/plain" };
const PLACES = ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
/** Where Chrome is on this machine, or undefined. CHROME names another place. */
export const chromePath = () => [process.env.CHROME, ...PLACES].find((path) => path && existsSync(path));
export const WAIT = 400; // ms from the press until it has to be there
export const SIZES = { 390: [390, 844, true], 1280: [1280, 820, false] };
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/* The page's side: what is measured. It is sent to the page as text. */
const MEASURE = () => {
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden"; };
  const find = (selector, from = document) => [...from.querySelectorAll(selector)].find(seen);
  /** What of the sheet can be seen: from its top to the question box, the tour or the edge of the screen. */
  const part = () => {
    const page = document.querySelector("#pages .page")?.getBoundingClientRect();
    if (!page) return { top: 0, bottom: innerHeight };
    const under = ["#dock", "#tour"].map((s) => find(s)?.getBoundingClientRect().top).filter((top) => top > page.top);
    return { top: page.top, bottom: Math.min(page.bottom, innerHeight, ...under) };
  };
  /** The first line of words in an element. */
  const line = (element) => {
    const all = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    while (all.nextNode()) {
      if (!all.currentNode.data.trim() || !seen(all.currentNode.parentElement)) continue;
      const range = document.createRange();
      range.selectNodeContents(all.currentNode);
      const box = range.getClientRects()[0];
      if (box?.height) return { top: box.top, bottom: box.bottom, words: all.currentNode.data.trim().slice(0, 60) };
    }
    return null;
  };
  const inside = (box) => { const { top, bottom } = part(); return Boolean(box) && box.top >= top - 1 && box.bottom <= bottom + 1; };
  const control = (action, id) => find('[data-action="' + action + '"]' + (id == null ? "" : "[data-id=" + JSON.stringify(id) + "]"));
  window.view = { seen, find, part, line, inside, control };
};

/* Waits, in the page, until it stands still: the sheet and its page at the same place and scroll, the same words, no animation
   that will end still running, all unchanged for 160 ms. Never longer than max. It cannot see a timer or an answer still to come. */
const STILL = (max) => new Promise((done) => {
  const end = performance.now() + max;
  let last = "", since = performance.now();
  const look = () => {
    const page = document.querySelector("#pages .page"), rect = (e) => e && Object.values(e.getBoundingClientRect().toJSON()).join();
    const moving = document.getAnimations().some((a) => a.playState === "running" && a.effect?.getComputedTiming().iterations !== Infinity);
    const now = [rect(page), rect(document.querySelector("#sheet")), page?.scrollTop, (page ?? document.body).textContent].join("|");
    const time = performance.now();
    if (moving || now !== last) { last = now; since = time; }
    if (time - since >= 160 || time >= end) done();
    else setTimeout(look, Math.min(40, end - time));
  };
  look();
});

/** Files of the site for the page, with the headers its _headers file gives the page itself. */
function filesOf(root) {
  const policy = /^\/\n\s+Content-Security-Policy: (.*)$/m.exec(readFileSync(join(root, "_headers"), "utf8"))?.[1];
  return (url) => {
    const path = normalize(decodeURIComponent(new URL(url).pathname)), file = join(root, path.endsWith("/") ? path + "index.html" : path);
    if (!existsSync(file)) return { code: 404, type: "text/plain", body: Buffer.from("no") };
    return { code: 200, type: TYPES[extname(file)] ?? "application/octet-stream", body: readFileSync(file), policy: path === "/" ? policy : undefined };
  };
}

/** The scripted model's next words, or its next call of an action, as the relay streams them. Nothing when the script is over. */
export function says(script) {
  const next = script.shift();
  if (!next) return {};
  const delta = next.text ? { content: next.text } : { tool_calls: [{ index: 0, id: "c" + script.length, type: "function", function: { name: next.tool, arguments: JSON.stringify(next.args ?? {}) } }] };
  const parts = [{ delta: { role: "assistant", ...delta }, finish_reason: null }, { delta: {}, finish_reason: next.text ? "stop" : "tool_calls" }];
  return { code: 200, type: "text/event-stream", body: Buffer.from(parts.map((part) => "data: " + JSON.stringify({ choices: [{ index: 0, ...part }] }) + "\n\n").join("") + "data: [DONE]\n\n") };
}

/** Headless Chrome over a pipe: no port is opened. */
export async function startChrome(life = 600_000) {
  const profile = mkdtempSync(join(tmpdir(), "check-view-"));
  const chrome = spawn(chromePath(), ["--headless=new", "--remote-debugging-pipe", "--user-data-dir=" + profile, "--no-first-run", "--no-default-browser-check", "--disable-background-networking", "--disable-component-update", "--disable-sync", "--ignore-gpu-blocklist", "--hide-scrollbars", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "about:blank"], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
  const [, , , to, from] = chrome.stdio, open = new Map(), heard = new Set();
  let id = 0, rest = Buffer.alloc(0), over = null;
  const end = (why) => { over ??= new Error(why); for (const { no } of open.values()) no(over); open.clear(); };
  chrome.on("error", (error) => end(error.message));
  chrome.on("exit", () => end("Chrome ended"));
  to.on("error", () => {});
  from.on("data", (data) => {
    rest = Buffer.concat([rest, data]);
    for (let at; (at = rest.indexOf(0)) >= 0; rest = rest.subarray(at + 1)) {
      const message = JSON.parse(rest.subarray(0, at).toString());
      if (!message.id) { for (const listen of heard) listen(message); continue; }
      open.get(message.id)?.ok(message);
      open.delete(message.id);
    }
  });
  const send = (method, params = {}, sessionId = undefined) => new Promise((ok, no) => {
    if (over) return no(over);
    const mine = ++id, late = setTimeout(() => { open.delete(mine); no(new Error(method + " took too long")); }, 30_000);
    open.set(mine, { ok: (m) => { clearTimeout(late); if (m.error) no(new Error(method + ": " + m.error.message)); else ok(m.result); }, no: (e) => { clearTimeout(late); no(e); } });
    to.write(JSON.stringify({ id: mine, method, params, sessionId }) + "\0");
  });
  // No run leaves its Chrome behind: it ends with node, on a signal that would end node, and after ten minutes at the latest.
  const kill = () => chrome.kill("SIGKILL");
  process.once("exit", kill);
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.once(signal, () => { kill(); process.kill(process.pid, signal); });
  setTimeout(kill, life).unref();
  const stop = async () => { chrome.kill(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); };
  try { await send("Browser.getVersion"); } catch (error) { await stop(); throw error; }
  return { send, heard, stop };
}

/** The page of the site in a tab of its own. */
export async function openPage(chrome, root, { size = "390", less = false, model = [] } = {}) {
  const files = filesOf(root), [width, height, mobile] = SIZES[size];
  const { browserContextId } = await chrome.send("Target.createBrowserContext"), { targetId } = await chrome.send("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await chrome.send("Target.attachToTarget", { targetId, flatten: true }), send = (method, params) => chrome.send(method, params, sessionId);
  const outside = [], errors = [];
  chrome.heard.add((message) => {
    if (message.sessionId !== sessionId) return;
    if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.exception?.description ?? "an error");
    if (message.method !== "Fetch.requestPaused") return;
    const { requestId, request } = message.params, own = request.url.startsWith(SITE);
    if (!own) outside.push(request.url);    const { code, type, body, policy } = own ? files(request.url) : { code: 503, type: "application/json", body: Buffer.from("{}"), ...(/workers\.dev/.test(request.url) && (request.method === "OPTIONS" ? { code: 204 } : says(model))) };
    const headers = { "content-type": type, "access-control-allow-origin": "*", "access-control-allow-headers": "content-type, authorization, *", ...(policy && { "content-security-policy": policy }) };
    send("Fetch.fulfillRequest", { requestId, responseCode: code, responseHeaders: Object.entries(headers).map(([name, value]) => ({ name, value })), body: body.toString("base64") }).catch(() => {});
  });
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Fetch.enable", { patterns: [{ urlPattern: "http*" }] });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "(" + MEASURE + ")()" });
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: less ? "reduce" : "no-preference" }] });
  /** Runs a function in the page, with values that can be written as JSON. */
  const run = async (work, ...values) => {
    const { result, exceptionDetails } = await send("Runtime.evaluate", { expression: "(" + work + ")(" + values.map((v) => JSON.stringify(v) ?? "undefined").join(",") + ")", returnByValue: true, awaitPromise: true });
    if (exceptionDetails) throw new Error((exceptionDetails.exception?.description ?? exceptionDetails.text).slice(0, 400));
    return result.value;
  };
  const until = async (work, ms = 15_000, ...values) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) if (await run(work, ...values)) return;
    throw new Error("the page did not get there: " + String(work).slice(0, 120));
  };
  /** Until the page stands still, at most max ms: what a fixed sleep after a press or an update waited for. */
  const still = async (max) => {
    const end = Date.now() + max;
    await run(STILL, max).catch(() => sleep(Math.max(0, end - Date.now()))); // the press led away: wait the time out
  };
  const page = {
    size, outside, errors, model, run, until, send, still,
    async load() {
      await send("Page.navigate", { url: SITE });
      await until(() => Boolean(document.querySelector("#q") && window.view));
      await until(() => !document.querySelector("#c").hidden, 8000).catch(() => {}); // the 3D may be missing here
    },
    /** A press by the mouse at the middle of what a selector finds: the browser gives the button the focus first, as a visitor's press does. scroll: "center", or null to leave the page where it is. Then waits until the page stands still, at most wait ms (1500 ms or more: the whole wait). */
    async press(selector, { scroll = "center", wait = WAIT } = {}) {
      const at = await run((sel, block) => {
        const e = window.view.find(sel);
        if (!e) return null;
        if (block) e.scrollIntoView({ block, inline: "nearest", behavior: "instant" });
        const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, hit = document.elementFromPoint(x, y);
        return { x, y, hit: e.contains(hit), over: hit?.id || hit?.className };
      }, selector, scroll);
      if (!at) throw new Error("not on the page: " + selector);
      if (!at.hit) throw new Error("covered by " + at.over + ": " + selector);
      await sleep(30); // the scroll of the script is heard
      for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: at.x, y: at.y, button: "left", clickCount: 1 });
      // A wait of 1500 ms or more is for what still() cannot see (the camera on the canvas, a timer): it stays fixed.
      await (wait >= 1500 ? sleep(wait) : still(wait));
    },
    async shot(path) { writeFileSync(path, Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64")); },
    close: () => chrome.send("Target.disposeBrowserContext", { browserContextId }),
  };
  return page;
}

/* What is pressed, and what has to be seen then */

const EXAMPLE = "Kontakt der Wohnung\nAnbieter: degewo\nKarl-Marx-Allee 90, 10243 Berlin\nKaltmiete: 900 €\nWohnfläche: 60 m²\nZimmer: 2\nEtage: 3. OG\nFernwärme\nE-Mail: vermietung@degewo-berlin.net"; // invented
/**
 * Puts the tour's address with all its recorded figures into the page, with a listing or without, and gives the other
 * sites their words. Each answer takes "late" ms.
 */
const SETUP = async (listing, late) => {
  const [{ page }, { partners }, store, record] = await Promise.all([import("/agents/page_link.js"), import("/js/ui/partners.js"), import("/js/ui/store.js"), fetch("/data/baked/tour.json").then((r) => r.json())]);
  const after = (value) => new Promise((done) => setTimeout(() => done(value), late)), day = record.recorded;
  Object.assign(partners, {
    ask: ({ refs }) => after(refs.map((ref) => ({ ref, known: true, pets: "yes", bedroom: "yard", available: true, as_of: day }))),
    card: ({ ref }) => after({ ref, known: true, by: "card", as_of: day, answers: { pets: "yes" } }),
    register: () => after({ ok: true, deadline: { text: "Sample answer: within two weeks." }, documents: [{ en: "Sample document", de: "Muster" }], sources: [{ title: "Sample source", url: "https://law.example/a" }] }),
    contact: () => after({ answer: "not_listed", sentence: "Sample sentence.", host: "degewo-berlin.net", sources: [], contact_pages: [] }),
  });
  let state = page.get();
  if (!state.flats.some((f) => !f.sample)) {
    state = store.addText(state, record.address.label.split(",")[0]);
    const id = state.waiting;
    state = store.learned(store.found(state, id, [record.address]), id, record.facts, false, new Date().toISOString().slice(0, 10));
    if (listing) state = store.addText(state, listing, { attach: id });
    page.update({ ...state, keep: { ...state.keep, later: true } });
  }
  return page.get().flats.find((f) => !f.sample).id;
};
const SAVE = () => import("/agents/page_link.js").then(({ page }) => { window.view.saved = page.get(); window.view.now = () => page.get(); });
const BACK = () => import("/agents/page_link.js").then(({ page }) => { document.activeElement?.blur(); page.update({ ...window.view.saved }); const sheet = document.querySelector("#pages .page"); if (sheet) sheet.scrollTop = 0; });
const SHOW = (at, panel) => import("/agents/page_link.js").then(({ page }) => page.update({ ...page.get(), at, panel, card: null, notice: null, all: null, after: undefined, desk: null }));

/** What a press opens: its own first line has to be seen. */
const OPENS = { panel: ".pan", offer: ".pan", ask: ".pan", desk: ".desk [data-action=desk-send]", register: "[data-action=register-send]", "rent-near": "[data-action=rent-near-send]", all: "#asked", "keep-check": "#check", "add-flat": ".add" };
/** The two buttons of a consent card: with its heading they are seen without scrolling, and the focus is in it. */
const CARDS = { desk: "desk", register: "register", "rent-near": "rent-near", all: "all", ask: "" };
/** These lead away, need a reply, or are pressed in a scene of their own. */
const APART = ["home", "restart", "copy", "all-copy", "tabs-back", "tabs-next", "keep-forget-yes", "trial"];

/** What the page shows after a press: [] when all of it can be seen, else what cannot. */
const JUDGE = (action, id, opens, card, screen) => {
  const { find, line, inside, control, part, seen } = window.view, wrong = [], region = part();
  const say = (what, box) => wrong.push(what + (box ? " at " + Math.round(box.top) + " to " + Math.round(box.bottom) : " is not there") + ", visible " + Math.round(region.top) + " to " + Math.round(region.bottom));
  const send = card === undefined ? null : find("[data-action=" + (card ? card + "-" : "") + "send]"), no = send && find("[data-action=" + (card ? card + "-" : "") + "decline]");
  if (send) {
    // The heading of a card is the bold question before its button.
    const all = [...send.closest(".pan").querySelectorAll("b")].filter((b) => seen(b) && b.compareDocumentPosition(send) & Node.DOCUMENT_POSITION_FOLLOWING && /\?$/.test(b.textContent.trim()));
    const heading = all.at(-1), tall = heading && no ? Math.max(no.getBoundingClientRect().bottom, send.getBoundingClientRect().bottom) - heading.getBoundingClientRect().top : 0;
    if (heading && !inside(line(heading))) say("the heading of the card", line(heading));
    if (tall && tall <= region.bottom - region.top) for (const b of [send, no]) if (!inside(b.getBoundingClientRect())) say(b.textContent, b.getBoundingClientRect());
    if (heading && !(document.activeElement === heading.closest("[tabindex]") || send.parentElement.contains(document.activeElement) && document.activeElement.compareDocumentPosition(send) & Node.DOCUMENT_POSITION_FOLLOWING)) wrong.push("the focus is not on the card, but on " + (document.activeElement.dataset?.action ?? document.activeElement.tagName));
    return wrong;
  }
  const pill = document.querySelector("#isle.on"); // the pill at the top says what happened
  if (opens && !(pill && !find(opens))) {
    const one = find(opens), first = one && line(one);
    if (!inside(first)) say("the first line" + (first ? ' "' + first.words + '"' : ""), first);
    return wrong;
  }
  const own = control(action, id), focus = document.activeElement !== document.body && document.activeElement;
  const news = [...document.querySelectorAll("#pages [role=status], #pages .asking, #pages [role=alert]")].find((e) => seen(e) && inside(line(e)));
  const { at, panel } = window.view.saved, now = window.view.now();
  if (screen || at !== now.at || panel !== now.panel) return (find("#pages .page") ?? document.querySelector("#land")).scrollTop <= 1 ? wrong : [...wrong, "the screen does not start at its top"];
  const ranking = !own && action === "undo" && find("#pages .flats"); // the last Undo is gone, and the ranking is what it changed
  if (ranking && inside(line(ranking))) return wrong;
  if (own ? inside(own.getBoundingClientRect()) : document.querySelector("#pages .page")?.scrollTop === 0) return wrong;
  if (news || pill || (focus && !focus.closest("#strip") && inside(focus.getBoundingClientRect()))) return wrong;
  if (focus?.closest("#dock, .add")) return wrong; // the page asks for a text
  say(own ? "the pressed control" : "what the press left", (own || focus || null)?.getBoundingClientRect());
  return wrong;
};
/** The controls of the open screen, each once. */
const CONTROLS = () => {
  const all = [...document.querySelectorAll("#pages [data-action]")].filter((e) => window.view.seen(e) && !e.disabled).map((e) => [e.dataset.action, e.dataset.id]);
  return [...new Map(all.map((one) => [one.join("/"), one])).values()];
};
const selectorOf = ([action, id]) => '#pages [data-action="' + action + '"]' + (id == null ? "" : "[data-id=" + JSON.stringify(id) + "]");

/** Presses every control of one screen, each from the same state. report(name, wrong) hears each one. */
async function pressAll(page, name, report, { skip = [], late = 0 } = {}) {
  await page.run(() => document.querySelectorAll("#pages details").forEach((d) => { d.open = false; }));
  await page.run(SAVE);
  const pressed = [];
  for (const one of await page.run(CONTROLS)) {
    const [action, id] = one, key = action + (id == null ? "" : " " + id);
    if (APART.includes(action) || skip.includes(action)) continue;
    await page.press(selectorOf(one)).then(() => sleep(late));
    report(name + " > " + key, await page.run(JUDGE, action, id, OPENS[action], CARDS[action], ["open", "list", "shut", "remove"].includes(action) && id !== "samples"));
    pressed.push(one);
    await page.run(BACK);
    await sleep(60);
  }
  // Every line that unfolds, too: its first line under the title is seen.
  await sleep(700); // the last press may have led to the start screen: the sheet comes up again
  const folds = await page.run(() => [...document.querySelectorAll("#pages summary")].filter(window.view.seen).map((e, i) => { e.dataset.check = i; return e.textContent.trim().slice(0, 40); }));
  for (const [i, title] of folds.entries()) {
    await page.press('#pages summary[data-check="' + i + '"]', { wait: 200 });
    report(name + " > unfold " + title, await page.run((n) => {
      const { find, inside, seen } = window.view, summary = find('#pages summary[data-check="' + n + '"]'), body = summary && [...summary.parentElement.children].find((e) => e !== summary && seen(e));
      if (!summary?.parentElement.open || !body) return ["it did not unfold"];
      const { top, height } = body.getBoundingClientRect();
      return inside({ top, bottom: top + Math.min(height, 40) }) ? [] : ["what it holds is not in view"];
    }, i));
    await page.press('#pages summary[data-check="' + i + '"]', { wait: 50 });
  }
  return pressed;
}

/** Opens a card, presses its "Send it" or "Do not send", and looks for the first line of what comes: the page's sentence or the answer. */
async function answer(page, name, open, act, report) {
  await page.press(open);
  await page.until((sel) => Boolean(window.view.find(sel)), 5000, act);
  report(name + " > its card", await page.run(JUDGE, null, null, null, act.includes("card-") ? "card" : /"([a-z-]+?)-?(?:send|decline)"/.exec(act)?.[1] ?? "", false));
  await page.run(SAVE);
  // The card fits, or he scrolls down to its buttons, as a visitor would.
  await page.press(act, { scroll: await page.run((sel) => (window.view.inside(window.view.find(sel).getBoundingClientRect()) ? null : "end"), act) });
  report(name + " > " + act + ", at once", await page.run(NEWS));
  await sleep(900);
  report(name + " > " + act + ", the answer", await page.run(NEWS));
}
/** Something that says what happened is seen: the line "Asking ...", a sentence of the page, or an answer with its source. */
const NEWS = () => {
  const { seen, inside, line } = window.view, all = [...document.querySelectorAll("#pages .page :is(.asking, [role=status], [role=alert], .who), #isle.on")].filter(seen);
  return all.some((e) => e.id === "isle" || inside(line(e))) ? [] : ["nothing in view says what happened (" + all.length + " such lines elsewhere)"];
};
const act = (action, id) => '#pages [data-action="' + action + '"]' + (id ? '[data-id="' + id + '"]' : "");

/** For a script that takes pictures of the same states. */
export const STEPS = { SETUP, SHOW, EXAMPLE, act };

/** All the scenes. Each gets a fresh page. */
export const SCENES = {
  async tiles(page, report) {
    const id = await page.run(SETUP, null, 50);
    await sleep(600);
    await pressAll(page, "address", report);
    for (const panel of ["night", "sun", "work", "food", "kids", "safety", "green", "money", "rent", "rooms", "offer"]) {
      await page.run(SHOW, id, panel);
      await sleep(150);
      if (await page.run(() => Boolean(window.view.find(".pan")))) await pressAll(page, panel, report);
      else report(panel, ["no such panel"]);
    }
  },
  async listing(page, report) {
    const id = await page.run(SETUP, EXAMPLE, 50);
    await sleep(600);
    await pressAll(page, "listing", report);
    for (const panel of ["rent", "offer", "money"]) {
      await page.run(SHOW, id, panel);
      await sleep(300);
      await pressAll(page, "listing, " + panel, report);
    }
  },
  async reply(page, report) {
    // A pasted reply that answers, one that settles nothing, and one with a warning: what it changed is seen after "Read it".
    await page.run(SETUP, null, 50);
    for (const [flat, fact, words] of [["marzahn", "heating", "Die Heizung läuft nicht."], ["marzahn", "genuine", "1"], ["kreuzberg", "pets", "Melden Sie sich gern noch einmal."], ["karlshorst", "genuine", "Bitte überweisen Sie die Kaution vor der Besichtigung."]]) {
      await page.run(SHOW, flat, null);
      await sleep(500);
      await page.press(act(fact === "genuine" ? "offer" : "ask", fact), { wait: 600 });
      if (fact === "genuine") await page.press(act("ask", fact), { wait: 600 });
      if (await page.run(() => !document.querySelector("#reply").closest("details").open)) await page.press("#pages details:has(#reply) > summary");
      await page.run((text) => { document.querySelector("#reply").value = text; }, words);
      await page.press(act("read"));
      report(`${flat}, ${fact} > Read it "${words}"`, await page.run(() => {
        const { find, inside, line } = window.view, told = find("#pages .pan [data-reply]");
        return told && inside(line(told)) ? [] : [told ? "the reply is read, but not in view" : "nothing says what the reply changed"];
      }));
    }
  },
  async samples(page, report) {
    await page.run(SETUP, null, 50);
    for (const id of ["karlshorst", "kreuzberg", "marzahn"]) {
      await page.run(() => import("/js/ui/store.js").then(({ open }) => import("/agents/page_link.js").then(({ page: p }) => p.update(open(p.get(), "samples")))));
      await page.run(SHOW, id, null);
      await sleep(500);
      await pressAll(page, id, report);
    }
  },
  async first(page, report) {
    // The first press of a visit is on the guide of a sample: the list of checked sites is read only now, and the card grows.
    await page.press('#land [data-action="open"]', { wait: 1200 });
    await page.press("#pages .guide summary");
    await page.press(act("register"), { wait: 600 });
    report("the guide's card, first of all", await page.run(JUDGE, null, null, null, "register", false));
  },
  async look(page, report) {
    const id = await page.run(SETUP, null, 50);
    await page.run(SHOW, "list", null);
    await sleep(700);
    report("All flats, its wishes and questions", await page.run(() => [...document.querySelectorAll("#pages .chips:not(.wishes) button")].filter((b) => { b.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" }); const r = b.getBoundingClientRect(), box = document.querySelector("#pages .page").getBoundingClientRect(); return r.right > box.right - 15 || r.left < box.left + 15; }).map((b) => '"' + b.textContent + '" is cut off at the edge')));
    await page.run(SHOW, id, "rooms");
    await sleep(700);
    report("Add plan, the size", await page.run(() => { const { borderTopWidth, height, borderTopLeftRadius } = getComputedStyle(document.querySelector("[data-plan-size]")); return borderTopWidth === "0px" && parseFloat(height) >= 44 && parseFloat(borderTopLeftRadius) > 8 ? [] : ["the field has the browser's own look: " + height + " high, border " + borderTopWidth]; }));
  },
  async cards(page, report) {
    const id = await page.run(SETUP, EXAMPLE, 700);
    const at = async (screen, panel) => { await page.run(SHOW, screen, panel); await sleep(400); };
    for (const no of [true, false]) {
      const go = (name) => act((name ? name + "-" : "") + (no ? "decline" : "send"));
      await page.run(() => import("/js/ui/store.js").then(({ open }) => import("/agents/page_link.js").then(({ page: p }) => p.get().flats.some((f) => f.sample && f.aside) && p.update(open(p.get(), "samples")))));
      await at("kreuzberg", null);
      await answer(page, "the company", act("ask", "pets"), go(""), report);
      await at(id, "offer");
      await answer(page, "the landlords desk", act("desk"), go("desk"), report);
      await at(id, "rent");
      await answer(page, "GUTHMANN", act("rent-near"), go("rent-near"), report);
      await at("list", null);
      await answer(page, "all flats", act("all", "pets"), no ? act("all-decline") : act("all-send"), report);
      for (const [screen, name] of [["marzahn", "a flat"], [id, "an address"], ["list", "All flats"]]) {
        await at(screen, null);
        const way = await page.run(() => { const e = window.view.find("#pages .guide summary") ?? window.view.find("#pages [data-action=register]"); return e?.innerText.replace(/\s+/g, " "); });
        const from = "the registration guide from " + name;
        if (!way) { report(from, ["there is no way to it"]); continue; }
        if (await page.run(() => Boolean(window.view.find("#pages .guide:not([open]) summary")))) await page.press("#pages .guide summary");
        await answer(page, from, act("register"), go("register"), report);
      }
    }
  },
  async back(page, report) {
    const id = await page.run(SETUP, EXAMPLE.replace("degewo", "Lindenhof Homes, Wohnung WS-201").replace(/\nE-Mail.*/, ""), 700);
    // He remembers his flats, has asked the company, and comes back.
    await page.run((flat) => Promise.all([import("/agents/page_link.js"), import("/js/ui/store.js")]).then(([{ page: p }, { open }]) => {
      const state = open(p.get(), "list"), today = new Date().toISOString().slice(0, 10);
      p.update({ ...state, keep: { ...state.keep, since: today }, put: [{ flat, fact: "pets", date: today, to: { kind: "site", name: "Lindenhof Homes", domain: "lindenhof.example" } }] });
    }), id);
    await page.load();
    await page.run(SETUP, null, 700);
    await page.run(SHOW, "list", null);
    await answer(page, "the open questions", act("keep-check"), act("keep-send"), report);
  },
  async scroll(page, report) {
    // His own scroll after a press stays, also when the page is drawn anew because a figure arrives.
    await page.run(SETUP, null, 50);
    await sleep(600);
    await page.press(act("panel", "safety"));
    const [x, y] = page.size === "390" ? [195, 620] : [225, 400];
    await page.send("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: 0, deltaY: 260 });
    await sleep(500);
    const depth = () => Math.round(document.querySelector("#pages .page").scrollTop), his = await page.run(depth);
    await page.run(() => import("/agents/page_link.js").then(({ page: p }) => p.update({ ...p.get() })));
    await sleep(300);
    const then = await page.run(depth);
    report("his own scroll after a press", his > 100 && Math.abs(then - his) <= 1 ? [] : ["he scrolled to " + his + " and the page stands at " + then]);
  },
  async tour(page, report) {
    await page.press('#land [data-action="tour"]', { wait: 200 });
    for (let last = "", end = Date.now() + 60_000; Date.now() < end; await sleep(100)) {
      const caption = await page.run(() => document.querySelector("#tour-says")?.textContent ?? "");
      if (caption === last) continue;
      last = caption;
      if (/^That was the product/.test(caption)) return;
      await page.until(() => Boolean(document.querySelector("#pages .page")));
      await sleep(1500);
      report("the tour: " + caption.slice(0, 50), await page.run((ranking) => { const { find, inside, line } = window.view, card = find("#pages .pan [data-action=send]"), one = card ? [...card.closest(".pan").querySelectorAll("p > b")].filter((b) => /\?$/.test(b.textContent) && b.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).at(-1) : find(ranking ? "#pages .flats" : "#pages .pan") ?? find("#pages .lead"); return one && inside(line(one)) ? [] : ["its first line is not in view"]; }, /last\. The list/.test(caption)));
    }
    report("the tour", ["it did not come to its end"]);
  },
  async assistant(page, report, root) {
    if (!existsSync(join(root, "runtime/index.js"))) return console.log("The runtime of the assistant is not in this folder, so its card was not looked at.");
    page.model.push({ tool: "website_ask_owner", args: { flat: "kreuzberg", fact: "pets" } }, { text: "Sample words." });
    await page.press('#land [data-action="open"][data-id="kreuzberg"]', { wait: 1000 });
    await page.run(() => { const box = document.querySelector("#q"); box.value = "Would you find out for me what the landlord thinks about a parrot?"; box.dispatchEvent(new Event("input", { bubbles: true })); });
    await page.press("#go", { scroll: null, wait: 800 });
    if (await page.run(() => Boolean(document.querySelector("#go.say")))) await page.press("#go", { scroll: null });
    await page.until(() => Boolean(document.querySelector("dialog[open]")));
    await sleep(WAIT);
    report("the assistant's card", await page.run(() => {
      const dialog = document.querySelector("dialog[open]"), shown = (e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; };
      const first = window.view.line(dialog), buttons = [...dialog.querySelectorAll("button")].filter(window.view.seen);
      return [...(first && first.top >= 0 && first.bottom <= innerHeight ? [] : ["its heading is not in view"]), ...buttons.filter((b) => !shown(b)).map((b) => '"' + b.textContent.trim() + '" is not in view'), ...(dialog.contains(document.activeElement) ? [] : ["the focus is not in it"])];
    }));
  },
  async start(page, report) {
    const brand = () => { const land = document.querySelector("#land"), { top } = document.querySelector("#land .brand").getBoundingClientRect(); return land.scrollTop <= 1 && top >= 0 ? [] : ["the start screen is scrolled by " + Math.round(land.scrollTop) + " px, its name stands at " + Math.round(top)]; };
    await page.press('#land [data-action="tour"]', { wait: 6000 });
    report("the tour > Stop", (await page.run(() => Boolean(window.view.find("#tour-stop")))) ? [] : ["the tour does not play"]);
    await page.press("#tour-stop", { scroll: null });
    report("the tour > Stop", await page.run(brand));
    await page.run(SETUP, null, 50);
    await page.run(SHOW, "list", null);
    await sleep(700); // the sheet comes up
    await page.press(act("keep-forget"));
    await page.press(act("keep-forget-yes"), { wait: 900 });
    report("All flats > Forget everything", await page.run(brand));
    await page.run(SETUP, null, 50);
    await page.run(SHOW, null, null);
    await page.press('#land [data-action="keep-forget"]');
    await page.press('#land [data-action="keep-forget-yes"]', { wait: 900 });
    report("the start > Forget everything", await page.run(brand));
    await page.run(SETUP, null, 50);
    await page.press('[data-action="home"]', { scroll: null, wait: 700 });
    report("a flat > the start screen", await page.run(brand));
  },
  async list(page, report) {
    await page.run(SETUP, null, 50);
    await page.run(SHOW, "list", null);
    await sleep(400);
    await pressAll(page, "All flats", report);
  },
};

async function main(args) {
  const value = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const named = ["--size", "--only", "--motion"].flatMap((name) => (args.includes(name) ? [args.indexOf(name) + 1] : []));
  const root = args.find((arg, i) => !arg.startsWith("--") && !named.includes(i)) ?? fileURLToPath(new URL("..", import.meta.url));
  if (!chromePath()) { console.log("Chrome is not on this machine, so nothing was checked. CHROME=<path> names it."); return 2; }
  if (!existsSync(join(root, "js/vendor/three.module.js"))) { console.log("Copy three.js and the plan step in first: node copy-three.mjs && node copy-plan-reader.mjs"); return 2; }
  // A run of its own takes longer than the ten minutes of a test part, so Chrome gets 45 minutes.
  const chrome = await startChrome(45 * 60_000).catch((error) => error);
  if (chrome instanceof Error) { console.log("Chrome cannot start here, so nothing was checked: " + chrome.message); return 2; }
  const faults = [];
  let count = 0;
  try {
    for (const size of value("--size") ? [value("--size")] : Object.keys(SIZES)) for (const less of { full: [false], less: [true] }[value("--motion")] ?? [false, true]) for (const [name, scene] of Object.entries(SCENES)) {
      if (value("--only") && !value("--only").split(",").includes(name)) continue;
      const page = await openPage(chrome, root, { size, less }), at = size + (less ? ", less motion" : "") + ": ";
      try {
        await page.load();
        await scene(page, (what, wrong) => { count++; for (const one of wrong) { faults.push(at + what + ": " + one); console.log("NOT SEEN  " + faults.at(-1)); } }, root);
      } catch (error) { faults.push(at + name + ": " + error.message); console.log("FAILED  " + faults.at(-1)); }
      for (const error of page.errors) { faults.push(at + name + ": " + error); console.log("ERROR  " + faults.at(-1)); }
      await page.close();
    }
  } finally { await chrome.stop(); }
  console.log(count + " presses, " + faults.length + " not in view");
  return faults.length ? 1 : 0;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exit(await main(process.argv.slice(2)));
