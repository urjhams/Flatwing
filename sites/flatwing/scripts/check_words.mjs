// The words a visitor reads, measured on the real page in headless Chrome. No request leaves this machine: every one is
// answered here, from the files of the repository, the kit's runtime, made-up city answers and a scripted model.
//   node sites/flatwing/scripts/check_words.mjs [folder for pictures]      ONLY=<regex> picks checks.
// Where Chrome or the kit is not there, it says so and exits 0: nothing was checked.
import { spawn } from "node:child_process";
import { existsSync, readFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const SITE = fileURLToPath(new URL("..", import.meta.url));
const REPO = join(SITE, "../..");
const KIT = process.env.KIT ?? join(process.env.HOME, "Documents/GitHub/agentic-web");
const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const RUNTIME = join(KIT, "skills/agentify-website/runtime");
if (!existsSync(CHROME) || !existsSync(RUNTIME)) {
  console.log("skipped: Chrome or the kit's runtime is not on this machine, so nothing was checked.");
  process.exit(0);
}
const out = process.argv[2];
if (out) mkdirSync(out, { recursive: true });
const PAGE = "https://flatwing.pages.dev";
const SITES = { [PAGE]: SITE, "https://landlords-desk.pages.dev": join(SITE, "../landlords-desk") };
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml" };

/** The headers the host would send, from the site's _headers: the rules that match, from the top. "!" takes one away. */
function headersOf(root, path) {
  const set = {};
  let fits = false;
  for (const line of readFileSync(join(root, "_headers"), "utf8").split("\n")) {
    if (line.startsWith("/")) fits = line.trim() === path || line.trim() === "/*";
    else if (fits && /^\s+!/.test(line)) delete set[line.replace(/^\s+!\s*/, "").trim().toLowerCase()];
    else if (fits && /^\s+\S/.test(line)) set[line.slice(0, line.indexOf(":")).trim().toLowerCase()] = line.slice(line.indexOf(":") + 1).trim();
  }
  return set;
}
function fileOf(root, path) {
  if (path.startsWith("/runtime/")) return join(RUNTIME, path.slice(9));
  if (path === "/js/vendor/three.module.js") return join(SITE, "node_modules/three/build/three.module.js");
  if (path === "/js/vendor/three.core.js") return join(SITE, "node_modules/three/build/three.core.js");
  if (path.startsWith("/plan-reader/")) return join(REPO, "packages/plan-reader", path.slice(13));
  return join(root, path === "/" ? "index.html" : path);
}

// The class of the location and the age of the block, so that the rent is compared with the official range.
const WOHNLAGE = { type: "FeatureCollection", features: [{ type: "Feature", geometry: { type: "Point", coordinates: [394150.189, 5819680.218] }, properties: { strasse: "Karl-Marx-Allee", hnr: "090", plz: "10243", wol: "mittel", stadtteil: "Ost" } }] };
const AGES = { type: "FeatureCollection", features: [{ type: "Feature", geometry: null, properties: { x1951_1960: 16, x1981_1990: 4, ueberw_dekade_woh_neu: "1951-1960" } }] };
const HOUSE = (lonLat) => ({ type: "FeatureCollection", features: [{ geometry: { type: "Point", coordinates: lonLat ? [13.4437, 52.5176] : [394150.189, 5819680.218] }, properties: { adressid: "k90", str_name: "Karl-Marx-Allee", hnr: 90, hnr_zusatz: null, plz: "10243", ort_name: "Friedrichshain", bez_name: "Friedrichshain-Kreuzberg", plr_nr: "02400624" } }] });
let script = [], asked = [];
/** [status, type, body] for one request of the page. Nothing is passed on. */
function answer({ url, method, postData = "" }) {
  if (process.env.LOG) console.log("  req", method, url.slice(0, 120));
  const at = new URL(url);
  if (method === "OPTIONS") return [200, "text/plain", ""];
  const root = SITES[at.origin];
  if (root) {
    const path = normalize(decodeURIComponent(at.pathname));
    let file = fileOf(root, path);
    if (!existsSync(file) && existsSync(file + ".html")) file += ".html";
    if (!existsSync(file)) return [404, "text/plain", "not found"];
    return [200, TYPES[extname(file)] ?? "application/octet-stream", readFileSync(file), headersOf(root, path)];
  }
  if (at.host.endsWith("workers.dev")) {
    asked.push(postData);
    const step = script.shift() ?? { text: "No more script." };
    const delta = step.text ? { role: "assistant", content: step.text } : { role: "assistant", tool_calls: [{ index: 0, id: "call" + asked.length, type: "function", function: { name: step.tool, arguments: JSON.stringify(step.args ?? {}) } }] };
    return [200, "text/event-stream", "data: " + JSON.stringify({ choices: [{ index: 0, delta, finish_reason: null }] }) + "\n\ndata: " + JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: step.text ? "stop" : "tool_calls" }] }) + "\n\ndata: [DONE]\n\n"];
  }
  if (url.includes("wohnlagenadr2026")) return [200, "application/json", JSON.stringify(WOHNLAGE)];
  if (url.includes("ua_gebaeudealter")) return [200, "application/json", JSON.stringify(AGES)];
  if (url.includes("adressen_berlin")) return [200, "application/json", JSON.stringify(HOUSE(url.includes("4326")))];
  if (url.includes("transport.rest")) return [200, "application/json", '{"journeys":[]}'];
  return [200, "application/json", '{"type":"FeatureCollection","features":[]}'];
}

