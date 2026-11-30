import { createHash } from 'node:crypto';

export const BUCKETS = 10_000;

export type CohortInput = { key: string; enabled: boolean; rollout: number; salt: string };
export type Decision = { enabled: boolean; bucket: number; reason: 'disabled' | 'rollout' };

export function bucketFor(salt: string, key: string, subject: string): number {
  const digest = createHash('sha256').update(`${salt}:${key}:${subject}`).digest();
  return digest.readUInt32BE(0) % BUCKETS;
}

// The kill switch returns before hashing so a disabled flag reports no bucket at all.
export function evaluate(flag: CohortInput, subject: string): Decision {
  if (!flag.enabled) return { enabled: false, bucket: -1, reason: 'disabled' };
  const bucket = bucketFor(flag.salt, flag.key, subject);
  return { enabled: bucket < flag.rollout * (BUCKETS / 100), bucket, reason: 'rollout' };
}
