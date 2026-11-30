import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { closeDatabase } from '../lib/flag-store.ts';
import { createFlagResponse, evaluateResponse, listFlagsResponse, readFlagResponse, updateFlagResponse } from '../lib/handlers.ts';

closeDatabase();
const dir = mkdtempSync(join(tmpdir(), 'releasepilot-api-'));
process.env.RELEASEPILOT_DB = join(dir, 'api.db');
process.env.ADMIN_KEY = 'test-admin-key-24chars-ok';
process.env.RATE_LIMIT_PER_MINUTE = '10000';

const adminHeaders = { 'content-type': 'application/json', 'x-admin-key': process.env.ADMIN_KEY };

function request(path: string, init: RequestInit = {}) {
  return new Request(`http://127.0.0.1${path}`, { ...init, headers: { ...adminHeaders, ...init.headers } });
}

function patch(key: string, body: unknown) {
  return updateFlagResponse(request(`/api/flags/${key}`, { method: 'PATCH', body: JSON.stringify(body) }), key);
}

function evaluateSubject(key: string, subject: string) {
  return evaluateResponse(request('/api/evaluate', { method: 'POST', body: JSON.stringify({ key, subject }) }));
}

test('create, stale version, kill switch, and monotonic cohort', async () => {
  const created = await createFlagResponse(request('/api/flags', {
    method: 'POST',
    body: JSON.stringify({ key: 'new_checkout', description: 'Controlled release' }),
  }));
  assert.equal(created.status, 201);
  const flag = await created.json();
  assert.equal(flag.enabled, false);
  assert.equal(flag.version, 1);
  assert.equal('salt' in flag, false);

  assert.equal((await patch('new_checkout', { version: 1, enabled: true, rollout: 25 })).status, 200);

  const conflict = await patch('new_checkout', { version: 1, enabled: true, rollout: 90 });
  assert.equal(conflict.status, 409);
  assert.equal((await conflict.json()).error.code, 'version_conflict');

  let included = '';
  for (let index = 0; index < 400 && !included; index += 1) {
    const body = await (await evaluateSubject('new_checkout', `subject-${index}`)).json();
    if (body.enabled) included = body.subject;
  }
  assert.ok(included);

  assert.equal((await patch('new_checkout', { version: 2, enabled: true, rollout: 40 })).status, 200);
  assert.equal((await (await evaluateSubject('new_checkout', included)).json()).enabled, true);

  assert.equal((await patch('new_checkout', { version: 3, enabled: false, rollout: 100 })).status, 200);
  const offBody = await (await evaluateSubject('new_checkout', included)).json();
  assert.equal(offBody.enabled, false);
  assert.equal(offBody.reason, 'disabled');

  const detail = await readFlagResponse(request('/api/flags/new_checkout'), 'new_checkout');
  assert.equal(detail.status, 200);
  const detailBody = await detail.json();
  assert.equal(detailBody.audit.length, 4);
  assert.equal(detailBody.audit[0].action, 'updated');
  assert.deepEqual(detailBody.audit[0].after, { enabled: false, rollout: 100, version: 4, description: 'Controlled release' });
});

test('errors share one envelope', async () => {
  const duplicate = await createFlagResponse(request('/api/flags', { method: 'POST', body: JSON.stringify({ key: 'new_checkout' }) }));
  assert.equal(duplicate.status, 409);
  assert.equal((await duplicate.json()).error.code, 'flag_exists');

  const malformed = await createFlagResponse(request('/api/flags', { method: 'POST', body: '{' }));
  assert.equal(malformed.status, 400);
  assert.deepEqual(Object.keys((await malformed.json()).error), ['code', 'message']);

  const invalid = await patch('new_checkout', { version: 4, enabled: true, rollout: 101 });
  assert.equal(invalid.status, 422);
  assert.equal((await invalid.json()).error.code, 'validation_failed');

  const missing = await patch('missing_flag', { version: 1, enabled: true, rollout: 10 });
  assert.equal(missing.status, 404);
  assert.equal((await missing.json()).error.code, 'not_found');

  const anonymous = await listFlagsResponse(new Request('http://127.0.0.1/api/flags'));
  assert.equal(anonymous.status, 401);
  assert.equal((await anonymous.json()).error.code, 'unauthorized');
});

test.after(() => {
  closeDatabase();
  rmSync(dir, { recursive: true, force: true });
});
