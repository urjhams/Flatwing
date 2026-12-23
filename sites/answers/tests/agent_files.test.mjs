// PA-04: the files another agent site needs before it can call check_unit (SPEC section 10).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const at = (path) => new URL(`../${path}`, import.meta.url);
function read(path) {
  assert.ok(existsSync(at(path)), `missing: sites/answers/${path}`);
  return readFileSync(at(path), 'utf8');
}
const json = (path) => JSON.parse(read(path));
const network = () => json('public/agent-manifest.json').networks[0].name;

// BH-029
test('the manifest names the network, check_unit and the bridge', () => {
  const { actions } = json('public/agent-manifest.json');
  assert.deepEqual(actions.agentTools, ['check_unit']);
  assert.equal(actions.bridge, './bridge/action-bridge.html');
  read(`public/${actions.module}`);
  assert.match(read('public/bridge/action-bridge.html'), /src="\.\.\/runtime\/action-bridge\.js"/);
  const bridge = json('public/bridge/agent-manifest.json');
  assert.deepEqual(bridge.networks.map((n) => n.name), [network()]);
  assert.equal(bridge.actions.module, './bridge-actions.js');
});

test('the page actions are the one shared read', async () => {
  const { actions } = json('public/agent-manifest.json');
  const { registerActions } = await import(at(`public/${actions.module}`));
  const names = [];
  registerActions({ register: (action) => names.push(action.name) });
  assert.deepEqual(names, ['check_unit']);
});

// BH-029
test('the network file has an agent that can call check_unit', () => {
  read(`public/${network()}.hocon`);
  const { tools } = json(`public/${network()}.network.json`);
  assert.ok(tools.some((a) => a.name === 'website_check_unit' && a.toolbox === 'website_check_unit'));
  assert.ok(tools.some((a) => a.tools?.includes('website_check_unit')));
});

test("the discovery files of the kit's build are there", () => {
  assert.equal(json('public/agent-mcp.json').network, network());
  json('public/.well-known/nsdeploy.json');
  json('public/.well-known/nsdeploy-agent.json');
  assert.ok(Object.hasOwn(json('public/links.json').networks, network()));
});

test('other sites may read the agent files, the bridge can be framed, the sandbox worker is closed', () => {
  const blocks = new Map();
  let path;
  for (const line of read('public/_headers').split('\n')) {
    if (line.startsWith('/')) blocks.set((path = line.trim()), '');
    else if (path) blocks.set(path, blocks.get(path) + line + '\n');
  }
  for (const file of ['agent-manifest.json', `${network()}.network.json`, 'links.json', 'agent-mcp.json', '.well-known/nsdeploy.json', '.well-known/nsdeploy-agent.json']) {
    assert.match(blocks.get('/' + file) ?? '', /Access-Control-Allow-Origin: \*/, file);
  }
  assert.match(blocks.get('/runtime/sandbox-worker.js') ?? '', /Content-Security-Policy: default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'/);
  assert.doesNotMatch(read('public/_headers'), /X-Frame-Options|frame-ancestors/i);
});

test("the kit's runtime is copied in by a script and never committed", () => {
  assert.match(read('copy-runtime.mjs'), /skills\/agentify-website\/runtime/);
  assert.match(read('.gitignore'), /^public\/runtime\/$/m);
});
