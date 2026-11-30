import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { closeDatabase } from '../lib/flag-store.ts';
import { healthResponse } from '../lib/handlers.ts';

const dir = mkdtempSync(join(tmpdir(), 'releasepilot-health-'));
delete process.env.ADMIN_KEY;

test('health answers without a key when SQLite is reachable', async () => {
  closeDatabase();
  process.env.RELEASEPILOT_DB = join(dir, 'health.db');
  const response = await healthResponse();
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok' });
});

test('health returns 503 when the database cannot open', async () => {
  closeDatabase();
  const blocker = join(dir, 'not-a-directory');
  writeFileSync(blocker, '');
  process.env.RELEASEPILOT_DB = join(blocker, 'health.db');
  const response = await healthResponse();
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error.code, 'unavailable');
});

test.after(() => {
  closeDatabase();
  rmSync(dir, { recursive: true, force: true });
});
