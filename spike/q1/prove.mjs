// Clicks through the flatwing page in real headless Chrome and prints what the page says.
//   node prove.mjs --flatwing <url> --lindenhof <url> --answers <url> [--log <lindenhof request log>]
// Works against local and public addresses. The new Chrome profile has no key, so nothing
// here can use a model. --log (local only) also proves that a decline sends no request.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";

const kit = process.env.AGENTIC_WEB || path.resolve(import.meta.dirname, "../../../agentic-web");
const helper = name => import(pathToFileURL(path.join(kit, "tests/linking/chrome", name)).href);
const { ChromeLauncher } = await helper("chrome_launcher.mjs");
const { CdpClient } = await helper("cdp_client.mjs");
const sleep = CdpClient.sleep;

const { values } = parseArgs({ options: { flatwing: { type: "string" }, lindenhof: { type: "string" }, answers: { type: "string" }, log: { type: "string" } } });
const origin = name => {
  if (!values[name]) throw new Error("Give --flatwing <url> --lindenhof <url> --answers <url>.");
  return new URL(values[name]).origin;
};
const flatwing = origin("flatwing"), lindenhof = origin("lindenhof"), answers = origin("answers");
const logFile = values.log;
const logged = () => logFile && existsSync(logFile) ? readFileSync(logFile, "utf8").trim().split("\n").filter(Boolean) : [];
if (logFile) {
  // The log must be the one this lindenhof server writes, or "no request" would mean nothing.
  const seen = logged().length;
  await fetch(`${lindenhof}/agent-manifest.json`);
  await sleep(300);
  if (logged().length !== seen + 1) throw new Error(`${logFile} is not the log of ${lindenhof}.`);
}

/** The kit's launcher blocks every real site; this one must reach public addresses. */
class OnlineChrome extends ChromeLauncher {
  flags() {
    return super.flags().filter(flag => !flag.startsWith("--proxy-server") && !flag.startsWith("--host-resolver-rules"));
  }
}

// Records what page code posts to a MessagePort, which is the bridge's only channel.
const RECORD = `if (window === window.top) {
  window.__crossed = [];
  const post = MessagePort.prototype.postMessage;
  MessagePort.prototype.postMessage = function (data, ...rest) {
    window.__crossed.push(JSON.stringify(data));
    return post.call(this, data, ...rest);
  };
}`;

const PORT = 9402;
const scratch = process.env.PROVE_TMP || "/private/tmp/claude-501/s/392298985215/scratchpad";
let base = scratch;
try { mkdirSync(scratch, { recursive: true }); } catch { base = os.tmpdir(); }
const profile = mkdtempSync(path.join(base, "prove-chrome-"));
if (await ChromeLauncher.answers(PORT)) throw new Error(`Port ${PORT} is already in use.`);
const chrome = new OnlineChrome(ChromeLauncher.locate(null), PORT, profile, path.join(profile, "chrome.log"));
let cdp;
let failed = 0;

/** One case: load the page, fill, click, answer the consent dialog, read the output. */
async function run(name, { fill = {}, button, answer, output, pass: passes, sent, intercept }) {
  const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
  const evaluate = script => cdp.evaluate(sessionId, script);
  const until = async (script, ms) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) if (await evaluate(script)) return;
    throw new Error(`Timed out waiting for ${script}`);
  };
  const click = async selector => {
    const { x, y } = await evaluate(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    for (const type of ["mousePressed", "mouseReleased"]) await cdp.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 }, sessionId);
  };
  const requests = [];
  const onRequest = event => {
    if (event.sessionId === sessionId && event.method === "Network.requestWillBeSent") requests.push(event.params.request.url);
  };
  const onPaused = event => {
    if (event.sessionId !== sessionId || event.method !== "Fetch.requestPaused") return;
    // "hang" never answers; "down" fails at once.
    if (intercept.how === "down") cdp.send("Fetch.failRequest", { requestId: event.params.requestId, errorReason: "ConnectionRefused" }, sessionId);
  };
  let text = "", links = [], consent = "", crossed = [], error = "", ms = 0, logBefore = 0;
  try {
    await cdp.send("Page.enable", {}, sessionId);
    await cdp.send("Network.enable", {}, sessionId);
    cdp.onEvent(onRequest);
    if (intercept) {
      cdp.onEvent(onPaused);
      await cdp.send("Fetch.enable", { patterns: [{ urlPattern: `${intercept.origin}/*` }] }, sessionId);
    }
    await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: RECORD }, sessionId);
    logBefore = logged().length;
    await cdp.send("Page.navigate", { url: `${flatwing}/` }, sessionId);
    // Wait for the assistant too, so a contact it makes while it loads would be seen.
    await until(`document.querySelector("#assistant-status")?.textContent.includes("needs your AI provider key")`, 30000);
    for (const [selector, value] of Object.entries(fill)) await evaluate(`document.querySelector(${JSON.stringify(selector)}).value = ${JSON.stringify(value)}`);
    await click(button);
    await until(`!!document.querySelector("#consent[open]")`, 5000);
    await sleep(500);
    consent = await evaluate(`document.querySelector("#consent-text").textContent`);
    const start = Date.now();
    await click(`#consent-${answer}`);
    await until(`!document.querySelector("#consent") && !/^(Asking.*)?$/.test(document.querySelector("${output}").textContent)`, 20000);
    ms = Date.now() - start;
    if (answer === "decline") await sleep(3000);
    text = await evaluate(`document.querySelector("${output}").innerText.replace(/\\n+/g, " | ")`);
    links = await evaluate(`[...document.querySelectorAll("${output} a[href]")].map(a => a.textContent + " <" + a.href + ">")`);
    crossed = await evaluate("window.__crossed");
  } catch (thrown) {
    error = thrown.message;
  } finally {
    cdp.offEvent(onRequest);
    cdp.offEvent(onPaused);
    await cdp.send("Target.closeTarget", { targetId });
  }
  const logDuring = logged().length - logBefore;
  // No partner may be contacted unless this case allowed it, and then only with the text shown.
  const partners = [lindenhof, answers, "https://ankommen-registration.pages.dev"];
  const contacted = requests.filter(url => partners.some(partner => url.startsWith(`${partner}/`)));
  const contact = intercept
    ? crossed.length === 0
    : answer === "decline"
    ? contacted.length === 0 && crossed.length === 0 && (!logFile || logDuring === 0)
    : crossed.length === 1 && JSON.stringify(JSON.parse(crossed[0]).args) === consent;
  const ok = !error && consent === JSON.stringify(sent) && contact && passes(text, links);
  if (!ok) failed += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
  if (error) console.log(`  error: ${error}`);
  console.log(`  ${output}: ${text}  (${ms} ms after the click)`);
  if (links.length) console.log(`  source links (${links.length}), first: ${links[0]}`);
  if ((text + links.join()).includes(String.fromCharCode(8212))) console.log("  note: the shown text holds a long dash");
  console.log(`  consent text: ${consent}; requests to partners: ${contacted.length}${logFile ? `; in the lindenhof log: ${logDuring}` : ""}`);
  return ok;
}

