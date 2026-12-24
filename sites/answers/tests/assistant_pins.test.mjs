// site.js leaves out the kit template's consent card handling and its own confirmation dialog.
// These tests pin why that is safe, and what the visitor still gets. The kit's runtime is never
// loaded and nothing is sent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const SITE = new URL('../public/', import.meta.url).href;
const STAND_IN = 'export const boot = (...args) => globalThis.standInBoot(...args);';
registerHooks({
  resolve: (specifier, context, next) => specifier === './runtime/index.js'
    ? { url: `data:text/javascript,${encodeURIComponent(STAND_IN)}`, shortCircuit: true }
    : next(specifier, context),
});

// A real timer, taken before any test can mock it: no await here may wait for ever.
const realSetTimeout = setTimeout;
const soon = (promise) => Promise.race([promise, new Promise((_, reject) => {
  realSetTimeout(() => reject(new Error('no answer within 2 seconds')), 2000).unref();
})]);

const LIMIT = { timeout: 5000 };
const read = (path) => JSON.parse(readFileSync(new URL(path, SITE), 'utf8'));

let visits = 0;
async function visit({ answer }) {
  const body = {};
  const input = { focus() { globalThis.document.activeElement = input; } };
  const parts = { '#assistant-status': { textContent: '' }, '#ns-input': input };
  globalThis.document = { URL: 'https://answers.example/', body, activeElement: body, querySelector: (selector) => parts[selector] ?? null };
  globalThis.window = globalThis;
  const consentCard = async () => 'decline';
  const engine = { byokKey: 'sk-sample', onActionConfirm: async () => answer, onConsent: consentCard };
  globalThis.standInBoot = async () => ({ engine });
  await soon(import(`${SITE}site.js?visit=${++visits}`));
  return { engine, input, body, consentCard };
}

test('no other site can be contacted, so no consent card can appear', LIMIT, () => {
  // The runtime asks for consent only before it contacts another network or MCP service.
  const manifest = read('agent-manifest.json');
  assert.deepEqual([manifest.allowed_peers, manifest.peer_policy.mode, manifest.linking.imports], [[], 'closed', []]);
  assert.deepEqual(read('links.json').networks, { flatwing_answers: {} });
  const tools = read('flatwing_answers.network.json').tools.flatMap((agent) => agent.tools ?? []);
  assert.deepEqual(tools, ['website_check_unit']);
});

test('the runtime\'s consent card stays as the runtime made it', LIMIT, async () => {
  const site = await visit({ answer: false });
  assert.equal(site.engine.onConsent, site.consentCard);
});

test('after the runtime\'s dialog the visitor is back in the chat, whatever they answered', LIMIT, async () => {
  for (const answer of [true, false]) {
    const site = await visit({ answer });
    assert.equal(await soon(site.engine.onActionConfirm([{ action: 'book_viewing', origin: 'https://partner.example' }])), answer);
    assert.equal(globalThis.document.activeElement, site.input);
  }
});