// ---- Chrome, over its pipe: no port is opened ----
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const profile = mkdtempSync(join(tmpdir(), "words-"));
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-pipe", "--user-data-dir=" + profile, "--no-first-run", "--no-default-browser-check", ...(process.platform === "darwin" ? ["--use-angle=metal", "--ignore-gpu-blocklist"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]), "--hide-scrollbars", "--disable-features=IsolateOrigins,site-per-process", "about:blank"], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
const waiting = new Map();
let id = 0, buffer = "", errors = [];
function send(method, params = {}, sessionId) {
  return new Promise((done, fail) => {
    const n = ++id;
    const timer = setTimeout(() => fail(new Error(method + ": no answer from Chrome")), 20_000);
    waiting.set(n, (reply) => { clearTimeout(timer); done(reply.result ?? { error: reply.error }); });
    chrome.stdio[3].write(JSON.stringify({ id: n, method, params, sessionId }) + "\0");
  });
}
chrome.stdio[4].setEncoding("utf8");
chrome.stdio[4].on("data", (part) => {
  const messages = (buffer + part).split("\0");
  buffer = messages.pop();
  for (const message of messages.map((one) => JSON.parse(one))) {
    if (message.id) waiting.get(message.id)?.(message);
    else if (message.method === "Fetch.requestPaused") {
      const [responseCode, type, body, extra = {}] = answer(message.params.request);
      const headers = { "content-type": type, "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", ...extra };
      send("Fetch.fulfillRequest", { requestId: message.params.requestId, responseCode, responseHeaders: Object.entries(headers).map(([name, value]) => ({ name, value })), body: Buffer.from(body).toString("base64") }, message.sessionId).catch(() => {});
    } else if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
  }
});
const stop = async (code) => {
  chrome.kill();
  await sleep(300);
  rmSync(profile, { recursive: true, force: true });
  process.exit(code);
};
try {
  await send("Browser.getVersion");
} catch {
  console.log("skipped: Chrome did not start, so nothing was checked.");
  await stop(0);
}

