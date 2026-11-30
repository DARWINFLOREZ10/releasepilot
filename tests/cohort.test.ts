import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluate } from '../lib/cohort.ts';

const flag = { key: 'new_checkout', enabled: true, rollout: 35, salt: 'fixed-salt' };

test('same subject receives stable decision', () => {
  assert.deepEqual(evaluate(flag, 'account-42'), evaluate(flag, 'account-42'));
});

test('zero and full rollout boundaries', () => {
  assert.equal(evaluate({ ...flag, rollout: 0 }, 'a').enabled, false);
  assert.equal(evaluate({ ...flag, rollout: 100 }, 'a').enabled, true);
  assert.equal(evaluate({ ...flag, enabled: false, rollout: 100 }, 'a').enabled, false);
});

test('raising the rollout keeps subjects already included', () => {
  const subjects = Array.from({ length: 400 }, (_, index) => `subject-${index}`);
  const included = subjects.filter((subject) => evaluate({ ...flag, rollout: 25 }, subject).enabled);
  assert.ok(included.length > 0);
  for (const subject of included) {
    const again = evaluate({ ...flag, rollout: 40 }, subject);
    assert.equal(again.enabled, true);
    assert.equal(again.bucket, evaluate({ ...flag, rollout: 25 }, subject).bucket);
  }
});

test('a different salt reshuffles the cohort', () => {
  const subjects = Array.from({ length: 50 }, (_, index) => `subject-${index}`);
  const buckets = (salt: string) => subjects.map((subject) => evaluate({ ...flag, salt }, subject).bucket);
  assert.notDeepEqual(buckets('salt-a'), buckets('salt-b'));
});
