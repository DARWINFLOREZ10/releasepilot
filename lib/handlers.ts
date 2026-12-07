import { requireAdmin, requireEvaluator } from './auth';
import { evaluate } from './cohort';
import { isDemo, requireRoomForFlag, seedDemoFlags } from './demo';
import { auditLog, createFlag, getFlag, listFlags, pingDatabase, updateFlag, withoutSalt } from './flag-store';
import { ApiError, json, readJson, respond } from './http';
import { throttle } from './rate-limit';
import { parseCreateFlag, parseEvaluate, parseUpdateFlag, requireFlagKey } from './validation';

// Throttling runs before the key check so guessing keys spends the same budget as real calls.
// In demo mode the keys are not asked for, but the throttle still applies to every visitor.
function admin(request: Request): void {
  throttle(request);
  if (isDemo()) return seedDemoFlags();
  requireAdmin(request);
}

function evaluator(request: Request): void {
  throttle(request);
  if (isDemo()) return seedDemoFlags();
  requireEvaluator(request);
}

function notFound(key: string): ApiError {
  return new ApiError(404, 'not_found', `Flag ${key} does not exist`);
}

export function listFlagsResponse(request: Request): Promise<Response> {
  return respond(() => {
    admin(request);
    return json(listFlags().map(withoutSalt));
  });
}

export function createFlagResponse(request: Request): Promise<Response> {
  return respond(async () => {
    admin(request);
    const { key, description } = parseCreateFlag(await readJson(request));
    if (isDemo()) requireRoomForFlag();
    const created = createFlag(key, description);
    if (!created) throw new ApiError(409, 'flag_exists', `Flag ${key} already exists`);
    return json(withoutSalt(created), 201);
  });
}

export function readFlagResponse(request: Request, rawKey: string): Promise<Response> {
  return respond(() => {
    admin(request);
    const key = requireFlagKey(rawKey);
    const flag = getFlag(key);
    if (!flag) throw notFound(key);
    return json({ flag: withoutSalt(flag), audit: auditLog(key) });
  });
}

export function updateFlagResponse(request: Request, rawKey: string): Promise<Response> {
  return respond(async () => {
    admin(request);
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
    evaluator(request);
    const { key, subject } = parseEvaluate(await readJson(request));
    const flag = getFlag(key);
    if (!flag) throw notFound(key);
    return json({ key, subject, version: flag.version, ...evaluate(flag, subject) });
  });
}

// Unauthenticated and unthrottled so the platform probe can reach it. It reports
// only whether SQLite answers, never the path or the error text.
export function healthResponse(): Promise<Response> {
  return respond(() => {
    try {
      pingDatabase();
    } catch (error) {
      console.error(error);
      throw new ApiError(503, 'unavailable', 'Database is not reachable');
    }
    return json({ status: 'ok' });
  });
}
