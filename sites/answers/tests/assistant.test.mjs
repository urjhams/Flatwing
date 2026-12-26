// The assistant below the card: the owner's page mounts the kit's runtime, so the published
// agent files run on the page itself. The document and the runtime are small stand-ins here.
// The kit's runtime is never loaded and nothing is sent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { setImmediate as nextTurn } from 'node:timers/promises';

const SITE = new URL('../public/', import.meta.url).href;
const STAND_IN = 'export const boot = (...args) => globalThis.standInBoot(...args);';
const MISSING = 'throw new Error("runtime/index.js is missing");';
let importFails = false;
registerHooks({
  resolve: (specifier, context, next) => specifier === './runtime/index.js'
    // The visit is in the address, so that each visit loads (or fails to load) its own runtime.
    ? { url: `data:text/javascript,${encodeURIComponent(`${importFails ? MISSING : STAND_IN}//${context.parentURL}`)}`, shortCircuit: true }
    : next(specifier, context),
});

const LIMIT = { timeout: 5000 };
const read = (path) => readFileSync(new URL(path, SITE), 'utf8');
const html = read('index.html');
const section = html.match(/<section id="assistant"[\s\S]*?<\/section>/)?.[0] ?? '';
const words = section.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
const CONNECTED = 'Der Assistent ist mit dieser Seite verbunden. The assistant is connected to this page.';
const NEEDS_KEY = 'Der Assistent braucht den Schlüssel Ihres KI-Anbieters. Tragen Sie ihn unten unter „AI model settings“ ein. The assistant needs your AI provider key. Add it in AI model settings below.';
const NOT_LOADED = 'Der Assistent konnte nicht geladen werden. Die Karte oben geht trotzdem. The assistant could not load. You can still use the card above.';
const RUNTIME_GREETING = 'Hello. Ask me anything about this site.';

let visits = 0;
async function visit({ engine = { byokKey: 'sk-sample' }, broken = false, fails = false, answer = false } = {}) {
  const status = { textContent: '' };
  const message = { textContent: RUNTIME_GREETING };
  const reviewed = [];
  const booted = [];
  const body = {};
  globalThis.document = {
    URL: 'https://answers.example/', body, activeElement: body,
    querySelector: (selector) => ({ '#assistant-status': status, '#ns-msgs .ns-msg.bot': message })[selector] ?? null,
  };
  globalThis.window = globalThis;
  engine.onActionConfirm = async (items) => { reviewed.push(items); return answer; };
  engine.onConsent = async () => 'decline';
  globalThis.standInBoot = async (...args) => {
    booted.push(args);
    if (broken) throw new Error('the manifest did not load');
    return { engine };
  };
  importFails = fails;
  const { AssistantMount } = await import(`${SITE}site.js?visit=${++visits}`);
  return { status, message, engine, booted, reviewed, AssistantMount };
}

test('the page mounts the assistant below the card and its lines, with the slots the runtime needs', LIMIT, () => {
  assert.ok(section, 'index.html has no <section id="assistant">');
  assert.ok(html.indexOf('<section id="assistant"') > html.indexOf('</main>'), 'below the card');
  assert.match(section, /id="assistant-status" role="status"/);
  assert.match(section, /id="agent-app"/);
  // The runtime puts the key field (#ns-key, #ns-apply) into settings and the message box
  // (#ns-input, #ns-send) into chat. The kit's check finds its controls by these ids.
  for (const slot of ['header', 'chat', 'agents', 'settings']) assert.match(section, new RegExp(`data-ns-slot="${slot}"`), slot);
  assert.match(html, /<script type="module" src="site\.js"><\/script>/);
  assert.doesNotMatch(section, /<(input|textarea|select|form)\b/);
});

test('the section says in German, then English, what it does, where messages go and what is confirmed', LIMIT, () => {
  assert.match(section, /<h2 id="assistant-heading">[^<]+<\/h2>\s*<p class="en" lang="en">[^<]+<\/p>/);
  for (const sentence of [
    'Der Assistent sagt Ihnen, was auf der Antwortkarte zu einer Inseratsnummer und einem Code steht.',
    'Er erstellt, ändert und löscht keine Karte.',
    'The assistant says what the answer card for a listing number and a code holds.',
    'It makes, changes and deletes no card.',
    'Ohne eigenen Schlüssel gehen Ihre Nachrichten und die Daten dieser Seite über das Relay dieser Demo an ein kostenloses KI-Modell bei Cloudflare. Mit eigenem Schlüssel gehen sie an den Anbieter dieses Schlüssels.',
    'Was sich nicht rückgängig machen lässt, bestätigen Sie vorher.',
    'With no key, your messages and this page\'s data go to a free AI model on Cloudflare through the relay of this demo. With your own key, they go to that key\'s provider.',
    'You confirm anything that cannot be undone before it happens.',
  ]) assert.ok(words.includes(sentence), sentence);
  assert.doesNotMatch(words, /\u{2014}/u);
});

test('the actions of the assistant are the ones the manifest publishes, and all of them only read', LIMIT, async () => {
  const { actions } = JSON.parse(read('agent-manifest.json'));
  const registered = [];
  const { registerActions } = await import(new URL(actions.module, SITE));
  registerActions({ register: (action) => registered.push(action) });
  assert.deepEqual(registered.map((action) => action.name), actions.agentTools);
  assert.deepEqual(registered.map((action) => action.effect), ['read']);
  // The runtime gives a page's own agents only local-only actions, and other sites only bridge ones.
  assert.deepEqual(registered.map((action) => action.availability ?? 'local-only'), ['local-only']);
  const shared = [];
  const bridge = await import(new URL('bridge/bridge-actions.js', SITE));
  bridge.registerActions({ register: (action) => shared.push(action) });
  assert.deepEqual(shared.map((action) => [action.name, action.availability, action.callerOrigins]), [['check_unit', 'bridge', ['*']]]);
  // Nothing to confirm on this page, so it has no dialog of its own.
  const { AssistantMount } = await visit();
  assert.deepEqual(AssistantMount.DIALOGS, {});
});

test('the runtime starts from the site\'s own folder, and with a key the visitor is greeted', LIMIT, async () => {
  const site = await visit();
  assert.deepEqual(site.booted, [['#agent-app', { originUrl: SITE, sandboxWorkerUrl: `${SITE}runtime/sandbox-worker.js` }]]);
  assert.equal(site.status.textContent, CONNECTED);
  assert.equal(site.message.textContent, site.AssistantMount.GREETING);
  assert.match(site.AssistantMount.GREETING, /keine Karte/);
});

test('without a key of their own the visitor is told to add one', LIMIT, async () => {
  const site = await visit({ engine: {} });
  assert.equal(site.status.textContent, NEEDS_KEY);
  assert.equal(site.message.textContent, RUNTIME_GREETING);
});

test('an action of a partner site gets the runtime\'s own dialog', LIMIT, async () => {
  const site = await visit({ answer: true });
  const items = [{ action: 'book_viewing', origin: 'https://partner.example', effect: 'irreversible', arguments: {} }];
  assert.equal(await site.engine.onActionConfirm(items), true);
  assert.deepEqual(site.reviewed, [items]);
});

test('a runtime that does not boot leaves the status line', LIMIT, async (t) => {
  t.mock.method(console, 'error', () => {});
  const site = await visit({ broken: true });
  assert.equal(site.status.textContent, NOT_LOADED);
});

test('a runtime that cannot be imported leaves the status line, and the card form works', LIMIT, async (t) => {
  t.mock.method(console, 'error', () => {});
  const site = await visit({ fails: true });
  assert.deepEqual(site.booted, []);
  assert.equal(site.status.textContent, NOT_LOADED);

  const elements = new Map();
  const element = () => ({
    value: '', checked: false, innerHTML: '', listeners: {},
    addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); },
    fire(type, target = this) { for (const fn of this.listeners[type] ?? []) fn({ target }); },
  });
  const $ = (id) => elements.get(id) ?? elements.set(id, element()).get(id);
  // With a document around, page.js would start itself on import.
  delete globalThis.document;
  const { start } = await import(`${SITE}page.js`);
  const sent = [];
  start({
    document: { getElementById: $ },
    location: { hash: '' },
    fetch: async (path) => {
      sent.push(path);
      return Response.json({ code: 'FW-TEST', private_address: 'https://answers.example/#code=FW-TEST&key=ab' });
    },
  });
  $('listing').value = '160384221'; // a sample number
  $('share').checked = true;
  const button = { dataset: { answer: 'cats:yes' }, setAttribute() {}, closest: () => button };
  $('questions').fire('click', button);
  $('make').fire('click');
  for (const end = performance.now() + 2000; !$('result').innerHTML && performance.now() < end;) await nextTurn();
  assert.deepEqual(sent, ['/api/cards']);
  assert.match($('result').innerHTML, /FW-TEST/);
});

