import { ApiError } from './http';

export const FLAG_KEY_PATTERN = /^[a-z][a-z0-9_-]{2,63}$/;
export const MAX_DESCRIPTION = 200;
export const MAX_SUBJECT = 200;

export type CreateFlagInput = { key: string; description: string };
export type UpdateFlagInput = { version: number; enabled: boolean; rollout: number };
export type EvaluateInput = { key: string; subject: string };

function invalid(message: string): ApiError {
  return new ApiError(422, 'validation_failed', message);
}

function asObject(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid('Request body must be a JSON object');
  return body as Record<string, unknown>;
}

export function isFlagKey(value: unknown): value is string {
  return typeof value === 'string' && FLAG_KEY_PATTERN.test(value);
}

export function isRollout(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 100;
}

export function requireFlagKey(value: unknown): string {
  if (!isFlagKey(value)) throw invalid('key must start with a lowercase letter and use 3 to 64 of a-z, 0-9, _ or -');
  return value;
}

export function parseCreateFlag(body: unknown): CreateFlagInput {
  const { key, description = '' } = asObject(body);
  if (typeof description !== 'string' || description.length > MAX_DESCRIPTION) {
    throw invalid(`description must be a string of at most ${MAX_DESCRIPTION} characters`);
  }
  return { key: requireFlagKey(key), description: description.trim() };
}

export function parseUpdateFlag(body: unknown): UpdateFlagInput {
  const { version, enabled, rollout } = asObject(body);
  if (!Number.isInteger(version) || (version as number) < 1) throw invalid('version must be the positive integer you last read');
  if (typeof enabled !== 'boolean') throw invalid('enabled must be a boolean');
  if (!isRollout(rollout)) throw invalid('rollout must be an integer from 0 to 100');
  return { version: version as number, enabled, rollout };
}

export function parseEvaluate(body: unknown): EvaluateInput {
  const { key, subject } = asObject(body);
  if (typeof subject !== 'string' || subject.length < 1 || subject.length > MAX_SUBJECT) {
    throw invalid(`subject must be a string of 1 to ${MAX_SUBJECT} characters`);
  }
  return { key: requireFlagKey(key), subject };
}
