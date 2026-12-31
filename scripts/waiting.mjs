// The reader of the waiting list (D-095, docs/agent/waiting-tests.txt): a test whose BH id is listed runs and must fail.
// Import { test } from here instead of 'node:test'. ponytail: a listed test takes (t), not a done callback.
import { readFileSync } from 'node:fs';
import { test as nodeTest } from 'node:test';

const waiting = new Set(readFileSync(new URL('../docs/agent/waiting-tests.txt', import.meta.url), 'utf8').split(/\s+/));

export function test(name, options, fn) {
  if (typeof options === 'function') [options, fn] = [{}, options];
  const id = [...name.matchAll(/(?<![A-Z])BH[-_]?(\d{3})(?!\d)/g)].map((m) => `BH-${m[1]}`).find((i) => waiting.has(i));
  if (!id) return nodeTest(name, options, fn);
  if (process.env.STUDIO_WAITING === 'skip' && process.env.STUDIO_PROOF === undefined) return nodeTest(name, { ...options, skip: 'on the waiting list' }, fn);
  return nodeTest(name, options, async (t) => {
    try { await fn(t); } catch { return; }
    throw new Error(`${id} passes and is still on the waiting list: take its line off docs/agent/waiting-tests.txt`);
  });
}
