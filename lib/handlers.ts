import { requireAdmin, requireEvaluator } from './auth';
import { evaluate } from './cohort';
import { auditLog, createFlag, getFlag, listFlags, updateFlag, withoutSalt } from './flag-store';
import { ApiError, json, readJson, respond } from './http';
import { parseCreateFlag, parseEvaluate, parseUpdateFlag, requireFlagKey } from './validation';

function notFound(key: string): ApiError {
  return new ApiError(404, 'not_found', `Flag ${key} does not exist`);
}

export function listFlagsResponse(request: Request): Promise<Response> {
  return respond(() => {
    requireAdmin(request);
    return json(listFlags().map(withoutSalt));
  });
}

export function createFlagResponse(request: Request): Promise<Response> {
  return respond(async () => {
    requireAdmin(request);
    const { key, description } = parseCreateFlag(await readJson(request));
    const created = createFlag(key, description);
    if (!created) throw new ApiError(409, 'flag_exists', `Flag ${key} already exists`);
    return json(withoutSalt(created), 201);
  });
}

export function readFlagResponse(request: Request, rawKey: string): Promise<Response> {
  return respond(() => {
    requireAdmin(request);
    const key = requireFlagKey(rawKey);
    const flag = getFlag(key);
    if (!flag) throw notFound(key);
    return json({ flag: withoutSalt(flag), audit: auditLog(key) });
  });
}

export function updateFlagResponse(request: Request, rawKey: string): Promise<Response> {
  return respond(async () => {
    requireAdmin(request);
    const key = requireFlagKey(rawKey);
    const { version, enabled, rollout } = parseUpdateFlag(await readJson(request));
    const result = updateFlag(key, version, enabled, rollout);
    if (result.status === 'not_found') throw notFound(key);
    if (result.status === 'conflict') {
      throw new ApiError(409, 'version_conflict', `Flag ${key} is at version ${result.currentVersion}; reload and retry`);
    }
    return json(withoutSalt(result.flag));
  });
}

export function evaluateResponse(request: Request): Promise<Response> {
  return respond(async () => {
    requireEvaluator(request);
    const { key, subject } = parseEvaluate(await readJson(request));
    const flag = getFlag(key);
    if (!flag) throw notFound(key);
    return json({ key, subject, version: flag.version, ...evaluate(flag, subject) });
  });
}
