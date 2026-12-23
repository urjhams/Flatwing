// The shared read and the card function, as other sites and other pages call them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { onRequest } from '../functions/api/cards/[[path]].js';
import { CONSENT_VERSION } from '../public/questions.js';
import { registerActions } from '../public/bridge/bridge-actions.js';

test('check_unit rejects when the card store does not answer ok', async (t) => {
  let check;
  registerActions({ register: (action) => { check = action; } });
  t.mock.method(globalThis, 'fetch', async () => Response.json({ error: 'Too many.' }, { status: 429 }));
  await assert.rejects(check.execute({ code: 'FW-2222', ref: '160384221' }), /429/);
});
