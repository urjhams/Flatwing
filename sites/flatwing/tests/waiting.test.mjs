import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

// The wrapper reads the list beside itself, so a copy in a temporary folder reads the list of that folder.
// The id is put together here so that this file names no behaviour.
test('the waiting list turns a listed test around and leaves every other test alone', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'waiting-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'scripts'));
  mkdirSync(join(root, 'docs/agent'), { recursive: true });
  copyFileSync(new URL('../../../scripts/waiting.mjs', import.meta.url), join(root, 'scripts/waiting.mjs'));
  const id = `BH-${999}`;
  writeFileSync(join(root, 'docs/agent/waiting-tests.txt'), `${id}\n`);
  // Without this variable gone, the child reports to this run and exits 0 whatever it finds.
  // The fast loop sets STUDIO_WAITING for this run too, so both variables are taken out and set per case.
  const { NODE_TEST_CONTEXT, STUDIO_WAITING, STUDIO_PROOF, ...env } = process.env;
  const run = (name, body, options = '', vars = {}) => {
    writeFileSync(join(root, 'case.test.mjs'),
      `import { test } from './scripts/waiting.mjs';\ntest(${JSON.stringify(name)}, ${options}async (t) => { ${body} });\n`);
    const done = spawnSync(process.execPath, ['--test', 'case.test.mjs'], { cwd: root, env: { ...env, ...vars }, encoding: 'utf8' });
    return { code: done.status, out: done.stdout + done.stderr };
  };
  const fails = "throw new Error('not built');";

  for (const name of [`${id} listed`, `${id.replace('-', '')} listed, no hyphen`, `${id.replace('-', '_')} listed, underscore`]) {
    assert.equal(run(name, fails).code, 0, name);
    const passes = run(name, '');
    assert.equal(passes.code, 1, name);
    assert.match(passes.out, new RegExp(`${id} passes and is still on the waiting list`));
  }
  assert.equal(run(`${id} listed, with options`, '', '{ timeout: 5000 }, ').code, 1);
  assert.equal(run('not listed', fails).code, 1);
  assert.equal(run('not listed', '').code, 0);
  // `todo` turns a failure into exit 0: it shows that both paths pass the options on to node:test.
  assert.equal(run(`${id} listed, todo`, '', '{ todo: true }, ').code, 0);
  assert.equal(run('not listed, todo', fails, '{ todo: true }, ').code, 0);
  assert.equal(run(`BH-${998} and ${id}, only the second is listed`, '').code, 1);
  assert.equal(run(`X${id} is another id`, '').code, 0);
  assert.equal(run(`${id}0 is another id`, '').code, 0);
  assert.equal(run(`${id} listed, gets t`, "t.diagnostic('t is here');").code, 1);
  const left = run(`${id} listed, left out`, '', '', { STUDIO_WAITING: 'skip' });
  assert.equal(left.code, 0);
  assert.match(left.out, /# (SKIP )?on the waiting list/);
  assert.equal(run(`${id} listed, proof`, '', '', { STUDIO_WAITING: 'skip', STUDIO_PROOF: '1' }).code, 1);
});
