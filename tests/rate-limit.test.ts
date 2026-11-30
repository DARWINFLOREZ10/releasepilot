import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { closeDatabase } from '../lib/flag-store.ts';
import { evaluateResponse, listFlagsResponse } from '../lib/handlers.ts';
import { clientAddress, consume, resetRateLimits } from '../lib/rate-limit.ts';

closeDatabase();
const dir = mkdtempSync(join(tmpdir(), 'releasepilot-rate-'));
process.env.RELEASEPILOT_DB = join(dir, 'rate.db');
process.env.ADMIN_KEY = 'admin-key-with-24-characters';
process.env.RATE_LIMIT_PER_MINUTE = '3';

function fromAddress(address: string, headers: Record<string, string> = {}) {
  return new Request('http://127.0.0.1/api/flags', {
    headers: { 'x-forwarded-for': `${address}, 10.0.0.1`, 'x-admin-key': process.env.ADMIN_KEY!, ...headers },
  });
}

test.beforeEach(() => resetRateLimits());

test('the fourth request in a minute is refused with Retry-After', async () => {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    assert.equal((await listFlagsResponse(fromAddress('203.0.113.7'))).status, 200);
  }
  const refused = await listFlagsResponse(fromAddress('203.0.113.7'));
  assert.equal(refused.status, 429);
  assert.equal((await refused.json()).error.code, 'rate_limited');
  assert.ok(Number(refused.headers.get('retry-after')) >= 1);
});

test('each client address has its own window', async () => {
  for (let attempt = 0; attempt < 3; attempt += 1) await listFlagsResponse(fromAddress('203.0.113.7'));
  assert.equal((await listFlagsResponse(fromAddress('203.0.113.8'))).status, 200);
});

test('failed key checks spend the same budget', async () => {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    assert.equal((await listFlagsResponse(fromAddress('198.51.100.4', { 'x-admin-key': 'wrong-key-wrong-key-wrong' }))).status, 401);
  }
  assert.equal((await listFlagsResponse(fromAddress('198.51.100.4'))).status, 429);
  const evaluate = await evaluateResponse(new Request('http://127.0.0.1/api/evaluate', {
    method: 'POST',
    headers: { 'x-forwarded-for': '198.51.100.4' },
    body: '{}',
  }));
  assert.equal(evaluate.status, 429);
});

test('the window resets after a minute', () => {
  const start = 1_000_000;
  for (let attempt = 0; attempt < 3; attempt += 1) assert.equal(consume('192.0.2.1', start).allowed, true);
  assert.equal(consume('192.0.2.1', start + 59_000).allowed, false);
  assert.equal(consume('192.0.2.1', start + 60_000).allowed, true);
});

test('the client address comes from the leftmost forwarded entry', () => {
  assert.equal(clientAddress(fromAddress('203.0.113.7')), '203.0.113.7');
  assert.equal(clientAddress(new Request('http://127.0.0.1/', { headers: { 'x-real-ip': '192.0.2.9' } })), '192.0.2.9');
  assert.equal(clientAddress(new Request('http://127.0.0.1/')), 'unknown');
});

test.after(() => {
  closeDatabase();
  rmSync(dir, { recursive: true, force: true });
});
