// Is the picture ever empty, wrong or turned? The real page in headless Chrome, with recorded answers of the city.
//   node sites/flatwing/scripts/check_scene.mjs [--only <part of a name>] [--root <another sites/flatwing>] [--out <folder for pictures>] [--perf] [--kit <the kit>]
// It serves the folder itself on 127.0.0.1 and copies nothing. It needs Chrome (CHROME=<path> for another place) and
// node_modules/three; without the kit the assistant stays silent. No live site is asked: a request to any other host is answered from the fixtures, or with 503.
// Exit 0 when all is well, 1 with the faults, 2 with one sentence when Chrome cannot start here.
import http from "node:http";
import { spawn } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = fileURLToPath(new URL("..", import.meta.url));
const KIT = resolve(HERE, "../../../agentic-web/skills/agentify-website/runtime");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml" };
export const KARL = "Karl-Marx-Allee 90", ORANIEN = "Oranienstraße 25";
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const json = (path) => JSON.parse(readFileSync(join(HERE, path), "utf8"));

/** The headers of the file _headers, by path. */
export function headersOf(text) {
  const rules = {};
  let path = null;
  for (const line of text.split("\n")) {
    if (line.startsWith("/")) rules[(path = line.trim())] = {};
    else if (path && /^\s+[^\s#]/.test(line)) rules[path][line.slice(0, line.indexOf(":")).trim()] = line.slice(line.indexOf(":") + 1).trim();
  }
  return rules;
}

/** Where a path of the page lies on this disk: three.js, the plan reader and the kit's runtime are not in the folder. */
export function fileFor(root, path, kit = KIT) {
  const clean = normalize(decodeURIComponent(path));
  if (clean.split(sep).includes("..")) return null;
  const three = { "/js/vendor/three.module.js": "three.module.min.js", "/js/vendor/three.core.js": "three.core.min.js" }[clean];
  if (three) return join(HERE, "node_modules/three/build", three);
  if (clean.startsWith("/plan-reader/")) return join(HERE, "../../packages", clean);
  if (clean.startsWith("/runtime/")) return join(kit, clean.slice(9));
  return join(root, clean === "/" ? "index.html" : clean);
}

export async function serve(root, kit = KIT) {
  const rules = headersOf(readFileSync(join(root, "_headers"), "utf8"));
  const server = http.createServer(async (request, reply) => {
    try {
      const path = new URL(request.url, "http://x").pathname, file = fileFor(root, path, kit);
      if (!file || (await stat(file)).isDirectory()) throw new Error("no file");
      const body = await readFile(file);
      reply.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", ...rules[path] });
      reply.end(path === "/js/vendor/three.module.js" ? String(body).replaceAll('"./three.core.min.js"', '"./three.core.js"') : body);
    } catch {
      reply.writeHead(404);
      reply.end("not found");
    }
  });
  await new Promise((done, no) => { server.on("error", no); server.listen(0, "127.0.0.1", done); });
  return { base: "http://127.0.0.1:" + server.address().port + "/", close: () => server.close() };
}

/** The recorded answers for the two addresses: their register entry, houses, noise and roads. Everything else has none. */
export function recorded() {
  const karl = json("tests/fixtures/noise_sun/karl_marx_allee_90.json"), oranien = json("js/world/tests/fixtures/near/kreuzberg.json");
  const places = [
    { street: "Karl-Marx-Allee", number: 90, plz: "10243", district: "Friedrichshain", at: karl.at, answers: karl.answers },
    { street: "Oranienstraße", number: 25, plz: "10999", district: "Kreuzberg", at: oranien.at, answers: { gebaeude: oranien.features } },
  ];
  return (address) => {
    const url = decodeURIComponent(address);
    if (!url.startsWith("https://gdi.berlin.de/")) return null;
    if (url.includes("adressen_berlin")) {
      const found = places.filter((p) => url.toLowerCase().includes(p.street.toLowerCase()) && url.includes("hnr=" + p.number));
      return { features: found.map((p) => ({ properties: { adressid: "a" + p.number, str_name: p.street, hnr: p.number, hnr_zusatz: "", plz: p.plz, ort_name: p.district, bez_name: "Mitte", plr_nr: "02300314" }, geometry: { type: "Point", coordinates: url.includes("EPSG:4326") ? [13.44, 52.51] : p.at } })) };
    }
    const [, east, north] = (/POINT\(([\d.]+) ([\d.]+)/.exec(url) ?? []).map(Number);
    const place = places.find(({ at }) => Math.hypot(at[0] - east, at[1] - north) < 5);
    return { features: place?.answers[url.includes("dc_sonstigestr2022") ? "roads" : /typeNames=[^&:]+:([^&]+)/.exec(url)?.[1]] ?? [] };
  };
}

// Runs in the page before its own code. __hold: no frame reaches the page, as on a machine that is busy or in a tab
// behind another. Every picture that is not all there yet is measured: how clear it is, and the box of the amber house
// in the 3D beside the box of the same house on the flat map.
const WATCH = String.raw`(() => {
  const real = requestAnimationFrame.bind(globalThis), over = [], gaps = [], small = document.createElement("canvas");
  let held = [], last = 0;
  const context = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, options) { return context.call(this, kind, kind === "webgl2" ? { ...options, preserveDrawingBuffer: true } : options); }; // a still picture can be read too
  Object.assign(globalThis, { __hold: false, __over: over, __gaps: gaps, __seen: [] });
  const amber = () => {
    const c = document.getElementById("c"), k = 2;
    small.width = innerWidth / k; small.height = innerHeight / k;
    const g = small.getContext("2d", { willReadFrequently: true });
    g.drawImage(c, 0, 0, small.width, small.height);
    const { data } = g.getImageData(0, 0, small.width, small.height), xs = [], ys = [];
    for (let i = 0; i < data.length; i += 4) if (data[i] > 130 && data[i] - data[i + 2] > 30 && data[i + 1] > data[i + 2] + 15) { xs.push((i / 4) % small.width); ys.push(Math.floor(i / 4 / small.width)); }
    if (xs.length < 30) return null;
    xs.sort((a, b) => a - b); ys.sort((a, b) => a - b);
    const cut = Math.floor(xs.length * 0.004), end = xs.length - 1 - cut;
    return [xs[cut], ys[cut], xs[end], ys[end]].map((n) => n * k);
  };
  let before = 1; // the clearness of the frame before
  const measure = () => {
    // The 3D going into the flat map is not the takeover that is measured here: its frames are dropped.
    const shown = document.getElementById("c"), now = shown && !shown.hidden ? Number(getComputedStyle(shown).opacity) : 1;
    if (now < before) over.length = 0;
    const falls = now < before;
    before = now;
    if (falls) return;
    const c = shown, own = [...document.querySelectorAll("#sky .own")].map((o) => o.getBoundingClientRect());
    if (c?.hidden) over.length = 0;
    if (!globalThis.__measure || !c || c.hidden || !own.length || document.body.classList.contains("land")) return;
    const clear = Number(getComputedStyle(c).opacity);
    if (over.length && over.at(-1).clear === 1) return;
    over.push({ clear, model: amber(), map: [Math.min(...own.map((r) => r.left)), Math.min(...own.map((r) => r.top)), Math.max(...own.map((r) => r.right)), Math.max(...own.map((r) => r.bottom))] });
  };
  globalThis.requestAnimationFrame = (f) => real((time) => {
    if (globalThis.__hold) { held.push(f); return; }
    f(time); measure();
  });
  globalThis.__free = () => { globalThis.__hold = false; for (const f of held.splice(0)) globalThis.requestAnimationFrame(f); };
  const beat = (time) => { if (last) gaps.push([time, time - last]); last = time; real(beat); };
  real(beat);
})()`;

/** What the visitor sees now: the words, the names in the picture, and whether 3D or map fill the part beside the panel. */
export const LOOK = String.raw`(() => {
  const c = document.getElementById("c"), sheet = document.getElementById("sheet")?.getBoundingClientRect(), land = document.body.classList.contains("land");
  const wide = sheet?.right < innerWidth - 1, free = land || !sheet?.width ? [0, 0, innerWidth, innerHeight] : wide ? [sheet.right, 0, innerWidth, innerHeight] : [0, 0, innerWidth, sheet.top];
  const area = (r) => Math.max(0, Math.min(r.right, free[2]) - Math.max(r.left, free[0])) * Math.max(0, Math.min(r.bottom, free[3]) - Math.max(r.top, free[1]));
  const shapes = [...document.querySelectorAll("#sky svg :is(polygon,rect,circle,path)")].filter((s) => area(s.getBoundingClientRect()) > 20).length;
  const seen = (e) => { for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); if (s.display === "none" || s.visibility === "hidden" || +s.opacity === 0) return false; } const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.top < innerHeight && r.bottom > 0; };
  const text = (e) => (e?.innerText ?? "").replace(/\s+/g, " ").trim();
  const name = document.getElementById("name"), box = name?.getBoundingClientRect();
  return {
    picture: c && !c.hidden ? "3D" : shapes ? "map" : "nothing", shapes, at: document.querySelector("#sky svg")?.getAttribute("aria-label") ?? "",
    words: text(document.getElementById("pages")), caption: [...document.querySelectorAll("#sky figcaption")].filter(seen).map(text).join(" "),
    name: name && seen(name) && box.left > free[0] && box.right < free[2] && box.bottom < free[3] ? text(name) : "",
    first: text(document.querySelector(".flats .flat b")), hidden: document.visibilityState === "hidden",
  };
})()`;

/** Pixels between two boxes [left, top, right, bottom], at the corner that is furthest off. */
export const apart = (a, b) => (a && b ? Math.max(...a.map((n, i) => Math.abs(n - b[i]))) : Infinity);

const SLOW = /could not be drawn/, COMING = /still being built/;
const JOBS = {
  // Defect 8, first half: the 3D is late by more than 10 s, and comes.
  async late(p) {
    await p.open();
    await p.js("__hold = true");
    await p.type(KARL);
    await p.until("!!document.querySelector('#sky .own')", "the map with its house");
    await sleep(11_500);
    const now = await p.look();
    p.check(now.picture === "map", "the map stands while the 3D is late: " + now.picture);
    p.check(!SLOW.test(now.words), "the page says that the 3D could not be drawn while it is still coming");
    p.check(COMING.test(now.caption), "the map does not say that the 3D is still being built: " + now.caption);
    await p.shot("late-map");
    await p.takeOver();
    p.check(!SLOW.test((await p.look()).words), "the 3D is there, and the page says it could not be drawn");
  },
  // The fade from the map to the 3D, on a machine that keeps up.
  async fade(p) {
    await p.open();
    await p.js("__measure = true");
    await p.type(KARL);
    await p.until("!document.getElementById('c').hidden && !!document.querySelector('#sky .own')", "the 3D");
    await p.fades();
    await p.shot("after-fade");
  },
  // The same where the browser is late with the fade: it runs seven times slower than the camera's clock.
  async slowfade(p) {
    await p.open();
    await p.fadeSpeed(0.15);
    await p.js("__measure = true");
    await p.type(KARL);
    await p.until("!document.getElementById('c').hidden && !!document.querySelector('#sky .own')", "the 3D");
    await sleep(2500);
    await p.fades();
  },
  // Defect 8, second half: a reload, and the 3D is not there yet.
  async reload(p) {
    await p.open();
    for (const address of [KARL, ORANIEN]) { await p.home(); await p.type(address); await p.until("!!document.querySelector('.qrow') && !document.getElementById('c').hidden", "the 3D of " + address); await sleep(600); }
    for (const where of ["flat", "list"]) {
      if (where === "list") await p.press("list");
      await sleep(500);
      await p.open({ held: true });
      const land = await p.look();
      p.check(land.picture !== "nothing", "after a reload at " + where + " the picture is empty");
      if (where === "list") await p.press("list"); else await p.press("open", "added-1");
      await sleep(1200);
      const now = await p.look();
      p.check(now.picture === "map", "after a reload, " + where + " without the 3D shows " + now.picture);
      await p.shot("reload-" + where);
      if (where === "list") p.check(now.at.includes(now.first), "the map shows " + now.at + ", the list begins with " + now.first);
      await p.js("__free()");
      await p.until("!document.getElementById('c').hidden", "the 3D after the reload at " + where);
    }
  },
  // The page loads in a tab behind another one.
  async behind(p) {
    await p.open();
    await p.type(KARL);
    await p.until("!!document.querySelector('.qrow') && !document.getElementById('c').hidden", "the 3D");
    await p.press("list");
    await sleep(400);
    const front = await p.cover();
    await p.open({ quick: true });
    await sleep(1500);
    if ((await p.look()).picture === "nothing") p.check(false, "in a tab behind another the picture is empty");
    await p.press("list");
    await sleep(500);
    p.check((await p.look()).picture !== "nothing", "All flats in a tab behind another is empty");
    await front();
    await p.until("!document.getElementById('c').hidden", "the 3D when the tab comes to the front");
  },
  // The graphics card takes the picture away, on a flat and on All flats, and gives it back.
  async lost(p) {
    await p.open();
    await p.type(KARL);
    await p.until("!!document.querySelector('.qrow') && !document.getElementById('c').hidden", "the 3D");
    await sleep(3500);
    for (const where of ["flat", "list"]) {
      if (where === "list") { await p.press("list"); await sleep(1800); }
      await p.js("globalThis.__card = document.getElementById('c').getContext('webgl2').getExtension('WEBGL_lose_context'); __card.loseContext()");
      await sleep(900);
      const now = await p.look();
      p.check(now.picture === "map", "with the graphics card gone, " + where + " shows " + now.picture);
      await p.shot("lost-" + where);
      await p.js("__over.length = 0; __measure = true; __card.restoreContext()");
      await p.until("!document.getElementById('c').hidden", "the 3D when the card is back, at " + where);
      await p.fades();
      await sleep(3200);
      p.check(Boolean(await p.js("(() => { const c = document.getElementById('c'), s = document.createElement('canvas'); return new Promise((done) => requestAnimationFrame(() => { s.width = 60; s.height = 60; dispatchEvent(new Event('resize')); requestAnimationFrame(() => { const g = s.getContext('2d'); g.drawImage(c, 0, 0, 60, 60); done(new Set(g.getImageData(0, 0, 60, 60).data).size > 12); }); })); })()")), "the 3D that came back is empty, at " + where);
      // changed by the order of 27 December 2026, D-040: the view switch is gone
      p.check(await p.js("!document.querySelector('#views')"), "a view switch is back, at " + where);
      await p.shot("back-" + where);
    }
  },
  // Defect 9: the picture marks the first flat of the list, whatever was open before, also when a wish changes the order.
  async first(p) {
    await p.open();
    const stands = async (after) => {
      const right = "(() => { const n = document.getElementById('name'), c = document.getElementById('c'); return !c.hidden && n.style.opacity === '1' && n.textContent === document.querySelector('.flats .flat b')?.textContent; })()";
      await p.until(right, "the first flat marked " + after, 12_000, true);
      await sleep(1600); // down to the city, and the name fades in
      const now = await p.look();
      p.check(now.picture === "3D" && now.name === now.first, "after " + after + " the list begins with " + now.first + ", the picture marks " + (now.name || "nothing") + " (" + now.picture + ")");
    };
    await p.sample("karlshorst");
    await sleep(3500);
    await p.press("list");
    await stands("Karlshorst");
    await p.press("home");
    await p.type(ORANIEN);
    await p.until("!!document.querySelector('.qrow') && !document.getElementById('c').hidden", "the 3D");
    await p.press("list");
    await p.press("open", "samples");
    await stands("a flat of his own beside the samples");
    await p.press("open", "karlshorst");
    await sleep(3500);
    await p.press("list");
    await stands("Karlshorst beside a flat of his own");
    for (const wish of ["commute", "cost", "quiet"]) { await p.press("want", wish); await stands("the wish " + wish); }
    await p.shot("all-first");
  },
};

/** Milliseconds with a processor four times slower: to the map, to the first picture of the 3D, and the longest frame around it. */
async function measure(p) {
  await p.open();
  const row = {};
  await p.slower(4);
  for (const what of ["address", "sample"]) {
    await p.home();
    await p.until("!!document.getElementById('q')", "the start");
    await sleep(2500);
    const go = what === "address"
      ? "(() => { const q = document.getElementById('q'); q.value = " + JSON.stringify(KARL) + "; q.dispatchEvent(new Event('input', { bubbles: true })); q.form.requestSubmit(); })()"
      : "Promise.all([import('/agents/page_link.js'), import('/js/ui/store.js')]).then(([{ page }, { open }]) => page.update(open(page.get(), 'marzahn')))";
    row[what] = await p.js("new Promise((done) => { const from = performance.now(), got = { map: null, house: null, model: null }; const c = document.getElementById('c'); " + go
      + "; const see = () => { const now = Math.round(performance.now() - from); if (c.hidden && got.map === null && document.querySelector('#sky :is(.point,.own)')) got.map = now; if (c.hidden && got.house === null && document.querySelector('#sky .own')) got.house = now; if (!c.hidden && !document.body.classList.contains('land') && got.model === null" + (what === "address" ? " && got.map !== null" : "") + ") { got.model = now; setTimeout(() => done({ ...got, longest: Math.round(Math.max(...__gaps.filter(([at]) => at > from).map(([, ms]) => ms))), takeover: Math.round(Math.max(...__gaps.filter(([at]) => at > from + got.model - 400 && at < from + got.model + 1200).map(([, ms]) => ms))) }), 3500); return; } if (now > 40000) return done(got); setTimeout(see, 8); }; see(); })");
  }
  await p.slower(1);
  p.note(row);
  p.check(row.address.map !== null && row.address.map < 2000, "the map came after " + row.address.map + " ms");
}

export async function startChrome() {
  const program = process.env.CHROME ?? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync);
  if (!program) throw new Error("There is no Chrome here. Name one with CHROME=<path>.");
  const profile = await mkdtemp(join(tmpdir(), "scene-"));
  const chrome = spawn(program, ["--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + profile, "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", ...(process.env.CHROME_FLAGS?.split(" ") ?? []), "about:blank"]);
  const port = await new Promise((ok, no) => {
    const limit = setTimeout(() => { chrome.kill(); no(new Error("Chrome did not start within 25 s.")); }, 25_000);
    chrome.stderr.on("data", (text) => { const found = /127\.0\.0\.1:(\d+)\//.exec(String(text)); if (found) { clearTimeout(limit); ok(found[1]); } });
    chrome.on("error", (error) => { clearTimeout(limit); no(new Error("Chrome cannot start here: " + error.message)); });
    chrome.on("exit", (code) => { clearTimeout(limit); no(new Error("Chrome cannot start here, it ended with " + code + ". In a sandbox, run this outside it.")); });
  }).catch(async (error) => { await rm(profile, { recursive: true, force: true }); throw error; });
  const socket = new WebSocket((await (await fetch("http://127.0.0.1:" + port + "/json/version")).json()).webSocketDebuggerUrl);
  await new Promise((done) => { socket.onopen = done; });
  return { socket, async close() { socket.close(); chrome.kill(); await sleep(400); await rm(profile, { recursive: true, force: true }).catch(() => {}); } };
}

async function main(args) {
  const option = (name) => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1]; };
  const root = resolve(option("--root") ?? HERE), out = option("--out"), only = option("--only"), answer = recorded();
  if (out) await mkdir(out, { recursive: true });
  let browser;
  try {
    browser = await startChrome();
  } catch (error) {
    console.log("Not checked: " + error.message);
    return 2;
  }
  const site = await serve(root, option("--kit") ? resolve(option("--kit"), "skills/agentify-website/runtime") : KIT), open = new Map(), errors = [];
  let count = 0;
  const raw = (method, params = {}, sessionId) => new Promise((done) => { open.set(++count, done); browser.socket.send(JSON.stringify({ id: count, method, params, sessionId })); });
  browser.socket.onmessage = async ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) { open.get(message.id)(message.result ?? { error: message.error }); open.delete(message.id); return; }
    if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.exception?.description ?? "exception");
    if (message.method === "Runtime.consoleAPICalled" && process.env.LOG) console.log(message.params.args.map((a) => a.value ?? a.description).join(" "));
    if (message.method !== "Fetch.requestPaused") return;
    const { requestId, request } = message.params, body = answer(request.url);
    raw("Fetch.fulfillRequest", { requestId, responseCode: body ? 200 : 503, responseHeaders: [["content-type", "application/json"], ["access-control-allow-origin", "*"]].map(([name, value]) => ({ name, value })), body: Buffer.from(JSON.stringify(body ?? {})).toString("base64") }, message.sessionId);
  };
  let faults = 0;
  const jobs = args.includes("--perf") ? { measure } : JOBS;
  for (const [width, height, mobile] of [[390, 844, true], [1280, 820, false]]) for (const calm of [false, true]) for (const [name, job] of Object.entries(jobs)) {
    const title = name + " " + width + (calm ? " reduced motion" : "");
    if (only && !title.includes(only)) continue;
    const { browserContextId } = await raw("Target.createBrowserContext"), { targetId } = await raw("Target.createTarget", { url: "about:blank", browserContextId });
    await raw("Target.activateTarget", { targetId });
    const { sessionId } = await raw("Target.attachToTarget", { targetId, flatten: true }), send = (method, params) => raw(method, params, sessionId), said = [];
    for (const part of ["Page", "Runtime"]) await send(part + ".enable");
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: calm ? "reduce" : "no-preference" }] });
    await send("Fetch.enable", { patterns: [{ urlPattern: "https://*" }] });
    await send("Page.addScriptToEvaluateOnNewDocument", { source: WATCH });
    let holding = null;
    const js = async (expression) => { const got = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (got.exceptionDetails) throw new Error(got.exceptionDetails.exception?.description ?? "the page threw"); return got.result?.value; };
    const p = {
      js, look: () => js(LOOK), check: (right, fault) => { if (!right) said.push(fault); }, note: (row) => console.log(title, JSON.stringify(row)),
      async until(what, why, ms = 60_000, soft = false) { for (const end = Date.now() + ms; Date.now() < end; await sleep(40)) if (await js(what)) return; if (!soft) throw new Error("waited too long for " + why); },
      async open({ held = false, quick = false } = {}) {
        if (holding) await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: holding });
        holding = held ? (await send("Page.addScriptToEvaluateOnNewDocument", { source: "__hold = true" })).identifier : null;
        await send("Page.navigate", { url: site.base });
        await sleep(300);
        await p.until("document.readyState === 'complete' && !!document.getElementById('q')", "the page");
        if (!held && !quick) await p.until("!document.getElementById('c').hidden", "the first 3D", 60_000);
        await sleep(500);
      },
      press: (action, id) => js("(() => { const b = [...document.querySelectorAll('[data-action=\"" + action + "\"]" + (id ? "[data-id=\"" + id + "\"]" : "") + "')].find((b) => b.offsetParent); if (!b) throw new Error('no button " + action + " " + (id ?? "") + "'); b.click(); })()"),
      sample: (id) => js("Promise.all([import('/agents/page_link.js'), import('/js/ui/store.js')]).then(([{ page }, { open }]) => page.update(open(page.get(), '" + id + "')))"),
      home: () => js("document.querySelector('[data-action=home]')?.click()"),
      type: (text) => js("(() => { const q = document.getElementById('q'); q.value = " + JSON.stringify(text) + "; q.dispatchEvent(new Event('input', { bubbles: true })); q.form.requestSubmit(); })()"),
      fadeSpeed: async (playbackRate) => { await send("Animation.enable"); await send("Animation.setPlaybackRate", { playbackRate }); },
      slower: (rate) => send("Emulation.setCPUThrottlingRate", { rate }),
      async takeOver() { await js("__measure = true; __free()"); await p.until("!document.getElementById('c').hidden", "the 3D"); await p.fades(); },
      /** While the 3D fades in, its house lies on the map's: the same way round, in the same place. With reduced motion there is no fade. */
      async fades() {
        await sleep(900);
        const all = await js("__over"), mixed = all.filter((one) => one.clear < 1);
        if (calm) return p.check(!mixed.length, "a fade with reduced motion");
        p.check(mixed.length > 0, "no picture of the fade was seen");
        // The roof stands nearer to the camera than the ground, so its box is a few pixels off from the start. It must not move.
        const far = mixed.map((one) => ({ ...one, off: apart(one.model, one.map) })).sort((a, b) => b.off - a.off), worst = far[0];
        if (worst) p.check(worst.off - far.at(-1).off < 4, "the house of the 3D moves by " + Math.round(worst.off - far.at(-1).off) + " px against the map's while the two are mixed");
        if (worst) p.check(worst.off < 30, "during the fade the house of the 3D is " + Math.round(worst.off) + " px off the map's: " + JSON.stringify(worst));
      },
      /** Puts another tab in front. The answer brings this one back. */
      async cover() { const other = await raw("Target.createTarget", { url: "about:blank", browserContextId }); await raw("Target.activateTarget", { targetId: other.targetId }); return () => raw("Target.activateTarget", { targetId }); },
      async shot(what) { if (!out) return; const { data } = await send("Page.captureScreenshot", { format: "png" }); await writeFile(join(out, what + "-" + width + (calm ? "-calm" : "") + ".png"), Buffer.from(data, "base64")); },
    };
    try {
      await job(p);
    } catch (error) {
      said.push(error.message + " " + JSON.stringify(await p.look().catch(() => null)));
    }
    said.push(...errors.splice(0));
    faults += said.length;
    console.log((said.length ? "FAULT " : "ok    ") + title + said.map((fault) => "\n      " + fault).join(""));
    await raw("Target.disposeBrowserContext", { browserContextId });
  }
  site.close();
  await browser.close();
  return faults ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) process.exit(await main(process.argv.slice(2)));
