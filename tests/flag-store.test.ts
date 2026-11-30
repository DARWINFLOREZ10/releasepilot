import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { auditLog, closeDatabase, createFlag, getFlag, updateFlag } from '../lib/flag-store.ts';

closeDatabase();
const dir = mkdtempSync(join(tmpdir(), 'releasepilot-'));
process.env.RELEASEPILOT_DB = join(dir, 'test.db');

test('version conflict preserves the audit trail and current state', () => {
  const created = createFlag('new_checkout', 'Controlled release');
  assert.equal(created?.enabled, false);
  assert.equal(createFlag('new_checkout', 'Duplicate'), null);
  const updated = updateFlag('new_checkout', 1, true, 25);
  assert.equal(updated.status === 'updated' && updated.flag.version, 2);
  assert.deepEqual(updateFlag('new_checkout', 1, false, 0), { status: 'conflict', currentVersion: 2 });
  assert.deepEqual(updateFlag('missing_flag', 1, false, 0), { status: 'not_found' });
  assert.equal(getFlag('new_checkout')?.rollout, 25);

  const audit = auditLog('new_checkout');
  assert.equal(audit.length, 2);
  assert.deepEqual(audit[0].before, { enabled: false, rollout: 0, version: 1, description: 'Controlled release' });
  assert.deepEqual(audit[0].after, { enabled: true, rollout: 25, version: 2, description: 'Controlled release' });
  assert.equal(JSON.stringify(audit).includes(getFlag('new_checkout')!.salt), false);
});

test.after(() => {
  closeDatabase();
  rmSync(dir, { recursive: true, force: true });
});
