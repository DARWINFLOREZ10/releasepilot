import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiError } from '../lib/http.ts';
import { isFlagKey, isRollout, parseCreateFlag, parseEvaluate, parseUpdateFlag } from '../lib/validation.ts';

function rejects(work: () => unknown, code: string) {
  assert.throws(work, (error: unknown) => error instanceof ApiError && error.code === code && error.status === 422);
}

test('validation rejects unsafe identifiers and percentages', () => {
  assert.equal(isFlagKey('new_checkout'), true);
  assert.equal(isFlagKey('../admin'), false);
  assert.equal(isRollout(101), false);
  assert.equal(isRollout(10.5), false);
  assert.equal(isRollout(0), true);
});

test('create accepts a missing description and rejects bad keys', () => {
  assert.deepEqual(parseCreateFlag({ key: 'new_checkout' }), { key: 'new_checkout', description: '' });
  rejects(() => parseCreateFlag({ key: 'New' }), 'validation_failed');
  rejects(() => parseCreateFlag({ key: 'new_checkout', description: 'x'.repeat(201) }), 'validation_failed');
  rejects(() => parseCreateFlag([]), 'validation_failed');
});

test('update requires every field with the right type', () => {
  assert.deepEqual(parseUpdateFlag({ version: 2, enabled: true, rollout: 25 }), { version: 2, enabled: true, rollout: 25 });
  rejects(() => parseUpdateFlag({ version: '2', enabled: true, rollout: 25 }), 'validation_failed');
  rejects(() => parseUpdateFlag({ version: 2, enabled: 'yes', rollout: 25 }), 'validation_failed');
  rejects(() => parseUpdateFlag({ version: 2, enabled: true, rollout: 25.5 }), 'validation_failed');
});

test('evaluate bounds the subject', () => {
  rejects(() => parseEvaluate({ key: 'new_checkout', subject: '' }), 'validation_failed');
  rejects(() => parseEvaluate({ key: 'new_checkout', subject: 'x'.repeat(201) }), 'validation_failed');
});
