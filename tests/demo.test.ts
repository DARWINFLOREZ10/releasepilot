import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { DEMO_FLAG_LIMIT, resetDemoSeed } from '../lib/demo.ts';
import { auditLog, closeDatabase, listFlags } from '../lib/flag-store.ts';
import { createFlagResponse, evaluateResponse, listFlagsResponse, updateFlagResponse } from '../lib/handlers.ts';
import { resetRateLimits } from '../lib/rate-limit.ts';

closeDatabase();
const dir = mkdtempSync(join(tmpdir(), 'releasepilot-demo-'));
process.env.RELEASEPILOT_DB = join(dir, 'demo.db');
process.env.ADMIN_KEY = 'admin-key-with-24-characters';
process.env.RATE_LIMIT_PER_MINUTE = '10000';

function anonymous(path: string, init: RequestInit = {}) {
  return new Request(`http://127.0.0.1${path}`, { ...init, headers: { 'content-type': 'application/json' } });
}

test.beforeEach(() => {
  resetRateLimits();
  resetDemoSeed();
});

test('without demo mode an anonymous visitor is refused', async () => {
  delete process.env.DEMO_MODE;
  assert.equal((await listFlagsResponse(anonymous('/api/flags'))).status, 401);
  assert.equal(listFlags().length, 0);
});

test('demo mode opens every route and seeds flags with history', async () => {
  process.env.DEMO_MODE = 'true';
  const listed = await listFlagsResponse(anonymous('/api/flags'));
  assert.equal(listed.status, 200);
  const flags = await listed.json();
  assert.deepEqual(flags.map((flag: { key: string }) => flag.key), ['annual_pricing', 'mobile_onboarding', 'new_checkout', 'search_ranking_v2']);
  assert.equal(auditLog('new_checkout').length, 4);

  const changed = await updateFlagResponse(anonymous('/api/flags/new_checkout', {
    method: 'PATCH',
    body: JSON.stringify({ version: 4, enabled: true, rollout: 60 }),
  }), 'new_checkout');
  assert.equal(changed.status, 200);

  const decision = await evaluateResponse(anonymous('/api/evaluate', {
    method: 'POST',
    body: JSON.stringify({ key: 'search_ranking_v2', subject: 'account-42' }),
  }));
  assert.equal((await decision.json()).enabled, true);
});

test('seeding does not run again once flags exist', async () => {
  process.env.DEMO_MODE = 'true';
  await listFlagsResponse(anonymous('/api/flags'));
  assert.equal(listFlags().length, 4);
  assert.equal(auditLog('new_checkout')[0].after.rollout, 60);
});

test('demo mode caps the number of flags', async () => {
  process.env.DEMO_MODE = 'true';
  const create = (key: string) => createFlagResponse(anonymous('/api/flags', { method: 'POST', body: JSON.stringify({ key }) }));
  for (let index = listFlags().length; index < DEMO_FLAG_LIMIT; index += 1) {
    assert.equal((await create(`visitor_flag_${index}`)).status, 201);
  }
  const refused = await create('one_too_many');
  assert.equal(refused.status, 409);
  assert.equal((await refused.json()).error.code, 'limit_reached');
});

test.after(() => {
  delete process.env.DEMO_MODE;
  closeDatabase();
  rmSync(dir, { recursive: true, force: true });
});