const owner = (ref, answer, expected) => ({
  button: `#ask-${ref.toLowerCase()}`, answer, output: "#answer", sent: { refs: [ref] }, pass: text => expected.test(text),
});
const register = (answer, pass) => ({
  button: "#ask-register", answer, output: "#register", sent: { step: "anmeldung", group: "non_eu", activity: "employee" }, pass,
});
const card = (code, listing, expected) => ({
  fill: { "#card-form [name=code]": code, "#card-form [name=listing]": listing },
  button: "#ask-card", answer: "allow", output: "#card", sent: { code, listing }, pass: text => expected.test(text),
});

/** Make a card through the answers API, read it at once, then remove it. */
async function cards() {
  const listing = String(Date.now()).slice(-8);
  const response = await fetch(`${answers}/api/cards`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ listing, answers: { pets: "cats_only", floor: "2", still_free: "yes" }, consent: true, consent_version: "1" }),
    signal: AbortSignal.timeout(10000),
  });
  if (response.status !== 201) throw new Error(`Making a card answered ${response.status}: ${await response.text()}`);
  const created = Date.now();
  const { code, edit_token } = await response.json();
  console.log(`made card ${code} for listing ${listing}`);
  try {
    const known = /^pets: cats only, floor: 2, still free: yes \(by the person who runs this listing, \d{4}-\d\d-\d\d\)$/;
    let ok = false, tries = 0;
    // A card store may show a new card late elsewhere, so try again for up to 90 seconds.
    while (!ok && Date.now() - created < 90000) {
      if (tries) await sleep(5000);
      tries += 1;
      const before = failed;
      ok = await run(`card ${code}, its own listing (try ${tries})`, card(code, listing, known));
      // An early miss is not the result; the case fails only if no try succeeds.
      failed = before;
    }
    if (ok) console.log(`  seconds from creating the card to the first successful read: ${((Date.now() - created) / 1000).toFixed(1)} (includes page load and consent, ${tries} tries)`);
    else failed += 1;
    await run(`card ${code}, another listing`, card(code, listing === "9999" ? "8888" : "9999", /^This code belongs to another listing\. The text may be copied\.$/));
    await run("card, unknown code", card(code === "FW-ZZZZ" ? "FW-YYYY" : "FW-ZZZZ", listing, /^No card with this code\.$/));
  } finally {
    const removed = await fetch(`${answers}/api/cards/${code}`, { method: "DELETE", headers: { "X-Edit-Token": edit_token }, signal: AbortSignal.timeout(10000) });
    console.log(`removed the test card: ${removed.status}`);
  }
}

try {
  await chrome.start();
  cdp = await CdpClient.connect(PORT);
  await run("WS-102, Allow", owner("WS-102", "allow", /^Lindenhof Homes: not known \(as of \d{4}-\d\d-\d\d \d\d:\d\d\)$/));
  await run("WS-101, Allow", owner("WS-101", "allow", /^Lindenhof Homes: WS-101 is known\. Building LH-1, bedroom to the street, floor 2, pets: one cat is fine, viewings: Tue and Thu 17:00 \(as of \d{4}-\d\d-\d\d\)$/));
  await run("WS-102, Decline", owner("WS-102", "decline", /^Nothing was sent$/));
  await run("Ankommen, Allow", register("allow", (text, links) => links.length > 0 && text.includes("a site by another team") && text.includes("Deadline: ") && text.includes("Documents to bring")));
  await run("Ankommen, Decline", register("decline", text => text === "Nothing was sent"));
  // The partner is made to fail inside this browser only.
  for (const how of ["down", "hang"]) {
    const state = how === "down" ? "down" : "never answers";
    await run(`WS-102, Allow, Lindenhof ${state}`, { ...owner("WS-102", "allow", /^Lindenhof Homes did not answer\. Nothing changed\.$/), intercept: { origin: lindenhof, how } });
    await run(`Ankommen, Allow, guide ${state}`, { ...register("allow", text => text === "Ankommen registration guide did not answer. Nothing changed."), intercept: { origin: "https://ankommen-registration.pages.dev", how } });
  }
  try {
    await cards();
  } catch (error) {
    failed += 1;
    console.log(`FAIL card cases: ${error.message}`);
  }
} finally {
  cdp?.close();
  await chrome.stop();
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log(failed ? `${failed} FAILED` : "All PASS");
process.exitCode = failed ? 1 : 0;