const SIZES = [["390", 390, 844, true], ["1280", 1280, 820, false]];
/** A new visit of the page, at one size, with or without reduced motion. */
async function visit([size, width, height, mobile], reduced, model = []) {
  [script, asked, errors] = [[...model], [], []];
  const { browserContextId } = await send("Target.createBrowserContext");
  const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  await send("Fetch.enable", { patterns: [{ urlPattern: "*" }] }, sessionId);
  for (const domain of ["Page", "Runtime"]) await send(domain + ".enable", {}, sessionId);
  await send("Emulation.setFocusEmulationEnabled", { enabled: true }, sessionId);
  await send("Page.bringToFront", {}, sessionId);
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile }, sessionId);
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: reduced ? "reduce" : "no-preference" }] }, sessionId);
  await send("Page.navigate", { url: PAGE + "/" }, sessionId);
  const run = async (code) => {
    const reply = await send("Runtime.evaluate", { expression: "(async()=>{" + code + "})()", returnByValue: true, awaitPromise: true }, sessionId);
    if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description ?? reply.exceptionDetails.text);
    return reply.result?.value;
  };
  const page = {
    size, run, asked,
    async where() { return run("return location.href+' '+document.readyState+' | '+document.body.innerText.replace(/\\s+/g,' ').slice(0,300)+' | '+document.body.className").catch(String); },
    /** Waits until this is true on the page, at most 12 s. */
    async until(expression) {
      for (const end = Date.now() + 12_000; Date.now() < end; await sleep(150)) if (await run("return Boolean(" + expression + ")").catch(() => false)) return;
      throw new Error("never true on the page: " + expression + (process.env.LOG ? " | " + await page.where() : ""));
    },
    async press(selector) {
      await page.until("document.querySelector(" + JSON.stringify(selector) + ")");
      await run("document.querySelector(" + JSON.stringify(selector) + ").click()");
      await sleep(250);
    },
    async type(text, selector = "#q") {
      await page.until("document.querySelector(" + JSON.stringify(selector) + ")");
      await run("const q=document.querySelector(" + JSON.stringify(selector) + ");q.value=" + JSON.stringify(text) + ";q.dispatchEvent(new Event('input',{bubbles:true}))");
    },
    /** A listing as the visitor pastes it: with its lines, through the page's paste handler. */
    async add(text) {
      await page.until("document.querySelector('#q')");
      await run("const data=new DataTransfer();data.setData('text/plain'," + JSON.stringify(text) + ");const q=document.querySelector('#q');q.focus();q.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}))");
      await page.press("#go");
      await sleep(900);
    },
    async shot(name) {
      if (!out) return;
      const { data } = await send("Page.captureScreenshot", { format: "png" }, sessionId);
      writeFileSync(join(out, name + "-" + size + (reduced ? "" : "-motion") + ".png"), Buffer.from(data, "base64"));
    },
    close: () => send("Target.disposeBrowserContext", { browserContextId }),
  };
  await page.until("document.querySelector('#q')").catch(async (error) => { throw new Error(error.message + " | " + await run("return location.href+' '+document.readyState+' '+document.body?.innerText.slice(0,200)").catch(String)); });
  await sleep(600);
  return page;
}

/** What a person can read of these elements: each is on the screen's width and no word of it is cut off. */
const MEASURE = `const seen=(e)=>{e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{text:e.innerText.replace(/\\s+/g,' ').trim(),shown:r.width>0&&r.height>0&&r.left>=-1&&r.right<=innerWidth+1&&r.top<innerHeight&&r.bottom>0,cut:[e,...e.querySelectorAll('*')].some(n=>getComputedStyle(n).display!=='inline'&&(n.scrollWidth>n.clientWidth+1&&getComputedStyle(n).overflowX!=='visible'||n.scrollHeight>n.clientHeight+1&&getComputedStyle(n).overflowY==='hidden')),fit:e.scrollHeight<=e.clientHeight+1}};`;

const CHECKS = [];
const check = (name, run) => CHECKS.push([name, run]);
const need = (ok, what, seen) => {
  if (!ok) throw new Error(what + (seen === undefined ? "" : ": " + JSON.stringify(seen).slice(0, 600)));
};