test('the runtime\'s header does not say who is asking, and uses the page\'s ink', LIMIT, () => {
  const { brand, theme } = JSON.parse(read('agent-manifest.json'));
  assert.doesNotMatch(brand, /Flatwing/i);
  // The runtime sets theme.primary on the mount itself, over the stylesheet.
  assert.equal(theme.primary, '#111318');
});

// The runtime writes its own stylesheet after this one, with class selectors only, so a rule here
// wins by carrying the #agent-app id.
test("every button and field of the assistant is large enough to read, and no rule makes one smaller", LIMIT, () => {
  const css = read("page.css").replace(/\/\*[^]*?\*\//g, "");
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, selectors, body]) => {
    const size = body.match(/font-size:\s*(\d+)px/);
    return size ? selectors.split(",").map(selector => [selector.trim(), Number(size[1])]) : [];
  });
  for (const [control, least] of [["button", 14], ["input", 16], ["select", 16], ["textarea", 16]]) {
    assert.ok(rules.some(([selector, size]) => selector === `#agent-app ${control}` && size >= least), `no rule for ${control}`);
    const last = new RegExp(`(^|\\s)${control}(?![\\w-])[^\\s]*$`);
    for (const [selector, size] of rules) {
      if (selector.startsWith("#agent-app") && last.test(selector)) assert.ok(size >= least, `${selector}: ${size} px`);
    }
  }
});
