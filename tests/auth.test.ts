import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { matchesSecret } from '../lib/auth.ts';
import { closeDatabase, createFlag } from '../lib/flag-store.ts';
import { createFlagResponse, evaluateResponse, listFlagsResponse, readFlagResponse, updateFlagResponse } from '../lib/handlers.ts';

closeDatabase();
const dir = mkdtempSync(join(tmpdir(), 'releasepilot-auth-'));
process.env.RELEASEPILOT_DB = join(dir, 'auth.db');
process.env.ADMIN_KEY = 'admin-key-with-24-characters';
process.env.EVALUATE_KEY = 'evaluate-key-with-24-chars';
createFlag('new_checkout', 'Controlled release');

function withHeaders(path: string, headers: Record<string, string>, init: RequestInit = {}) {
  return new Request(`http://127.0.0.1${path}`, { ...init, headers: { 'content-type': 'application/json', ...headers } });
}

const evaluator = { 'x-evaluate-key': process.env.EVALUATE_KEY };
const evaluation = { method: 'POST', body: JSON.stringify({ key: 'new_checkout', subject: 'account-42' }) };

test('the evaluate key opens the evaluate route', async () => {
  const response = await evaluateResponse(withHeaders('/api/evaluate', evaluator, evaluation));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).reason, 'disabled');
});

test('the admin key still opens the evaluate route', async () => {
  const response = await evaluateResponse(withHeaders('/api/evaluate', { 'x-admin-key': process.env.ADMIN_KEY! }, evaluation));
  assert.equal(response.status, 200);
});

test('the evaluate key is refused by every flag route', async () => {
  const responses = await Promise.all([
    listFlagsResponse(withHeaders('/api/flags', evaluator)),
    readFlagResponse(withHeaders('/api/flags/new_checkout', evaluator), 'new_checkout'),
    createFlagResponse(withHeaders('/api/flags', evaluator, { method: 'POST', body: JSON.stringify({ key: 'other_flag' }) })),
    updateFlagResponse(withHeaders('/api/flags/new_checkout', evaluator, {
      method: 'PATCH',
      body: JSON.stringify({ version: 1, enabled: true, rollout: 100 }),
    }), 'new_checkout'),
  ]);
  assert.deepEqual(responses.map(response => response.status), [401, 401, 401, 401]);
});

test('the evaluate key sent as an admin header is refused', async () => {
  const response = await listFlagsResponse(withHeaders('/api/flags', { 'x-admin-key': process.env.EVALUATE_KEY! }));
  assert.equal(response.status, 401);
});

test('keys shorter than 24 characters never match', () => {
  assert.equal(matchesSecret('short-key', 'short-key'), false);
  assert.equal(matchesSecret('x'.repeat(24), 'x'.repeat(24)), true);
  assert.equal(matchesSecret('x'.repeat(24), 'y'.repeat(24)), false);
  assert.equal(matchesSecret(null, 'x'.repeat(24)), false);
  assert.equal(matchesSecret('x'.repeat(24), undefined), false);
});

test.after(() => {
  closeDatabase();
  rmSync(dir, { recursive: true, force: true });
});