// ---- the checks, one or more for each defect ----
const LISTING = "Karl-Marx-Allee 90, 10243 Berlin\nKaltmiete: 700 €\nNebenkosten: 120 €\nHeizkosten: 80 €\nWohnfläche: 60 m²\nZimmer: 2\nAnbieter: degewo\nKontakt: vermietung@degewo-berlin.net";
const QUESTION = "Is the Karlshorst flat really on offer? Please ask the landlord.";
const PLACEHOLDER = /not provided|undefined|\bnull\b|<source|<date>|\[object/i;

async function askAssistant(page) {
  await page.type(QUESTION);
  await page.press("#go");
  await page.run("if(document.querySelector('#q').value)document.querySelector('#go').click()");
}
const answered = "document.querySelector('#ai-answer .ai-one') && !document.querySelector('#ai-answer .ns-turn-status') && /Signs found|Noted|Nothing was sent/.test(document.querySelector('#ai-answer').innerText) && !document.querySelector('[data-turn-active=true]')";

check("1 no placeholder stands in an answer, and no null goes to the model", async (at, reduced) => {
  const page = await visit(at, reduced, [{ tool: "website_get_comparison" }, { text: "Signs found:\n\n- floor (<source not provided>, date not provided)\n- money before a viewing (<source not provided>, date not provided)" }]);
  await page.press('[data-action="open"][data-id="karlshorst"]');
  await askAssistant(page);
  await page.until(answered);
  await sleep(500);
  const seen = await page.run("return document.querySelector('#ai-answer').innerText");
  await page.shot("1-answer");
  need(!PLACEHOLDER.test(seen), "a placeholder is on the screen", seen);
  need(/floor/.test(seen) && /money before a viewing/.test(seen), "the signs went with the placeholders", seen);
  const sent = JSON.parse(page.asked.at(-1)).messages.filter((m) => m.role === "tool").map((m) => m.content).join(" ");
  need(!/\bnull\b|undefined|\[object/.test(sent), "the tool result holds a null", sent.match(/.{60}(null|undefined|\[object).{20}/)?.[0]);
  await page.close();
});

check("2 the headline says there is one thing to ask about once the desk says so", async (at, reduced) => {
  const page = await visit(at, reduced);
  await page.add(LISTING);
  await page.press('[data-action="offer"]');
  await page.press('[data-action="desk"]');
  await page.press('[data-action="desk-send"]');
  await page.until("document.querySelector('.desk [role=status] b')").catch(async (error) => { throw new Error(error.message + " | " + await page.run("return document.querySelector('.desk')?.innerText")); });
  await sleep(500);
  const pan = (await page.run("return [...document.querySelectorAll('.page .pan')].map(p=>p.innerText).join(' ')")).replace(/\s+/g, " ");
  const head = await page.run(MEASURE + "return seen(document.querySelector('.page .pan > header + p'))");
  await page.shot("2-offer");
  need(!/good sign/i.test(pan), "the good sign stands beside the desk's reason to ask", pan.slice(0, 300));
  need(head.text.startsWith("One thing to ask about:") && head.shown && !head.cut, "the headline", head);
  await page.close();
});

check("3 the month is added from the listing's own three lines", async (at, reduced) => {
  const page = await visit(at, reduced);
  await page.add(LISTING);
  await page.until("document.querySelector('.tile[data-id=money]')");
  const tile = await page.run(MEASURE + "return seen(document.querySelector('.tile[data-id=money]'))");
  await page.press('.tile[data-id="money"]');
  const panel = await page.run(MEASURE + "return seen([...document.querySelectorAll('.page .pan')].find(p=>/Monthly cost/.test(p.innerText)))");
  await page.shot("3-cost");
  need(/900 €/.test(tile.text) && !tile.cut, "the tile", tile);
  need(/Cold rent: 700 €/.test(panel.text) && /Service charges: 120 €/.test(panel.text) && /Heating: 80 €/.test(panel.text), "the parts", panel.text);
  need(/This page: added from the listing you pasted \(not checked\)/.test(panel.text), "whose sum it is", panel.text);
  await page.close();
});

check("4 a ruled-out row says why, and who says so", async (at, reduced) => {
  const page = await visit(at, reduced, [{ tool: "website_note_reply", args: { flat: "marzahn", fact: "heating", reply: "Die Heizung läuft nicht." } }, { text: "Noted." }]);
  await page.press('[data-action="open"][data-id="marzahn"]');
  await askAssistant(page);
  await page.press("dialog.assistant-review button.big.a");
  await page.until(answered).catch(async (error) => { throw new Error(error.message + " | " + await page.run("return [...document.querySelectorAll('dialog')].map(d=>d.open+' '+d.innerText).join(' ## ')+' || '+document.querySelector('#ai-answer')?.innerText")+" | calls "+page.asked.length+" "+page.asked.at(-1)?.slice(-600)); });
  // Since 26 December 2026 a reply counts only after the visitor's yes to what the page read (D-026).
  await page.until("document.querySelector('[data-action=\"heard\"][data-id=\"yes\"]')").catch(async (error) => { throw new Error(error.message + " | " + (await page.run("return document.querySelector('.page')?.innerText")).slice(0, 600)); });
  await page.press('[data-action="heard"][data-id="yes"]');
  await page.press('[data-action="list"]');
  await page.until("document.querySelector('.flat.out .s')");
  const row = await page.run(MEASURE + "return seen(document.querySelector('.flat.out .s'))");
  await page.shot("4-ranking");
  need(/Ruled out\. Heating: no\. .+: .+\d{4}/.test(row.text), "the reason", row);
  need(row.shown && !row.cut, "the reason is cut off", row);
  await page.close();
});

check("5 every tile of the city says what its figure is, and nothing is cut", async (at, reduced) => {
  for (const id of ["kreuzberg", "marzahn"]) {
    const page = await visit(at, reduced);
    await page.press('[data-action="open"][data-id="' + id + '"]');
    await page.until("document.querySelector('.tiles [data-id=safety]')");
    await sleep(600);
    const tiles = await page.run(MEASURE + "return [...document.querySelectorAll('.page .tiles:not(.owner) .tile:not(.wide)')].map(t=>({id:t.dataset.id,...seen(t),head:(()=>{const s=getComputedStyle(t,'::before'),pen=document.createElement('canvas').getContext('2d');pen.font=s.fontWeight+' '+s.fontSize+' '+s.fontFamily;const words=(t.dataset.head??'').split(' ');return{said:s.content.slice(1,-1),fits:words.every(w=>pen.measureText(w).width<=parseFloat(s.width)+0.5)&&parseFloat(s.fontSize)>=14}})(),over:t.scrollHeight>t.clientHeight+1||[...t.querySelectorAll(':scope>*')].some(c=>c.getBoundingClientRect().bottom>t.getBoundingClientRect().bottom-2||c.getBoundingClientRect().right>t.getBoundingClientRect().right-3||c.scrollWidth>c.clientWidth+1&&getComputedStyle(c).textOverflow!=='ellipsis')}))");
    await page.run("document.querySelector('.tiles').scrollIntoView({block:'start'})");
    await sleep(300);
    await page.shot("5-tiles-" + id);
    const of = (name) => { const t = tiles.find((one) => one.id === name); return t ? (t.head.said + " " + t.text).toLowerCase() : ""; };
    need(tiles.every((t) => t.head.fits), "a tile's name does not fit beside its icon", tiles.filter((t) => !t.head.fits));
    need(/street robbery/.test(of("safety")) && /berlin/.test(of("safety")), "the safety tile", of("safety"));
    need(/sun/.test(of("sun")), "the sun tile", of("sun"));
    for (const [name, word] of [["night", "noise"], ["food", "groceries"], ["green", "park"], ["money", "month"]]) need(of(name).includes(word), "the " + name + " tile", of(name));
    const bad = tiles.filter((t) => t.over || !t.fit || !t.shown || (t.cut && !["food", "green"].includes(t.id)));
    need(!bad.length, "cut or over the edge", bad);
    // The longest words these two tiles carry for an added address (city.js): a range over all floors, a compass wall.
    const over = await page.run("return ['night','sun'].map(id=>{const t=document.querySelector('.page .tiles [data-id='+id+']'),b=t.querySelector('b'),e=t.querySelector('em');t.className='tile long named';b.textContent=id==='sun'?'0 to 9.2 h':'46 or 62 dB';e.textContent='south-west wall';return{id,taller:t.scrollHeight>t.clientHeight+1,under:e.getBoundingClientRect().bottom-t.getBoundingClientRect().bottom}})");
    need(over.every((t) => !t.taller && t.under <= -2), "a long figure under a compass wall leaves the tile", over);
    await page.close();
  }
});

check("6 the technical details show one request, in the visitor's words", async (at, reduced) => {
  const page = await visit(at, reduced, [{ tool: "website_ask_owner", args: { flat: "karlshorst", fact: "genuine" } }, { text: "Nothing was sent." }]);
  await page.press('[data-action="open"][data-id="karlshorst"]');
  await askAssistant(page);
  await page.until("document.querySelector('dialog.assistant-review details')");
  await page.run("document.querySelector('dialog.assistant-review details').open = true");
  const details = await page.run("return document.querySelector('dialog.assistant-review details').innerText");
  const link = await page.run(MEASURE + "const a=document.querySelector('dialog.assistant-review a[href*=\"docs/TOOLS.md\"]');return a&&seen(a)");
  await page.shot("6-technical");
  need(details.split('"fact"').length === 2, "the request stands " + (details.split('"fact"').length - 1) + " times", details);
  need(/really on offer\?[\s\S]*Exactly as sent:/.test(details) && /"genuine" is/.test(details), "the code name is not explained", details);
  need(link?.shown && !link.cut, "no link for builders in the technical details", link);
  await page.close();
});

check("7 the start screen's foot has the link for builders", async (at, reduced) => {
  const page = await visit(at, reduced);
  const link = await page.run(MEASURE + "const a=document.querySelector('a[href=\"https://github.com/urjhams/Flatwing/blob/main/docs/TOOLS.md\"]');return a&&seen(a)");
  const moved = await page.run("const h=()=>document.querySelector('#land h1').getBoundingClientRect().top;document.querySelector('#land').scrollTop=0;const a=h();document.querySelector('.builders').style.display='none';const b=h();document.querySelector('.builders').style.display='';return a-b");
  need(moved === 0, "the link moves the headline by this many pixels", moved);
  await page.run(MEASURE + "seen(document.querySelector('a.builders'))");
  await page.shot("7-start-foot");
  need(link?.text === "For builders: four tools you can reuse" && link.shown && !link.cut, "the link", link);
  await page.close();
});

let failed = 0;
const only = process.env.ONLY && new RegExp(process.env.ONLY);
for (const [name, run] of CHECKS) {
  if (only && !only.test(name)) continue;
  for (const at of SIZES) for (const reduced of [true, false]) {
    const where = name + " [" + at[0] + (reduced ? ", reduced motion]" : ", motion]");
    try {
      await run(at, reduced);
      console.log("ok      " + where);
    } catch (error) {
      failed += 1;
      console.log("FAILED  " + where + "\n        " + error.message + (errors.length ? "\n        page errors: " + errors.slice(0, 3).join(" | ") : ""));
    }
  }
}
console.log(failed ? failed + " failed" : "all checks passed");
await stop(failed ? 1 : 0);
